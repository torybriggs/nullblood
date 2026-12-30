// One running game, or the shelf: a library that `native/build` made from the exports of `host/web`.
#pragma once
#include "glue.h"
#include <stdbool.h>

typedef struct {
    float width, height, scale, top, right, bottom, left; // The order of `Gpu.set_screen`. Insets are in points.
} Screen;

typedef struct {
    const char *data;
    size_t size;
} Text;

/// Loads `<dir>/<name>.dylib` or `.so`. False: `game_error` says why.
bool game_load(const char *dir, const char *name, const HostCalls *calls);
/// Closes the game and its library.
void game_unload(void);
/// False after an unload and after a load that failed: then no other function here can run.
bool game_loaded(void);

/// Starts a new run and ends the old one. `caps` is in the order of `Caps.from_words`; none is the smallest device. `debug`: the text for the debug menu, or "".
void game_open(uint32_t seed, uint32_t quality, const Screen *screen, const uint32_t *caps, size_t caps_count, const char *debug);
void game_frame(double seconds);
void game_step(uint32_t ticks);
void game_draw(float alpha);
void game_resize(const Screen *screen);
void game_key(const char *code, bool down);
/// A signal of the host, such as `:lost`: down and up.
void game_pulse(const char *code);
void game_pointer(uint32_t id, float x, float y, float width, float height, bool down, bool mouse);
bool game_tune(const char *name, float value);
void game_result(uint32_t id, const uint32_t *words, size_t count);
void game_pace_start(float ms);
uint32_t game_scene_size(void); // The pixels of the 3D picture: width << 16 | height.
float game_pace(void);
uint64_t game_ticks(void);
uint64_t game_dropped(void);
/// Bits: 1 it holds the mouse, 2 it has a menu, 4 the menu is open, 8 the player goes back to the list of games, 32 the debug menu is open.
uint32_t game_asks(void);
void game_recall(const char *saved, size_t size);

/// These answers stay until the next call.
Text game_state(void);
Text game_input(void);
Text game_knobs(void);
/// The text to save, or size 0.
Text game_keep(void);
/// The orders of the debug menu, as bits, and the text for them: `debug` in `host/web/host.blood`.
uint32_t game_debug(const char *facts, Text *text);

/// What went wrong in Blood or in the load, or NULL. A trap ends one call only, so the host must look after each one.
const char *game_error(void);
