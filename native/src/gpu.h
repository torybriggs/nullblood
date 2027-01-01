// Runs the command buffers of `engine/gfx/gpu.blood` with wgpu-native. It is the second decoder: `host/gpu.js` is the first,
// and both must give the same picture (`native/check`). A new command needs both in one commit.
#pragma once
#include "picture.h"
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <webgpu/wgpu.h>

/// Opens the device. `window` is an `SDL_Window`, or NULL for pictures with no window. `readable`: `gpu_save_picture` can save what the window shows. `timed`: `clock.h` gives times; `NULLBLOOD_GPU_TIME=1` does it too.
bool gpu_open(void *window, bool readable, bool timed);
void gpu_close(void);
/// True after the driver took the device away. No other call can follow.
bool gpu_lost(void);
/// With `NULLBLOOD_TRACE`: writes the last passes that the GPU ended, and the first that it did not.
void gpu_tell(void);
/// Loses the device, for a test.
void gpu_lose(void);

/// Feature bits and limits, in the order of `Caps.from_words`.
#define CAPS_COUNT 8
const uint32_t *gpu_caps(void);
/// The name of the card and its driver.
const char *gpu_name(void);

/// Sets the size of the canvas in pixels.
void gpu_resize(uint32_t width, uint32_t height);
/// `CANVAS_FORMAT` in `engine/gfx/desc.blood`.
#define CANVAS_FORMAT WGPUTextureFormat_BGRA8UnormSrgb
/// Gets the canvas of the next picture. False: the window has none now, so do not draw.
bool gpu_begin_frame(void);
/// Shows the picture in the window.
void gpu_end_frame(void);

/// `submit` of the host calls. `assets` is the folder of the files of the game.
void gpu_run(const uint32_t *words, size_t count, const float *staging, size_t staging_count);
void gpu_assets(const char *folder);
/// Gives finished reads and files to the game. Call it outside the calls of the game. With `wait`, all of them.
void gpu_deliver(bool wait);
/// True if the last picture needs a file that the game does not have yet: `gpu_deliver`, and then the game draws again with no tick.
bool gpu_needs(void);
/// Destroys the objects of the game, for a new run or another game.
void gpu_reset(void);

/// While a game starts, `wait.c` has the window. The host calls `call` again and again on the main thread while pipelines compile. It runs inside a call of
/// the game, so it must not call the game. NULL ends it.
void gpu_on_wait(void (*call)(void));
/// True: the game draws in a picture that nobody sees, and `gpu_begin_frame` still gives the window.
void gpu_behind(bool on);
/// The program ends: skip all pipelines and commands that are left.
void gpu_cut(void);
/// For a part of the host that draws: the device, the window after `gpu_begin_frame`, and pixels to a texture.
WGPUDevice gpu_device(void);
WGPUTextureView gpu_front(void);
void gpu_put(WGPUTexture texture, uint32_t layer, const Picture *p);

/// Saves the canvas as a PNG file and prints one line of JSON. In a window: after the draw and before `gpu_end_frame`.
void gpu_save_picture(const char *file);

typedef struct {
    uint32_t objects, submits; // Live objects, and queue submits of the last command buffer.
    uint32_t pipelines;        // All that compiled so far,
    double compile_ms;         // and their time.
} GpuNumbers;
GpuNumbers gpu_numbers(void);
