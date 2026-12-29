// Plays a window without a person: events of SDL3 and a virtual gamepad, from a script. All code after SDL3 runs as for a person.
#pragma once
#include <SDL3/SDL.h>

/// Steps with `;` between them. Each one starts after the one before it:
/// `wait MS`, `press KEY [MS]` (a key name of SDL, such as `Right`), `click X Y` and `move X Y` (parts of the window),
/// `shot FILE` (a PNG file of what the window shows), `wheel N`, `pad BUTTON [MS]` (a name of SDL, such as `a` or `dpright`), `stick X Y MS`, `full`, `blur`, `close`, `size W H`,
/// `tune KNOB VALUE`, and `note NAME`: one line with the times of the pictures since the last note. A name of SDL with a space has `_`: `Left_Shift`.
/// The script goes on while a game starts, as a person does. `ready` waits for the first picture of the game.
/// `hold` before `press`, `pad` or `stick` starts it, and `free` ends it: `hold stick 1 0; pad a; free stick`.
void robot_start(const char *script);
/// A stored play in the lines of `--agent`: `key CODE 1`, `key CODE 0` and `step TICKS`. It runs at normal speed and ends the program.
bool robot_play(const char *file);
/// Moves and draws the game in place of `game_frame`. False without a play. `over` is true after the last line.
bool robot_frame(double seconds, bool *over);
/// `starts`: a game starts now.
void robot_poll(SDL_Window *window, bool starts);
/// The name of a note that the script asks for now, or NULL.
const char *robot_note(void);
/// The file for the picture of this frame, or NULL.
const char *robot_shot(void);
