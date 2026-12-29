// A game or the shelf in a window: the frame loop with input, sound and saves.
#pragma once
#include <stdbool.h>
#include <stdint.h>

typedef struct {
    const char *game;     // NULL: the shelf, where a person selects a game.
    int quality;          // 0 to 3. -1: the wish of the player, or 2.
    uint32_t seed;
    int width, height;    // In points. 0: a large part of the screen.
    bool full;            // Full screen.
    bool fresh;           // No saves: each run starts new and leaves nothing.
    float scale;          // Pixels for each point. 0: what the system says.
    const char *play;     // A stored play: robot.h.
    const char *robot;    // A script in place of a person: robot.h.
    float seconds;        // Ends after this time and prints the frame times. 0: the player ends it.
} WindowOptions;

/// The answer is the exit code.
int window_run(const char *games, const WindowOptions *options);
