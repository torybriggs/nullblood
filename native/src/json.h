// A small JSON reader for the descriptors of `engine/gfx/desc.blood`.
#pragma once
#include <stdbool.h>
#include <stddef.h>

typedef enum { JSON_NULL, JSON_BOOL, JSON_NUMBER, JSON_TEXT, JSON_LIST, JSON_OBJECT } JsonKind;

typedef struct Json {
    JsonKind kind;
    const char *key;    // In an object.
    const char *text;   // It ends with 0. `size` is without it.
    size_t size;        // Bytes of a text, or items of a list or an object.
    double number;      // Also 1 for true.
    struct Json *first; // The first item.
    struct Json *next;  // The next item of the same parent.
} Json;

/// The answer is good until the next call. NULL: this is not JSON.
const Json *json_parse(const char *text, size_t size);
/// The field with this name, or NULL. `null` counts as no field.
const Json *json_get(const Json *object, const char *key);
double json_number(const Json *object, const char *key, double fallback);
/// The text of a field, or `fallback`.
const char *json_text(const Json *object, const char *key, const char *fallback);
/// Frees the memory of this thread. Its values are gone.
void json_free(void);
