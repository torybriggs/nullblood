// The descriptors of `engine/gfx/desc.blood`: JSON with the names of WebGPU, to the structs of `webgpu.h`.
#pragma once
#include "json.h"
#include <webgpu/wgpu.h>

/// The order of `CREATE` in `host/gpu.js` and `NEW_*` in `engine/gfx/gpu.blood`.
typedef enum { BUFFER, TEXTURE, VIEW, SAMPLER, SHADER, BIND_LAYOUT, PIPELINE_LAYOUT, BIND_GROUP, RENDER_PIPELINE, COMPUTE_PIPELINE, PASS, COMPUTE_PASS, KINDS } Kind;

#define MAX_TARGETS 8
#define CANVAS_ID 1

/// A pass is a descriptor that stays. `canvas` and `canvas_resolve` have a bit for each target that is the canvas.
typedef struct {
    char *label;
    WGPURenderPassDescriptor render;
    WGPURenderPassColorAttachment colors[MAX_TARGETS];
    WGPURenderPassDepthStencilAttachment depth;
    uint32_t canvas, canvas_resolve;
} Pass;

/// Makes one object. `find` gives the object with an id, and its kind. NULL: `desc_error` says why.
typedef void *(*Find)(uint32_t id, Kind *kind);
void *desc_make(WGPUDevice device, Kind kind, const Json *desc, Find find);
void desc_free(Kind kind, void *object);
const char *desc_error(void);
