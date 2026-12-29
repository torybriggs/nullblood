// What a game keeps between visits: one small text file for each game. `host/save.js` is the same for a browser.
#pragma once
#include <stdbool.h>
#include <stddef.h>

/// The file `<game>.<end>` in the folder of this player. Good until the next call.
const char *save_path(const char *game, const char *end);
/// The last text of the game, also one that still waits for the disk, or NULL. Free it with `SDL_free`.
char *save_read(const char *game);
/// A new save of the game. `save_flush` writes it.
void save_put(const char *game, const char *text);
/// Writes the saves that wait. One that the disk refuses waits for the next call, whatever game runs then.
void save_flush(void);
/// Moves a save away that the game cannot read.
void save_reject(const char *game);
/// The number of a line `name=number`, or `other`.
double save_number(const char *text, const char *name, double other);
/// The text for the start of a game: what the system asks for, then the save. Free it with `SDL_free`.
char *save_with_system(const char *saved);
