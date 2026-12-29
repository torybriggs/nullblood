// The desktop host of Nullblood: one program for all games. A game is a library in the folder `games` beside it.
#include "agent.h"
#include "debug.h"
#include "guard.h"
#include "host.h"
#include "window.h"
#include <SDL3/SDL.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static const char USAGE[] =
    "nullblood             the shelf, where a person selects a game\n"
    "nullblood GAME        one game\n"
    "  --debug[=TEXT]      the debug menu, on F1. This computer keeps it. --debug=0 turns it off\n"
    "  --size WxH --full --scale N --quality 0..3 --seed N --fresh --seconds N --play FILE --robot 'press Right; wait 500; pad a'\n"
    "nullblood GAME --agent  no window: commands on stdin, JSON on stdout (native/README.md)\n"
    "  --no-gpu --seconds N\n"
    "  --games FOLDER      where the game libraries are\n";

int main(int count, char **args) {
    WindowOptions o = {.quality = -1, .seed = 1};
    char games[2048];
    const char *base = SDL_GetBasePath();
    const char *debug = NULL;
    bool agent = false, gpu = true, seeded = false;
    SDL_snprintf(games, sizeof games, "%sgames", base ? base : "");
    for (int i = 1; i < count; i++) {
        const char *next = i + 1 < count ? args[i + 1] : "";
#define IS(name) !strcmp(args[i], name)
        if (IS("--agent")) agent = true;
        else if (IS("--no-gpu")) gpu = false;
        else if (IS("--full")) o.full = true;
        else if (IS("--fresh")) o.fresh = true;
        else if (!strncmp(args[i], "--debug", 7) && (!args[i][7] || args[i][7] == '=')) debug = args[i][7] ? args[i] + 8 : "";
        else if (IS("--games")) SDL_strlcpy(games, args[++i] ? next : "", sizeof games);
        else if (IS("--size") && SDL_sscanf(next, "%dx%d", &o.width, &o.height) == 2) i++;
        else if (IS("--scale") && *next) { o.scale = atof(next); i++; }
        else if (IS("--quality") && *next) { o.quality = atoi(next); i++; }
        else if (IS("--seed") && *next) { o.seed = strtoul(next, NULL, 10); seeded = true; i++; }
        else if (IS("--robot") && *next) { o.robot = next; i++; }
        else if (IS("--play") && *next) { o.play = next; i++; }
        else if (IS("--seconds") && *next) { o.seconds = atof(next); i++; }
        else if (args[i][0] == '-') { fputs(USAGE, stderr); return 2; }
        else o.game = args[i];
    }
    if (agent && !o.game) { fputs(USAGE, stderr); return 2; }
    debug_setup(debug, agent || seeded || o.fresh || o.play);
    guard_start(o.seconds);
    return agent ? agent_run(games, o.game, gpu) : window_run(games, &o);
}
