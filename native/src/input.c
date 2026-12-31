#include "input.h"
#include "game.h"
#include <math.h>
#include <stdio.h>
#include <string.h>

// ---- Keys, with the names of `KeyboardEvent.code` ----

static const char *code_of(SDL_Scancode key) {
    static char name[8];
    static const char *const names[SDL_SCANCODE_COUNT] = {
        [SDL_SCANCODE_LEFT] = "ArrowLeft", [SDL_SCANCODE_RIGHT] = "ArrowRight", [SDL_SCANCODE_UP] = "ArrowUp", [SDL_SCANCODE_DOWN] = "ArrowDown",
        [SDL_SCANCODE_SPACE] = "Space", [SDL_SCANCODE_RETURN] = "Enter", [SDL_SCANCODE_ESCAPE] = "Escape", [SDL_SCANCODE_TAB] = "Tab", [SDL_SCANCODE_BACKSPACE] = "Backspace",
        [SDL_SCANCODE_LSHIFT] = "ShiftLeft", [SDL_SCANCODE_RSHIFT] = "ShiftRight", [SDL_SCANCODE_LCTRL] = "ControlLeft", [SDL_SCANCODE_RCTRL] = "ControlRight",
        [SDL_SCANCODE_LALT] = "AltLeft", [SDL_SCANCODE_RALT] = "AltRight", [SDL_SCANCODE_LGUI] = "MetaLeft", [SDL_SCANCODE_RGUI] = "MetaRight",
        [SDL_SCANCODE_MINUS] = "Minus", [SDL_SCANCODE_EQUALS] = "Equal", [SDL_SCANCODE_LEFTBRACKET] = "BracketLeft", [SDL_SCANCODE_RIGHTBRACKET] = "BracketRight",
        [SDL_SCANCODE_BACKSLASH] = "Backslash", [SDL_SCANCODE_SEMICOLON] = "Semicolon", [SDL_SCANCODE_APOSTROPHE] = "Quote", [SDL_SCANCODE_GRAVE] = "Backquote",
        [SDL_SCANCODE_COMMA] = "Comma", [SDL_SCANCODE_PERIOD] = "Period", [SDL_SCANCODE_SLASH] = "Slash", [SDL_SCANCODE_CAPSLOCK] = "CapsLock",
        [SDL_SCANCODE_INSERT] = "Insert", [SDL_SCANCODE_DELETE] = "Delete", [SDL_SCANCODE_HOME] = "Home", [SDL_SCANCODE_END] = "End",
        [SDL_SCANCODE_PAGEUP] = "PageUp", [SDL_SCANCODE_PAGEDOWN] = "PageDown",
        [SDL_SCANCODE_KP_DIVIDE] = "NumpadDivide", [SDL_SCANCODE_KP_MULTIPLY] = "NumpadMultiply", [SDL_SCANCODE_KP_MINUS] = "NumpadSubtract",
        [SDL_SCANCODE_KP_PLUS] = "NumpadAdd", [SDL_SCANCODE_KP_ENTER] = "NumpadEnter", [SDL_SCANCODE_KP_PERIOD] = "NumpadDecimal", [SDL_SCANCODE_KP_0] = "Numpad0",
    };
    if (key >= SDL_SCANCODE_A && key <= SDL_SCANCODE_Z) snprintf(name, sizeof name, "Key%c", 'A' + key - SDL_SCANCODE_A);
    else if (key >= SDL_SCANCODE_1 && key <= SDL_SCANCODE_0) snprintf(name, sizeof name, "Digit%d", (key - SDL_SCANCODE_1 + 1) % 10); // 1 to 9, then 0.
    else if (key >= SDL_SCANCODE_F1 && key <= SDL_SCANCODE_F12) snprintf(name, sizeof name, "F%d", key - SDL_SCANCODE_F1 + 1);
    else if (key >= SDL_SCANCODE_KP_1 && key <= SDL_SCANCODE_KP_9) snprintf(name, sizeof name, "Numpad%d", key - SDL_SCANCODE_KP_1 + 1);
    else return key < SDL_SCANCODE_COUNT ? names[key] : NULL;
    return name;
}

static bool keys[SDL_SCANCODE_COUNT];
static uint64_t leave_from; // When Escape or View went down, or 0.

static void leave_key(bool down) { leave_from = down ? SDL_GetTicks() : 0; }

static void key(SDL_Scancode k, bool down) {
    const char *code = code_of(k);
    if (!code || keys[k] == down) return;
    keys[k] = down;
    if (k == SDL_SCANCODE_ESCAPE) leave_key(down);
    game_key(code, down);
}

// ---- A signal with a number, such as `:padX=-0.53` ----

typedef struct { float cents; } Range;

static void signal_of(const char *name, float cents) {
    char text[48];
    snprintf(text, sizeof text, ":%s=%.10g", name, cents == 0 ? 0 : cents / 100.0); // No "-0".
    game_key(text, true);
}

/// A movement: the game adds these up until its tick.
static void motion(const char *name, float value) { if (roundf(value * 100) != 0) signal_of(name, roundf(value * 100)); }

static void range(Range *r, const char *name, float value) {
    float cents = roundf(value * 100);
    if (r->cents == cents) return;
    r->cents = cents;
    signal_of(name, cents);
}

// ---- Mouse and touch ----

typedef struct { bool down; float x, y; } Contact;
enum { MOUSE = 1, PEN = 2, FIRST_FINGER = 3, FINGERS = 10 };
static Contact contacts[FIRST_FINGER + FINGERS];
static SDL_FingerID fingers[FINGERS];
static bool mouse_held;
static bool mouse_buttons[3]; // MouseLeft, MouseMiddle, MouseRight.
static const char *const MOUSE_KEYS[3] = {"MouseLeft", "MouseMiddle", "MouseRight"};
static float points_wide = 1, points_high = 1;

static void contact(int id, float x, float y, bool down) {
    contacts[id] = (Contact){down, x, y};
    game_pointer(id, x, y, points_wide, points_high, down, id == MOUSE);
}

static void mouse_button(int button, bool down) {
    if (button < 1 || button > 3 || mouse_buttons[button - 1] == down) return;
    mouse_buttons[button - 1] = down;
    game_key(MOUSE_KEYS[button - 1], down);
}

static int finger_slot(SDL_FingerID id, bool take) {
    for (int i = 0; i < FINGERS; i++) if (contacts[FIRST_FINGER + i].down && fingers[i] == id) return i;
    for (int i = 0; take && i < FINGERS; i++) if (!contacts[FIRST_FINGER + i].down) { fingers[i] = id; return i; }
    return -1;
}

void input_hold_mouse(SDL_Window *window, bool hold) {
    if (hold == mouse_held) return;
    mouse_held = hold;
    if (hold && contacts[MOUSE].down) contact(MOUSE, contacts[MOUSE].x, contacts[MOUSE].y, false);
    if (!hold) mouse_button(SDL_BUTTON_LEFT, false);
    SDL_SetWindowRelativeMouseMode(window, hold);
}

// ---- Gamepads: the first one that comes is pad 1 and keeps its place ----

enum { PADS = 2, BUTTONS = 20, RANGES = 6 };
static struct {
    SDL_Gamepad *device;
    bool down[BUTTONS];
    Range ranges[RANGES];
} pads[PADS];

static const char *const PAD_KEYS[PADS][BUTTONS] = {
    {"PadA", "PadB", "PadX", "PadY", "PadL", "PadR", "PadLT", "PadRT", "PadBack", "PadStart", "PadLS", "PadRS", "PadUp", "PadDown", "PadLeft", "PadRight", "PadCrossUp", "PadCrossDown", "PadCrossLeft", "PadCrossRight"},
    {"Pad2A", "Pad2B", "Pad2X", "Pad2Y", "Pad2L", "Pad2R", "Pad2LT", "Pad2RT", "Pad2Back", "Pad2Start", "Pad2LS", "Pad2RS", "Pad2Up", "Pad2Down", "Pad2Left", "Pad2Right", "Pad2CrossUp", "Pad2CrossDown", "Pad2CrossLeft", "Pad2CrossRight"},
};
static const char *const PAD_RANGES[PADS][RANGES] = {
    {"padX", "padY", "padRX", "padRY", "padLT", "padRT"}, {"pad2X", "pad2Y", "pad2RX", "pad2RY", "pad2LT", "pad2RT"},
};
// The cross comes two times: mixed with the left stick, and alone.
static const SDL_GamepadButton BUTTON_OF[BUTTONS] = {
    SDL_GAMEPAD_BUTTON_SOUTH, SDL_GAMEPAD_BUTTON_EAST, SDL_GAMEPAD_BUTTON_WEST, SDL_GAMEPAD_BUTTON_NORTH,
    SDL_GAMEPAD_BUTTON_LEFT_SHOULDER, SDL_GAMEPAD_BUTTON_RIGHT_SHOULDER, SDL_GAMEPAD_BUTTON_INVALID, SDL_GAMEPAD_BUTTON_INVALID,
    SDL_GAMEPAD_BUTTON_BACK, SDL_GAMEPAD_BUTTON_START, SDL_GAMEPAD_BUTTON_LEFT_STICK, SDL_GAMEPAD_BUTTON_RIGHT_STICK,
    SDL_GAMEPAD_BUTTON_DPAD_UP, SDL_GAMEPAD_BUTTON_DPAD_DOWN, SDL_GAMEPAD_BUTTON_DPAD_LEFT, SDL_GAMEPAD_BUTTON_DPAD_RIGHT,
    SDL_GAMEPAD_BUTTON_DPAD_UP, SDL_GAMEPAD_BUTTON_DPAD_DOWN, SDL_GAMEPAD_BUTTON_DPAD_LEFT, SDL_GAMEPAD_BUTTON_DPAD_RIGHT,
};

static float axis(SDL_Gamepad *pad, SDL_GamepadAxis a) { return SDL_max(-1.0f, SDL_GetGamepadAxis(pad, a) / 32767.0f); }

/// A stick at rest is not at 0, and few sticks reach 1 in each direction.
static void stick(int p, int first, float x, float y) {
    float length = hypotf(x, y), scale = length < 0.15f ? 0 : SDL_min((length - 0.15f) / 0.8f, 1) / length;
    range(&pads[p].ranges[first], PAD_RANGES[p][first], x * scale);
    range(&pads[p].ranges[first + 1], PAD_RANGES[p][first + 1], y * scale);
}

static void pad_button(int p, int button, bool down) {
    if (pads[p].down[button] == down) return;
    pads[p].down[button] = down;
    if (p == 0 && button == 8) leave_key(down);
    game_key(PAD_KEYS[p][button], down);
}

static void release_pad(int p) {
    for (int b = 0; b < BUTTONS; b++) pad_button(p, b, false);
    for (int r = 0; r < RANGES; r++) range(&pads[p].ranges[r], PAD_RANGES[p][r], 0);
}

void input_poll(void) {
    for (int p = 0; p < PADS; p++) {
        SDL_Gamepad *pad = pads[p].device;
        if (!pad) continue;
        float x = axis(pad, SDL_GAMEPAD_AXIS_LEFTX), y = axis(pad, SDL_GAMEPAD_AXIS_LEFTY);
        float left = axis(pad, SDL_GAMEPAD_AXIS_LEFT_TRIGGER), right = axis(pad, SDL_GAMEPAD_AXIS_RIGHT_TRIGGER);
        stick(p, 0, x, y);
        stick(p, 2, axis(pad, SDL_GAMEPAD_AXIS_RIGHTX), axis(pad, SDL_GAMEPAD_AXIS_RIGHTY));
        range(&pads[p].ranges[4], PAD_RANGES[p][4], left);
        range(&pads[p].ranges[5], PAD_RANGES[p][5], right);
        const bool more[BUTTONS] = {[6] = left > 0.4f, [7] = right > 0.4f, [12] = y < -0.4f, [13] = y > 0.4f, [14] = x < -0.4f, [15] = x > 0.4f};
        for (int b = 0; b < BUTTONS; b++) pad_button(p, b, more[b] || (BUTTON_OF[b] != SDL_GAMEPAD_BUTTON_INVALID && SDL_GetGamepadButton(pad, BUTTON_OF[b])));
    }
}

void input_rumble(float strong, float weak, float seconds) {
    if (pads[0].device) SDL_RumbleGamepad(pads[0].device, SDL_clamp(strong, 0, 1) * 65535, SDL_clamp(weak, 0, 1) * 65535, SDL_max(seconds, 0) * 1000);
}

// ---- All events ----

void input_event(SDL_Window *window, const SDL_Event *e) {
    int wide, high;
    SDL_GetWindowSize(window, &wide, &high);
    float w = SDL_max(wide, 1), h = SDL_max(high, 1), points = SDL_GetWindowPixelDensity(window) / SDL_max(SDL_GetWindowDisplayScale(window), 0.01f);
    points_wide = w * points;
    points_high = h * points;
    switch (e->type) {
    case SDL_EVENT_KEY_DOWN:
        if (!e->key.repeat && !(e->key.mod & SDL_KMOD_GUI)) key(e->key.scancode, true);
        break;
    case SDL_EVENT_KEY_UP: key(e->key.scancode, false); break;
    case SDL_EVENT_MOUSE_MOTION:
        // A pen is a finger for the game, as in the browser, also while the game holds the mouse.
        if (e->motion.which == SDL_PEN_MOUSEID) contact(PEN, e->motion.x / w, e->motion.y / h, contacts[PEN].down);
        else if (!mouse_held) contact(MOUSE, e->motion.x / w, e->motion.y / h, contacts[MOUSE].down);
        else {
            motion("mouseX", e->motion.xrel * points);
            motion("mouseY", e->motion.yrel * points);
        }
        break;
    case SDL_EVENT_MOUSE_BUTTON_DOWN:
    case SDL_EVENT_MOUSE_BUTTON_UP:
        if (e->button.which == SDL_PEN_MOUSEID) { if (e->button.button == SDL_BUTTON_LEFT) contact(PEN, e->button.x / w, e->button.y / h, e->button.down); }
        else if (e->button.button == SDL_BUTTON_LEFT && !mouse_held) contact(MOUSE, e->button.x / w, e->button.y / h, e->button.down);
        else mouse_button(e->button.button, e->button.down);
        break;
    case SDL_EVENT_MOUSE_WHEEL: motion("wheel", -e->wheel.y); break; // SDL: up is positive. The game: 1 is one step down.
    case SDL_EVENT_FINGER_DOWN:
    case SDL_EVENT_FINGER_MOTION:
    case SDL_EVENT_FINGER_UP:
    case SDL_EVENT_FINGER_CANCELED: {
        if (SDL_GetTouchDeviceType(e->tfinger.touchID) != SDL_TOUCH_DEVICE_DIRECT) break; // The trackpad of a Mac is not a screen.
        int slot = finger_slot(e->tfinger.fingerID, e->type == SDL_EVENT_FINGER_DOWN);
        if (slot >= 0 && e->type == SDL_EVENT_FINGER_CANCELED) game_pulse(":lost"); // The player did not lift the finger, so it is not a tap.
        if (slot >= 0) contact(FIRST_FINGER + slot, e->tfinger.x, e->tfinger.y, e->type == SDL_EVENT_FINGER_DOWN || e->type == SDL_EVENT_FINGER_MOTION);
        break;
    }
    case SDL_EVENT_GAMEPAD_ADDED:
        for (int p = 0; p < PADS; p++) if (pads[p].device && SDL_GetGamepadID(pads[p].device) == e->gdevice.which) return;
        for (int p = 0; p < PADS; p++) if (!pads[p].device) { pads[p].device = SDL_OpenGamepad(e->gdevice.which); break; }
        break;
    case SDL_EVENT_GAMEPAD_REMOVED:
        for (int p = 0; p < PADS; p++) {
            if (!pads[p].device || SDL_GetGamepadID(pads[p].device) != e->gdevice.which) continue;
            release_pad(p);
            SDL_CloseGamepad(pads[p].device);
            pads[p].device = NULL;
        }
        break;
    default: break;
    }
}

void input_release(void) {
    game_pulse(":lost");
    for (int k = 0; k < SDL_SCANCODE_COUNT; k++) if (keys[k]) key(k, false);
    for (int i = 1; i < FIRST_FINGER + FINGERS; i++) if (contacts[i].down) contact(i, contacts[i].x, contacts[i].y, false);
    for (int b = 1; b <= 3; b++) mouse_button(b, false);
    for (int p = 0; p < PADS; p++) release_pad(p);
    leave_from = 0;
}

bool input_leaves(void) {
    if (!leave_from || SDL_GetTicks() - leave_from < 700) return false;
    leave_from = 0;
    return true;
}
