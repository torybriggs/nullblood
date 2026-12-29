#pragma once
/// Runs the commands on stdin, one for each line, and answers with lines of JSON on stdout. `native/README.md` has the list.
/// Without `gpu` there is no picture, and the game gets the smallest device. The answer is the exit code.
#include <stdbool.h>
int agent_run(const char *games, const char *game, bool gpu);
