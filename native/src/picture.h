// PNG, JPEG and WebP files to pixels. Blood does the work: `native/pictures`.
#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

typedef struct { uint32_t width, height; uint8_t *rgba; } Picture; // Free `rgba` with `free`.

/// `width` and `height` 0 keep the size of the file. The alpha is not multiplied into the color.
bool picture_decode(const uint8_t *bytes, size_t size, uint32_t width, uint32_t height, Picture *out);
