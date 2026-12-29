#include "clock.h"
#include "host.h"
#include <SDL3/SDL.h>
#include <stdlib.h>

enum { PICTURES = 8, PASSES = 64, NAMES = 96, BYTES = PASSES * 16 }; // Pictures that can be on their way, passes of a picture, names of all passes.
typedef struct { WGPUBuffer buffer; bool busy; int count; int names[PASSES]; } Picture;
static WGPUDevice device;
static WGPUQueue queue;
static WGPUQuerySet marks;
static WGPUBuffer words;
static Picture pictures[PICTURES];
static uint32_t at;
static float newest;
static uint64_t last; // The start of the picture before.
static struct { char name[32]; double ms; } names[NAMES];
static int name_count, seen; // Pictures in the sums.
static double total;

void clock_open(WGPUDevice d, WGPUQueue q) {
    device = d;
    queue = q;
    marks = wgpuDeviceCreateQuerySet(device, &(WGPUQuerySetDescriptor){.type = WGPUQueryType_Timestamp, .count = PICTURES * PASSES * 2});
    words = wgpuDeviceCreateBuffer(device, &(WGPUBufferDescriptor){.size = PICTURES * BYTES, .usage = WGPUBufferUsage_QueryResolve | WGPUBufferUsage_CopySrc});
    for (int i = 0; i < PICTURES; i++) pictures[i].buffer = wgpuDeviceCreateBuffer(device, &(WGPUBufferDescriptor){.size = BYTES, .usage = WGPUBufferUsage_MapRead | WGPUBufferUsage_CopyDst});
}

static int name_of(const char *name) {
    for (int i = 0; i < name_count; i++) if (!SDL_strncmp(names[i].name, name, sizeof names[i].name - 1)) return i;
    if (name_count == NAMES) return NAMES - 1;
    SDL_strlcpy(names[name_count].name, name, sizeof names[0].name);
    return name_count++;
}

const WGPUPassTimestampWrites *clock_pass(const char *name) {
    static WGPUPassTimestampWrites writes;
    Picture *p = &pictures[at];
    if (!marks || p->busy || p->count == PASSES) return NULL;
    uint32_t first = (at * PASSES + p->count) * 2;
    p->names[p->count++] = name_of(name);
    writes = (WGPUPassTimestampWrites){.querySet = marks, .beginningOfPassWriteIndex = first, .endOfPassWriteIndex = first + 1};
    return &writes;
}

void clock_end(WGPUCommandEncoder encoder) {
    Picture *p = &pictures[at];
    if (!marks || p->busy || !p->count) return;
    wgpuCommandEncoderResolveQuerySet(encoder, marks, at * PASSES * 2, p->count * 2, words, at * BYTES);
    wgpuCommandEncoderCopyBufferToBuffer(encoder, words, at * BYTES, p->buffer, 0, p->count * 16);
}

static void on_ready(WGPUMapAsyncStatus status, WGPUStringView message, void *user, void *_) {
    (void)message; (void)_;
    Picture *p = user;
    if (status == WGPUMapAsyncStatus_Success) {
        const uint64_t *t = wgpuBufferGetConstMappedRange(p->buffer, 0, p->count * 16);
        double unit = wgpuQueueGetTimestampPeriod(queue) / 1e6;
        uint64_t from = UINT64_MAX, to = 0;
        for (int i = 0; i < p->count; i++) {
            uint64_t a = t[i * 2], b = t[i * 2 + 1];
            if (a <= last || b < a) continue; // The pass had no work, so its marks are old.
            from = SDL_min(from, a);
            to = SDL_max(to, b);
            names[p->names[i]].ms += (b - a) * unit;
        }
        if (to) { last = from; newest = (to - from) * unit; total += newest; seen++; }
        wgpuBufferUnmap(p->buffer);
    }
    p->count = 0;
    p->busy = false;
}

void clock_sent(void) {
    Picture *p = &pictures[at];
    if (!marks || p->busy || !p->count) return;
    p->busy = true;
    wgpuBufferMapAsync(p->buffer, WGPUMapMode_Read, 0, p->count * 16, (WGPUBufferMapCallbackInfo){.mode = WGPUCallbackMode_AllowProcessEvents, .callback = on_ready, .userdata1 = p});
    at = (at + 1) % PICTURES;
}

float clock_ms(void) {
    float ms = newest;
    newest = 0;
    return ms;
}

static int by_time(const void *a, const void *b) {
    double d = names[*(const int *)b].ms - names[*(const int *)a].ms;
    return d > 0 ? 1 : d < 0 ? -1 : 0;
}

void clock_write(char *out, size_t size, const char *form) {
    int order[NAMES];
    size_t used = 0;
    for (int i = 0; i < name_count; i++) order[i] = i;
    qsort(order, name_count, sizeof *order, by_time);
    if (size) out[0] = 0;
    if (seen) used += SDL_snprintf(out, size, form, "total", total / seen);
    for (int i = 0; i < name_count && seen; i++) {
        double ms = names[order[i]].ms / seen;
        if (ms >= 0.005 && used < size) used += SDL_snprintf(out + used, size - used, form, names[order[i]].name, ms);
        names[order[i]].ms = 0;
    }
    total = seen = 0;
}
