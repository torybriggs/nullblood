#include "gpu.h"
#include "clock.h"
#include "desc.h"
#include "game.h"
#include "host.h"
#include "picture.h"
#include "surface.h"
#include <SDL3/SDL.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static WGPUInstance instance;
static WGPUAdapter adapter;
static bool readable;
static WGPUDevice device;
static WGPUQueue queue;
static WGPUSurface surface;
static uint32_t caps[CAPS_COUNT];
static WGPUPresentMode present_mode;
static char card[256];

static uint32_t canvas_width, canvas_height;
typedef struct { WGPUTexture texture; WGPUTextureView view; } Canvas;
static Canvas front, back; // The picture of the window now, and one that nobody sees: with no window, and before a game is ready.
static bool behind;        // The game draws in `back`.
static Canvas *canvas(void) { return surface && !behind ? &front : &back; }
static bool lost, closing;
static SDL_AtomicInt cut; // `gpu_cut`: the threads of the pipelines read it.

// ---- The objects of the game ----

/// Two ids with an equal descriptor share one object, so a resize does not compile a shader again.
typedef struct {
    void *object;
    Kind kind;
    uint32_t ids; // The object dies with its last id.
    bool left_out; // `NULLBLOOD_SKIP` names it.
} Shared;

typedef struct { uint32_t *items, count, space; } Ids;

typedef struct {
    Shared *shared;     // NULL: this id is not in use.
    Ids parts, users;   // What it is made of, and what dies with it: a view of a texture, a group with that view.
    uint32_t first;     // The first id with an equal descriptor.
    char *key;          // The descriptor with first ids. Only a first id has one.
} Link;

static Link *links;
static uint32_t link_count;
static struct Slot { uint64_t hash; uint32_t id; } *table; // Descriptor to first id.
static uint32_t table_space, table_used;
static GpuNumbers numbers;

static void push(Ids *ids, uint32_t id) {
    if (ids->count == ids->space) ids->items = realloc(ids->items, (ids->space = ids->space ? ids->space * 2 : 4) * sizeof id);
    ids->items[ids->count++] = id;
}
static void drop(Ids *ids, uint32_t id) {
    for (uint32_t i = 0; i < ids->count; i++) if (ids->items[i] == id) { ids->items[i] = ids->items[--ids->count]; return; }
}

static void *find(uint32_t id, Kind *kind) {
    if (id >= link_count || !links[id].shared) return NULL;
    *kind = links[id].shared->kind;
    return links[id].shared->object;
}

static void *get(uint32_t id, Kind want) {
    Kind kind = want;
    void *object = find(id, &kind);
    if (!object) host_fail("object %u does not exist (never made, failed, or destroyed)", id);
    else if (kind != want) { host_fail("object %u has the wrong kind", id); return NULL; }
    return object;
}

static uint64_t hash_of(const char *text, size_t size) {
    uint64_t h = 0xcbf29ce484222325;
    for (size_t i = 0; i < size; i++) h = (h ^ (uint8_t)text[i]) * 0x100000001b3;
    return h | 1;
}

// A removed place keeps its hash and has id 0, so that a search goes past it.
static struct Slot *slot(uint64_t hash, const char *key) {
    for (uint32_t i = (uint32_t)hash;; i++) {
        struct Slot *s = &table[i & (table_space - 1)];
        if (!s->hash || (key && s->hash == hash && s->id && !strcmp(links[s->id].key, key)) || (!key && !s->id)) return s;
    }
}

static void remember(uint64_t hash, uint32_t id) {
    if (table_used * 2 >= table_space) {
        struct Slot *old = table;
        uint32_t space = table_space;
        table = calloc(table_space = space ? space * 2 : 1024, sizeof *table);
        table_used = 0;
        for (uint32_t i = 0; i < space; i++) if (old[i].id) { *slot(old[i].hash, NULL) = old[i]; table_used++; }
        free(old);
    }
    struct Slot *s = slot(hash, NULL);
    if (!s->hash) table_used++;
    *s = (struct Slot){hash, id};
}

static void release(uint32_t id) {
    if (id >= link_count || !links[id].shared) return;
    Link link = links[id];
    links[id] = (Link){0};
    if (link.key) {
        links[id].key = link.key; // `slot` reads it.
        struct Slot *s = slot(hash_of(link.key, strlen(link.key)), link.key);
        if (s->id == id) s->id = 0;
        links[id].key = NULL;
        free(link.key);
    }
    for (uint32_t i = 0; i < link.parts.count; i++) if (link.parts.items[i] < link_count) drop(&links[link.parts.items[i]].users, id);
    for (uint32_t i = 0; i < link.users.count; i++) release(link.users.items[i]);
    free(link.parts.items);
    free(link.users.items);
    if (!--link.shared->ids) {
        desc_free(link.shared->kind, link.shared->object);
        free(link.shared);
        numbers.objects--;
    }
}

// ---- Pipelines: those that come one after the other compile at the same time, on more than one thread ----

typedef struct { Shared *shared; uint32_t id; const char *json; size_t size; char problem[512]; } Job;
static Job *jobs;
static int job_count, job_space;
static SDL_AtomicInt next_job;
static SDL_Semaphore *job_done;
static void (*wait_call)(void); // `gpu_on_wait`
static bool one_by_one; // The rule of `oneAtATime` in `host/gpu.js`: NVIDIA on Linux.

static int compile_jobs(void *thread) {
    for (int i; (i = SDL_AddAtomicInt(&next_job, 1)) < job_count;) {
        Job *job = &jobs[i];
        const Json *desc = SDL_GetAtomicInt(&cut) ? NULL : json_parse(job->json, job->size);
        job->shared->object = desc ? desc_make(device, job->shared->kind, desc, find) : NULL;
        const char *problem = desc ? desc_error() ? desc_error() : job->shared->object ? "" : "no object" : "bad JSON";
        if (*problem && !SDL_GetAtomicInt(&cut)) SDL_snprintf(job->problem, sizeof job->problem, "\"%s\": %s", desc ? json_text(desc, "label", "") : "", problem);
        if (!wait_call) continue;
        if (thread) SDL_SignalSemaphore(job_done);
        else wait_call();
    }
    if (thread) json_free();
    return 0;
}

/// The links do not change while the threads run, because this thread works with them.
static void finish_pipelines(void) {
    if (!job_count) return;
    uint64_t from = SDL_GetTicksNS();
    SDL_Thread *threads[8];
    int wanted = one_by_one ? 0 : SDL_clamp(SDL_min(job_count, SDL_GetNumLogicalCPUCores() / 2), 1, (int)SDL_arraysize(threads)), count = 0;
    SDL_SetAtomicInt(&next_job, 0);
    if (!wait_call) wanted--; // This thread compiles too.
    while (count < wanted && (threads[count] = SDL_CreateThread(compile_jobs, "pipelines", threads))) count++;
    if (!wait_call || !count) compile_jobs(NULL);
    else for (int left = job_count; left; wait_call()) left -= SDL_WaitSemaphoreTimeout(job_done, 5);
    for (int i = 0; i < count; i++) SDL_WaitThread(threads[i], NULL);
    numbers.compile_ms += (SDL_GetTicksNS() - from) / 1e6;
    numbers.pipelines += job_count;
    for (int i = 0; i < job_count; i++) {
        if (!*jobs[i].problem) continue;
        host_fail("object %u %s", jobs[i].id, jobs[i].problem);
        const Shared *bad = jobs[i].shared;
        for (uint32_t id = 0, left = bad->ids; left && id < link_count; id++) if (links[id].shared == bad) { left--; release(id); }
    }
    job_count = 0;
}

static void compile_later(Shared *shared, uint32_t id, const char *json, size_t size) {
    if (job_count == job_space) jobs = realloc(jobs, (job_space = job_space ? job_space * 2 : 64) * sizeof *jobs);
    jobs[job_count++] = (Job){.shared = shared, .id = id, .json = json, .size = size};
}

/// `NULLBLOOD_SKIP="dense,skin"`: a pass or a pipeline with one of these words in its label draws nothing. It finds the part of a picture that has a fault.
static bool names_skip(Kind kind, const char *json, size_t size) {
    static const char *words;
    if (!words && !(words = SDL_getenv("NULLBLOOD_SKIP"))) words = "";
    if (!*words || (kind != PASS && kind != COMPUTE_PASS && kind != RENDER_PIPELINE && kind != COMPUTE_PIPELINE)) return false;
    char label[64] = "", list[256], *rest = NULL;
    const char *at = SDL_strnstr(json, "\"label\":\"", size);
    if (!at || SDL_sscanf(at + 9, "%63[^\"]", label) != 1) return false;
    SDL_strlcpy(list, words, sizeof list);
    for (char *word = SDL_strtok_r(list, ",", &rest); word; word = SDL_strtok_r(NULL, ",", &rest)) if (strstr(label, word)) return true;
    return false;
}

static void create(uint32_t id, Kind kind, const char *json, size_t size) {
    if (id >= link_count) {
        uint32_t count = SDL_max(id + 1, link_count * 2);
        links = realloc(links, count * sizeof *links);
        memset(links + link_count, 0, (count - link_count) * sizeof *links);
        link_count = count;
    }
    Link *link = &links[id];
    *link = (Link){.first = id};

    // The key is the kind and the descriptor, with the first id of each part.
    static const char mark[] = "{\"$\":";
    char *key = malloc(size * 2 + 16), *to = key;
    *to++ = 'A' + kind;
    for (size_t i = 0; i < size;) {
        if (json[i] != '{' || size - i < sizeof mark || memcmp(json + i, mark, sizeof mark - 1)) { *to++ = json[i++]; continue; }
        i += sizeof mark - 1;
        uint32_t part = 0;
        while (i < size && json[i] >= '0' && json[i] <= '9') part = part * 10 + json[i++] - '0';
        if (part != CANVAS_ID) push(&link->parts, part);
        to += SDL_snprintf(to, 24, "%s%u", mark, part != CANVAS_ID && part < link_count && links[part].shared ? links[part].first : part);
    }
    *to = 0;
    for (uint32_t i = 0; i < link->parts.count; i++) if (link->parts.items[i] < link_count) push(&links[link->parts.items[i]].users, id);

    bool changes = kind == BUFFER || kind == TEXTURE; // The content of these two changes, so two of them are never one.
    uint64_t hash = hash_of(key, to - key);
    if (!changes && table_space) {
        struct Slot *same = slot(hash, key);
        if (same->hash) {
            link->first = same->id;
            link->shared = links[same->id].shared;
            link->shared->ids++;
            free(key);
            return;
        }
    }
    bool pipeline = kind == RENDER_PIPELINE || kind == COMPUTE_PIPELINE;
    const Json *desc = pipeline ? NULL : json_parse(json, size);
    void *object = desc ? desc_make(device, kind, desc, find) : NULL;
    if (!pipeline && (!object || desc_error())) {
        host_fail("object %u \"%s\": %s", id, json_text(desc, "label", ""), desc ? desc_error() ? desc_error() : "no object" : "bad JSON");
        desc_free(kind, object);
        for (uint32_t i = 0; i < link->parts.count; i++) if (link->parts.items[i] < link_count) drop(&links[link->parts.items[i]].users, id);
        free(link->parts.items);
        *link = (Link){0};
        free(key);
        return;
    }
    link->shared = malloc(sizeof *link->shared);
    *link->shared = (Shared){object, kind, 1, names_skip(kind, json, size)};
    numbers.objects++;
    if (pipeline) compile_later(link->shared, id, json, size);
    if (changes) { free(key); return; }
    link->key = key;
    remember(hash, id);
}

// ---- Answers that come later ----

typedef struct Answer {
    struct Answer *next;
    uint32_t id;
    WGPUBuffer buffer; // A read of the GPU, or
    size_t size;
    int mapped;        // 1 is ready, -1 failed.
    char *file;        // a file, or a picture that goes in `texture`.
    WGPUTexture texture;
    uint32_t layer, offset, bytes;
    bool gone;         // The game destroyed `texture` before the picture came.
    float advance;     // Or letters with no ink, and their width.
    uint32_t picture, good; // Or rows of an open picture with this name, and 1 if they are there.
} Answer;
static Answer *answers, **answers_end = &answers;
static char assets[2048];

static Answer *later(uint32_t id) {
    Answer *a = calloc(1, sizeof *a);
    a->id = id;
    *answers_end = a;
    answers_end = &a->next;
    return a;
}

static void on_map(WGPUMapAsyncStatus status, WGPUStringView message, void *answer, void *_) {
    (void)_;
    ((Answer *)answer)->mapped = status == WGPUMapAsyncStatus_Success ? 1 : -1;
    if (status != WGPUMapAsyncStatus_Success && status != WGPUMapAsyncStatus_Aborted) host_fail("read: %.*s", (int)message.length, message.data);
}

void gpu_assets(const char *folder) { SDL_strlcpy(assets, folder, sizeof assets); }

static uint8_t *load(const char *file, size_t *size) {
    char path[4096];
    SDL_snprintf(path, sizeof path, "%s/%s", assets, file);
    uint8_t *bytes = strstr(file, "..") ? NULL : SDL_LoadFile(path, size);
    if (!bytes) host_fail("assets/%s: %s", file, SDL_GetError());
    return bytes;
}

void gpu_put(WGPUTexture texture, uint32_t layer, const Picture *p) {
    WGPUTexelCopyTextureInfo to = {.texture = texture, .origin = {0, 0, layer}, .aspect = WGPUTextureAspect_All};
    WGPUTexelCopyBufferLayout layout = {.bytesPerRow = p->width * 4, .rowsPerImage = p->height};
    WGPUExtent3D size = {p->width, p->height, 1};
    wgpuQueueWriteTexture(queue, &to, p->rgba, (size_t)p->width * p->height * 4, &layout, &size);
}

/// The large pictures whose rows the game asks for (`Gpu.open_picture`). The name is the id of the first answer.
typedef struct Opened { struct Opened *next; uint32_t name, strip, rows, y; Picture p; } Opened;
static Opened *opened;

static void close_picture(uint32_t name) {
    for (Opened **at = &opened; *at; at = &(*at)->next) {
        Opened *it = *at;
        if (it->name != name) continue;
        *at = it->next;
        free(it->p.rgba);
        free(it);
        return;
    }
}

/// Puts the next rows of an open picture in its strip. The answer comes with the next picture of the game.
static void put_rows(uint32_t id, uint32_t name, WGPUTexture strip) {
    Opened *it = opened;
    while (it && it->name != name) it = it->next;
    Answer *a = later(id);
    a->picture = name;
    if (!it || !strip) return;
    uint32_t high = SDL_min(it->rows, it->p.height - it->y);
    Picture part = {.width = it->p.width, .height = high, .rgba = it->p.rgba + (size_t)it->y * it->p.width * 4};
    gpu_put(strip, 0, &part);
    a->good = 1;
    if ((it->y += high) >= it->p.height) close_picture(name);
}

static void open_picture(uint32_t id, uint32_t width, uint32_t height, uint32_t strip, uint32_t rows, const char *file) {
    size_t size;
    uint8_t *bytes = load(file, &size);
    if (!bytes) return;
    Picture p;
    if (picture_decode(bytes, size, width, height, &p)) {
        Opened *it = malloc(sizeof *it);
        *it = (Opened){.next = opened, .name = id, .strip = strip, .rows = rows, .p = p};
        opened = it;
    } else host_fail("assets/%s is not a picture", file);
    SDL_free(bytes);
}

static void put_file(WGPUTexture texture, uint32_t layer, const char *file) {
    size_t size;
    uint8_t *bytes = load(file, &size);
    Picture p;
    if (!bytes) return;
    if (!texture) {} // `get` told it.
    else if (picture_decode(bytes, size, wgpuTextureGetWidth(texture), wgpuTextureGetHeight(texture), &p)) { gpu_put(texture, layer, &p); free(p.rgba); }
    else host_fail("assets/%s is not a picture", file);
    SDL_free(bytes);
}

static void answer_file(Answer *a) {
    size_t size = 0;
    uint8_t *bytes = a->gone ? NULL : load(a->file, &size);
    if (!bytes) {
        if (a->texture) game_result(a->id, &(uint32_t){0}, 1);
        return;
    }
    if (!a->texture) { // Blood reads whole words. `SDL_LoadFile` puts a 0 after the last byte only.
        size_t count = (size + 3) / 4;
        uint32_t *words = calloc(count + 1, 4);
        memcpy(words, bytes, size);
        game_result(a->id, words, count);
        free(words);
    } else {
        Picture p;
        size_t part = a->offset || a->bytes ? a->bytes : size; // 0 and 0 is the full file.
        bool good = a->offset <= size && part <= size - a->offset
            && picture_decode(bytes + a->offset, part, wgpuTextureGetWidth(a->texture), wgpuTextureGetHeight(a->texture), &p);
        if (good) { gpu_put(a->texture, a->layer, &p); free(p.rgba); }
        game_result(a->id, &(uint32_t){good}, 1);
    }
    SDL_free(bytes);
}

static void forget(Answer *a) {
    if (a->buffer) { wgpuBufferDestroy(a->buffer); wgpuBufferRelease(a->buffer); }
    if (a->texture) wgpuTextureRelease(a->texture);
    free(a->file);
    free(a);
}

static bool needs; // The last picture needs an answer that is not there yet (`Gpu.need_file`).
bool gpu_needs(void) { return needs; }

void gpu_deliver(bool wait) {
    needs = false;
    if (!device || lost) return;
    wgpuDevicePoll(device, wait, NULL);
    for (Answer **at = &answers; *at;) {
        Answer *a = *at;
        if (a->buffer && !a->mapped) { at = &a->next; continue; }
        *at = a->next;
        if (!*at) answers_end = at;
        if (a->picture) game_result(a->id, &a->good, 1);
        else if (a->file) answer_file(a);
        else if (a->advance) {
            uint32_t words[4] = {0};
            memcpy(words + 1, &a->advance, 4);
            game_result(a->id, words, 4);
        }
        else if (a->mapped > 0) {
            game_result(a->id, wgpuBufferGetConstMappedRange(a->buffer, 0, a->size), a->size / 4);
            wgpuBufferUnmap(a->buffer);
        }
        forget(a);
    }
}

// ---- The command buffer ----

static WGPUCommandEncoder encoder;
static WGPUCommandEncoder open_encoder(void) { return encoder ? encoder : (encoder = wgpuDeviceCreateCommandEncoder(device, NULL)); }
static void flush(void) {
    if (!encoder) return;
    WGPUCommandBuffer buffer = wgpuCommandEncoderFinish(encoder, NULL);
    wgpuCommandEncoderRelease(encoder);
    encoder = NULL;
    wgpuQueueSubmit(queue, 1, &buffer);
    wgpuCommandBufferRelease(buffer);
    numbers.submits++;
}

static uint32_t alone_from, alone_to, passes; // `NULLBLOOD_PASSES="0 99"`: these passes of a picture get their own submit, and the host waits for each.
/// The name comes before the wait: if the pass stops the GPU, its name is the last one.
static void run_alone(const char *label) {
    printf("{\"pass\":%u,\"name\":\"%s\"", passes, label);
    fflush(stdout);
    uint64_t from = SDL_GetTicksNS();
    flush();
    wgpuDevicePoll(device, true, NULL);
    printf(",\"ms\":%.2f}\n", (double)(SDL_GetTicksNS() - from) / 1e6);
}

/// `NULLBLOOD_WAIT="dense late,copy"`: the host waits after a pass with one of these names, and `copy` is each copy of a buffer.
static bool waits_after(const char *label) {
    static const char *words;
    if (!words && !(words = SDL_getenv("NULLBLOOD_WAIT"))) words = "";
    char list[256], *rest = NULL;
    if (!*words) return false;
    SDL_strlcpy(list, words, sizeof list);
    for (char *word = SDL_strtok_r(list, ",", &rest); word; word = SDL_strtok_r(NULL, ",", &rest)) if (!strcmp(label, word)) return true;
    return false;
}

// `NULLBLOOD_TRACE=1`: each pass has its own submit, and nobody waits for it. After a loss the host says which passes the GPU ended.
enum { TRACES = 4096 };
static struct { uint32_t picture, pass; char label[40]; SDL_AtomicInt done; } traces[TRACES];
static uint32_t traced, pictures;
static int tracing = -1;
static void on_done(WGPUQueueWorkDoneStatus status, WGPUStringView message, void *trace, void *_) {
    (void)message; (void)_;
    if (status == WGPUQueueWorkDoneStatus_Success) SDL_SetAtomicInt(trace, 1);
}
static int poll_always(void *_) {
    while (!lost && !closing) { wgpuDevicePoll(device, false, NULL); SDL_Delay(1); }
    return _ != NULL;
}
static void trace_pass(const char *label) {
    if (tracing < 0) {
        tracing = SDL_getenv("NULLBLOOD_TRACE") != NULL;
        if (tracing) SDL_DetachThread(SDL_CreateThread(poll_always, "poll", NULL));
    }
    if (!tracing) return;
    flush();
    uint32_t i = traced++ % TRACES;
    traces[i].picture = pictures;
    traces[i].pass = passes;
    SDL_strlcpy(traces[i].label, label, sizeof traces[i].label);
    SDL_SetAtomicInt(&traces[i].done, 0);
    wgpuQueueOnSubmittedWorkDone(queue, (WGPUQueueWorkDoneCallbackInfo){.mode = WGPUCallbackMode_AllowSpontaneous, .callback = on_done, .userdata1 = &traces[i].done});
}
void gpu_tell(void) {
    if (tracing <= 0) return;
    uint32_t from = traced > TRACES ? traced - TRACES : 0, open = from;
    for (uint32_t i = from; i < traced; i++) if (SDL_GetAtomicInt(&traces[i % TRACES].done)) open = i + 1;
    for (uint32_t i = SDL_max(from + 3, open) - 3; i < SDL_min(traced, open + 5); i++)
        fprintf(stderr, "trace: picture %u, pass %u \"%s\": %s\n", traces[i % TRACES].picture, traces[i % TRACES].pass, traces[i % TRACES].label, SDL_GetAtomicInt(&traces[i % TRACES].done) ? "ended" : "NOT ended");
    fprintf(stderr, "trace: %u passes sent, %u open at the end, picture %u\n", traced, traced - open, pictures);
}

/// The bytes of a text, which starts with its length.
static const char *text_at(const uint32_t *word, size_t *size) { *size = word[0]; return (const char *)(word + 1); }
static char *text_copy(const uint32_t *word) {
    size_t size;
    const char *text = text_at(word, &size);
    char *copy = calloc(1, size + 1);
    memcpy(copy, text, size);
    return copy;
}

static WGPURenderPassEncoder begin_render(uint32_t id) {
    Pass *p = get(id, PASS);
    if (!p) return NULL;
    for (size_t i = 0; i < p->render.colorAttachmentCount; i++) {
        if (p->canvas >> i & 1) p->colors[i].view = canvas()->view;
        if (p->canvas_resolve >> i & 1) p->colors[i].resolveTarget = canvas()->view;
    }
    if ((p->canvas | p->canvas_resolve) && !canvas()->view) { host_fail("pass \"%s\": there is no canvas", p->label); return NULL; }
    p->render.timestampWrites = clock_pass(p->label);
    return wgpuCommandEncoderBeginRenderPass(open_encoder(), &p->render);
}

/// The number of operands that a command needs at least. A text has its length as its last operand.
static const uint8_t OPERANDS[39] = {0, 3, 1, 4, 10, 1, 1, 0, 1, 2, 3, 3, 4, 5, 2, 2, 3, 2, 4, 4, 1, 5, 5, 4, 2, 3, 6, 2, 1, 1, 4, 1, 6, 2, 1, 7, 2, 3, 1};

/// Copies the `bytes` bytes of equal blocks in `buffer` to all levels of a new packed texture, again and again. It submits its own commands, before all
/// others of this frame, so the game can ask for it in a pass.
static void fill_blocks(WGPUBuffer buffer, uint32_t bytes, WGPUTexture texture) {
    WGPUCommandEncoder own = wgpuDeviceCreateCommandEncoder(device, NULL);
    for (uint32_t level = 0; level < wgpuTextureGetMipLevelCount(texture); level++) {
        uint32_t wide = wgpuTextureGetWidth(texture) >> level, high = wgpuTextureGetHeight(texture) >> level;
        wide = wide ? (wide + 3) / 4 * 4 : 4; // A level of 2 texels has a full block too.
        high = high ? (high + 3) / 4 * 4 : 4;
        uint32_t row = (wide + 63) / 64 * 256, rows = bytes / row * 4;
        WGPUTexelCopyBufferInfo from = {.layout = {.bytesPerRow = row, .rowsPerImage = WGPU_COPY_STRIDE_UNDEFINED}, .buffer = buffer};
        for (uint32_t y = 0; y < high; y += rows) {
            WGPUTexelCopyTextureInfo to = {.texture = texture, .mipLevel = level, .origin = {0, y, 0}, .aspect = WGPUTextureAspect_All};
            wgpuCommandEncoderCopyBufferToTexture(own, &from, &to, &(WGPUExtent3D){wide, high - y < rows ? high - y : rows, 1});
        }
    }
    WGPUCommandBuffer commands = wgpuCommandEncoderFinish(own, NULL);
    wgpuQueueSubmit(queue, 1, &commands);
    wgpuCommandBufferRelease(commands);
    wgpuCommandEncoderRelease(own);
}

static bool left_out(uint32_t id) { return id < link_count && links[id].shared && links[id].shared->left_out; }

void gpu_run(const uint32_t *u, size_t count, const float *staging, size_t staging_count) {
    if (!device || lost || SDL_GetAtomicInt(&cut)) return;
    WGPURenderPassEncoder render = NULL;
    WGPUComputePassEncoder compute = NULL;
    uint32_t pass = 0;
    bool pass_out = false, pipe_out = false;
    needs = false;
    passes = 0;
    pictures++;
    Shared **dead = NULL; // A submit fails if it uses a destroyed object, so destroy after the last one.
    size_t dead_count = 0, next;
    Answer **first_read = answers_end;
    numbers.submits = 0;
#define NEED(test, what) if (!(test)) { host_fail("command %u at word %zu of %zu: %s", u[i] & 255, i, count, what); break; }
#define UPLOAD() NEED(!render && !compute, "an upload in a pass: put it before `begin`") flush();
#define BYTES(from, words) ((size_t)(from) + (words) <= staging_count)
    for (size_t i = 0; i < count; i = next) {
        uint32_t op = u[i] & 255, a = u[i + 1];
        next = i + (u[i] >> 8);
        if (next == i || next > count || op >= sizeof OPERANDS || !op || next - i <= OPERANDS[op]) {
            host_fail("bad command %u with length %u at word %zu of %zu", op, u[i] >> 8, i, count);
            break;
        }
        const uint32_t b = next - i > 2 ? u[i + 2] : 0, c = next - i > 3 ? u[i + 3] : 0, d = next - i > 4 ? u[i + 4] : 0;
        WGPUBuffer buffer;
        size_t size;
        const char *text;
        float size_of_letter;
        if (op != 1) finish_pipelines();
        if (SDL_GetAtomicInt(&cut)) break;
        if ((op >= 12 && op <= 17) && (pass_out || pipe_out)) continue;
        if ((op >= 7 && op <= 19) && !render && !compute) { host_fail("command %u outside a pass", op); continue; }
        switch (op) {
            case 1: text = text_at(u + i + 3, &size); create(a, b, text, size); break;
            case 2: {
                Kind kind;
                if (!find(a, &kind)) { host_fail("destroy: object %u does not exist", a); break; }
                dead = realloc(dead, (dead_count + 1) * sizeof *dead);
                dead[dead_count++] = links[a].shared;
                links[a].shared->ids++; // It lives until the end of this buffer.
                release(a);
                break;
            }
            case 3:
                UPLOAD()
                NEED(BYTES(c, d), "outside the upload memory")
                if ((buffer = get(a, BUFFER))) wgpuQueueWriteBuffer(queue, buffer, b, staging + c, (size_t)d * 4);
                break;
            case 4: {
                UPLOAD()
                NEED(BYTES(u[i + 8], u[i + 10]), "outside the upload memory")
                WGPUTexelCopyTextureInfo to = {.texture = get(a, TEXTURE), .mipLevel = b, .origin = {0, u[i + 9], c}, .aspect = WGPUTextureAspect_All};
                WGPUTexelCopyBufferLayout layout = {.bytesPerRow = u[i + 7], .rowsPerImage = u[i + 5]};
                WGPUExtent3D extent = {d, u[i + 5], u[i + 6]};
                if (to.texture) wgpuQueueWriteTexture(queue, &to, staging + u[i + 8], (size_t)u[i + 10] * 4, &layout, &extent);
                break;
            }
            case 5: NEED(!render && !compute, "a pass in a pass") render = begin_render(pass = a); pass_out = left_out(a); break;
            case 6: {
                NEED(!render && !compute, "a pass in a pass")
                Pass *p = get(pass = a, COMPUTE_PASS);
                pass_out = left_out(a);
                if (p) compute = wgpuCommandEncoderBeginComputePass(open_encoder(), &(WGPUComputePassDescriptor){.label = {p->label, WGPU_STRLEN}, .timestampWrites = clock_pass(p->label)});
                break;
            }
            case 7:
                if (render) { wgpuRenderPassEncoderEnd(render); wgpuRenderPassEncoderRelease(render); }
                if (compute) { wgpuComputePassEncoderEnd(compute); wgpuComputePassEncoderRelease(compute); }
                if (render || compute) {
                    const char *label = ((Pass *)get(pass, render ? PASS : COMPUTE_PASS))->label;
                    if ((++passes > alone_from && passes <= alone_to) || waits_after(label)) run_alone(label);
                    else trace_pass(label);
                }
                render = NULL;
                compute = NULL;
                break;
            case 27: // The best pipeline is always ready here, because `create` compiles at once.
            case 8:
                pipe_out = left_out(a);
                if (render) { WGPURenderPipeline p = get(a, RENDER_PIPELINE); if (p) wgpuRenderPassEncoderSetPipeline(render, p); }
                else if (compute) { WGPUComputePipeline p = get(a, COMPUTE_PIPELINE); if (p) wgpuComputePassEncoderSetPipeline(compute, p); }
                break;
            case 9: {
                WGPUBindGroup group = get(b, BIND_GROUP);
                if (!group) break;
                if (render) wgpuRenderPassEncoderSetBindGroup(render, a, group, next - i - 3, u + i + 3);
                else wgpuComputePassEncoderSetBindGroup(compute, a, group, next - i - 3, u + i + 3);
                break;
            }
            case 10: if ((buffer = get(b, BUFFER))) wgpuRenderPassEncoderSetVertexBuffer(render, a, buffer, c, WGPU_WHOLE_SIZE); break;
            case 11: if ((buffer = get(a, BUFFER))) wgpuRenderPassEncoderSetIndexBuffer(render, buffer, b ? WGPUIndexFormat_Uint32 : WGPUIndexFormat_Uint16, c, WGPU_WHOLE_SIZE); break;
            case 12: wgpuRenderPassEncoderDraw(render, a, b, c, d); break;
            case 13: wgpuRenderPassEncoderDrawIndexed(render, a, b, c, (int32_t)d, u[i + 5]); break;
            case 14: if ((buffer = get(a, BUFFER))) wgpuRenderPassEncoderDrawIndirect(render, buffer, b); break;
            case 15: if ((buffer = get(a, BUFFER))) wgpuRenderPassEncoderDrawIndexedIndirect(render, buffer, b); break;
            case 16: wgpuComputePassEncoderDispatchWorkgroups(compute, a, b, c); break;
            case 17: if ((buffer = get(a, BUFFER))) wgpuComputePassEncoderDispatchWorkgroupsIndirect(compute, buffer, b); break;
            case 18: wgpuRenderPassEncoderSetViewport(render, a, b, c, d, 0, 1); break;
            case 19: wgpuRenderPassEncoderSetScissorRect(render, a, b, c, d); break;
            case 20: text = text_at(u + i + 1, &size); SDL_Log("%.*s", (int)size, text); break;
            case 21: {
                WGPUBuffer from = get(a, BUFFER), to = get(c, BUFFER);
                if (from && to) wgpuCommandEncoderCopyBufferToBuffer(open_encoder(), from, b, to, d, u[i + 5]);
                if (waits_after("copy")) run_alone("copy");
                break;
            }
            case 22: {
                WGPUTexelCopyTextureInfo from = {.texture = get(a, TEXTURE), .aspect = WGPUTextureAspect_All}, to = {.texture = get(b, TEXTURE), .aspect = WGPUTextureAspect_All};
                if (from.texture && to.texture) wgpuCommandEncoderCopyTextureToTexture(open_encoder(), &from, &to, &(WGPUExtent3D){c, d, u[i + 5]});
                break;
            }
            case 23: {
                if (!(buffer = get(b, BUFFER))) break;
                Answer *read = later(a);
                read->size = d;
                read->buffer = wgpuDeviceCreateBuffer(device, &(WGPUBufferDescriptor){.label = {"read", 4}, .size = d, .usage = WGPUBufferUsage_MapRead | WGPUBufferUsage_CopyDst});
                wgpuCommandEncoderCopyBufferToBuffer(open_encoder(), buffer, c, read->buffer, 0, d);
                break;
            }
            case 24: later(a)->file = text_copy(u + i + 2); break;
            case 25: {
                UPLOAD()
                char *file = text_copy(u + i + 3);
                put_file(get(a, TEXTURE), b, file);
                free(file);
                break;
            }
            case 26: {
                WGPUTexture texture = get(b, TEXTURE);
                if (!texture) break;
                Answer *part = later(a);
                wgpuTextureAddRef(part->texture = texture);
                part->layer = c;
                part->offset = d;
                part->bytes = u[i + 5];
                part->file = text_copy(u + i + 6);
                break;
            }
            case 36: { Answer *there = later(a); there->picture = there->good = 1; break; } // No pipeline is late here. No picture has the name 1.
            case 32: { // Also in a pass: nothing reads the new strip yet.
                char *file = text_copy(u + i + 6);
                open_picture(a, b, c, d, u[i + 5], file);
                put_rows(a, a, get(d, TEXTURE));
                free(file);
                break;
            }
            case 33: {
                UPLOAD()
                Opened *it = opened;
                while (it && it->name != b) it = it->next;
                put_rows(a, b, it ? get(it->strip, TEXTURE) : NULL);
                break;
            }
            case 34:
                close_picture(a);
                for (Answer **at = &answers; *at;) {
                    Answer *old = *at;
                    if (old->picture != a) { at = &old->next; continue; }
                    *at = old->next;
                    if (!*at) answers_end = at;
                    forget(old);
                }
                break;
            case 35: {
                WGPUTexture texture = get(d, TEXTURE);
                if (!(buffer = get(a, BUFFER)) || !texture) break;
                WGPUTexelCopyBufferInfo from = {.layout = {.offset = b, .bytesPerRow = c, .rowsPerImage = WGPU_COPY_STRIDE_UNDEFINED}, .buffer = buffer};
                WGPUTexelCopyTextureInfo to = {.texture = texture, .mipLevel = u[i + 5], .aspect = WGPUTextureAspect_All};
                wgpuCommandEncoderCopyBufferToTexture(open_encoder(), &from, &to, &(WGPUExtent3D){u[i + 6], u[i + 7], 1});
                break;
            }
            case 37: {
                WGPUTexture texture = get(c, TEXTURE);
                if ((buffer = get(a, BUFFER)) && texture) fill_blocks(buffer, b, texture);
                break;
            }
            case 31: text = text_at(u + i + 1, &size); host_stop("%.*s", (int)size, text); gpu_cut(); break;
            case 28: case 29: break; // No pipeline is late here.
            case 38: for (Answer *it = answers; it; it = it->next) if (it->id == a) needs = true; break;
            // Letters that the font of the engine does not have. This host has no fonts, so it answers "no ink" and half of the size as the width.
            case 30: memcpy(&size_of_letter, &b, 4); later(a)->advance = size_of_letter / 2; break;
        }
    }
    finish_pipelines();
    if (SDL_GetAtomicInt(&cut)) { // The program ends, so nobody needs the rest.
        if (render) { wgpuRenderPassEncoderEnd(render); wgpuRenderPassEncoderRelease(render); }
        if (compute) { wgpuComputePassEncoderEnd(compute); wgpuComputePassEncoderRelease(compute); }
        if (encoder) wgpuCommandEncoderRelease(encoder);
        encoder = NULL;
        free(dead);
        return;
    }
    if (render || compute) host_fail("a pass has no end");
    clock_end(open_encoder());
    flush();
    clock_sent();
    for (size_t i = 0; i < dead_count; i++) {
        if (dead[i]->kind == BUFFER) wgpuBufferDestroy(dead[i]->object);
        else if (dead[i]->kind == TEXTURE) {
            for (Answer *a = answers; a; a = a->next) if (a->texture == dead[i]->object) a->gone = true;
            wgpuTextureDestroy(dead[i]->object);
        }
        if (!--dead[i]->ids) { desc_free(dead[i]->kind, dead[i]->object); free(dead[i]); numbers.objects--; }
    }
    free(dead);
    for (Answer *a = *first_read; a; a = a->next)
        if (a->buffer) wgpuBufferMapAsync(a->buffer, WGPUMapMode_Read, 0, a->size, (WGPUBufferMapCallbackInfo){.mode = WGPUCallbackMode_AllowProcessEvents, .callback = on_map, .userdata1 = a});
}

void gpu_reset(void) {
    if (!device) return;
    wgpuDevicePoll(device, true, NULL); // Each callback has its answer until then.
    while (opened) close_picture(opened->name);
    while (answers) { Answer *a = answers; answers = a->next; forget(a); }
    answers_end = &answers;
    for (uint32_t id = 0; id < link_count; id++) {
        if (!links[id].shared) continue;
        if (links[id].shared->kind == BUFFER) wgpuBufferDestroy(links[id].shared->object);
        if (links[id].shared->kind == TEXTURE) wgpuTextureDestroy(links[id].shared->object);
        release(id);
    }
    memset(table, 0, table_space * sizeof *table);
    table_used = 0;
}

GpuNumbers gpu_numbers(void) { return numbers; }
void gpu_on_wait(void (*call)(void)) {
    if (!job_done) job_done = SDL_CreateSemaphore(0);
    wait_call = call;
}
void gpu_cut(void) { SDL_SetAtomicInt(&cut, 1); }

// ---- The device ----

/// `NULLBLOOD_VALIDATE=all` turns each check of wgpu on, and `indirect` only the one of the numbers of an indirect call.
static WGPUInstanceFlag instance_flags(void) {
    const char *wish = SDL_getenv("NULLBLOOD_VALIDATE");
    if (!wish) return 0;
    return WGPUInstanceFlag_ValidationIndirectCall | (strcmp(wish, "all") ? 0 : WGPUInstanceFlag_Debug | WGPUInstanceFlag_Validation | WGPUInstanceFlag_GPUBasedValidation);
}

static void on_error(WGPUDevice const *d, WGPUErrorType type, WGPUStringView message, void *_, void *__) {
    (void)d; (void)type; (void)_; (void)__;
    host_fail("GPU: %.*s", (int)message.length, message.data);
}
static void on_lost(WGPUDevice const *d, WGPUDeviceLostReason reason, WGPUStringView message, void *_, void *__) {
    (void)d; (void)_; (void)__;
    if (closing) return;
    lost = true;
    host_stop("The GPU device is lost (reason %d): %.*s", reason, (int)message.length, message.data);
}
bool gpu_lost(void) { return lost; }
void gpu_lose(void) { if (device && !lost) wgpuDeviceDestroy(device); }
static void on_adapter(WGPURequestAdapterStatus status, WGPUAdapter got, WGPUStringView message, void *_, void *__) {
    (void)_; (void)__;
    adapter = got;
    if (status != WGPURequestAdapterStatus_Success) host_fail("no GPU: %.*s", (int)message.length, message.data);
}
static void on_device(WGPURequestDeviceStatus status, WGPUDevice got, WGPUStringView message, void *_, void *__) {
    (void)_; (void)__;
    device = got;
    if (status != WGPURequestDeviceStatus_Success) host_fail("no GPU device: %.*s", (int)message.length, message.data);
}

bool gpu_open(void *window, bool can_read, bool timed) {
    readable = can_read;
    // OpenGL is a different renderer with other limits. The two real ones are Metal and Vulkan.
    WGPUInstanceExtras extras = {.chain = {.sType = (WGPUSType)WGPUSType_InstanceExtras}, .backends = WGPUInstanceBackend_Metal | WGPUInstanceBackend_Vulkan,
        .flags = instance_flags()};
    instance = wgpuCreateInstance(&(WGPUInstanceDescriptor){.nextInChain = &extras.chain});
    if (window && !(surface = surface_open(instance, window))) return false;
    WGPURequestAdapterOptions options = {.featureLevel = WGPUFeatureLevel_Core, .powerPreference = WGPUPowerPreference_HighPerformance, .compatibleSurface = surface};
    wgpuInstanceRequestAdapter(instance, &options, (WGPURequestAdapterCallbackInfo){.mode = WGPUCallbackMode_AllowSpontaneous, .callback = on_adapter});
    if (!adapter) return false;

    // The order of `FEATURES` in `host/main.js`, which is the order of the bits of `Caps.from_words`.
    static const WGPUFeatureName optional[] = {
        WGPUFeatureName_IndirectFirstInstance, WGPUFeatureName_Float32Filterable, WGPUFeatureName_RG11B10UfloatRenderable, WGPUFeatureName_ShaderF16, WGPUFeatureName_Subgroups,
    };
    WGPUFeatureName features[8];
    size_t count = 0;
    for (size_t i = 0; i < SDL_arraysize(optional); i++) {
        if (!wgpuAdapterHasFeature(adapter, optional[i])) continue;
        features[count++] = optional[i];
        caps[0] |= 1u << i;
    }
    // The bits 5 to 8 are facts with no feature name.
    if (wgpuAdapterHasFeature(adapter, WGPUFeatureName_TextureCompressionBC)) { features[count++] = WGPUFeatureName_TextureCompressionBC; caps[0] |= 1u << 9; }
    bool asked = SDL_getenv("NULLBLOOD_GPU_TIME") != NULL;
    timed = timed || asked;
    if (timed && !wgpuAdapterHasFeature(adapter, WGPUFeatureName_TimestampQuery)) { if (asked) host_fail("this GPU gives no times"); timed = false; }
    if (timed) features[count++] = WGPUFeatureName_TimestampQuery;
    WGPUAdapterInfo info = WGPU_ADAPTER_INFO_INIT;
    wgpuAdapterGetInfo(adapter, &info);
    SDL_snprintf(card, sizeof card, "%.*s%s%.*s", (int)info.device.length, info.device.data, info.description.length ? ", " : "", (int)info.description.length, info.description.data);
    if (info.adapterType == WGPUAdapterType_CPU) caps[0] |= 1u << 6;
#ifdef __linux__
    one_by_one = info.vendorID == 0x10de;
#endif
    // `Caps.direct_draws`: with indirect draws of the dense meshes, this driver stopped the GPU (Xid 109). See `docs/research/nvidia-linux.md`.
    const char *direct = SDL_getenv("NULLBLOOD_DIRECT"); // 0 or 1, for a test.
    if (direct ? *direct == '1' : one_by_one) caps[0] |= 1u << 7;
    wgpuAdapterInfoFreeMembers(info);

    WGPULimits most = WGPU_LIMITS_INIT, wants = WGPU_LIMITS_INIT;
    wgpuAdapterGetLimits(adapter, &most);
#define LIMIT(name) wants.name = most.name;
    LIMIT(maxComputeInvocationsPerWorkgroup) LIMIT(maxComputeWorkgroupStorageSize) LIMIT(maxStorageBuffersPerShaderStage) LIMIT(maxStorageBufferBindingSize)
    LIMIT(maxTextureDimension2D) LIMIT(maxColorAttachmentBytesPerSample) LIMIT(maxSampledTexturesPerShaderStage)
    LIMIT(maxComputeWorkgroupSizeX) LIMIT(maxComputeWorkgroupSizeY) LIMIT(maxComputeWorkgroupSizeZ) LIMIT(maxBufferSize)
#define CAP(value) (uint32_t)SDL_min((uint64_t)(value), 0xffffffffu)
    caps[1] = CAP(most.maxComputeInvocationsPerWorkgroup);
    caps[2] = CAP(most.maxComputeWorkgroupStorageSize);
    caps[3] = CAP(most.maxStorageBuffersPerShaderStage);
    caps[4] = CAP(most.maxStorageBufferBindingSize);
    caps[5] = CAP(most.maxTextureDimension2D);
    caps[6] = CAP(most.maxColorAttachmentBytesPerSample);
    caps[7] = CAP(most.maxSampledTexturesPerShaderStage);

    WGPUDeviceDescriptor desc = WGPU_DEVICE_DESCRIPTOR_INIT;
    desc.requiredFeatureCount = count;
    desc.requiredFeatures = features;
    desc.requiredLimits = &wants;
    const char *some = SDL_getenv("NULLBLOOD_PASSES");
    if (some) SDL_sscanf(some, "%u %u", &alone_from, &alone_to);
    desc.deviceLostCallbackInfo = (WGPUDeviceLostCallbackInfo){.mode = WGPUCallbackMode_AllowSpontaneous, .callback = on_lost};
    desc.uncapturedErrorCallbackInfo = (WGPUUncapturedErrorCallbackInfo){.callback = on_error};
    wgpuAdapterRequestDevice(adapter, &desc, (WGPURequestDeviceCallbackInfo){.mode = WGPUCallbackMode_AllowSpontaneous, .callback = on_device});
    if (!device) return false;
    queue = wgpuDeviceGetQueue(device);
    if (timed) clock_open(device, queue);
    if (surface) present_mode = surface_mode(surface, adapter);
    return true;
}

const uint32_t *gpu_caps(void) { return caps; }
const char *gpu_name(void) { return card; }

WGPUDevice gpu_device(void) { return device; }
WGPUTextureView gpu_front(void) { return front.view; }

static void drop_canvas(Canvas *c) {
    if (c->view) wgpuTextureViewRelease(c->view);
    if (c->texture) wgpuTextureRelease(c->texture);
    *c = (Canvas){0};
}

static void set_canvas(Canvas *c, WGPUTexture texture) {
    drop_canvas(c);
    WGPUTextureViewDescriptor desc = WGPU_TEXTURE_VIEW_DESCRIPTOR_INIT;
    desc.format = CANVAS_FORMAT;
    *c = (Canvas){texture, wgpuTextureCreateView(texture, &desc)};
}

static void make_back(void) {
    set_canvas(&back, wgpuDeviceCreateTexture(device, &(WGPUTextureDescriptor){
        .label = {"canvas", 6}, .usage = WGPUTextureUsage_RenderAttachment | WGPUTextureUsage_CopySrc, .dimension = WGPUTextureDimension_2D,
        .size = {canvas_width, canvas_height, 1}, .format = CANVAS_FORMAT, .mipLevelCount = 1, .sampleCount = 1,
    }));
}

void gpu_resize(uint32_t width, uint32_t height) {
    if (!device) return;
    canvas_width = width;
    canvas_height = height;
    drop_canvas(&front);
    if (surface) surface_configure(surface, device, present_mode, readable, width, height);
    else make_back();
}

void gpu_behind(bool on) {
    if (!device || !surface) return;
    behind = on;
    if (on) make_back();
    else drop_canvas(&back);
}

bool gpu_begin_frame(void) {
    if (!surface) return true;
    drop_canvas(&front);
    WGPUTexture texture = surface_next(surface);
    if (texture) set_canvas(&front, texture);
    return texture;
}

void gpu_end_frame(void) {
    if (!surface || !front.texture || lost) return;
    wgpuSurfacePresent(surface);
    drop_canvas(&front);
}

/// The canvas as RGBA rows, or NULL. Free it with `free`.
static uint8_t *read_canvas(void) {
    const Canvas *seen = surface ? &front : &back;
    if (!device || !seen->texture || (surface && !readable)) return NULL;
    uint32_t row = (canvas_width * 4 + 255) & ~255u;
    Answer read = {.size = (size_t)row * canvas_height};
    read.buffer = wgpuDeviceCreateBuffer(device, &(WGPUBufferDescriptor){.size = read.size, .usage = WGPUBufferUsage_MapRead | WGPUBufferUsage_CopyDst});
    WGPUCommandEncoder copy = wgpuDeviceCreateCommandEncoder(device, NULL); // The one of the game can be open now.
    wgpuCommandEncoderCopyTextureToBuffer(copy, &(WGPUTexelCopyTextureInfo){.texture = seen->texture, .aspect = WGPUTextureAspect_All},
        &(WGPUTexelCopyBufferInfo){.layout = {.bytesPerRow = row, .rowsPerImage = canvas_height}, .buffer = read.buffer}, &(WGPUExtent3D){canvas_width, canvas_height, 1});
    WGPUCommandBuffer commands = wgpuCommandEncoderFinish(copy, NULL);
    wgpuQueueSubmit(queue, 1, &commands);
    numbers.submits++;
    wgpuCommandBufferRelease(commands);
    wgpuCommandEncoderRelease(copy);
    wgpuBufferMapAsync(read.buffer, WGPUMapMode_Read, 0, read.size, (WGPUBufferMapCallbackInfo){.mode = WGPUCallbackMode_AllowProcessEvents, .callback = on_map, .userdata1 = &read});
    wgpuDevicePoll(device, true, NULL);
    uint8_t *out = NULL;
    if (read.mapped > 0) {
        const uint8_t *from = wgpuBufferGetConstMappedRange(read.buffer, 0, read.size);
        out = malloc((size_t)canvas_width * canvas_height * 4);
        for (uint32_t y = 0; y < canvas_height; y++) {
            for (uint32_t x = 0; x < canvas_width; x++) {
                const uint8_t *p = from + (size_t)y * row + x * 4;
                uint8_t *q = out + ((size_t)y * canvas_width + x) * 4;
                q[0] = p[2], q[1] = p[1], q[2] = p[0], q[3] = 255; // The canvas of the page is opaque too.
            }
        }
    }
    wgpuBufferDestroy(read.buffer);
    wgpuBufferRelease(read.buffer);
    return out;
}

void gpu_save_picture(const char *file) {
    uint8_t *rgba = read_canvas();
    SDL_Surface *image = rgba ? SDL_CreateSurfaceFrom(canvas_width, canvas_height, SDL_PIXELFORMAT_RGBA32, rgba, canvas_width * 4) : NULL;
    if (!image || !SDL_SavePNG(image, file)) host_fail("no picture %s: %s", file, SDL_GetError());
    else printf("{\"shot\":\"%s\",\"width\":%u,\"height\":%u}\n", file, canvas_width, canvas_height);
    SDL_DestroySurface(image);
    free(rgba);
}

void gpu_close(void) {
    if (!device) return;
    closing = true;
    gpu_reset();
    drop_canvas(&front);
    drop_canvas(&back);
    if (surface) { wgpuSurfaceUnconfigure(surface); wgpuSurfaceRelease(surface); }
    wgpuQueueRelease(queue);
    wgpuDeviceDestroy(device);
    wgpuDeviceRelease(device);
    wgpuAdapterRelease(adapter);
    wgpuInstanceRelease(instance);
    device = NULL;
}
