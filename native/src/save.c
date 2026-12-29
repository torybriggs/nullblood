#include "save.h"
#include "host.h"
#include "surface.h"
#include <SDL3/SDL.h>

const char *save_path(const char *game, const char *end) {
    static char full[2048];
    static char *folder;
    if (!folder) folder = SDL_GetPrefPath(NULL, "Nullblood");
    SDL_snprintf(full, sizeof full, "%s%s.%s", folder ? folder : "", game, end);
    return full;
}

/// The saves that wait for the disk, one for each game.
typedef struct Waiting { struct Waiting *next; char *text, game[64]; } Waiting;
static Waiting *waiting;

static Waiting *waiting_of(const char *game) {
    Waiting *w = waiting;
    while (w && SDL_strcmp(w->game, game)) w = w->next;
    return w;
}

char *save_read(const char *game) {
    Waiting *w = waiting_of(game);
    return w ? SDL_strdup(w->text) : SDL_LoadFile(save_path(game, "save"), NULL);
}

void save_put(const char *game, const char *text) {
    Waiting *w = waiting_of(game);
    if (!w) {
        w = SDL_calloc(1, sizeof *w);
        SDL_strlcpy(w->game, game, sizeof w->game);
        w->next = waiting;
        waiting = w;
    }
    SDL_free(w->text);
    w->text = SDL_strdup(text);
}

static bool move(const char *game, const char *from, const char *to) {
    char source[2048];
    SDL_strlcpy(source, save_path(game, from), sizeof source);
    return SDL_RenamePath(source, save_path(game, to));
}

/// Writes a second file and gives it the name of the first, so a crash leaves a full file.
static bool write(const char *game, const char *text) { return SDL_SaveFile(save_path(game, "new"), text, SDL_strlen(text)) && move(game, "new", "save"); }

void save_flush(void) {
    for (Waiting **at = &waiting, *w; (w = *at);) {
        if (!write(w->game, w->text)) { at = &w->next; continue; }
        *at = w->next;
        SDL_free(w->text);
        SDL_free(w);
    }
}

void save_reject(const char *game) {
    save_flush();
    if (waiting_of(game) || !move(game, "save", "refused")) host_fail("the old save stays: %s", SDL_GetError());
}

/// The text after `name=` of the line with that name. As in the engine, a line without its end does not count.
static const char *line_of(const char *text, const char *name) {
    size_t length = SDL_strlen(name);
    for (const char *line = text, *end; line && (end = SDL_strchr(line, '\n')); line = end + 1)
        if (!SDL_strncmp(line, name, length) && line[length] == '=') return line + length + 1;
    return NULL;
}

double save_number(const char *text, const char *name, double other) {
    const char *value = line_of(text, name);
    return value ? SDL_atof(value) : other;
}

/// The first language of the player as the engine writes it: `en-US`, 8 letters at most.
static void language(char *code, size_t size) {
    int count = 0;
    SDL_Locale **all = SDL_GetPreferredLocales(&count);
    code[0] = 0;
    if (all && count > 0) SDL_snprintf(code, size, "%s%s%s", all[0]->language, all[0]->country ? "-" : "", all[0]->country ? all[0]->country : "");
    SDL_free(all);
    while (SDL_strlen(code) > 8) { char *dash = SDL_strrchr(code, '-'); if (!dash) break; *dash = 0; }
}

char *save_with_system(const char *saved) {
    char *text = NULL, code[64];
    language(code, sizeof code);
    bool asks_calm = surface_calm() && !line_of(saved, "settings.calm"), asks_language = code[0] && !line_of(saved, "settings.language");
    SDL_asprintf(&text, "%s%s%s%s%s", asks_calm ? "settings.calm=1\n" : "", asks_language ? "settings.language=" : "", asks_language ? code : "",
        asks_language ? "\n" : "", saved ? saved : "");
    return text;
}
