#include "agent.h"
#include "debug.h"
#include "game.h"
#include "gpu.h"
#include "guard.h"
#include "host.h"
#include <SDL3/SDL.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/// A hash of all that the game gave to the host: commands, uploads and sounds. `native/lib.mjs` has the same for the wasm.
static uint32_t stream[2] = {0x811c9dc5, 0x9e3779b9};
static void mix(uint32_t word) {
    stream[0] = (stream[0] ^ word) * 0x01000193;
    stream[1] = (stream[1] ^ word) * 0x85ebca6b;
    stream[1] ^= stream[1] >> 15;
}
static void mix_bytes(const uint8_t *bytes, size_t size) { for (size_t i = 0; i < size; i++) mix(bytes[i]); mix(size); }

static bool pictures;
static const char *open_game;
static void on_submit(const uint32_t *words, size_t count, const float *staging, size_t staging_count) {
    for (size_t i = 0; i < count; i++) mix(words[i]);
    for (size_t i = 0; i < staging_count; i++) { uint32_t bits; memcpy(&bits, &staging[i], 4); mix(bits); }
    if (pictures) gpu_run(words, count, staging, staging_count);
}
static void on_sound(const uint8_t *state, size_t state_size, const uint8_t *cues, size_t cues_size) { mix_bytes(state, state_size); mix_bytes(cues, cues_size); }
static void on_rumble(float strong, float weak, float seconds) { (void)strong; (void)weak; (void)seconds; }

static double now(void) { return SDL_GetTicksNS() / 1e6; }
static int by_size(const void *a, const void *b) { double d = *(const double *)a - *(const double *)b; return d > 0 ? 1 : d < 0 ? -1 : 0; }

/// Plays `count` ticks, each with a picture, and waits for the GPU after each one.
static void bench(int count) {
    double *cpu = malloc(count * sizeof *cpu), *all = malloc(count * sizeof *all);
    for (int i = 0; i < count; i++) {
        double from = now();
        game_step(1);
        game_draw(0);
        cpu[i] = now() - from;
        gpu_deliver(true);
        all[i] = now() - from;
    }
    qsort(cpu, count, sizeof *cpu, by_size);
    qsort(all, count, sizeof *all, by_size);
    printf("{\"frames\":%d,\"cpuMs\":{\"p50\":%.3f,\"p99\":%.3f},\"serialMs\":{\"p50\":%.3f,\"p99\":%.3f}}\n", count,
        cpu[count / 2], cpu[count * 99 / 100], all[count / 2], all[count * 99 / 100]);
    free(cpu);
    free(all);
}

static void shot(const char *file) {
    game_draw(0);
    gpu_save_picture(file);
    gpu_deliver(true);
}

static void run(char *line) {
    char word[2048], text[256];
    double value, x, y, w, h; // A wasm host reads a number as a double and then makes it a float.
    unsigned a, b, down, mouse = 0;
    int used = 0;
    if (sscanf(line, "%31s %n", word, &used) < 1) return;
    char *rest = line + used;
#define IS(name, count) (!strcmp(word, name) && (count))
    if (IS("step", sscanf(rest, "%u", &a) == 1)) game_step(a);
    else if (IS("key", sscanf(rest, "%255s %u", text, &down) == 2)) game_key(text, down);
    else if (IS("pointer", sscanf(rest, "%u %lf %lf %lf %lf %u %u", &a, &x, &y, &w, &h, &down, &mouse) >= 6)) game_pointer(a, x, y, w, h, down, mouse);
    else if (IS("tune", sscanf(rest, "%255s %lf", text, &value) == 2)) { if (!game_tune(text, value)) host_fail("no knob %s", text); }
    else if (IS("open", true)) {
        Screen s = {0};
        if (sscanf(rest, "%u %u %f %f %f %f %f %f %f", &a, &b, &s.width, &s.height, &s.scale, &s.top, &s.right, &s.bottom, &s.left) < 5) { host_fail("bad line: %s", line); return; }
        gpu_reset();
        gpu_resize(s.width, s.height);
        game_open(a, b, &s, gpu_caps(), pictures ? CAPS_COUNT : 0, debug_text(open_game));
        gpu_deliver(true);
    }
    else if (IS("resize", true)) {
        Screen s = {0};
        if (sscanf(rest, "%f %f %f %f %f %f %f", &s.width, &s.height, &s.scale, &s.top, &s.right, &s.bottom, &s.left) < 3) { host_fail("bad line: %s", line); return; }
        gpu_resize(s.width, s.height);
        game_resize(&s);
    }
    else if (IS("pace", sscanf(rest, "%lf", &value) == 1)) game_pace_start(value);
    else if (IS("draw", sscanf(rest, "%lf", &value) == 1)) { game_draw(value); gpu_deliver(true); }
    else if (IS("shot", rest[0])) shot(rest);
    else if (IS("bench", sscanf(rest, "%u", &a) == 1 && a)) bench(a);
    else if (IS("recall", rest[0])) {
        size_t size;
        char *saved = SDL_LoadFile(rest, &size);
        if (saved) game_recall(saved, size); else host_fail("%s: %s", rest, SDL_GetError());
        SDL_free(saved);
    }
    else if (IS("snap", true)) {
        printf("{\"tick\":%llu", (unsigned long long)game_ticks());
        printf(",\"input\":%s", game_input().data);
        printf(",\"state\":%s,\"stream\":\"%08x%08x\"}\n", game_state().data, stream[0], stream[1]);
    }
    else if (IS("knobs", true)) printf("%s\n", game_knobs().data);
    else if (IS("numbers", true)) {
        GpuNumbers n = gpu_numbers();
        printf("{\"gpu\":\"%s\",\"caps\":[%u,%u,%u,%u,%u,%u,%u,%u],\"objects\":%u,\"submits\":%u,\"compileMs\":%.1f}\n", gpu_name(), gpu_caps()[0], gpu_caps()[1],
            gpu_caps()[2], gpu_caps()[3], gpu_caps()[4], gpu_caps()[5], gpu_caps()[6], gpu_caps()[7], n.objects, n.submits, n.compile_ms);
    }
    else host_fail("bad line: %s", line);
}

int agent_run(const char *games, const char *game, bool gpu) {
    char folder[2048];
    HostCalls calls = {.submit = on_submit, .sound = on_sound, .rumble = on_rumble};
    pictures = gpu;
    open_game = game;
    if (gpu && !gpu_open(NULL, true, false)) return 1;
    SDL_snprintf(folder, sizeof folder, "%s/%s/assets", games, game);
    gpu_assets(folder);
    if (!game_load(games, game, &calls)) { host_fail("%s", game_error()); return 1; }
    char *line = NULL;
    size_t space = 0;
    ssize_t size;
    while ((size = getline(&line, &space, stdin)) > 0 && !host_stopped()) {
        guard_beat();
        if (guard_loses()) gpu_lose();
        if (line[size - 1] == '\n') line[size - 1] = 0;
        run(line);
        fflush(stdout);
        if (game_error()) { host_stop("%s", game_error()); break; }
    }
    free(line);
    printf("{\"errors\":%d}\n", host_errors());
    if (gpu_lost()) guard_end("The GPU device is lost.");
    gpu_close();
    game_unload();
    return host_errors() ? 1 : 0;
}
