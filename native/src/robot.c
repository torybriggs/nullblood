#include "robot.h"
#include "host.h"
#include "game.h"
#include <stdio.h>
#include <string.h>

static const char *rest; // What is not done yet.
static uint64_t until;   // The step in progress ends then.
static char doing[16], what[256];
static bool wants_shot, wants_note;
static float x, y;
static SDL_JoystickID pad_id;
static SDL_Joystick *pad;

void robot_start(const char *script) {
    rest = script;
    if (!strstr(script, "pad ") && !strstr(script, "stick ")) return;
    SDL_SetHint(SDL_HINT_JOYSTICK_ALLOW_BACKGROUND_EVENTS, "1");
    SDL_VirtualJoystickDesc d;
    SDL_INIT_INTERFACE(&d);
    d.type = SDL_JOYSTICK_TYPE_GAMEPAD;
    d.naxes = SDL_GAMEPAD_AXIS_COUNT;
    d.nbuttons = SDL_GAMEPAD_BUTTON_COUNT;
    d.name = "Robot";
    pad_id = SDL_AttachVirtualJoystick(&d);
    if (!pad_id || !(pad = SDL_OpenJoystick(pad_id))) host_fail("no virtual gamepad: %s", SDL_GetError());
}

static void act(SDL_Window *window, bool down) {
    int w, h;
    SDL_WindowID id = SDL_GetWindowID(window);
    SDL_GetWindowSize(window, &w, &h);
    SDL_Event e = {0};
    if (!strcmp(doing, "press")) {
        e.key = (SDL_KeyboardEvent){.type = down ? SDL_EVENT_KEY_DOWN : SDL_EVENT_KEY_UP, .windowID = id, .scancode = SDL_GetScancodeFromName(what), .down = down};
        if (e.key.scancode == SDL_SCANCODE_UNKNOWN) host_fail("robot: no key %s. The names: https://wiki.libsdl.org/SDL3/SDL_Scancode, such as W, Space, Left_Shift", what);
    } else if (!strcmp(doing, "click")) {
        e.button = (SDL_MouseButtonEvent){.type = down ? SDL_EVENT_MOUSE_BUTTON_DOWN : SDL_EVENT_MOUSE_BUTTON_UP, .windowID = id, .button = SDL_BUTTON_LEFT, .down = down, .x = x * w, .y = y * h};
    } else if (!strcmp(doing, "move")) {
        if (!down) return;
        e.motion = (SDL_MouseMotionEvent){.type = SDL_EVENT_MOUSE_MOTION, .windowID = id, .x = x * w, .y = y * h, .xrel = x * w, .yrel = y * h};
    } else if (!strcmp(doing, "wheel")) {
        if (!down) return;
        e.wheel = (SDL_MouseWheelEvent){.type = SDL_EVENT_MOUSE_WHEEL, .windowID = id, .y = -x};
    } else if (!strcmp(doing, "pad")) {
        SDL_GamepadButton b = SDL_GetGamepadButtonFromString(what);
        if (b == SDL_GAMEPAD_BUTTON_INVALID) host_fail("robot: no button %s", what);
        else SDL_SetJoystickVirtualButton(pad, b, down);
        return;
    } else if (!strcmp(doing, "stick")) {
        SDL_SetJoystickVirtualAxis(pad, SDL_GAMEPAD_AXIS_LEFTX, down ? x * 32767 : 0);
        SDL_SetJoystickVirtualAxis(pad, SDL_GAMEPAD_AXIS_LEFTY, down ? y * 32767 : 0);
        return;
    } else if (!strcmp(doing, "blur")) {
        if (!down) return;
        e.window = (SDL_WindowEvent){.type = SDL_EVENT_WINDOW_FOCUS_LOST, .windowID = id};
    } else if (!strcmp(doing, "close")) {
        if (!down) return;
        e.window = (SDL_WindowEvent){.type = SDL_EVENT_WINDOW_CLOSE_REQUESTED, .windowID = id};
    } else if (!strcmp(doing, "full")) {
        if (down) SDL_SetWindowFullscreen(window, !(SDL_GetWindowFlags(window) & SDL_WINDOW_FULLSCREEN));
        return;
    } else if (!strcmp(doing, "size")) {
        if (down) SDL_SetWindowSize(window, x, y);
        return;
    } else if (!strcmp(doing, "tune")) {
        if (down && !game_tune(what, x)) host_fail("robot: no knob %s", what);
        return;
    } else {
        wants_note = down && !strcmp(doing, "note");
        wants_shot = down && !strcmp(doing, "shot");
        return;
    }
    SDL_PushEvent(&e);
}

const char *robot_shot(void) {
    bool now = wants_shot;
    wants_shot = false;
    return now ? what : NULL;
}

const char *robot_note(void) {
    bool now = wants_note;
    wants_note = false;
    return now ? what : NULL;
}

/// The next step is not for a game that still starts.
static bool needs_game(void) {
    const char *next = rest + strspn(rest, " ;\t\r\n");
    return !strncmp(next, "ready", 5) || !strncmp(next, "tune", 4) || !strncmp(next, "note", 4);
}

void robot_poll(SDL_Window *window, bool starts) {
    uint64_t now = SDL_GetTicks();
    if (!rest || now < until || wants_shot || (starts && needs_game())) return; // A shot waits for the next picture.
    if (doing[0]) act(window, false);
    doing[0] = 0;
    while (*rest == ' ' || *rest == ';') rest++;
    if (!*rest) { rest = NULL; return; }
    char step[320] = "";
    int used = 0;
    float ms = 80;
    sscanf(rest, "%319[^;]%n", step, &used);
    rest += used;
    // `hold` starts a thing and `free` ends it, so others can come in the time between.
    bool hold = !strncmp(step, "hold ", 5), release = !strncmp(step, "free ", 5);
    if (hold || release) memset(step, ' ', 5);
    sscanf(step, "%15s", doing);
    if (!strcmp(doing, "press") || !strcmp(doing, "pad") || !strcmp(doing, "shot") || !strcmp(doing, "note")) { if (sscanf(step, "%*s %255s %f", what, &ms) < 1) host_fail("robot: bad step %s", step); }
    else if (!strcmp(doing, "tune")) { if (sscanf(step, "%*s %255s %f", what, &x) < 2) host_fail("robot: bad step %s", step); ms = 0; }
    else if (!strcmp(doing, "wait")) sscanf(step, "%*s %f", &ms);
    else sscanf(step, "%*s %f %f %f", &x, &y, &ms);
    if (!strcmp(doing, "press")) for (char *c = what; *c; c++) if (*c == '_') *c = ' ';
    act(window, !release);
    if (hold || release) doing[0] = 0;
    else until = now + ms;
}

static char *play, *line; // The stored play, and what is not done yet.
static uint32_t steps;    // Ticks before the next line.
static double owed;       // Time that the game did not have yet, in ticks.

bool robot_play(const char *file) { return (line = play = SDL_LoadFile(file, NULL)) != NULL; }

/// Does the lines before the next tick. False at the end.
static bool next_tick(void) {
    while (!steps && *line) {
        char code[64];
        int down;
        if (SDL_sscanf(line, "key %63s %d", code, &down) == 2) game_key(code, down);
        else SDL_sscanf(line, "step %u", &steps);
        line += strcspn(line, "\n");
        line += *line == '\n';
    }
    return steps && steps--;
}

bool robot_frame(double seconds, bool *over) {
    if (!play) return false;
    // As in `game_frame`: after a long stop the game does not run after the clock.
    for (owed += SDL_min(seconds, 0.1) * 60; owed >= 1 && !*over; owed--) { if (next_tick()) game_step(1); else *over = true; }
    if (*over) printf("%s\n", game_state().data);
    game_draw((float)owed);
    return true;
}
