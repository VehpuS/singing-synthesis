/* Sinsy-NG's singing API on top of stock eSpeak NG (1.52+), which carries the output hooks and constant-f0
 * switch that Sinsy-NG's fork added to 1.49.3. Implemented in ecantorix.c. */
#ifndef SINSY_NG_H
#define SINSY_NG_H

#include <stdbool.h>
#include <stddef.h>
#include <espeak-ng/espeak_ng.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef int sinsy_ng_SlurType;
typedef int sinsy_ng_SyllabicType;

ESPEAK_NG_API espeak_ng_STATUS sinsy_ng_Init(double tempo);
ESPEAK_NG_API espeak_ng_STATUS sinsy_ng_addNote(size_t duration, const char *lyric, size_t pitch, bool accent,
                                                bool staccato, sinsy_ng_SlurType slurType,
                                                sinsy_ng_SyllabicType syllabicType, bool breath);
ESPEAK_NG_API espeak_ng_STATUS sinsy_ng_addRest(size_t duration);
ESPEAK_NG_API float *sinsy_ng_getAudioData(int *length);

#ifdef __cplusplus
}
#endif

#endif
