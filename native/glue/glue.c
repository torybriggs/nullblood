// The part of the host inside each game library. Blood calls these functions, and they go to the host that loaded
// the library. So a library has no open name, and the same way works for a Windows DLL.
#include "glue.h"

static HostCalls calls;

__attribute__((visibility("default"))) void nullblood_host(const HostCalls *to) { calls = *to; }

void nullblood_submit(const uint32_t *words, size_t count, const float *staging, size_t staging_count) {
    calls.submit(words, count, staging, staging_count);
}
void nullblood_reply(const uint8_t *text, size_t size) { calls.reply(text, size); }
void nullblood_sound(const uint8_t *state, size_t state_size, const uint8_t *cues, size_t cues_size) {
    calls.sound(state, state_size, cues, cues_size);
}
void nullblood_rumble(float strong, float weak, float seconds) { calls.rumble(strong, weak, seconds); }

#ifdef __linux__
// The C library of Linux gives these to a library only through its own start files, which the Mac does not have.
// With them, what the runtime does at the end runs when the host closes the library, and not later.
void *__dso_handle __attribute__((visibility("hidden"))) = &__dso_handle;
int __cxa_atexit(void (*run)(void *), void *with, void *library);
void __cxa_finalize(void *library);
int atexit(void (*run)(void)) { return __cxa_atexit((void (*)(void *))run, 0, __dso_handle); }
__attribute__((destructor)) static void end(void) { __cxa_finalize(__dso_handle); }
#endif
