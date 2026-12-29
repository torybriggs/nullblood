// The debug menu (`engine/debug`) in the desktop host. `host/debug.js` is the same for a browser.
#pragma once
#include <stdbool.h>

/// `asked` is the value of `--debug`: "" turns the menu on and "0" turns it off, and this computer keeps that. `bloom=2;shadows=0.5` starts with these
/// values and keeps nothing. NULL: what the computer kept. `equal`: a test, which never reads or writes what a person set.
void debug_setup(const char *asked, bool equal);
/// Debug is on, so the menu can ask for the times of the GPU and for a picture.
bool debug_on(void);
/// The text for a start of the game, or "". The place of the player is in it one time after "Reload now".
const char *debug_text(const char *game);
/// Call it after each frame. True: start the game again.
bool debug_step(const char *game, int width, int height);
/// The file for a picture of the next frame, or NULL.
const char *debug_shot(void);
