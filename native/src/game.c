#include "game.h"
#include "gpu.h"
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef __APPLE__
#define SUFFIX "dylib"
#else
#define SUFFIX "so"
#endif

// The exports of `host/web/exports.blood.in`. A slice of Blood is a pointer and a length.
#define EXPORTS(X) \
    X(uint64_t, open, (uint32_t, uint32_t, const float *, size_t, const uint32_t *, size_t, const uint8_t *, size_t)) \
    X(void, close, (uint64_t)) \
    X(void, frame, (uint64_t, double, float)) \
    X(void, step, (uint64_t, uint32_t)) \
    X(void, draw, (uint64_t, float)) \
    X(void, resize, (uint64_t, const float *, size_t)) \
    X(void, key, (uint64_t, const uint8_t *, size_t, bool)) \
    X(void, pointer, (uint64_t, uint32_t, float, float, float, float, bool, bool)) \
    X(bool, tune, (uint64_t, const uint8_t *, size_t, float)) \
    X(void, result, (uint64_t, uint32_t, const uint32_t *, size_t)) \
    X(void, pace_start, (uint64_t, float)) \
    X(float, pace, (uint64_t, float)) \
    X(uint32_t, scene_size, (uint64_t)) \
    X(uint64_t, ticks, (uint64_t)) \
    X(uint64_t, dropped, (uint64_t)) \
    X(void, recall, (uint64_t, const uint8_t *, size_t)) \
    X(void, state, (uint64_t)) \
    X(void, input, (uint64_t)) \
    X(void, knobs, (uint64_t)) \
    X(void, keep, (uint64_t)) \
    X(uint32_t, asks, (uint64_t)) \
    X(uint32_t, debug, (uint64_t, const uint8_t *, size_t))

static struct {
#define FIELD(result, name, params) result (*name) params;
    EXPORTS(FIELD)
#undef FIELD
    uint32_t (*trap_code)(void);
    const char *(*trap_message)(void);
} blood;

static void *library;
static uint64_t handle;
static char problem[1024];
static char *answer;
static size_t answer_size, answer_space;

static void keep_answer(const uint8_t *text, size_t size) {
    if (size + 1 > answer_space) answer = realloc(answer, answer_space = size * 2 + 1);
    memcpy(answer, text, size);
    answer[answer_size = size] = 0;
}

const char *game_error(void) { return problem[0] ? problem : NULL; }

bool game_load(const char *dir, const char *name, const HostCalls *calls) {
    char path[2048];
    problem[0] = 0;
    snprintf(path, sizeof path, "%s/%s." SUFFIX, dir, name);
    library = dlopen(path, RTLD_NOW | RTLD_LOCAL);
    if (!library) { snprintf(problem, sizeof problem, "%s", dlerror()); return false; }
    const char *missing = NULL;
    void *address;
#define FIND(field, symbol) if (!(address = dlsym(library, symbol))) missing = symbol; memcpy(&field, &address, sizeof address);
#define FIELD(result, name, params) FIND(blood.name, "nullblood_" #name)
    EXPORTS(FIELD)
#undef FIELD
    void (*connect)(const HostCalls *);
    FIND(connect, "nullblood_host")
    FIND(blood.trap_code, "blood_last_trap_code")
    FIND(blood.trap_message, "blood_last_trap_msg")
    if (missing) {
        snprintf(problem, sizeof problem, "%s has no %s: run native/build %s", path, missing, name);
        dlclose(library);
        library = NULL;
        return false;
    }
    HostCalls own = *calls;
    own.reply = keep_answer;
    connect(&own);
    return true;
}

static void check(const char *call) {
    if (problem[0] || !blood.trap_code()) return;
    const char *message = blood.trap_message();
    snprintf(problem, sizeof problem, "Blood trap in nullblood_%s: %s", call, message ? message : "no message");
}

#define CALL(name, ...) (blood.name(__VA_ARGS__), check(#name))

bool game_loaded(void) { return library != NULL; }

void game_unload(void) {
    if (!library) return;
    if (handle) blood.close(handle);
    handle = 0;
    dlclose(library);
    library = NULL;
}

void game_open(uint32_t seed, uint32_t quality, const Screen *screen, const uint32_t *caps, size_t caps_count, const char *debug) {
    if (handle) blood.close(handle);
    handle = blood.open(seed, quality, (const float *)screen, sizeof *screen / sizeof(float), caps, caps_count, (const uint8_t *)debug, strlen(debug));
    check("open");
}

// The time of the processor is not known here: `submit` can wait for the GPU. `engine/gfx/pace.blood`
void game_frame(double seconds) {
    CALL(frame, handle, seconds, 0);
    while (gpu_needs() && !problem[0]) { gpu_deliver(false); CALL(frame, handle, 0, 0); } // The files are on this disk. Nobody sees the picture without them.
}
void game_step(uint32_t ticks) { CALL(step, handle, ticks); }
void game_draw(float alpha) {
    CALL(draw, handle, alpha);
    while (gpu_needs() && !problem[0]) { gpu_deliver(false); CALL(draw, handle, alpha); }
}
void game_resize(const Screen *screen) { CALL(resize, handle, (const float *)screen, sizeof *screen / sizeof(float)); }
void game_key(const char *code, bool down) { CALL(key, handle, (const uint8_t *)code, strlen(code), down); }
void game_pulse(const char *code) { game_key(code, true); game_key(code, false); }
void game_result(uint32_t id, const uint32_t *words, size_t count) { CALL(result, handle, id, words, count); }
void game_pace_start(float ms) { CALL(pace_start, handle, ms); }
void game_recall(const char *saved, size_t size) { CALL(recall, handle, (const uint8_t *)saved, size); }
void game_pointer(uint32_t id, float x, float y, float width, float height, bool down, bool mouse) {
    CALL(pointer, handle, id, x, y, width, height, down, mouse);
}

bool game_tune(const char *name, float value) {
    bool found = blood.tune(handle, (const uint8_t *)name, strlen(name), value);
    check("tune");
    return found;
}

uint32_t game_scene_size(void) { uint32_t size = blood.scene_size(handle); check("scene_size"); return size; }
float game_pace(void) { float scale = blood.pace(handle, 0); check("pace"); return scale; }
uint64_t game_ticks(void) { uint64_t n = blood.ticks(handle); check("ticks"); return n; }
uint64_t game_dropped(void) { uint64_t n = blood.dropped(handle); check("dropped"); return n; }

uint32_t game_asks(void) { uint32_t asks = blood.asks(handle); check("asks"); return asks; }

uint32_t game_debug(const char *facts, Text *text) {
    answer_size = 0;
    uint32_t bits = blood.debug(handle, (const uint8_t *)facts, strlen(facts));
    check("debug");
    *text = (Text){answer_size ? answer : "", answer_size};
    return bits;
}

static Text ask(void (*call)(uint64_t), const char *name) {
    answer_size = 0;
    call(handle);
    check(name);
    return (Text){answer_size ? answer : "", answer_size};
}
Text game_state(void) { return ask(blood.state, "state"); }
Text game_input(void) { return ask(blood.input, "input"); }
Text game_knobs(void) { return ask(blood.knobs, "knobs"); }
Text game_keep(void) { return ask(blood.keep, "keep"); }
