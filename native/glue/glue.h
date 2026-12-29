#pragma once
#include <stddef.h>
#include <stdint.h>

/// What a game calls: the `Host` service of `host/web/host.blood`. No pointer is valid after the call.
typedef struct {
    void (*submit)(const uint32_t *words, size_t count, const float *staging, size_t staging_count);
    void (*reply)(const uint8_t *text, size_t size);
    void (*sound)(const uint8_t *state, size_t state_size, const uint8_t *cues, size_t cues_size);
    void (*rumble)(float strong, float weak, float seconds);
} HostCalls;
