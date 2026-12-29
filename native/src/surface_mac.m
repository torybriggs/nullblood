// The Metal layer of an SDL3 window.
#include "surface.h"
#include <SDL3/SDL.h>
#include <SDL3/SDL_metal.h>
#import <Cocoa/Cocoa.h>
#import <QuartzCore/CAMetalLayer.h>

WGPUSurface surface_open(WGPUInstance instance, void *window) {
    SDL_MetalView view = SDL_Metal_CreateView(window);
    CAMetalLayer *layer = (__bridge CAMetalLayer *)SDL_Metal_GetLayer(view);
    // The games write sRGB colors, as a canvas of a browser does.
    CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    layer.colorspace = space;
    CGColorSpaceRelease(space);
    WGPUSurfaceSourceMetalLayer source = {.chain.sType = WGPUSType_SurfaceSourceMetalLayer, .layer = (__bridge void *)layer};
    return wgpuInstanceCreateSurface(instance, &(WGPUSurfaceDescriptor){.nextInChain = &source.chain});
}

bool surface_calm(void) { return NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion; }
