#include "wait.h"
#include "gpu.h"
#include "host.h"
#include "picture.h"
#include "surface.h"
#include <SDL3/SDL.h>
#include <math.h>
#include <stdlib.h>

enum { FADE_MS = 300 };

// `size` is in pixels, and the bar has the sizes of `#wait` in points. The colors are #1E0509 and #FFC24A, as light.
static const char *SHADER =
    "struct Wait { size: vec2f, part_of_still: vec2f, alpha: f32, bar: f32, part: f32, scale: f32, bottom: f32 }\n"
    "@group(0) @binding(0) var<uniform> wait: Wait;\n"
    "@group(0) @binding(1) var still: texture_2d<f32>;\n"
    "@group(0) @binding(2) var smooth_edge: sampler;\n"
    "@vertex fn corner(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4 - 1, f32(i >> 1u) * 4 - 1, 0, 1); }\n"
    "fn pill(at: vec2f, half_size: vec2f, radius: f32) -> f32 {\n"
    "    let q = abs(at) - half_size + radius;\n"
    "    return saturate((radius - length(max(q, vec2f())) - min(max(q.x, q.y), 0)) * wait.scale + 0.5);\n"
    "}\n"
    "@fragment fn color(@builtin(position) pixel: vec4f) -> @location(0) vec4f {\n"
    "    var light = textureSampleLevel(still, smooth_edge, (pixel.xy / wait.size - 0.5) * wait.part_of_still + 0.5, 0).rgb;\n"
    "    let at = (pixel.xy - vec2f(wait.size.x / 2, wait.size.y)) / wait.scale + vec2f(0, wait.bottom + 13);\n"
    "    let full = select(0.0, 1.0, at.x < wait.part * 200 - 100);\n"
    "    light = mix(light, vec3f(0.0130, 0.0015, 0.0027), pill(at, vec2f(101, 3), 3) * wait.bar);\n"
    "    light = mix(light, vec3f(1.0, 0.5395, 0.0685), pill(at, vec2f(100, 2), 2) * wait.bar * full);\n"
    "    return vec4f(light, wait.alpha);\n"
    "}\n";
typedef struct { float width, height, part_of_still[2], alpha, bar, part, scale, bottom, unused[3]; } Uniforms;

static WGPURenderPipeline pipeline; // It stays for the next game.
static WGPUSampler sampler;
static WGPUBuffer uniforms;
static WGPUTexture still;
static WGPUBindGroup group;
static uint64_t opened, drawn, faded_from;
static bool ready;
static uint32_t pipelines_before;
static float part;

static void make_pipeline(void) {
    WGPUDevice device = gpu_device();
    WGPUShaderSourceWGSL source = {.chain.sType = WGPUSType_ShaderSourceWGSL, .code = {SHADER, WGPU_STRLEN}};
    WGPUShaderModule shader = wgpuDeviceCreateShaderModule(device, &(WGPUShaderModuleDescriptor){.nextInChain = &source.chain, .label = {"wait", 4}});
    WGPUBlendState over = {.color = {WGPUBlendOperation_Add, WGPUBlendFactor_SrcAlpha, WGPUBlendFactor_OneMinusSrcAlpha}, .alpha = {WGPUBlendOperation_Add, WGPUBlendFactor_One, WGPUBlendFactor_OneMinusSrcAlpha}};
    pipeline = wgpuDeviceCreateRenderPipeline(device, &(WGPURenderPipelineDescriptor){
        .label = {"wait", 4}, .vertex = {.module = shader, .entryPoint = {"corner", 6}}, .primitive.topology = WGPUPrimitiveTopology_TriangleList, .multisample = {.count = 1, .mask = ~0u},
        .fragment = &(WGPUFragmentState){.module = shader, .entryPoint = {"color", 5}, .targetCount = 1, .targets = &(WGPUColorTargetState){.format = CANVAS_FORMAT, .blend = &over, .writeMask = WGPUColorWriteMask_All}}});
    wgpuShaderModuleRelease(shader);
    sampler = wgpuDeviceCreateSampler(device, &(WGPUSamplerDescriptor){.magFilter = WGPUFilterMode_Linear, .minFilter = WGPUFilterMode_Linear, .lodMaxClamp = 32, .maxAnisotropy = 1});
    uniforms = wgpuDeviceCreateBuffer(device, &(WGPUBufferDescriptor){.label = {"wait", 4}, .size = sizeof(Uniforms), .usage = WGPUBufferUsage_Uniform | WGPUBufferUsage_CopyDst});
}

void wait_open(const char *folder, float aspect) {
    wait_close();
    size_t size;
    Picture p;
    char file[2048];
    SDL_snprintf(file, sizeof file, "%s/%s.webp", folder, aspect >= 6 / 5.0f ? "wide" : aspect >= 3 / 4.0f ? "square" : "tall"); // The rule of `#still`.
    uint8_t *bytes = SDL_LoadFile(file, &size);
    if (!bytes) SDL_snprintf(file, sizeof file, "%s/wide.webp", folder);
    if (!bytes) bytes = SDL_LoadFile(file, &size);
    bool good = bytes && picture_decode(bytes, size, 0, 0, &p);
    if (bytes && !good) host_fail("%s is not a picture", file);
    SDL_free(bytes);
    if (!good) return;
    if (!pipeline) make_pipeline();
    WGPUDevice device = gpu_device();
    still = wgpuDeviceCreateTexture(device, &(WGPUTextureDescriptor){.label = {"still", 5}, .usage = WGPUTextureUsage_TextureBinding | WGPUTextureUsage_CopyDst, .dimension = WGPUTextureDimension_2D,
        .size = {p.width, p.height, 1}, .format = WGPUTextureFormat_RGBA8UnormSrgb, .mipLevelCount = 1, .sampleCount = 1});
    gpu_put(still, 0, &p);
    free(p.rgba);
    WGPUTextureView view = wgpuTextureCreateView(still, NULL);
    WGPUBindGroupLayout layout = wgpuRenderPipelineGetBindGroupLayout(pipeline, 0);
    group = wgpuDeviceCreateBindGroup(device, &(WGPUBindGroupDescriptor){.layout = layout, .entryCount = 3, .entries = (WGPUBindGroupEntry[]){
        {.binding = 0, .buffer = uniforms, .size = sizeof(Uniforms)}, {.binding = 1, .textureView = view}, {.binding = 2, .sampler = sampler}}});
    wgpuBindGroupLayoutRelease(layout);
    wgpuTextureViewRelease(view);
    opened = drawn = SDL_GetTicks();
    pipelines_before = gpu_numbers().pipelines;
    part = 0;
}

/// How full the bar is. Nobody knows the number of pipelines before the last one. So the bar goes a little by itself, as in the browser, and then with each
/// pipeline, always less.
static float progress(uint64_t now) {
    float creep = 1 - SDL_min((now - opened) / 3000.0f, 1), compiled = gpu_numbers().pipelines - pipelines_before;
    float wish = 0.3f * (1 - creep * creep) + 0.65f * (1 - expf(-compiled / 25));
    return part += (wish - part) * (1 - expf(-(float)(now - drawn) / 100));
}

bool wait_has_still(void) { return still != NULL; }

void wait_draw(const Screen *s) {
    uint64_t now = SDL_GetTicks();
    if (ready && !faded_from) faded_from = now; // The first live picture.
    if (ready && (now - faded_from >= FADE_MS || surface_calm())) wait_close();
    if (!still) return;
    float wide = s->width / s->height, still_wide = (float)wgpuTextureGetWidth(still) / wgpuTextureGetHeight(still);
    Uniforms u = {
        .width = s->width, .height = s->height, .part_of_still = {SDL_min(wide / still_wide, 1), SDL_min(still_wide / wide, 1)}, .scale = s->scale, .bottom = s->bottom,
        .alpha = ready ? 1 - (now - faded_from) / (float)FADE_MS : 1, .part = progress(now),
        .bar = SDL_clamp((now - opened) / 300.0f - 1000 / 300.0f, 0, 1), // A game that starts in a second does not show it.
    };
    drawn = now;
    WGPUDevice device = gpu_device();
    WGPUQueue queue = wgpuDeviceGetQueue(device);
    wgpuQueueWriteBuffer(queue, uniforms, 0, &u, sizeof u);
    WGPUCommandEncoder encoder = wgpuDeviceCreateCommandEncoder(device, NULL); // Not the one of the game, which can be open now.
    WGPURenderPassEncoder pass = wgpuCommandEncoderBeginRenderPass(encoder, &(WGPURenderPassDescriptor){.label = {"wait", 4}, .colorAttachmentCount = 1, .colorAttachments = &(WGPURenderPassColorAttachment){
        .view = gpu_front(), .depthSlice = WGPU_DEPTH_SLICE_UNDEFINED, .loadOp = ready ? WGPULoadOp_Load : WGPULoadOp_Clear, .storeOp = WGPUStoreOp_Store}});
    wgpuRenderPassEncoderSetPipeline(pass, pipeline);
    wgpuRenderPassEncoderSetBindGroup(pass, 0, group, 0, NULL);
    wgpuRenderPassEncoderDraw(pass, 3, 1, 0, 0);
    wgpuRenderPassEncoderEnd(pass);
    WGPUCommandBuffer commands = wgpuCommandEncoderFinish(encoder, NULL);
    wgpuQueueSubmit(queue, 1, &commands);
    wgpuCommandBufferRelease(commands);
    wgpuRenderPassEncoderRelease(pass);
    wgpuCommandEncoderRelease(encoder);
    wgpuQueueRelease(queue);
}

void wait_ready(void) { ready = true; }

void wait_close(void) {
    if (group) wgpuBindGroupRelease(group);
    if (still) { wgpuTextureDestroy(still); wgpuTextureRelease(still); }
    group = NULL;
    still = NULL;
    ready = false;
    faded_from = 0;
}
