#include "audio.h"
#include "host.h"
#include <SDL3/SDL.h>
#include <math.h>

// host/synth/audio.blood
uint64_t nullblood_audio_open(uint32_t seed);
void nullblood_audio_reset(uint64_t synth);
void nullblood_audio_feed(uint64_t synth, const uint8_t *commands, size_t size);
uint32_t nullblood_audio_wanted(uint64_t synth, char *name, size_t space);
void nullblood_audio_give(uint64_t synth, const char *name, size_t length, uint32_t rate, uint32_t channels, uint32_t frames, const int16_t *samples, size_t count);
uint32_t nullblood_audio_arrived(uint64_t synth);
void nullblood_audio_render(uint64_t synth, float *left, size_t left_count, float *right, size_t right_count);

enum { QUANTUM = 128, RATE = 48000, PART = 32768 }; // `PART` is that of `engine/audio/tape.blood`.
static SDL_AudioStream *stream;
static SDL_Mutex *lock;    // For the values below.
static uint8_t *queue;     // Commands: the length in 4 bytes, then the bytes. Length 0 is a reset. `IS_PART` in the length is a part of a sound file, and `IS_GAME` is a change of the game.
static size_t queued, space;
static float peak;
static uint32_t came[64], came_count; // Sound files that are here in full, for the game.

// ---- A synth knows a file by its name only, and two games can have the same name. So each game has a synth of its own, which keeps its files. ----

#define GAMES 64
#define FADE 40 // Quanta that the last game still sounds after a change: 0.1 s.
static struct { char folder[1024]; uint64_t synth; } rooms[GAMES]; // The folder has the assets. Only the audio thread uses the synth.
static uint32_t now, before, fade; // Places in `rooms`, for the audio thread.

// ---- Sound files. `native/build` makes each one a WAV file next to it, so no system needs a decoder. ----

#define IS_PART 0x80000000u
#define IS_GAME 0x40000000u
typedef struct { char name[128]; uint32_t game, rate, channels, frames, count; } Part; // `count` samples of 16 bits come after it.
typedef struct { char name[128], file[1024 + 128 + 8]; uint32_t game; } Wish;

static uint8_t *reserve(size_t size) {
    if (queued + size > space) queue = SDL_realloc(queue, space = (queued + size) * 2);
    queued += size;
    return queue + queued - size;
}

static void push(const uint8_t *bytes, uint32_t size) {
    uint8_t *to = reserve(size + 4);
    SDL_memcpy(to, &size, 4);
    if (size) SDL_memcpy(to + 4, bytes, size);
}

/// Puts a part with its samples in the queue.
static void push_part(const Part *part, const int16_t *samples) {
    uint32_t bytes = sizeof *part + part->count * 2, mark = bytes | IS_PART;
    uint8_t *to = reserve(bytes + 4);
    SDL_memcpy(to, &mark, 4);
    SDL_memcpy(to + 4, part, sizeof *part);
    SDL_memcpy(to + 4 + sizeof *part, samples, part->count * 2);
}

/// Tells the synth that a file does not come, so the game can ask again: a part with 0 channels.
static void lose(const Wish *wish) {
    Part part = {.game = wish->game, .count = 1};
    SDL_strlcpy(part.name, wish->name, sizeof part.name);
    SDL_LockMutex(lock);
    push_part(&part, (int16_t[1]){0});
    SDL_UnlockMutex(lock);
}

/// Reads one file, in a thread of its own.
static int load(void *data) {
    Wish *wish = data;
    SDL_AudioSpec from, to;
    uint8_t *raw = NULL, *samples = NULL;
    uint32_t raw_size;
    int size;
    if (!SDL_LoadWAV(wish->file, &from, &raw, &raw_size)) { host_fail("assets/%s: %s", wish->name, SDL_GetError()); lose(wish); SDL_free(wish); return 0; }
    to = (SDL_AudioSpec){SDL_AUDIO_S16, SDL_min(from.channels, 2), from.freq};
    if (!SDL_ConvertAudioSamples(&from, raw, raw_size, &to, &samples, &size)) { host_fail("assets/%s: %s", wish->name, SDL_GetError()); lose(wish); }
    else {
        Part part = {.game = wish->game, .rate = to.freq, .channels = to.channels, .frames = size / 2 / to.channels};
        SDL_strlcpy(part.name, wish->name, sizeof part.name);
        SDL_LockMutex(lock);
        for (uint32_t at = 0; at < part.frames; at += PART) {
            part.count = SDL_min(PART, part.frames - at) * part.channels;
            push_part(&part, (int16_t *)samples + (size_t)at * part.channels);
        }
        SDL_UnlockMutex(lock);
    }
    SDL_LogDebug(SDL_LOG_CATEGORY_AUDIO, "game %u: %s", wish->game, wish->file); // `SDL_LOGGING=audio=debug` shows it.
    SDL_free(raw);
    SDL_free(samples);
    SDL_free(wish);
    return 0;
}

/// Starts to load each file that the synth asks for.
static void follow_wishes(void) {
    char name[128];
    for (uint32_t length; (length = nullblood_audio_wanted(rooms[now].synth, name, sizeof name - 1));) {
        name[length] = 0;
        Wish *wish = SDL_malloc(sizeof *wish);
        SDL_strlcpy(wish->name, name, sizeof wish->name);
        wish->game = now;
        SDL_snprintf(wish->file, sizeof wish->file, "%s/%s%s", rooms[now].folder, name, SDL_strcasestr(name, ".wav") ? "" : ".wav");
        SDL_DetachThread(SDL_CreateThread(load, "sound file", wish));
    }
}

/// Keeps the files that the synth has now. A game that is not on the screen asks again when it comes back.
static void follow_arrivals(uint32_t game) {
    SDL_LockMutex(lock);
    while (came_count < SDL_arraysize(came)) { // The synth keeps the others for the next call.
        uint32_t id = nullblood_audio_arrived(rooms[game].synth);
        if (!id) break;
        if (game == now) came[came_count++] = id;
    }
    SDL_UnlockMutex(lock);
}

static void take(const uint8_t *bytes, uint32_t length) {
    if (length & IS_GAME) {
        uint32_t next;
        SDL_memcpy(&next, bytes, sizeof next);
        if (next != now) { before = now; now = next; fade = FADE; }
        if (!rooms[now].synth) rooms[now].synth = nullblood_audio_open(SDL_rand_bits());
        return;
    }
    if (!length) { nullblood_audio_reset(rooms[now].synth); return; }
    if (length & IS_PART) {
        Part part;
        SDL_memcpy(&part, bytes, sizeof part);
        int16_t *samples = SDL_malloc(part.count * 2); // The bytes of the queue are at any address.
        SDL_memcpy(samples, bytes + sizeof part, part.count * 2);
        nullblood_audio_give(rooms[part.game].synth, part.name, SDL_strlen(part.name), part.rate, part.channels, part.frames, samples, part.count);
        SDL_free(samples);
        follow_arrivals(part.game);
        return;
    }
    nullblood_audio_feed(rooms[now].synth, bytes, length);
    follow_wishes();
    follow_arrivals(now);
}

static void SDLCALL render(void *unused, SDL_AudioStream *to, int more, int total) {
    static uint8_t *mine;
    static size_t mine_space;
    SDL_LockMutex(lock);
    uint8_t *full = queue;
    size_t size = queued, full_space = space;
    queue = mine; space = mine_space; queued = 0; // The two buffers change their places.
    SDL_UnlockMutex(lock);
    mine = full; mine_space = full_space;
    if (!rooms[now].synth) rooms[now].synth = nullblood_audio_open(SDL_rand_bits());
    for (size_t at = 0; at < size;) {
        uint32_t length;
        SDL_memcpy(&length, mine + at, 4);
        take(mine + at + 4, length);
        at += (length & ~(IS_PART | IS_GAME)) + 4;
    }
    float high = 0;
    for (; more > 0; more -= QUANTUM * 2 * (int)sizeof(float)) {
        float left[QUANTUM] = {0}, right[QUANTUM] = {0}, both[QUANTUM * 2];
        nullblood_audio_render(rooms[now].synth, left, QUANTUM, right, QUANTUM);
        if (fade) {
            float l[QUANTUM] = {0}, r[QUANTUM] = {0};
            nullblood_audio_render(rooms[before].synth, l, QUANTUM, r, QUANTUM);
            for (int i = 0; i < QUANTUM; i++) { left[i] += l[i]; right[i] += r[i]; }
            fade--;
        }
        for (int i = 0; i < QUANTUM; i++) {
            both[i * 2] = left[i];
            both[i * 2 + 1] = right[i];
            high = SDL_max(high, fabsf(left[i]));
        }
        SDL_PutAudioStreamData(to, both, sizeof both);
    }
    SDL_LockMutex(lock);
    peak = SDL_max(peak, high);
    SDL_UnlockMutex(lock);
}

bool audio_open(void) {
    if (!SDL_InitSubSystem(SDL_INIT_AUDIO)) return false;
    lock = SDL_CreateMutex();
    stream = SDL_OpenAudioDeviceStream(SDL_AUDIO_DEVICE_DEFAULT_PLAYBACK, &(SDL_AudioSpec){SDL_AUDIO_F32, 2, RATE}, render, NULL);
    if (stream) SDL_ResumeAudioStreamDevice(stream);
    return stream != NULL;
}

void audio_close(void) {
    if (stream) SDL_DestroyAudioStream(stream);
    stream = NULL;
}

void audio_send(const uint8_t *state, size_t state_size, const uint8_t *cues, size_t cues_size) {
    if (!stream || (!state_size && !cues_size)) return;
    SDL_LockMutex(lock);
    if (state_size) push(state, state_size);
    if (cues_size) push(cues, cues_size);
    SDL_UnlockMutex(lock);
}

void audio_reset(const char *assets) {
    if (!stream) return;
    SDL_LockMutex(lock);
    push(NULL, 0); // The parts of a file that wait before it stay: a synth asks for a file one time only.
    if (assets) {
        uint32_t game = 0, mark = sizeof game | IS_GAME;
        while (game < GAMES - 1 && *rooms[game].folder && SDL_strcmp(rooms[game].folder, assets)) game++;
        SDL_strlcpy(rooms[game].folder, assets, sizeof rooms[game].folder);
        uint8_t *to = reserve(sizeof mark + sizeof game);
        SDL_memcpy(to, &mark, sizeof mark);
        SDL_memcpy(to + sizeof mark, &game, sizeof game);
    }
    SDL_UnlockMutex(lock);
}

void audio_pause(bool pause) {
    if (stream) (pause ? SDL_PauseAudioStreamDevice : SDL_ResumeAudioStreamDevice)(stream);
}

uint32_t audio_arrived(void) {
    if (!stream) return 0;
    SDL_LockMutex(lock);
    uint32_t id = came_count ? came[--came_count] : 0;
    SDL_UnlockMutex(lock);
    return id;
}

float audio_peak(void) {
    if (!stream) return 0;
    SDL_LockMutex(lock);
    float high = peak;
    peak = 0;
    SDL_UnlockMutex(lock);
    return high;
}
