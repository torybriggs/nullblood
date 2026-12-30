// Runs the synth of `host/synth` on the audio thread of SDL3. A slow frame cannot stop the sound.
#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/// False: this computer has no sound. The game runs without it.
bool audio_open(void);
void audio_close(void);
/// `sound` of the host calls.
void audio_send(const uint8_t *state, size_t state_size, const uint8_t *cues, size_t cues_size);
/// Stops all sound, for a new run or another game. `assets` is the folder of the new game, or NULL for the same one.
void audio_reset(const char *assets);
void audio_pause(bool pause);
/// The number of a sound file that is here in full since the last call, or 0.
uint32_t audio_arrived(void);
/// The highest sample since the last call. A test sees with it that there is sound.
float audio_peak(void);
