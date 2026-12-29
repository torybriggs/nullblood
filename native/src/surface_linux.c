// The Wayland or X11 window of SDL3. On a Mac this file is empty.
#ifdef __linux__
#include "surface.h"
#include "host.h"
#include <SDL3/SDL.h>

WGPUSurface surface_open(WGPUInstance instance, void *window) {
    SDL_PropertiesID p = SDL_GetWindowProperties(window);
    void *wayland = SDL_GetPointerProperty(p, SDL_PROP_WINDOW_WAYLAND_SURFACE_POINTER, NULL);
    void *x11 = SDL_GetPointerProperty(p, SDL_PROP_WINDOW_X11_DISPLAY_POINTER, NULL);
    WGPUSurfaceSourceWaylandSurface from_wayland = {
        .chain.sType = WGPUSType_SurfaceSourceWaylandSurface, .display = SDL_GetPointerProperty(p, SDL_PROP_WINDOW_WAYLAND_DISPLAY_POINTER, NULL), .surface = wayland};
    WGPUSurfaceSourceXlibWindow from_x11 = {
        .chain.sType = WGPUSType_SurfaceSourceXlibWindow, .display = x11, .window = SDL_GetNumberProperty(p, SDL_PROP_WINDOW_X11_WINDOW_NUMBER, 0)};
    if (!wayland && !x11) { host_fail("the window is not Wayland and not X11: %s", SDL_GetCurrentVideoDriver()); return NULL; }
    return wgpuInstanceCreateSurface(instance, &(WGPUSurfaceDescriptor){.nextInChain = wayland ? &from_wayland.chain : &from_x11.chain});
}

bool surface_calm(void) { return false; } // Each desktop has its own setting. The game has one too.
#endif
