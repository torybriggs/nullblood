#pragma once
#include <webgpu/wgpu.h>

/// The time of the GPU, with `NULLBLOOD_GPU_TIME=1`. Without it each call does nothing.
void clock_open(WGPUDevice device, WGPUQueue queue);
/// The marks for a pass that starts now, or NULL. They are good until the next call.
const WGPUPassTimestampWrites *clock_pass(const char *name);
/// The last commands of a picture. NULL: no pass had marks.
void clock_end(WGPUCommandEncoder encoder);
/// The commands of the picture are on their way.
void clock_sent(void);
/// The time of the last picture that is ready, from the start of its first pass to the end of its last, in milliseconds. 0: no new one.
float clock_ms(void);
/// The middle times since the last call, in milliseconds: first `total`, the full picture, then each pass, the slow ones first. `form` writes one, such as
/// `;%s=%.2f`. Passes can run at the same time, so their sum can be more than the picture.
void clock_write(char *out, size_t size, const char *form);
