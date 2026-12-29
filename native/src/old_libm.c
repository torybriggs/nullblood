// The computer that links the host has a newer C library than a Steam Deck. These functions got a new version there,
// so the program would not start on an older one. The archives of SDL3 and wgpu-native use the ones below, with the old version.
#if defined(__linux__) && defined(__x86_64__)
#define OLD(type, name) \
    type old_##name(type); \
    __asm__(".symver old_" #name ", " #name "@GLIBC_2.2.5"); \
    type name(type x) { return old_##name(x); }
OLD(float, sinhf) OLD(float, coshf) OLD(float, sqrtf) OLD(float, log10f) OLD(float, asinf) OLD(float, acosf)
OLD(double, sinh) OLD(double, cosh)
float old_atan2f(float, float);
__asm__(".symver old_atan2f, atan2f@GLIBC_2.2.5");
float atan2f(float y, float x) { return old_atan2f(y, x); }
#endif
