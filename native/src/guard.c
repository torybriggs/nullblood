#include "guard.h"
#include "gpu.h"
#include "host.h"
#include <SDL3/SDL.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

enum { CODE = 3, HANG_MS = 8000, LATE_MS = 5000, START_MS = 60000 };
static SDL_AtomicU32 beat;
static SDL_AtomicInt ending;
enum { WARM = 30 }; // The first beats can be slow: the pipelines compile.
static SDL_AtomicU32 end_at; // Milliseconds, or 0: a player, with no limit.

void guard_end(const char *why) {
    if (SDL_SetAtomicInt(&ending, 1)) for (;;) pause(); // Another thread ends the program now.
    fprintf(stderr, "stopped: %s\n", host_error()[0] ? host_error() : why);
    gpu_tell();
    fflush(NULL);
    if (!SDL_GetAtomicU32(&end_at)) SDL_ShowSimpleMessageBox(SDL_MESSAGEBOX_ERROR, "Nullblood stopped", host_error()[0] ? host_error() : why, NULL);
    _exit(CODE);
}

/// `wgpu-native` calls `abort` when it sends work to a lost device. The driver can crash in a thread of its own.
static void on_signal(int number) { guard_end(number == SIGABRT ? "The GPU device is lost." : "The GPU driver crashed."); }

static int watch(void *_) {
    (void)_;
    for (uint32_t seen = 0, since = 0;; SDL_Delay(100)) {
        uint32_t now = SDL_GetAtomicU32(&beat);
        since = now == seen ? since + 100 : 0;
        seen = now;
        if (now > WARM && since > HANG_MS) guard_end("The GPU does not answer.");
        if (SDL_GetTicks() > SDL_GetAtomicU32(&end_at)) { fputs("stopped: The program did not end in its time.\n", stderr); _exit(CODE); } // Also if another thread hangs in `guard_end`.
    }
}

void guard_ready(double seconds) { if (seconds > 0) SDL_SetAtomicU32(&end_at, (uint32_t)(SDL_GetTicks() + (uint64_t)(seconds * 1000) + LATE_MS)); }

void guard_start(double seconds) {
    if (seconds > 0) {
        guard_ready(seconds + START_MS / 1000);
        for (const int *s = (const int[]){SIGSEGV, SIGBUS, SIGILL, SIGFPE, 0}; *s; s++) signal(*s, on_signal);
        SDL_DetachThread(SDL_CreateThread(watch, "guard", NULL));
    }
    signal(SIGABRT, on_signal);
}

void guard_beat(void) { SDL_AddAtomicU32(&beat, 1); }

bool guard_loses(void) {
    static const char *how;
    if (!how) { how = SDL_getenv("NULLBLOOD_LOSE"); if (!how) how = ""; }
    if (!*how || SDL_GetTicks() < 2000) return false;
    if (!strcmp(how, "abort")) abort();
    if (!strcmp(how, "crash")) raise(SIGSEGV);
    if (!strcmp(how, "hang")) for (;;) SDL_Delay(1000);
    return true;
}
