/* Sinsy-NG's singer ("ecantorix"), ported from Sinsy-NG's eSpeak NG 1.49.3 fork to stock eSpeak NG 1.52+.
 * The fork wrote samples from inside wavegen.c and forced a constant pitch there. eSpeak NG 1.52 has both upstream:
 * espeak_ng_SetOutputHooks() hands us every voiced, unvoiced and silent sample, and espeak_ng_SetConstF0() holds the
 * pitch steady so tn_fnds can find the glottal pulses. Everything else is the fork's code (with the WebAssembly
 * build's buffer patch), so the singing should match. */
#include "config.h"

#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include <espeak-ng/espeak_ng.h>
#include <espeak-ng/speak_lib.h>

#include "ecantorix.h"
#include "carray.h"
#include "tn_fnds.h"

extern int samplerate; // eSpeak NG's output rate, set by its wavegen
extern ESPEAK_NG_API void strncpy0(char *to, const char *from, int size);

#define NOTES_COUNT 128
#define LEAD_PAUSE_MS 20
#define STOP_CLOSURE_MS 20 // a stop's closure before the note ("ta", "ka", "pa"), as short as a singer keeps it legato
#define VOICED_GAIN 1.0 // the resynthesised voiced part, against eSpeak's own output
#define NUCLEUS_DB 12.0 // the loud part of a voiced stretch, the vowel, is within this many dB of its loudest pulse
// A note's slur field, as the app's uscore writes it for a melisma (one syllable over several notes):
#define SLUR_BEGIN 1      // Sinsy's SLURTYPE_BEGIN: the syllable's first note; it ends on the vowel
#define SLUR_HOLD 2       // Sinsy's SLURTYPE_END: it holds the syllable before it on a new pitch, on the vowel alone
#define SLUR_HOLD_CLOSE 3 // the app's own: the melisma's last note, the vowel and then the end of the syllable
#define HOLD_FADE_MS 5 // fade at a cut in the middle of a sound: the start of a held vowel, the end of a first note


static double sinsy_notepos = 0;
double sinsy_tempo = 120.0;

static int sample_pos=0;
static CArray notes = 0;
static ecantorix_sample_type_t current_sample=SAMPLE_NONE;
static int current_sample_length=0;
static int current_syllable=0;
static int preutter=0;
static int voiced=0;
static int lead_silence=0; // eSpeak's silent samples before the first sound of the note
static bool lead_open=false;


static ecantorix_note_t* new_note(size_t duration,size_t pitch)
{
	ecantorix_note_t* note = malloc(sizeof(ecantorix_note_t));
	memset(note,0,sizeof(ecantorix_note_t));
	double length = duration*60.0/sinsy_tempo/960.0;
	note->start = sinsy_notepos;
    note->end = sinsy_notepos+length;
    note->pitch = pitch;
    sinsy_notepos+=length;
    return note;
}

static ecantorix_note_t* current_note=0;
int sinsy_sample_max = 1024*1024*1024/sizeof(float);//hard cap (1 GiB of floats), no longer allocated up front
static int sample_cap = 0;

void sinsy_sample(short sample, ecantorix_sample_type_t type)
{
	if(current_note && sample_pos>=sample_cap && sample_cap<sinsy_sample_max) {
		sample_cap = sample_cap*2 < sinsy_sample_max ? sample_cap*2 : sinsy_sample_max;
		current_note->samples = realloc(current_note->samples, sizeof(float)*sample_cap);
	}
	if(current_note && sample_pos<sinsy_sample_max) {

		current_note->samples[sample_pos] = sample/32768.0;
		sample_pos++;
		if(lead_open) { if(type==SAMPLE_SILENCE) lead_silence++; else lead_open=false; }

		if(current_sample!=type && current_sample!=SAMPLE_NONE)
		{
			if(current_sample==SAMPLE_VOICED) {
				current_syllable++;
				if(current_syllable==1){
					voiced = current_sample_length;
				}
			}
			if(current_syllable==0) {
				preutter+=current_sample_length;
			}
			
			current_sample_length = 0;	
		}
		current_sample=type;
		current_sample_length++;
	}
	else
	{
		fprintf(stderr,"dropping samples\n");
		abort();
	}
}

double midi_freq(unsigned char m) {
    /* converts a MIDI note number to a frequency
       <http://en.wikipedia.org/wiki/MIDI_Tuning_Standard> */
    return 440 * pow(2, (double)(m-69)/12);
}


static void hook_voiced(short sample) { sinsy_sample(sample, SAMPLE_VOICED); }
static void hook_unvoiced(short sample) { sinsy_sample(sample, SAMPLE_UNVOICED); }
static void hook_silence(short sample) { sinsy_sample(sample, SAMPLE_SILENCE); }
static espeak_ng_OUTPUT_HOOKS sinsy_hooks = { NULL, hook_silence, hook_voiced, hook_unvoiced };

// Speak one note's lyric at a steady pitch; the hooks collect its samples into current_note.
static void sync_ecantorix_Note(ecantorix_note_t* note)
{
	espeak_ng_SetConstF0((int)lround(note->f0));
	espeak_ng_Synthesize(note->lyric, strlen(note->lyric)+1, 0, POS_CHARACTER, 0, espeakCHARS_AUTO, NULL, NULL);
	espeak_ng_SetConstF0(0);
}

#pragma GCC visibility push(default)

// The notes of a melisma share one syllable, as a singer sings it: the first note starts it and holds its vowel, the
// held notes hold the vowel alone, and the last one holds it and then closes the syllable ("love" over three notes is
// "luh-uh-uhv", not "luhv-uh-uh"). Every note sings the whole syllable at its own pitch and keeps its part of it: the
// onset (the consonants before the vowel) only on the first note, the end (what comes after the vowel, voiced like "v"
// or "n" or not like "s") only on the last. The vowel is the loudest voiced stretch (`tn_fnds_find_nucleus`), so it is
// eSpeak's own in every language (sinsy-languages 4.3, L.13). Without a vowel to find (a devoiced one), the whole
// syllable is sung, as on any other note.
static void keep_part_of_syllable(ecantorix_note_t* note,bool keep_onset,bool keep_end)
{
	int start, end;
	if(!tn_fnds_find_nucleus(note,NUCLEUS_DB,&start,&end)) return;
	int onset = keep_onset ? note->preutter : 0;
	int v0 = keep_onset ? 0 : start;
	int v1 = keep_end ? note->voiced : end;
	int coda = keep_end ? note->samples_count-(note->preutter+note->voiced) : 0;
	int length = onset+(v1-v0)+coda;
	float* samples = malloc(sizeof(float)*(length > 0 ? length : 1));
	memcpy(samples, note->samples, sizeof(float)*onset);
	memcpy(samples+onset, note->samples+note->preutter+v0, sizeof(float)*(v1-v0));
	memcpy(samples+onset+(v1-v0), note->samples+note->preutter+note->voiced, sizeof(float)*coda);
	int fade = samplerate*HOLD_FADE_MS/1000;
	if(!keep_onset) for(int i=0;i<fade && i<v1-v0;i++) samples[onset+i] *= (float)i/fade;
	if(!keep_end) for(int i=0;i<fade && i<v1-v0;i++) samples[onset+(v1-v0)-1-i] *= (float)i/fade;
	free(note->samples);
	note->samples = samples;
	note->samples_count = length;
	note->preutter = onset;
	note->voiced = v1-v0;
	note->syllables = 1;
	free(note->pulseLocations);
	note->pulseLocations = 0;
	tn_fnds_find_pulse_locations(note,0);
}

ESPEAK_NG_API espeak_ng_STATUS sinsy_ng_Init(double tempo)
{
	sinsy_tempo = tempo;
	if(notes) {
		for(unsigned int i=0;i<CArrayCount(notes);i++) {
			ecantorix_note_t* n = CArrayObjectAtIndex(notes,i);
			free(n->samples); free(n->pulseLocations); free(n);
		}
		CArrayFree(notes);
	}
	sinsy_notepos = 0;
	sample_pos = 0; current_note = 0;
	current_sample = SAMPLE_NONE; current_sample_length = 0;
	current_syllable = 0; preutter = 0; voiced = 0;
	notes = CArrayNew();
    espeak_ng_SetOutputHooks(&sinsy_hooks);
	return 0;
}

ESPEAK_NG_API espeak_ng_STATUS sinsy_ng_addNote(size_t duration,
                                                const char* lyric,
                                                size_t pitch,
                                                bool accent,
                                                bool staccato,
                                                sinsy_ng_SlurType slurType,
                                                sinsy_ng_SyllabicType syllabicType,
                                                bool breath)
{

    ecantorix_note_t* note = new_note(duration,pitch);
    strncpy0(note->lyric, lyric, sizeof(note->lyric)); //use strdup here
    note->staccato = staccato;
    note->accent = accent;
    note->slurType = slurType;
    note->syllabicType = syllabicType;
    note->breath = breath;
    current_note = note;
    sample_cap = 1<<16;
    note->samples = malloc(sizeof(float)*sample_cap);
    sample_pos = 0;
    current_syllable=0;
	preutter=0;
	voiced=0;
	lead_silence=0;
	lead_open=true;
	current_sample=SAMPLE_NONE; // the last note's closing sample is not part of this one
	current_sample_length=0;
	note->f0 = midi_freq(note->pitch);
	// Every syllable at one gain (sinsy-languages L.7). It was 1.2 when the first byte passed toupper unchanged and 0.5
	// otherwise, so a syllable in another writing system, or a capitalised one ("Sing", German "Lied"), was 7.6 dB
	// louder than a lower-case one in Latin letters. At 1.0 the resynthesised vowel keeps eSpeak's own level against
	// the consonants, which are copied as eSpeak made them.
	note->max_gain=VOICED_GAIN;
    sync_ecantorix_Note(note);
    // eSpeak ends every syllable with a short silence (about 7 ms) and starts some with a pause before the word (about
    // 12 ms): sung one after another, they left a gap at every note. Drop the closing silence, and an opening one
    // shorter than LEAD_PAUSE_MS. A longer one is a stop's closure ("ta", "ca"), which the consonant needs, but eSpeak
    // speaks it at about 50 ms, a hole in a legato line (sinsy-languages L.10): keep its last STOP_CLOSURE_MS.
    if(current_sample==SAMPLE_SILENCE && current_syllable>0)
    {
        sample_pos -= current_sample_length;
        current_sample_length = 0;
    }
    sinsy_sample(0, SAMPLE_NONE);
    sample_pos--; // the flush sample above only closes the last stretch
    int closure = STOP_CLOSURE_MS*samplerate/1000;
    int drop = lead_silence >= sample_pos ? 0
             : lead_silence*1000 < LEAD_PAUSE_MS*samplerate ? lead_silence
             : lead_silence > closure ? lead_silence-closure : 0;
    if(drop > 0)
    {
        memmove(note->samples, note->samples+drop, sizeof(float)*(sample_pos-drop));
        sample_pos -= drop;
        preutter -= drop;
    }
    note->samples = realloc (note->samples, (sample_pos > 0 ? sample_pos : 1) * sizeof(float));
    note->samples_count = sample_pos;
    note->preutter=preutter;
    note->voiced=voiced;
    note->syllables=current_syllable;


    if(note->syllables>=1) tn_fnds_find_pulse_locations(note,0);
    if(note->syllables>=1 && slurType==SLUR_BEGIN) keep_part_of_syllable(note,true,false);
    if(note->syllables>=1 && slurType==SLUR_HOLD) keep_part_of_syllable(note,false,false);
    if(note->syllables>=1 && slurType==SLUR_HOLD_CLOSE) keep_part_of_syllable(note,false,true);
    current_note = 0;
    CArrayAdd(notes,(void*)note);
    return 0;
    
}


ESPEAK_NG_API espeak_ng_STATUS sinsy_ng_addRest(size_t duration)
{
    CArrayAdd(notes,(void*)new_note(duration,255));
    return 0;   
}

// A voiced sound before the vowel ("m", "n", "l", "th" in "the") whose low resonance sits below a high note's pitch
// comes out of eSpeak 30 dB or more under the vowel, so the note seems to start late, with a gap after the last one.
// Bring it up to ONSET_FLOOR_DB under the vowel (by at most ONSET_MAX_LIFT_DB), easing back over 10 ms into the vowel.
// `out` is the note's voiced stretch as sung, where the onset keeps its spoken length.
#define ONSET_FLOOR_DB 18.0
#define ONSET_MAX_LIFT_DB 24.0
static void lift_onset(ecantorix_note_t* note,int nucleus_start,int nucleus_end,float* out,int out_length)
{
	float* input = &note->samples[note->preutter];
	double onset = 0, vowel = 0;
	for(int i=0;i<nucleus_start;i++) onset += input[i]*input[i];
	for(int i=nucleus_start;i<nucleus_end;i++) vowel += input[i]*input[i];
	onset /= nucleus_start;
	vowel /= (nucleus_end-nucleus_start);
	if(onset <= 0 || vowel <= 0) return;
	double gap_db = 10*log10(vowel/onset);
	if(gap_db <= ONSET_FLOOR_DB) return;
	double lift_db = gap_db-ONSET_FLOOR_DB < ONSET_MAX_LIFT_DB ? gap_db-ONSET_FLOOR_DB : ONSET_MAX_LIFT_DB;
	float gain = powf(10.0f,lift_db/20.0f);
	// A click at the very start (the release of "m" in "ま"), lifted 24 dB, clipped: no lifted sample goes above the
	// loudest one in the vowel's first 50 ms.
	float vowel_peak = 0;
	for(int i=nucleus_start;i<nucleus_start+samplerate/20 && i<out_length;i++)
		if(fabsf(out[i]) > vowel_peak) vowel_peak = fabsf(out[i]);
	int ramp = samplerate/100;
	if(ramp > nucleus_start) ramp = nucleus_start;
	for(int i=0;i<nucleus_start && i<out_length;i++)
	{
		float g = i < nucleus_start-ramp ? gain : gain+(1-gain)*(i-(nucleus_start-ramp))/(float)ramp;
		float lifted = out[i]*g;
		if(fabsf(lifted) > vowel_peak && fabsf(lifted) > fabsf(out[i]))
			lifted = fabsf(out[i]) > vowel_peak ? out[i] : copysignf(vowel_peak,lifted);
		out[i] = lifted;
	}
}

ESPEAK_NG_API float* sinsy_ng_getAudioData(int* length)
{   
	ecantorix_note_t* last_note = CArrayObjectAtIndex(notes,CArrayCount(notes)-1);
	int song_length = last_note->end*samplerate;
    float* ret = malloc(sizeof(float)*song_length);
    memset(ret,0,sizeof(float)*song_length);
    *length = song_length;


    
    for(unsigned int i=1;i<CArrayCount(notes);i++)
	{
		ecantorix_note_t* note0 = CArrayObjectAtIndex(notes,i-1);
		ecantorix_note_t* note1 = CArrayObjectAtIndex(notes,i);
		float shift = note1->preutter*1.0/samplerate;
		note0->end -= shift;
		note1->start -= shift;
	}
    
	for(unsigned int i=0;i<CArrayCount(notes);i++)
	{

		ecantorix_note_t* note = CArrayObjectAtIndex(notes,i);

		if(note->pitch!=255 && note->syllables>=1)
		{

			//copy left voiced segment
			int offset = note->start*samplerate;
			int cutoff = note->end*samplerate;
			int notelength = cutoff-offset;
			int p0 = note->preutter;
			int p1 = p0+note->voiced;
			int p2 = note->samples_count;
			int coda_length = p2-p1;
			for(int i=0;i<p0;i++)
			{
				if(i+offset >= 0 && i+offset < song_length) ret[i+offset]=note->samples[i];
			}
			#ifdef DEBUG_INPUT
			for(int i=p0;i<p1;i++)
			{
				ret[i+offset]=note->samples[i];
			}
			for(int i=p1;i<p2;i++)
			{
				ret[i+offset]=note->samples[i];
			}
			fprintf(stderr,"silence=%i\n",notelength-note->samples_count);
			#else
			float voiced_input = note->cutoff*1.0/samplerate;
			// The note's own lead-in, not the last note's: with the last note's, a song ending on "ta" or "chang" cut
			// every note short by that lead-in and left a gap after each (the original code read the global).
			float voiced_output = (note->end-note->start)-(coda_length+p0)*1.0/samplerate;

			// Stretch only the vowel. Quiet voiced sounds around it ("m", "n", "l", "th" in "the") keep their spoken
			// length: on high notes they are much quieter (their low resonance sits below the note's pitch), and
			// stretched with the vowel they became a long near-silence at the start of the note.
			int nucleus_start = 0, nucleus_end = 0;
			float x[4], y[4];
			int n = 0;
			if(tn_fnds_find_nucleus(note,NUCLEUS_DB,&nucleus_start,&nucleus_end) && voiced_output > voiced_input)
			{
				float onset = nucleus_start*1.0/samplerate;
				float tail = (note->cutoff-nucleus_end)*1.0/samplerate;
				x[n] = 0; y[n] = 0; n++;
				if(nucleus_start > 0) { x[n] = onset; y[n] = onset; n++; }
				if(nucleus_end < note->cutoff) { x[n] = voiced_output-tail; y[n] = nucleus_end*1.0/samplerate; n++; }
				x[n] = voiced_output; y[n] = voiced_input; n++;
			}
			else
			{
				float point1 = 0.001*40;
				x[n] = 0; y[n] = 0; n++;
				if(point1<voiced_input && point1<voiced_output) { x[n] = point1; y[n] = point1; n++; }
				x[n] = voiced_output; y[n] = voiced_input; n++;
			}
			int coda_start = voiced_output > 0 ? tn_fnds_synth(note,x,y,n,ret,song_length) : 0;
			if(nucleus_start > 0 && coda_start > nucleus_start) lift_onset(note,nucleus_start,nucleus_end,ret+offset+p0,song_length-offset-p0);

			for(int i=p1;i<p2;i++)
			{
				int at = i+offset-p1+p0+coda_start;
				if(at >= 0 && at < song_length) ret[at]=note->samples[i];
			}
			#endif
		}
	}
	
	return ret;
}
