// The wait before the first picture of a game: its still over the full window, and a thin bar. Then the live picture comes through.
// The page of a game does the same: `#still` and `#wait` in `host/index.html`.
#pragma once
#include "game.h"

/// Takes the still in this folder that fits a window with this width / height. Without one the wait draws nothing, and the window keeps its last picture.
void wait_open(const char *folder, float aspect);
/// It has a still to draw.
bool wait_has_still(void);
/// Draws over the picture of the window, between `gpu_begin_frame` and `gpu_end_frame`.
void wait_draw(const Screen *screen);
/// The game is ready: from now `wait_draw` fades, and it ends by itself.
void wait_ready(void);
void wait_close(void);
