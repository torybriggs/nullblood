#include "desc.h"
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static _Thread_local char problem[512]; // Pipelines compile in more than one thread.
const char *desc_error(void) { return problem[0] ? problem : NULL; }
static void bad(const char *format, ...) {
    if (problem[0]) return;
    va_list args;
    va_start(args, format);
    vsnprintf(problem, sizeof problem, format, args);
    va_end(args);
}

// Each list has the WebGPU names in the order of the enum in `webgpu.h`. The first name has the value `from`.
typedef struct { const char *what; int from; const char *const *names; } Names;
#define NAMES(name, from, ...) static const Names name = {#name, from, (const char *const[]){__VA_ARGS__, NULL}};
NAMES(texture_format, 1, "r8unorm", "r8snorm", "r8uint", "r8sint", "r16unorm", "r16snorm", "r16uint", "r16sint", "r16float", "rg8unorm", "rg8snorm",
    "rg8uint", "rg8sint", "r32float", "r32uint", "r32sint", "rg16unorm", "rg16snorm", "rg16uint", "rg16sint", "rg16float", "rgba8unorm",
    "rgba8unorm-srgb", "rgba8snorm", "rgba8uint", "rgba8sint", "bgra8unorm", "bgra8unorm-srgb", "rgb10a2uint", "rgb10a2unorm", "rg11b10ufloat",
    "rgb9e5ufloat", "rg32float", "rg32uint", "rg32sint", "rgba16unorm", "rgba16snorm", "rgba16uint", "rgba16sint", "rgba16float", "rgba32float",
    "rgba32uint", "rgba32sint", "stencil8", "depth16unorm", "depth24plus", "depth24plus-stencil8", "depth32float", "depth32float-stencil8",
    "bc1-rgba-unorm", "bc1-rgba-unorm-srgb", "bc2-rgba-unorm", "bc2-rgba-unorm-srgb", "bc3-rgba-unorm", "bc3-rgba-unorm-srgb", "bc4-r-unorm",
    "bc4-r-snorm", "bc5-rg-unorm", "bc5-rg-snorm", "bc6h-rgb-ufloat", "bc6h-rgb-float", "bc7-rgba-unorm", "bc7-rgba-unorm-srgb")
NAMES(vertex_format, 1, "uint8", "uint8x2", "uint8x4", "sint8", "sint8x2", "sint8x4", "unorm8", "unorm8x2", "unorm8x4", "snorm8", "snorm8x2",
    "snorm8x4", "uint16", "uint16x2", "uint16x4", "sint16", "sint16x2", "sint16x4", "unorm16", "unorm16x2", "unorm16x4", "snorm16", "snorm16x2",
    "snorm16x4", "float16", "float16x2", "float16x4", "float32", "float32x2", "float32x3", "float32x4", "uint32", "uint32x2", "uint32x3", "uint32x4",
    "sint32", "sint32x2", "sint32x3", "sint32x4", "unorm10-10-10-2", "unorm8x4-bgra")
NAMES(texture_dimension, 1, "1d", "2d", "3d")
NAMES(view_dimension, 1, "1d", "2d", "2d-array", "cube", "cube-array", "3d")
NAMES(aspect, 1, "all", "stencil-only", "depth-only")
NAMES(address_mode, 1, "clamp-to-edge", "repeat", "mirror-repeat")
NAMES(filter_mode, 1, "nearest", "linear")
NAMES(compare_function, 1, "never", "less", "equal", "less-equal", "greater", "not-equal", "greater-equal", "always")
NAMES(buffer_type, 2, "uniform", "storage", "read-only-storage")
NAMES(sampler_type, 2, "filtering", "non-filtering", "comparison")
NAMES(sample_type, 2, "float", "unfilterable-float", "depth", "sint", "uint")
NAMES(storage_access, 2, "write-only", "read-only", "read-write")
NAMES(step_mode, 1, "vertex", "instance")
NAMES(blend_factor, 1, "zero", "one", "src", "one-minus-src", "src-alpha", "one-minus-src-alpha", "dst", "one-minus-dst", "dst-alpha",
    "one-minus-dst-alpha", "src-alpha-saturated", "constant", "one-minus-constant", "src1", "one-minus-src1", "src1-alpha", "one-minus-src1-alpha")
NAMES(blend_operation, 1, "add", "subtract", "reverse-subtract", "min", "max")
NAMES(topology, 1, "point-list", "line-list", "line-strip", "triangle-list", "triangle-strip")
NAMES(cull_mode, 1, "none", "front", "back")
NAMES(front_face, 1, "ccw", "cw")
NAMES(load_op, 1, "load", "clear")
NAMES(store_op, 1, "store", "discard")

/// The value of a name in `object`. No field gives 0, which is "undefined" in each enum.
static int name(const Json *object, const char *key, Names list) {
    const char *text = json_text(object, key, NULL);
    if (!text) return 0;
    for (int i = 0; list.names[i]; i++) if (!strcmp(list.names[i], text)) return list.from + i;
    bad("%s has no \"%s\"", list.what, text);
    return 0;
}

static WGPUStringView view(const char *text) { return text ? (WGPUStringView){text, strlen(text)} : (WGPUStringView)WGPU_STRING_VIEW_INIT; }
static WGPUStringView words(const Json *object, const char *key) { return view(json_text(object, key, NULL)); }
#define NUMBER(object, key, fallback) json_number(object, key, fallback)

/// The object of `{"$": id}`.
static void *object(const Json *parent, const char *key, Kind want, Find find) {
    const Json *link = key ? json_get(parent, key) : parent;
    if (!link) { bad("no %s", key); return NULL; }
    Kind kind = want;
    void *found = find((uint32_t)NUMBER(link, "$", 0), &kind);
    if (!found) bad("object %u does not exist", (uint32_t)NUMBER(link, "$", 0));
    else if (kind != want) bad("%s has the wrong kind", key ? key : "an item");
    return found;
}

#define COUNT(list, most) (list ? list->size > (most) ? (bad("more than %d items", (int)(most)), (size_t)0) : list->size : (size_t)0)

static void *make_buffer(WGPUDevice device, const Json *d) {
    WGPUBufferDescriptor desc = {.label = words(d, "label"), .size = NUMBER(d, "size", 0), .usage = NUMBER(d, "usage", 0)};
    return wgpuDeviceCreateBuffer(device, &desc);
}

static void *make_texture(WGPUDevice device, const Json *d) {
    const Json *size = json_get(d, "size");
    WGPUTextureDescriptor desc = {
        .label = words(d, "label"), .usage = NUMBER(d, "usage", 0), .dimension = name(d, "dimension", texture_dimension), .format = name(d, "format", texture_format),
        .size = {NUMBER(size, "width", 1), NUMBER(size, "height", 1), NUMBER(size, "depthOrArrayLayers", 1)},
        .mipLevelCount = NUMBER(d, "mipLevelCount", 1), .sampleCount = NUMBER(d, "sampleCount", 1),
    };
    return problem[0] ? NULL : wgpuDeviceCreateTexture(device, &desc);
}

static void *make_view(const Json *d, Find find) {
    WGPUTexture texture = object(d, "texture", TEXTURE, find);
    WGPUTextureViewDescriptor desc = WGPU_TEXTURE_VIEW_DESCRIPTOR_INIT;
    desc.format = name(d, "format", texture_format);
    desc.dimension = name(d, "dimension", view_dimension);
    desc.aspect = name(d, "aspect", aspect);
    desc.baseMipLevel = NUMBER(d, "baseMipLevel", 0);
    desc.mipLevelCount = NUMBER(d, "mipLevelCount", WGPU_MIP_LEVEL_COUNT_UNDEFINED);
    desc.baseArrayLayer = NUMBER(d, "baseArrayLayer", 0);
    desc.arrayLayerCount = NUMBER(d, "arrayLayerCount", WGPU_ARRAY_LAYER_COUNT_UNDEFINED);
    return problem[0] ? NULL : wgpuTextureCreateView(texture, &desc);
}

static void *make_sampler(WGPUDevice device, const Json *d) {
    WGPUSamplerDescriptor desc = WGPU_SAMPLER_DESCRIPTOR_INIT;
    desc.label = words(d, "label");
    desc.addressModeU = name(d, "addressModeU", address_mode);
    desc.addressModeV = name(d, "addressModeV", address_mode);
    desc.addressModeW = name(d, "addressModeW", address_mode);
    desc.magFilter = name(d, "magFilter", filter_mode);
    desc.minFilter = name(d, "minFilter", filter_mode);
    desc.mipmapFilter = name(d, "mipmapFilter", filter_mode);
    desc.maxAnisotropy = NUMBER(d, "maxAnisotropy", 1);
    desc.compare = name(d, "compare", compare_function);
    return problem[0] ? NULL : wgpuDeviceCreateSampler(device, &desc);
}

static void *make_shader(WGPUDevice device, const Json *d) {
    WGPUShaderSourceWGSL source = {.chain = {.sType = WGPUSType_ShaderSourceWGSL}, .code = words(d, "code")};
    WGPUShaderModuleDescriptor desc = {.nextInChain = &source.chain, .label = words(d, "label")};
    return wgpuDeviceCreateShaderModule(device, &desc);
}

#define MAX_ENTRIES 64
static void *make_bind_layout(WGPUDevice device, const Json *d) {
    static WGPUBindGroupLayoutEntry entries[MAX_ENTRIES];
    const Json *list = json_get(d, "entries"), *item = list ? list->first : NULL;
    size_t count = COUNT(list, MAX_ENTRIES);
    memset(entries, 0, sizeof entries);
    for (size_t i = 0; i < count; i++, item = item->next) {
        WGPUBindGroupLayoutEntry *e = &entries[i];
        const Json *part;
        e->binding = NUMBER(item, "binding", 0);
        e->visibility = NUMBER(item, "visibility", 0);
        if ((part = json_get(item, "buffer"))) {
            e->buffer.type = name(part, "type", buffer_type);
            e->buffer.hasDynamicOffset = NUMBER(part, "hasDynamicOffset", 0);
        }
        if ((part = json_get(item, "sampler"))) e->sampler.type = name(part, "type", sampler_type);
        if ((part = json_get(item, "texture"))) {
            e->texture.sampleType = name(part, "sampleType", sample_type);
            e->texture.viewDimension = name(part, "viewDimension", view_dimension);
            e->texture.multisampled = NUMBER(part, "multisampled", 0);
        }
        if ((part = json_get(item, "storageTexture"))) {
            e->storageTexture.access = name(part, "access", storage_access);
            e->storageTexture.format = name(part, "format", texture_format);
            e->storageTexture.viewDimension = name(part, "viewDimension", view_dimension);
        }
    }
    WGPUBindGroupLayoutDescriptor desc = {.label = words(d, "label"), .entryCount = count, .entries = entries};
    return problem[0] ? NULL : wgpuDeviceCreateBindGroupLayout(device, &desc);
}

static void *make_pipeline_layout(WGPUDevice device, const Json *d, Find find) {
    WGPUBindGroupLayout groups[8];
    const Json *list = json_get(d, "bindGroupLayouts"), *item = list ? list->first : NULL;
    size_t count = COUNT(list, 8);
    for (size_t i = 0; i < count; i++, item = item->next) groups[i] = object(item, NULL, BIND_LAYOUT, find);
    WGPUPipelineLayoutDescriptor desc = {.bindGroupLayoutCount = count, .bindGroupLayouts = groups};
    return problem[0] ? NULL : wgpuDeviceCreatePipelineLayout(device, &desc);
}

static void *make_bind_group(WGPUDevice device, const Json *d, Find find) {
    static WGPUBindGroupEntry entries[MAX_ENTRIES];
    const Json *list = json_get(d, "entries"), *item = list ? list->first : NULL;
    size_t count = COUNT(list, MAX_ENTRIES);
    memset(entries, 0, sizeof entries);
    for (size_t i = 0; i < count; i++, item = item->next) {
        WGPUBindGroupEntry *e = &entries[i];
        const Json *resource = json_get(item, "resource");
        Kind kind = BUFFER;
        uint32_t id = NUMBER(json_get(resource, "handle"), "$", 0);
        void *found = find(id, &kind);
        e->binding = NUMBER(item, "binding", 0);
        if (!found) bad("binding %u: object %u does not exist", e->binding, id);
        else if (kind == VIEW) e->textureView = found;
        else if (kind == SAMPLER) e->sampler = found;
        else if (kind == BUFFER) {
            e->buffer = found;
            e->offset = NUMBER(resource, "offset", 0);
            e->size = NUMBER(resource, "size", 0);
        } else bad("binding %u: object %u is not a resource", e->binding, id);
    }
    WGPUBindGroupDescriptor desc = {.label = words(d, "label"), .layout = object(d, "layout", BIND_LAYOUT, find), .entryCount = count, .entries = entries};
    return problem[0] ? NULL : wgpuDeviceCreateBindGroup(device, &desc);
}

static WGPUBlendComponent blend_part(const Json *part) {
    return (WGPUBlendComponent){
        .operation = name(part, "operation", blend_operation), .srcFactor = name(part, "srcFactor", blend_factor), .dstFactor = name(part, "dstFactor", blend_factor),
    };
}

#define MAX_BUFFERS 8
#define MAX_ATTRIBUTES 32
static void *make_render_pipeline(WGPUDevice device, const Json *d, Find find) {
    WGPUVertexAttribute attributes[MAX_ATTRIBUTES] = {0};
    WGPUVertexBufferLayout buffers[MAX_BUFFERS] = {0};
    WGPUColorTargetState targets[MAX_TARGETS] = {0};
    WGPUBlendState blends[MAX_TARGETS];
    WGPUFragmentState pixel = {0};
    WGPUDepthStencilState depth = WGPU_DEPTH_STENCIL_STATE_INIT;
    WGPURenderPipelineDescriptor desc = WGPU_RENDER_PIPELINE_DESCRIPTOR_INIT;

    const Json *vertex = json_get(d, "vertex"), *list = json_get(vertex, "buffers"), *item = list ? list->first : NULL;
    size_t used = 0;
    desc.label = words(d, "label");
    desc.layout = object(d, "layout", PIPELINE_LAYOUT, find);
    desc.vertex.module = object(vertex, "module", SHADER, find);
    desc.vertex.entryPoint = words(vertex, "entryPoint");
    desc.vertex.bufferCount = COUNT(list, MAX_BUFFERS);
    desc.vertex.buffers = buffers;
    for (size_t i = 0; i < desc.vertex.bufferCount; i++, item = item->next) {
        const Json *own = json_get(item, "attributes"), *a = own ? own->first : NULL;
        size_t count = COUNT(own, MAX_ATTRIBUTES - used);
        buffers[i] = (WGPUVertexBufferLayout){
            .stepMode = name(item, "stepMode", step_mode), .arrayStride = NUMBER(item, "arrayStride", 0), .attributeCount = count, .attributes = attributes + used,
        };
        for (size_t n = 0; n < count; n++, a = a->next)
            attributes[used++] = (WGPUVertexAttribute){.format = name(a, "format", vertex_format), .offset = NUMBER(a, "offset", 0), .shaderLocation = NUMBER(a, "shaderLocation", 0)};
    }

    const Json *fragment = json_get(d, "fragment");
    if (fragment) {
        list = json_get(fragment, "targets");
        item = list ? list->first : NULL;
        pixel.module = object(fragment, "module", SHADER, find);
        pixel.entryPoint = words(fragment, "entryPoint");
        pixel.targetCount = COUNT(list, MAX_TARGETS);
        pixel.targets = targets;
        for (size_t i = 0; i < pixel.targetCount; i++, item = item->next) {
            const Json *blend = json_get(item, "blend");
            targets[i].format = name(item, "format", texture_format);
            targets[i].writeMask = NUMBER(item, "writeMask", 0xf);
            if (blend) {
                blends[i] = (WGPUBlendState){blend_part(json_get(blend, "color")), blend_part(json_get(blend, "alpha"))};
                targets[i].blend = &blends[i];
            }
        }
        desc.fragment = &pixel;
    }

    const Json *shape = json_get(d, "primitive"), *z = json_get(d, "depthStencil");
    desc.primitive.topology = name(shape, "topology", topology);
    desc.primitive.cullMode = name(shape, "cullMode", cull_mode);
    desc.primitive.frontFace = name(shape, "frontFace", front_face);
    desc.multisample.count = NUMBER(json_get(d, "multisample"), "count", 1);
    if (z) {
        depth.format = name(z, "format", texture_format);
        depth.depthWriteEnabled = NUMBER(z, "depthWriteEnabled", 0) ? WGPUOptionalBool_True : WGPUOptionalBool_False;
        depth.depthCompare = name(z, "depthCompare", compare_function);
        depth.depthBias = NUMBER(z, "depthBias", 0);
        depth.depthBiasSlopeScale = NUMBER(z, "depthBiasSlopeScale", 0);
        desc.depthStencil = &depth;
    }
    return problem[0] ? NULL : wgpuDeviceCreateRenderPipeline(device, &desc);
}

static void *make_compute_pipeline(WGPUDevice device, const Json *d, Find find) {
    const Json *compute = json_get(d, "compute");
    WGPUComputePipelineDescriptor desc = {
        .label = words(d, "label"), .layout = object(d, "layout", PIPELINE_LAYOUT, find),
        .compute = {.module = object(compute, "module", SHADER, find), .entryPoint = words(compute, "entryPoint")},
    };
    return problem[0] ? NULL : wgpuDeviceCreateComputePipeline(device, &desc);
}

static Pass *new_pass(const Json *d) {
    Pass *p = calloc(1, sizeof *p);
    p->label = strdup(json_text(d, "label", ""));
    return p;
}

/// The view of a target. The canvas has a new view in each frame, so it sets a bit in `canvas`.
static WGPUTextureView target_view(const Json *target, const char *key, uint32_t bit, uint32_t *canvas, Find find) {
    if (NUMBER(json_get(target, key), "$", 0) != CANVAS_ID) return object(target, key, VIEW, find);
    *canvas |= bit;
    return NULL;
}

static Pass *make_pass(const Json *d, Find find) {
    Pass *p = new_pass(d);
    const Json *list = json_get(d, "colorAttachments"), *item = list ? list->first : NULL, *z = json_get(d, "depthStencilAttachment");
    size_t count = COUNT(list, MAX_TARGETS);
    p->render = (WGPURenderPassDescriptor){.label = view(p->label), .colorAttachmentCount = count, .colorAttachments = p->colors};
    for (size_t i = 0; i < count; i++, item = item->next) {
        WGPURenderPassColorAttachment *a = &p->colors[i];
        *a = (WGPURenderPassColorAttachment)WGPU_RENDER_PASS_COLOR_ATTACHMENT_INIT;
        a->view = target_view(item, "view", 1u << i, &p->canvas, find);
        if (json_get(item, "resolveTarget")) a->resolveTarget = target_view(item, "resolveTarget", 1u << i, &p->canvas_resolve, find);
        a->loadOp = name(item, "loadOp", load_op);
        a->storeOp = name(item, "storeOp", store_op);
        double clear[4] = {0};
        const Json *c = json_get(item, "clearValue");
        int n = 0;
        for (c = c ? c->first : NULL; c && n < 4; c = c->next) clear[n++] = c->number;
        a->clearValue = (WGPUColor){clear[0], clear[1], clear[2], clear[3]};
    }
    if (z) {
        p->depth = (WGPURenderPassDepthStencilAttachment){
            .view = object(z, "view", VIEW, find), .depthClearValue = NUMBER(z, "depthClearValue", 0),
            .depthLoadOp = name(z, "depthLoadOp", load_op), .depthStoreOp = name(z, "depthStoreOp", store_op),
        };
        p->render.depthStencilAttachment = &p->depth;
    }
    return p;
}

void *desc_make(WGPUDevice device, Kind kind, const Json *d, Find find) {
    problem[0] = 0;
    switch (kind) {
        case BUFFER: return make_buffer(device, d);
        case TEXTURE: return make_texture(device, d);
        case VIEW: return make_view(d, find);
        case SAMPLER: return make_sampler(device, d);
        case SHADER: return make_shader(device, d);
        case BIND_LAYOUT: return make_bind_layout(device, d);
        case PIPELINE_LAYOUT: return make_pipeline_layout(device, d, find);
        case BIND_GROUP: return make_bind_group(device, d, find);
        case RENDER_PIPELINE: return make_render_pipeline(device, d, find);
        case COMPUTE_PIPELINE: return make_compute_pipeline(device, d, find);
        case PASS: return make_pass(d, find);
        case COMPUTE_PASS: return new_pass(d);
        default: bad("unknown kind of object %d", kind); return NULL;
    }
}

void desc_free(Kind kind, void *o) {
    if (!o) return;
    switch (kind) {
        case BUFFER: wgpuBufferRelease(o); break;
        case TEXTURE: wgpuTextureRelease(o); break;
        case VIEW: wgpuTextureViewRelease(o); break;
        case SAMPLER: wgpuSamplerRelease(o); break;
        case SHADER: wgpuShaderModuleRelease(o); break;
        case BIND_LAYOUT: wgpuBindGroupLayoutRelease(o); break;
        case PIPELINE_LAYOUT: wgpuPipelineLayoutRelease(o); break;
        case BIND_GROUP: wgpuBindGroupRelease(o); break;
        case RENDER_PIPELINE: wgpuRenderPipelineRelease(o); break;
        case COMPUTE_PIPELINE: wgpuComputePipelineRelease(o); break;
        case PASS: case COMPUTE_PASS: free(((Pass *)o)->label); free(o); break;
        default: break;
    }
}
