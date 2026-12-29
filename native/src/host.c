#include "host.h"
#include <stdarg.h>
#include <SDL3/SDL.h>
#include <stdio.h>

static int errors;
static bool stopped;
static SDL_SpinLock lock; // A thread that compiles a pipeline can report too.
static char first[1024];

static void report(const char *format, va_list args) {
    char text[1024];
    vsnprintf(text, sizeof text, format, args);
    SDL_LockSpinlock(&lock);
    if (!errors++) snprintf(first, sizeof first, "%s", text);
    if (errors <= 20) fprintf(stderr, "error: %s\n", text);
    SDL_UnlockSpinlock(&lock);
}
void host_fail(const char *format, ...) {
    va_list args;
    va_start(args, format);
    report(format, args);
    va_end(args);
}
void host_stop(const char *format, ...) {
    va_list args;
    va_start(args, format);
    report(format, args);
    va_end(args);
    stopped = true;
}
int host_errors(void) { return errors; }
const char *host_error(void) { return first; }
bool host_stopped(void) { return stopped; }
