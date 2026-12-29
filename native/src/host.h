// What each part of the host can say.
#pragma once
#include <stdbool.h>

/// Reports an error on stderr. The first one is also in `host_error`. The game goes on.
void host_fail(const char *format, ...) __attribute__((format(printf, 1, 2)));
/// Reports an error that ends the run.
void host_stop(const char *format, ...) __attribute__((format(printf, 1, 2)));
int host_errors(void);
const char *host_error(void);
bool host_stopped(void);
