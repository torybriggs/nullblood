// The picture of a window: the border between SDL3 and wgpu-native.
#pragma once
#include <stdbool.h>
#include <webgpu/wgpu.h>

WGPUSurface surface_open(WGPUInstance instance, void *window);
/// How pictures go to the screen: one for each beat of the screen. With `NULLBLOOD_FREE=1` as many as the GPU can draw, for a measurement.
WGPUPresentMode surface_mode(WGPUSurface surface, WGPUAdapter adapter);
/// `readable`: the picture can be saved to a file too.
void surface_configure(WGPUSurface surface, WGPUDevice device, WGPUPresentMode mode, bool readable, uint32_t width, uint32_t height);
/// The texture of the next picture, or NULL if the window is hidden or changes its size now.
WGPUTexture surface_next(WGPUSurface surface);
/// True if the player asked the system for less movement.
bool surface_calm(void);
