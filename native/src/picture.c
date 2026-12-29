#include "picture.h"
#include <stdlib.h>
#include <string.h>

bool nullblood_picture(const uint8_t *bytes, size_t size, uint32_t width, uint32_t height); // native/packages/pictures

static Picture last;
void nullblood_picture_pixels(uint32_t width, uint32_t height, const uint8_t *rgba, size_t size) {
    last = (Picture){width, height, malloc(size)};
    memcpy(last.rgba, rgba, size);
}

bool picture_decode(const uint8_t *bytes, size_t size, uint32_t width, uint32_t height, Picture *out) {
    last = (Picture){0};
    if (!nullblood_picture(bytes, size, width, height) || !last.rgba) return false;
    *out = last;
    return true;
}
