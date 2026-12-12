// Stand-in for libsndfile: the tiny slice of libsndfile that Sinsy-NG's CLI uses (16-bit mono WAV out).
#pragma once
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#define SF_FORMAT_WAV 0x010000
#define SF_FORMAT_PCM_16 0x0002
#define SFM_WRITE 0x20
typedef struct { long frames; int samplerate, channels, format, sections, seekable; } SF_INFO;
typedef struct { FILE* f; int rate; long n; } SNDFILE;
static void sf_put32(FILE* f, uint32_t v) { fwrite(&v, 4, 1, f); }
static void sf_put16(FILE* f, uint16_t v) { fwrite(&v, 2, 1, f); }
static SNDFILE* sf_open(const char* path, int, SF_INFO* info) {
    SNDFILE* s = new SNDFILE{fopen(path, "wb"), info->samplerate, 0};
    return s->f ? s : nullptr;
}
static long sf_write_float(SNDFILE* s, const float* d, long n) {
    uint32_t bytes = (uint32_t)n * 2;
    fwrite("RIFF", 1, 4, s->f); sf_put32(s->f, 36 + bytes); fwrite("WAVEfmt ", 1, 8, s->f);
    sf_put32(s->f, 16); sf_put16(s->f, 1); sf_put16(s->f, 1); sf_put32(s->f, s->rate);
    sf_put32(s->f, s->rate * 2); sf_put16(s->f, 2); sf_put16(s->f, 16);
    fwrite("data", 1, 4, s->f); sf_put32(s->f, bytes);
    for (long i = 0; i < n; i++) { float x = d[i] * 32767.f; if (x > 32767) x = 32767; if (x < -32768) x = -32768; sf_put16(s->f, (uint16_t)(int16_t)x); }
    s->n = n; return n;
}
static int sf_close(SNDFILE* s) { fclose(s->f); delete s; return 0; }
