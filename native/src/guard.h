// The end of a program whose GPU stopped: a line of text and an exit code, with no crash record of the system and no program that stays.
#pragma once
#include <stdbool.h>

/// `seconds` > 0 is a test: no message window, and the program ends 5 s after this time in each case. The start can need 60 s more, for the shaders. It also ends after 8 s with no beat. The first 30 beats have no limit.
void guard_start(double seconds);
/// The game is ready: its time starts now.
void guard_ready(double seconds);
/// The main loop lives.
void guard_beat(void);
/// Ends the program now, with no cleanup: each call to a lost GPU can stop too.
_Noreturn void guard_end(const char *why);
/// `NULLBLOOD_LOSE=lost|abort|crash|hang` does this 2 s after the start, for a test of this file. True: lose the device.
bool guard_loses(void);
