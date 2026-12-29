#include "debug.h"
#include "clock.h"
#include "game.h"
#include "gpu.h"
#include "host.h"
#include "save.h"
#include <SDL3/SDL.h>
#include <string.h>
#include <time.h>

enum { SAVE = 1, RESTART = 2, COPY = 4, PICTURE = 8, EVERY_MS = 250 };
static bool on, keeps;
static char *values;  // The settings of a start that keeps nothing.
static char *once;    // The text of "Reload now", for the next start only.
static char *started; // What the game got.
static char picture[2048];

/// The settings without what counts for one start only: a part that starts with `@`. Free it with `SDL_free`.
static char *plain(const char *text) {
    char *out = SDL_strdup(text), *to = out;
    for (const char *part = text; *part;) {
        size_t size = strcspn(part, ";");
        if (size && *part != '@') {
            if (to > out) *to++ = ';';
            SDL_memcpy(to, part, size);
            to += size;
        }
        part += size + (part[size] == ';');
    }
    *to = 0;
    return out;
}

static void set(char **text, char *news) { SDL_free(*text); *text = news; }

static void write(const char *name, const char *text) {
    if (!SDL_SaveFile(save_path(name, "debug"), text, SDL_strlen(text))) host_fail("%s: %s", save_path(name, "debug"), SDL_GetError());
}

void debug_setup(const char *asked, bool equal) {
    const bool wants = asked && SDL_strcmp(asked, "0") != 0;
    if (equal || (asked && SDL_strchr(asked, '='))) {
        on = wants;
        set(&values, plain(wants && *asked ? asked : "on=1"));
        return;
    }
    keeps = true;
    if (asked) write("all", wants ? "1" : "0"); // For all games.
    char *kept = SDL_LoadFile(save_path("all", "debug"), NULL);
    on = kept && *kept == '1';
    SDL_free(kept);
}

bool debug_on(void) { return on; }

const char *debug_text(const char *game) {
    if (!on) return "";
    char *kept = keeps && !once ? SDL_LoadFile(save_path(game, "debug"), NULL) : NULL;
    set(&started, once ? once : kept ? plain(kept) : SDL_strdup(values ? values : ""));
    once = NULL;
    SDL_free(kept);
    if (!*started) set(&started, SDL_strdup("on=1"));
    return started;
}

static const char *facts(int width, int height) {
    static char out[8192];
    int used = SDL_snprintf(out, sizeof out, "device=%s %d x %d;gpu=%s", SDL_GetPlatform(), width, height, gpu_name());
#ifndef __APPLE__ // There the passes run at the same time, and a picture has the wait for the screen in it.
    clock_write(out + used, sizeof out - used, ";gpu:%s=%.2f");
#else
    (void)used;
#endif
    return out;
}

bool debug_step(const char *game, int width, int height) {
    static uint64_t last;
    if (!on) return false;
    uint64_t now = SDL_GetTicks();
    bool news = now - last > EVERY_MS;
    if (news) last = now;
    Text answer;
    uint32_t bits = game_debug(news ? facts(width, height) : "", &answer);
    if (bits & (SAVE | RESTART)) {
        char *text = plain(answer.data);
        if (keeps) { write(game, text); SDL_free(text); }
        else set(&values, text);
    }
    if (bits & COPY && !SDL_SetClipboardText(answer.data)) host_fail("no clipboard: %s", SDL_GetError());
    if (bits & PICTURE) {
        char end[64];
        SDL_snprintf(end, sizeof end, "%lld.png", (long long)time(NULL));
        SDL_strlcpy(picture, save_path(game, end), sizeof picture);
    }
    if (bits & RESTART) set(&once, SDL_strdup(answer.data));
    return bits & RESTART;
}

const char *debug_shot(void) {
    static char file[sizeof picture];
    if (!picture[0]) return NULL;
    SDL_strlcpy(file, picture, sizeof file);
    picture[0] = 0;
    return file;
}
