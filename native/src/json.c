#include "json.h"
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

// All values of one text are in one block. A value needs at least one byte of the text, and a string is never longer than its text.
static _Thread_local char *block;
static _Thread_local size_t used, space;
static _Thread_local const char *at, *end;

static void *take(size_t size) {
    void *p = block + used;
    used += (size + 7) & ~(size_t)7;
    return p;
}

static void skip(void) { while (at < end && (*at == ' ' || *at == '\n' || *at == '\t' || *at == '\r')) at++; }

static int hex4(void) {
    int value = 0;
    for (int i = 0; i < 4; i++, at++) {
        if (at >= end) return -1;
        int c = *at, digit = c >= '0' && c <= '9' ? c - '0' : (c | 32) >= 'a' && (c | 32) <= 'f' ? (c | 32) - 'a' + 10 : -1;
        if (digit < 0) return -1;
        value = value << 4 | digit;
    }
    return value;
}

static const char *string(size_t *size) {
    const char *close = ++at;
    while (close < end && *close != '"') close += *close == '\\' ? 2 : 1;
    if (close >= end) return NULL;
    char *out = take(close - at + 1), *to = out;
    while (at < close) {
        if (*at != '\\') { *to++ = *at++; continue; }
        char c = at[1];
        at += 2;
        if (c != 'u') { *to++ = c == 'n' ? '\n' : c == 't' ? '\t' : c == 'r' ? '\r' : c == 'b' ? '\b' : c == 'f' ? '\f' : c; continue; }
        int code = hex4();
        if (code < 0) return NULL;
        if (code >= 0xd800 && code < 0xdc00 && at + 6 <= close && at[0] == '\\' && at[1] == 'u') {
            at += 2;
            code = 0x10000 + ((code - 0xd800) << 10) + (hex4() - 0xdc00);
        }
        if (code < 0x80) *to++ = code;
        else if (code < 0x800) { *to++ = 0xc0 | code >> 6; *to++ = 0x80 | (code & 63); }
        else if (code < 0x10000) { *to++ = 0xe0 | code >> 12; *to++ = 0x80 | (code >> 6 & 63); *to++ = 0x80 | (code & 63); }
        else { *to++ = 0xf0 | code >> 18; *to++ = 0x80 | (code >> 12 & 63); *to++ = 0x80 | (code >> 6 & 63); *to++ = 0x80 | (code & 63); }
    }
    at = close + 1;
    *to = 0;
    *size = to - out;
    return out;
}

static Json *value(int depth) {
    skip();
    if (at >= end || depth > 64) return NULL;
    Json *v = memset(take(sizeof *v), 0, sizeof *v);
    if (*at == '"') { v->kind = JSON_TEXT; v->text = string(&v->size); return v->text ? v : NULL; }
    if (*at == '{' || *at == '[') {
        bool object = *at == '{';
        char close = object ? '}' : ']';
        v->kind = object ? JSON_OBJECT : JSON_LIST;
        Json **tail = &v->first;
        at++;
        skip();
        if (at < end && *at == close) { at++; return v; }
        for (;;) {
            const char *key = NULL;
            size_t length;
            skip();
            if (object) {
                if (at >= end || *at != '"' || !(key = string(&length))) return NULL;
                skip();
                if (at >= end || *at++ != ':') return NULL;
            }
            Json *item = value(depth + 1);
            if (!item) return NULL;
            item->key = key;
            *tail = item;
            tail = &item->next;
            v->size++;
            skip();
            if (at >= end) return NULL;
            if (*at == close) { at++; return v; }
            if (*at++ != ',') return NULL;
        }
    }
    static const struct { const char *word; JsonKind kind; double number; } words[] = {{"true", JSON_BOOL, 1}, {"false", JSON_BOOL, 0}, {"null", JSON_NULL, 0}};
    for (int i = 0; i < 3; i++) {
        size_t length = strlen(words[i].word);
        if ((size_t)(end - at) < length || memcmp(at, words[i].word, length)) continue;
        at += length;
        v->kind = words[i].kind;
        v->number = words[i].number;
        return v;
    }
    char *stop;
    v->kind = JSON_NUMBER;
    v->number = strtod(at, &stop);
    if (stop == at) return NULL;
    at = stop;
    return v;
}

const Json *json_parse(const char *text, size_t size) {
    size_t need = (size + 2) * (sizeof(Json) / 2 + 8);
    if (size > 4096) { // Long texts are shader code. Count the values in place of the worst case.
        size_t values = 2;
        for (size_t i = 0; i < size; i++) values += text[i] == ',' || text[i] == ':' || text[i] == '[' || text[i] == '{';
        need = values * (sizeof(Json) + 16) + size + 64;
    }
    if (need > space) block = realloc(block, space = need * 2);
    used = 0;
    at = text;
    end = text + size;
    const Json *v = value(0);
    skip();
    return at == end ? v : NULL;
}

const Json *json_get(const Json *object, const char *key) {
    if (!object || object->kind != JSON_OBJECT) return NULL;
    for (const Json *v = object->first; v; v = v->next) if (!strcmp(v->key, key)) return v->kind == JSON_NULL ? NULL : v;
    return NULL;
}
double json_number(const Json *object, const char *key, double fallback) {
    const Json *v = json_get(object, key);
    return v && (v->kind == JSON_NUMBER || v->kind == JSON_BOOL) ? v->number : fallback;
}
const char *json_text(const Json *object, const char *key, const char *fallback) {
    const Json *v = json_get(object, key);
    return v && v->kind == JSON_TEXT ? v->text : fallback;
}

void json_free(void) { free(block); block = NULL; space = 0; }
