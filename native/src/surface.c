#include "surface.h"
#include "host.h"
#include <SDL3/SDL.h>

WGPUPresentMode surface_mode(WGPUSurface surface, WGPUAdapter adapter) {
    WGPUPresentMode mode = WGPUPresentMode_Fifo;
    if (!SDL_getenv("NULLBLOOD_FREE")) return mode;
    WGPUSurfaceCapabilities can = {0};
    wgpuSurfaceGetCapabilities(surface, adapter, &can);
    for (size_t i = 0; i < can.presentModeCount; i++) {
        if (can.presentModes[i] == WGPUPresentMode_Immediate) mode = WGPUPresentMode_Immediate;
        if (can.presentModes[i] == WGPUPresentMode_Mailbox && mode != WGPUPresentMode_Immediate) mode = WGPUPresentMode_Mailbox;
    }
    wgpuSurfaceCapabilitiesFreeMembers(can);
    if (mode == WGPUPresentMode_Fifo) host_fail("the screen has no mode without a limit");
    return mode;
}

void surface_configure(WGPUSurface surface, WGPUDevice device, WGPUPresentMode mode, bool readable, uint32_t width, uint32_t height) {
    static const WGPUTextureFormat view = WGPUTextureFormat_BGRA8UnormSrgb;
    wgpuSurfaceConfigure(surface, &(WGPUSurfaceConfiguration){
        .device = device, .format = WGPUTextureFormat_BGRA8Unorm, .usage = WGPUTextureUsage_RenderAttachment | (readable ? WGPUTextureUsage_CopySrc : 0), .width = width, .height = height,
        .viewFormatCount = 1, .viewFormats = &view, .alphaMode = WGPUCompositeAlphaMode_Opaque, .presentMode = mode});
}

WGPUTexture surface_next(WGPUSurface surface) {
    WGPUSurfaceTexture next = {0};
    wgpuSurfaceGetCurrentTexture(surface, &next);
    if (next.status == WGPUSurfaceGetCurrentTextureStatus_SuccessOptimal || next.status == WGPUSurfaceGetCurrentTextureStatus_SuccessSuboptimal) return next.texture;
    if (next.texture) wgpuTextureRelease(next.texture);
    if (next.status == WGPUSurfaceGetCurrentTextureStatus_Error) host_fail("the window gives no picture");
    return NULL;
}
