#include "window.h"
#include "audio.h"
#include "clock.h"
#include "debug.h"
#include "game.h"
#include "gpu.h"
#include "guard.h"
#include "host.h"
#include "input.h"
#include "robot.h"
#include "save.h"
#include "wait.h"
#include <SDL3/SDL.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define SHELF "shelf"

static SDL_Window *window;
static const WindowOptions *options;
static const char *games;
static char current[64];
static bool over;
static double wish; // `settings.quality` of the save that opened the game.
static float set_scale;

// ---- The size ----

static Screen screen_of(void) {
    int width, height;
    SDL_Rect safe, all;
    SDL_GetWindowSizeInPixels(window, &width, &height);
    float scale = set_scale > 0 ? set_scale : SDL_max(SDL_GetWindowDisplayScale(window), 0.5f);
    Screen s = {.width = SDL_max(width, 1), .height = SDL_max(height, 1), .scale = scale};
    if (SDL_GetWindowSafeArea(window, &safe) && SDL_GetWindowSize(window, &all.w, &all.h) && all.w > 0) { // The camera of a MacBook.
        float points = width / (float)all.w / scale;
        s.top = safe.y * points;
        s.left = safe.x * points;
        s.right = (all.w - safe.x - safe.w) * points;
        s.bottom = (all.h - safe.y - safe.h) * points;
    }
    return s;
}

static void resize(void) {
    Screen s = screen_of();
    gpu_resize(s.width, s.height);
    game_resize(&s);
}

// ---- The start of a game ----

static struct { uint64_t from, last; float still, gap, live; } begun; // In milliseconds after the player selected the game: the first picture of the wait and of the game, and the longest time with no new picture.

/// A picture is on its way to the screen.
static void count_start(bool live) {
    if (!begun.from) return;
    uint64_t now = SDL_GetTicksNS();
    float since = (now - begun.from) / 1e6f;
    if (!begun.still) begun.still = since;
    begun.gap = SDL_max(begun.gap, (now - begun.last) / 1e6f);
    begun.last = now;
    if (live) { begun.live = since; begun.from = 0; }
}

static bool hidden(void) { return SDL_GetWindowFlags(window) & (SDL_WINDOW_MINIMIZED | SDL_WINDOW_HIDDEN | SDL_WINDOW_OCCLUDED); }

/// Runs again and again while a game starts, inside a call of the game: so nothing here can call the game. All events but the end stay in the queue for `on_event`.
static void attend(void) {
    static uint64_t drawn;
    guard_beat();
    robot_poll(window, true);
    SDL_PumpEvents();
    SDL_Event e;
    if (SDL_PeepEvents(&e, 1, SDL_GETEVENT, SDL_EVENT_QUIT, SDL_EVENT_QUIT) > 0 || SDL_PeepEvents(&e, 1, SDL_GETEVENT, SDL_EVENT_WINDOW_CLOSE_REQUESTED, SDL_EVENT_WINDOW_CLOSE_REQUESTED) > 0) {
        over = true;
        SDL_HideWindow(window); // The end of the call can need a second.
        gpu_cut();
    }
    uint64_t now = SDL_GetTicks();
    if (over || now - drawn < 20 || !wait_has_still() || hidden()) return; // Less than each beat of the screen, so that it does not wait for one.
    Screen s = screen_of();
    static float width, height;
    if (s.width != width || s.height != height) gpu_resize(width = s.width, height = s.height);
    if (!gpu_begin_frame()) return;
    wait_draw(&s);
    const char *file = robot_shot();
    if (file) gpu_save_picture(file);
    gpu_end_frame();
    drawn = now;
    count_start(false);
}

// ---- One game ----

static bool saves(void) { return !options->fresh; }

static double text_quality(const char *text) { return save_number(text, "settings.quality", 0); }

/// Writes the save if the game has a new one. True: the player selected another quality, which counts at a start only.
static bool keep(void) {
    if (!saves() || !game_loaded()) return false;
    Text news = game_keep();
    if (news.size) save_put(current, news.data);
    save_flush();
    return news.size && options->quality < 0 && text_quality(news.data) != wish;
}

/// Starts the game that is loaded, with a save or with NULL, and draws its first picture, which nobody sees: it makes the last pipelines.
static void open_run(const char *saved) {
    wish = text_quality(saved);
    int quality = options->quality >= 0 ? options->quality : wish >= 1 && wish <= 4 ? (int)wish - 1 : 2;
    Screen s = screen_of();
    gpu_reset();
    audio_reset(NULL);
    gpu_resize(s.width, s.height);
    gpu_behind(true);
    game_open(options->seed, quality, &s, gpu_caps(), CAPS_COUNT, strcmp(current, SHELF) ? debug_text(current) : "");
    game_pace_start(0);
    if (saves() && !game_error()) {
        char *text = save_with_system(saved);
        if (*text) game_recall(text, strlen(text));
        SDL_free(text);
    }
    if (!game_error() && !over) game_frame(0);
}

static void stop_run(void) {
    if (!current[0]) return;
    input_release();
    input_hold_mouse(window, false);
    keep();
    gpu_reset();
    audio_reset(NULL);
    game_unload();
}

static bool open_game(const char *name) {
    static const HostCalls calls = {.submit = gpu_run, .sound = audio_send, .rumble = input_rumble};
    char folder[2048];
    stop_run();
    SDL_strlcpy(current, name, sizeof current);
    SDL_snprintf(folder, sizeof folder, "%s/%s/assets", games, name);
    gpu_assets(folder);
    audio_reset(folder);
    if (!game_load(games, name, &calls)) return false;
    char *saved = saves() ? save_read(name) : NULL;
    open_run(saved);
    if (game_error() && saved) { // Perhaps the save is the cause. It goes away only if the start without it works.
        host_fail("%s did not start with its save: %s", name, game_error());
        game_unload();
        if (!game_load(games, name, &calls)) return false;
        open_run(NULL);
        if (!game_error()) save_reject(name);
    }
    SDL_free(saved);
    return !game_error();
}

/// Ends the game that runs and starts another one, or the same one again. The window shows the still of the new game until it has a picture.
static bool start(const char *name) {
    char stills[2048];
    SDL_snprintf(stills, sizeof stills, "%s/%s/stills", games, name);
    Screen s = screen_of();
    begun.from = begun.last = SDL_GetTicksNS();
    begun.still = begun.gap = begun.live = 0;
    wait_open(stills, s.width / s.height);
    attend();
    if (over) return true;
    gpu_on_wait(attend);
    bool good = open_game(name);
    gpu_on_wait(NULL);
    gpu_behind(false);
    wait_ready();
    if (over) game_unload(); // It has only a part of its objects.
    return good || over;
}

/// The shelf says in its state which game the player selected: `"open":"knell"`.
static bool follow_shelf(void) {
    if (strcmp(current, SHELF) != 0) return false;
    const char *at = strstr(game_state().data, "\"open\":\"");
    char name[64] = "";
    if (!at || sscanf(at + 8, "%63[a-z0-9_]", name) != 1) return false;
    if (!start(name)) host_stop("%s", game_error());
    return true;
}

static void leave(void) {
    if (options->game) { over = true; return; }
    if (strcmp(current, SHELF) != 0 && !start(SHELF)) host_stop("%s", game_error());
}

// ---- Events ----

static void full_screen(void) { SDL_SetWindowFullscreen(window, !(SDL_GetWindowFlags(window) & SDL_WINDOW_FULLSCREEN)); }

static void on_event(const SDL_Event *e) {
    switch (e->type) {
    case SDL_EVENT_QUIT:
    case SDL_EVENT_WINDOW_CLOSE_REQUESTED: over = true; return;
    case SDL_EVENT_WINDOW_PIXEL_SIZE_CHANGED:
    case SDL_EVENT_WINDOW_DISPLAY_SCALE_CHANGED:
    case SDL_EVENT_WINDOW_SAFE_AREA_CHANGED: resize(); return;
    case SDL_EVENT_WINDOW_FOCUS_LOST: input_release(); keep(); return;
    case SDL_EVENT_WINDOW_MINIMIZED:
    case SDL_EVENT_WINDOW_HIDDEN: input_release(); game_pulse(":away"); audio_pause(true); keep(); return;
    case SDL_EVENT_WINDOW_RESTORED:
    case SDL_EVENT_WINDOW_SHOWN: audio_pause(false); return;
    case SDL_EVENT_KEY_DOWN:
        if (e->key.scancode == SDL_SCANCODE_F11 || (e->key.scancode == SDL_SCANCODE_RETURN && e->key.mod & SDL_KMOD_ALT)
            || (e->key.scancode == SDL_SCANCODE_F && e->key.mod & SDL_KMOD_GUI && e->key.mod & SDL_KMOD_CTRL)) { if (!e->key.repeat) full_screen(); return; }
        break;
    default: break;
    }
    input_event(window, e);
}

// ---- The times of the pictures ----

typedef struct { float *ms; int count, space; } Times;
static Times frames, gpu_times;

static void add_time(Times *t, float ms) {
    if (t->count == t->space) t->ms = realloc(t->ms, (t->space = t->space ? t->space * 2 : 4096) * sizeof *t->ms);
    t->ms[t->count++] = ms;
}
static int by_size(const void *a, const void *b) { float d = *(const float *)a - *(const float *)b; return d > 0 ? 1 : d < 0 ? -1 : 0; }

/// `{"p50":…}`, or `null` with no times. It puts the times in order.
static const char *spread(Times *t, char out[96]) {
    if (!t->count) return "null";
    qsort(t->ms, t->count, sizeof *t->ms, by_size);
    SDL_snprintf(out, 96, "{\"p50\":%.2f,\"p95\":%.2f,\"p99\":%.2f,\"max\":%.2f}", t->ms[t->count / 2], t->ms[t->count * 95 / 100], t->ms[t->count * 99 / 100], t->ms[t->count - 1]);
    return out;
}

/// One line for the pictures since the last line.
static void report(const char *place) {
    if (!frames.count || !game_loaded()) return;
    char frame_text[96], gpu_text[96], passes[4096];
    clock_write(passes, sizeof passes, ",\"%s\":%.2f");
    spread(&frames, frame_text);
    int late = 0;
    for (int i = 0; i < frames.count; i++) late += frames.ms[i] > frames.ms[frames.count / 2] * 1.5f;
    Screen s = screen_of();
    printf("{\"game\":\"%s\",\"place\":\"%s\",\"startMs\":{\"still\":%.0f,\"gap\":%.0f,\"live\":%.0f},\"gpu\":\"%s\",\"width\":%.0f,\"height\":%.0f,\"scale\":%.2f,\"frames\":%d,\"frameMs\":%s,\"late\":%d,\"gpuMs\":%s,\"passes\":{%s},"
        "\"renderScale\":%.2f,\"sceneWidth\":%u,\"sceneHeight\":%u,\"ticks\":%llu,\"droppedTicks\":%llu,\"soundPeak\":%.3f,\"errors\":%d}\n", current, place, begun.still, begun.gap, begun.live, gpu_name(), s.width, s.height, s.scale, frames.count, frame_text, late, spread(&gpu_times, gpu_text), passes[0] ? passes + 1 : "",
        game_pace(), game_scene_size() >> 16, game_scene_size() & 65535, (unsigned long long)game_ticks(), (unsigned long long)game_dropped(), audio_peak(), host_errors());
    fflush(stdout);
    frames.count = gpu_times.count = 0;
}

// ---- The program ----

static bool open_window(void) {
    SDL_SetHint(SDL_HINT_TOUCH_MOUSE_EVENTS, "0"); // A touch is a touch, and not a mouse too.
    SDL_SetHint(SDL_HINT_MOUSE_TOUCH_EVENTS, "0");
    SDL_SetHint(SDL_HINT_PEN_TOUCH_EVENTS, "0"); // A pen comes as a mouse only. `input.c` knows it by its number.
    if (!SDL_Init(SDL_INIT_VIDEO | SDL_INIT_GAMEPAD)) return false;
    SDL_Rect room = {0, 0, 1280, 800};
    SDL_GetDisplayUsableBounds(SDL_GetPrimaryDisplay(), &room);
    int width = options->width ? options->width : SDL_min(1280, room.w * 9 / 10), height = options->height ? options->height : SDL_min(800, room.h * 9 / 10);
    // A test with a size keeps it, also on a desktop that puts the windows side by side.
    SDL_WindowFlags flags = (options->width && options->seconds > 0 ? 0 : SDL_WINDOW_RESIZABLE) | SDL_WINDOW_HIGH_PIXEL_DENSITY | (options->full ? SDL_WINDOW_FULLSCREEN : 0);
#ifdef __APPLE__
    flags |= SDL_WINDOW_METAL;
#endif
    window = SDL_CreateWindow("Nullblood", width, height, flags);
    if (!window) return false;
    SDL_SetWindowMinimumSize(window, 480, 320);
    char icon[2048]; // Only the package for Linux has this file. On a Mac the program has its icon.
    SDL_snprintf(icon, sizeof icon, "%snullblood.png", SDL_GetBasePath());
    SDL_Surface *picture = SDL_LoadPNG(icon);
    if (picture) SDL_SetWindowIcon(window, picture);
    SDL_DestroySurface(picture);
    SDL_RaiseWindow(window);
    return true;
}

int window_run(const char *folder, const WindowOptions *o) {
    options = o;
    games = folder;
    set_scale = o->scale;
    if (!open_window()) { host_fail("no window: %s", SDL_GetError()); return 1; }
#ifdef __APPLE__
    const bool timed = false; // `debug.c` says why.
#else
    const bool timed = debug_on();
#endif
    if (!gpu_open(window, o->robot || debug_on(), timed)) return 1;
    if (o->robot) robot_start(o->robot);
    if (o->play && !robot_play(o->play)) { host_fail("%s: %s", o->play, SDL_GetError()); return 1; }
    if (!audio_open()) SDL_Log("no sound: %s", SDL_GetError());
    if (!start(o->game ? o->game : SHELF)) host_stop("%s", game_error());

    uint64_t last = 0, kept = 0, from = SDL_GetTicksNS();
    bool shown = false;
    while (!over && !host_stopped()) {
        guard_beat();
        if (guard_loses()) gpu_lose();
        robot_poll(window, false);
        SDL_Event e;
        while (SDL_PollEvent(&e)) on_event(&e);
        input_poll();
        if (input_leaves()) { leave(); last = 0; }
        if (o->seconds > 0 && SDL_GetTicksNS() - from > o->seconds * 1e9) over = true; // Also if nobody sees the window.
        if (over || host_stopped()) break;
        if (hidden() || !gpu_begin_frame()) {
            SDL_WaitEventTimeout(NULL, 50); // Nobody sees the game, so it stands still.
            last = 0;
            continue;
        }
        uint64_t now = SDL_GetTicksNS(); // After the wait for the picture, so the steps are even.
        const char *note = robot_note();
        if (note) report(note);
        if (last) add_time(&frames, (now - last) / 1e6);
        double passed = last ? (now - last) / 1e9 : 0;
        for (uint32_t id; (id = audio_arrived());) game_result(0, &id, 1);
        if (!robot_frame(passed, &over)) game_frame(passed);
        Screen s = screen_of();
        wait_draw(&s);
        const char *file = robot_shot();
        if (!file) file = debug_shot();
        if (file) { gpu_save_picture(file); now = SDL_GetTicksNS(); } // The time of the file is not a time of the game.
        gpu_end_frame();
        count_start(true);
        gpu_deliver(false);
        float gpu_ms = clock_ms();
        if (gpu_ms > 0) add_time(&gpu_times, gpu_ms);
        if (!shown) { shown = true; from = SDL_GetTicksNS(); guard_ready(o->seconds); } // The time of a test has no shaders in it.
        last = now;
        uint32_t asks = game_asks();
        input_hold_mouse(window, asks & 1);
        if (asks & 8) { leave(); last = 0; }
        if (over || host_stopped()) break;
        if (game_error()) { host_stop("%s", game_error()); break; }
        if (strcmp(current, SHELF) != 0 && debug_step(current, s.width, s.height)) {
            if (!start(current)) host_stop("%s", game_error());
            last = 0;
        }
        if (!host_stopped() && follow_shelf()) last = 0; // The start of a game is no frame.
        if (over || host_stopped()) break; // A game that cannot load has no functions.
        if (now - kept > 250000000) {
            kept = now;
            if (keep()) { if (!start(current)) host_stop("%s", game_error()); last = 0; }
        }
    }
    bool failed = host_stopped();
    if (!failed) keep();
    report("end");
    if (gpu_lost()) guard_end("The GPU device is lost.");
    if (failed && !o->seconds) SDL_ShowSimpleMessageBox(SDL_MESSAGEBOX_ERROR, "Nullblood stopped", host_error(), window);
    wait_close();
    gpu_close();
    audio_close();
    game_unload();
    SDL_Quit();
    return failed ? 1 : 0;
}
