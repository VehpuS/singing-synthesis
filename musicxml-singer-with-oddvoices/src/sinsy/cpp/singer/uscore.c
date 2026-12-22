/* The Sinsy module's entry point (sinsy-wasm-engine F.2): reads a "uscore" text file and sings it with the singer in
 * ecantorix.c, without Sinsy-NG's command-line tool and the MusicXML reader and score code it brought along.
 *
 * It reads the file as Sinsy-NG's bin/sinsy.cpp did (CommandHandler, handleUScore) and writes the same WAV as its
 * libsndfile stand-in, so the audio is the same byte for byte. One line per command, words split at spaces, "..."
 * keeps spaces in a word, a backslash takes the next character as it is, a line starting with "#" is a comment:
 *   voice <eSpeak voice>
 *   note <ticks> <lyric> <midi pitch> <accent> <staccato> <tie> <slur> <syllabic> [breath]
 *   rest <ticks>
 * Ticks are 960 per beat at the tempo given. Tied notes (tie 1 to tie 2) are joined into one note at the last pitch,
 * their lyrics run together. The CLI's "resample" command is not read: the app never sends it.
 * It also exports sinsy_phonemes, eSpeak's pronunciation of a syllable, for the oddvoices voices (end of file). */
#include "config.h"

#include <emscripten.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/types.h>

#include <espeak-ng/espeak_ng.h>
#include <espeak-ng/speak_lib.h>

#include "sinsy_ng.h"

#define TIE_BEGIN 1
#define TIE_END 2
#define MAX_WORDS 16
#define MAX_WORD 512

static int synth_callback(short *wav, int numsamples, espeak_EVENT *events) { return 0; }

static bool in_tie;
static size_t tie_duration;
static char tie_lyrics[MAX_WORD];

// Splits a line as Sinsy-NG's CommandHandler::parseCMD did. Returns the number of words.
static int split_line(const char *line, char words[MAX_WORDS][MAX_WORD])
{
	int count = 0, length = 0;
	bool quote = false;
	size_t n = strlen(line);
	if(n > 0 && line[0] == '#') return 0;
	for(size_t i = 0; i < n; i++)
	{
		char c = line[i];
		if(c == '"') { quote = !quote; continue; }
		if(c == ' ' && !quote)
		{
			if(length && count < MAX_WORDS) { words[count][length] = 0; count++; }
			length = 0;
			continue;
		}
		if(c == '\\' && i < n-1) c = line[++i];
		if(count < MAX_WORDS && length < MAX_WORD-1) words[count][length++] = c;
	}
	if(length && count < MAX_WORDS) { words[count][length] = 0; count++; }
	return count;
}

// One command; returns false to stop with an error.
static bool run_line(const char *line)
{
	static char words[MAX_WORDS][MAX_WORD];
	int count = split_line(line, words);
	if(count == 0) return true;
	if(strcmp(words[0], "note") == 0 && count > 8)
	{
		size_t duration = (size_t)atoi(words[1]);
		size_t pitch = (size_t)atoi(words[3]);
		bool accent = atoi(words[4]), staccato = atoi(words[5]);
		int tie = atoi(words[6]), slur = atoi(words[7]), syllabic = atoi(words[8]);
		bool breath = count > 9 ? atoi(words[9]) : false;
		if(tie == TIE_BEGIN) in_tie = true;
		if(in_tie)
		{
			strncat(tie_lyrics, words[2], sizeof(tie_lyrics)-strlen(tie_lyrics)-1);
			tie_duration += duration;
		}
		else sinsy_ng_addNote(duration, words[2], pitch, accent, staccato, slur, syllabic, breath);
		if(tie == TIE_END)
		{
			sinsy_ng_addNote(tie_duration, tie_lyrics, pitch, accent, staccato, slur, syllabic, breath);
			tie_duration = 0;
			tie_lyrics[0] = 0;
			in_tie = false;
		}
	}
	else if(strcmp(words[0], "rest") == 0 && count > 1)
	{
		if(in_tie) { fprintf(stderr, "cannot tie rests\n"); return false; }
		sinsy_ng_addRest((size_t)atoi(words[1]));
	}
	else if(strcmp(words[0], "voice") == 0 && count > 1)
	{
		if(espeak_ng_SetVoiceByName(words[1]) != ENS_OK) { fprintf(stderr, "ESPEAK_ERROR voice %s not found\n", words[1]); return false; }
	}
	return true;
}

static void put32(FILE *f, uint32_t v) { fwrite(&v, 4, 1, f); }
static void put16(FILE *f, uint16_t v) { fwrite(&v, 2, 1, f); }

// A 16-bit mono WAV, as the CLI's libsndfile stand-in wrote it.
static bool write_wav(const char *path, const float *data, int frames, int rate)
{
	FILE *f = fopen(path, "wb");
	if(!f) return false;
	uint32_t bytes = (uint32_t)frames * 2;
	fwrite("RIFF", 1, 4, f); put32(f, 36 + bytes); fwrite("WAVEfmt ", 1, 8, f);
	put32(f, 16); put16(f, 1); put16(f, 1); put32(f, rate);
	put32(f, rate * 2); put16(f, 2); put16(f, 16);
	fwrite("data", 1, 4, f); put32(f, bytes);
	for(int i = 0; i < frames; i++)
	{
		float x = data[i] * 32767.f;
		if(x > 32767) x = 32767;
		if(x < -32768) x = -32768;
		put16(f, (uint16_t)(int16_t)x);
	}
	fclose(f);
	return true;
}

// Sings the uscore at `uscorePath` (960 ticks per beat at `tempo` bpm) into a 16-bit mono WAV at `wavPath`. Returns 0
// on success. One song per fresh module instance (openspec/changes/sinsy-wasm-engine, design Decision 4).
EMSCRIPTEN_KEEPALIVE int sinsy_sing_uscore(char *uscorePath, char *wavPath, char *tempo)
{
	espeak_ng_InitializePath(NULL);
	espeak_ng_ERROR_CONTEXT context = NULL;
	espeak_ng_STATUS result = espeak_ng_Initialize(&context);
	if(result != ENS_OK)
	{
		espeak_ng_PrintStatusCodeMessage(result, stderr, context);
		espeak_ng_ClearErrorContext(&context);
		return 1;
	}
	sinsy_ng_Init(atof(tempo));
	espeak_ng_InitializeOutput(ENOUTPUT_MODE_SYNCHRONOUS, 0, NULL);
	espeak_SetSynthCallback(synth_callback);
	int rate = espeak_ng_GetSampleRate();
	in_tie = false; tie_duration = 0; tie_lyrics[0] = 0;

	FILE *in = fopen(uscorePath, "rb");
	if(!in) { fprintf(stderr, "cannot read %s\n", uscorePath); return 1; }
	char *line = NULL;
	size_t capacity = 0;
	ssize_t length;
	bool ok = true;
	while(ok && (length = getline(&line, &capacity, in)) >= 0)
	{
		while(length > 0 && (line[length-1] == '\n' || line[length-1] == '\r')) line[--length] = 0;
		ok = run_line(line);
	}
	free(line);
	fclose(in);
	if(!ok) return 1;

	int frames = 0;
	float *data = sinsy_ng_getAudioData(&frames);
	bool written = write_wav(wavPath, data, frames, rate);
	free(data);
	return written ? 0 : 1;
}

static bool phonemes_ready;
static char phonemes_out[MAX_WORD];

// eSpeak's pronunciation of `text` in the eSpeak voice `voice`, in IPA with "|" between phonemes (stress marks stay
// on the phoneme they come before), for the oddvoices voices (openspec/changes/oddvoices-other-scripts, design
// Decision 1). Words come out separated by spaces. Returns "" if the voice is unknown. The string is the module's
// own and is overwritten by the next call. Unlike sinsy_sing_uscore, it can be called again and again in one instance.
EMSCRIPTEN_KEEPALIVE const char *sinsy_phonemes(char *voice, char *text)
{
	phonemes_out[0] = 0;
	if(!phonemes_ready)
	{
		espeak_ng_InitializePath(NULL);
		espeak_ng_ERROR_CONTEXT context = NULL;
		espeak_ng_STATUS result = espeak_ng_Initialize(&context);
		if(result != ENS_OK)
		{
			espeak_ng_PrintStatusCodeMessage(result, stderr, context);
			espeak_ng_ClearErrorContext(&context);
			return phonemes_out;
		}
		espeak_ng_InitializeOutput(ENOUTPUT_MODE_SYNCHRONOUS, 0, NULL);
		phonemes_ready = true;
	}
	if(espeak_ng_SetVoiceByName(voice) != ENS_OK) { fprintf(stderr, "ESPEAK_ERROR voice %s not found\n", voice); return phonemes_out; }
	const void *next = text;
	// Bit 1: IPA. Bits 8 to 23: the character between phoneme names.
	const int mode = 0x02 | ('|' << 8);
	while(next)
	{
		const char *clause = espeak_TextToPhonemes(&next, espeakCHARS_UTF8, mode);
		if(!clause) break;
		while(*clause == ' ') clause++;
		if(!*clause) continue;
		size_t used = strlen(phonemes_out);
		if(used && used < sizeof(phonemes_out)-1) { phonemes_out[used++] = ' '; phonemes_out[used] = 0; }
		strncat(phonemes_out, clause, sizeof(phonemes_out)-used-1);
	}
	// eSpeak ends a clause with a space or a newline; drop them.
	size_t n = strlen(phonemes_out);
	while(n && (phonemes_out[n-1] == ' ' || phonemes_out[n-1] == '\n')) phonemes_out[--n] = 0;
	return phonemes_out;
}
