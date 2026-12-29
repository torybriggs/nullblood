// Keys, mouse, touch and gamepads of SDL3 as the inputs of a game. `host/input.js` is the same for a browser.
#pragma once
#include <SDL3/SDL.h>

/// Sends one event to the game. `window` gives the size in points.
void input_event(SDL_Window *window, const SDL_Event *event);
/// Reads the gamepads. Call it one time before each frame.
void input_poll(void);
/// Hides and holds the mouse, or gives it back. `nullblood.Asks` says it.
void input_hold_mouse(SDL_Window *window, bool hold);
/// Releases all that is down, after the signal `:lost`: the window lost the focus, or another game starts.
void input_release(void);
/// True after the player held Escape, or View on a gamepad, long enough to leave the game.
bool input_leaves(void);
void input_rumble(float strong, float weak, float seconds);
