/*
 * SPDX-License-Identifier: GPL-3.0+
 * 
 * Copyright (C) 2008 to 2011 Masanori Morise
 * Copyright (C) 2008 to 2011（ZteerのUTAU関連物置き場）
 *
 * This program is free software; you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program; if not, see: <http://www.gnu.org/licenses/>.
 *
 * From Sinsy-NG's eSpeak NG fork (synthesize_with_sinsy/synthesisSoftware/libespeak-NG), with these fixes:
 * getPulseLocations() could stop moving on a stretch with no positive sample (a creaky or glottal-stop vowel, such
 * as Vietnamese "bạn") and loop forever; the cutoff read before the pulse list when it held under five pulses; and
 * copyIn() read the pulse before the first one (pulseLocations[-1]), so a note could differ between builds.
 * Since then (sinsy-languages L.4) the pulses sit on eSpeak's exact period instead of being searched for one by one,
 * and tn_fnds_find_nucleus() finds the vowel, which ecantorix.c stretches alone.
 */
 
#include "config.h"

#include <ctype.h>
#include <errno.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "sinsy_ng.h"
#include <espeak-ng/speak_lib.h>
#include <espeak-ng/encoding.h>

#include "ecantorix.h"
#include "tn_fnds.h"


//input
static float* tn_fnds_input;
static float tn_fnds_midi_pitch;
static int tn_fnds_input_length;
extern int samplerate;

void window(float *wav, int length)
{
    int i;
    for(i = 0;i < length; i++)
    {
			wav[i] = wav[i] * (0.5 - 0.5*cos(2.0*M_PI*(float)(i+1)/((float)(length+1))));
    }
}
void agc(float *wav, int length)
{
    float maxValue = 0;
    int i;
    for(i = 0;i < length; i++)
    {
        if(fabs(wav[i])>maxValue) maxValue=fabs(wav[i]); 
    }
    if(maxValue>0.5)
    {
        for(i = 0;i < length; i++)
        {
            wav[i]/=maxValue;
            wav[i]*=0.5; 
        }
    }
}

void printmax(float *wav, int length,char* label) //for debugging
{
    float maxValue = 0;
    int i;
    for(i = 0;i < length; i++)
    {
        if(fabs(wav[i])>maxValue) maxValue=fabs(wav[i]); 
    }
    fprintf(stderr,"max %s = %f\n",label,maxValue);
   
}

float interp_linear(float* x,float* y,int nx,float ref)
{
    int i;
    for(i=0; i<nx-1; i++)
    {
        if(ref>=x[i] && ref <= x[i+1])
        {
            float x1=x[i];
            float x2=x[i+1];
            float tmp = (ref-x1)/(x2-x1);
            return y[i]*(1-tmp)+y[i+1]*tmp;
        }
    }
    fprintf(stderr,"INTERP_LINEAR: out of range\n");
    return NAN;
}

float copyIn(float* buffera,float* bufferb,int buffer_length,int* pulseLocations,int pCount,float pos)
{
    
    int i,j;
    int found = -1;
    int ref = pos*samplerate;
    int pulse0 = 0;
    for(i=1;i<pCount-1;i++)
    {
        if(pulseLocations[i-1]<=ref && pulseLocations[i] > ref) {found = i; break;}
    }
    if(ref<pulseLocations[0])
    {
		found = 0;
		pulse0 = 1;
	}
    if(found>=0)
    {
        int previous = found > 0 ? pulseLocations[found-1] : pulseLocations[0];
        //fprintf(stderr,"copyIn %i %i %i %i\n",pulseLocations[found-1],pulseLocations[found],ref,tn_fnds_input_length);
        for(i=0;i<buffer_length;i++)
        {
            j = i - buffer_length/2 + previous;
            if(j>0 && j<tn_fnds_input_length) buffera[i] = tn_fnds_input[j];
            else buffera[i] = 0;
        }
        for(i=0;i<buffer_length;i++)
        {
            j = i - buffer_length/2 + pulseLocations[found];
            if(j>0 && j<tn_fnds_input_length) bufferb[i] = tn_fnds_input[j];
            else bufferb[i] = 0;
        }
        if(pulse0) return 0.5;
        float zz = previous-pulseLocations[found];
        float nn = previous-ref;
        return (nn/zz);
        
    }
    fprintf(stderr,"copy in failed lastPulseLocationIs=%i ref=%i\n",pulseLocations[pCount-2],ref);
    #if 0
    for(i=0;i<pCount-1;i++)
    {
        fprintf(stderr,"ploc: %i ref: %i\n",pulseLocations[i],ref);
    }
    #endif
    return 2.0;
}

void ola_agc(float* output_buffer,int output_buffer_length,float* buffer,int buffer_length,int pos)
{
    int i,j;
    int overflow_counter = 0;
    float max_pos=0;
    float max_neg=0;
    
    for(int i=0;i<buffer_length;i++)
    {
         j = i - buffer_length/2 + pos;
         if(j>0 && j<output_buffer_length) { 
			 output_buffer[j] += buffer[i];
			 if(fabs(output_buffer[j])>0.5) {;
				 if(output_buffer[j] > 0 &&  output_buffer[j]>max_pos) max_pos =  output_buffer[j];
				 if(output_buffer[j] < 0 && -output_buffer[j]>max_neg) max_neg = -output_buffer[j];
				 overflow_counter++;
			 }
		 }
    }
    if(overflow_counter==0) return;
    for(int i=0;i<buffer_length;i++)
    {
         j = i - buffer_length/2 + pos;
         if(j>0 && j<output_buffer_length) {
			 if(output_buffer[j]>0 && max_pos>0) {output_buffer[j]/=max_pos; output_buffer[j]*=0.5; } 
			 if(output_buffer[j]<0 && max_neg>0) {output_buffer[j]/=max_neg; output_buffer[j]*=0.5; }
			 
		 }
	}
    
}

// eSpeak sings each note at one steady pitch (espeak_ng_SetConstF0 in ecantorix.c) and its wave phase runs on without
// a reset through a voiced stretch (wavegen.c resets it only on silence), so the glottal pulses fall exactly one period
// apart. The period is eSpeak's own: a 32-bit phase advanced by (pitch >> 7) * (0x8000000 / samplerate) per sample.
static double espeakPeriod(float f0)
{
    int pitch = (int)lround(f0) << 12;
    double phaseinc = (double)(pitch >> 7) * (0x8000000 / samplerate);
    return phaseinc > 0 ? 4294967296.0 / phaseinc : samplerate / f0;
}

// Pulse locations on that grid, at the phase where the wave is highest on average. The search for each pulse's peak
// near the last one (the original UTAU code) picked a second peak inside the period on high notes, where the period
// is only a few dozen samples, so neighbouring grains came from different points in the cycle and cancelled out.
int getPulseLocations(double period,int* pulseLocations)
{
    int last = tn_fnds_input_length - (int)(period + 0.5);
    if(last < 1) last = 1;
    int phases = (int)ceil(period);
    int bestPhase = 0;
    double bestSum = -1e30;
    for(int phase=0; phase<phases; phase++)
    {
        double sum = 0;
        for(double pos=phase; pos<last; pos+=period) sum += tn_fnds_input[(int)(pos+0.5) < tn_fnds_input_length ? (int)(pos+0.5) : tn_fnds_input_length-1];
        if(sum > bestSum) { bestSum = sum; bestPhase = phase; }
    }
    int pCount = 0;
    for(double pos=bestPhase; pos<last || pCount==0; pos+=period)
    {
        if(pulseLocations) pulseLocations[pCount] = (int)(pos+0.5);
        pCount++;
    }
    return pCount;
}

void tn_fnds_find_pulse_locations(ecantorix_note_t* note,int debug)
{
	tn_fnds_input =        &note->samples[note->preutter];
	tn_fnds_input_length = note->voiced;
	tn_fnds_midi_pitch   = note->f0;
	
	int T0 = (int)((samplerate / tn_fnds_midi_pitch)+0.5);
	double period = espeakPeriod(tn_fnds_midi_pitch);
	int pCount=getPulseLocations(period,0);
    int* pulseLocations = malloc(sizeof(int)*pCount);
    getPulseLocations(period,pulseLocations);
    
    int cutoff = (pCount >= 5 ? pulseLocations[pCount-5] : pulseLocations[0]) + T0;//skip the last few pulses
    if(cutoff>=tn_fnds_input_length) cutoff=tn_fnds_input_length;
    
    //fprintf(stderr,"tn_fnds: cutoff=%i\n",cutoff);
    
    note->pCount=pCount;
    note->pulseLocations=pulseLocations;
    note->cutoff=cutoff;
    
    if(debug)
    {
    for(int i=0;i<tn_fnds_input_length;i++)
    {
        tn_fnds_input[i]*=0.5;
    }
    for(int i=0;i<pCount;i++)
    {
       tn_fnds_input[pulseLocations[i]] = 1;
    }
	}   
}

int tn_fnds_synth(ecantorix_note_t* note,float* x,float* y,int n,float* obuffer,int obuffer_length)
{
	tn_fnds_input =        &note->samples[note->preutter];
	tn_fnds_input_length = note->voiced;
	tn_fnds_midi_pitch   = note->f0;
	
	
	int T0 = (int)((samplerate / tn_fnds_midi_pitch)+0.5);
	
	float x_end = x[n-1];
	
	int offset = note->start*samplerate;
    float* output = &obuffer[offset+note->preutter];
	int output_length = x_end*samplerate;
	
	float currentTime = 0;
    float currentIndex = 0;
    float* buffer = malloc(sizeof(float)*T0*2);
    float* buffera = malloc(sizeof(float)*T0*2);
    float* bufferb = malloc(sizeof(float)*T0*2);
    while(currentTime<x_end)
    {
        currentTime += 1.0/tn_fnds_midi_pitch;
        currentIndex = currentTime*samplerate;
        
        if(currentTime>=x_end) break;
        
        float pos = interp_linear(x,y,n,currentTime);
        
        int t = (int)currentIndex;
        memset(bufferb,0,sizeof(float)*T0*2);
        memset(buffera,0,sizeof(float)*T0*2);
        float interp = copyIn(buffera,bufferb,T0*2,note->pulseLocations,note->pCount,pos);
        for(int i=0;i<T0*2;i++)
        {
            buffer[i]=buffera[i]*(1-interp)+bufferb[i]*interp;
        }
        window(buffer,T0*2);
        agc(buffer,T0*2);
        
        ola_agc(output,output_length,buffer,T0*2,t);
    }
    for(int i=0;i<output_length;i++)
    {
		output[i] *= note->max_gain;	
	}
    
    return output_length;
}

int tn_fnds_find_nucleus(ecantorix_note_t* note,float db,int* start,int* end)
{
    float* input = &note->samples[note->preutter];
    int n = 0; // pulse periods that end before the cutoff
    while(n+1 < note->pCount && note->pulseLocations[n+1] <= note->cutoff) n++;
    if(n < 2) return 0;
    float* energy = malloc(sizeof(float)*n);
    for(int k=0;k<n;k++)
    {
        double sum = 0;
        for(int i=note->pulseLocations[k];i<note->pulseLocations[k+1];i++) sum += input[i]*input[i];
        energy[k] = sum/(note->pulseLocations[k+1]-note->pulseLocations[k]);
    }
    // Smoothed over about 20 ms, so a click at the start or a dip inside a diphthong doesn't split the vowel.
    int half = (int)(0.01*note->f0);
    float* smooth = malloc(sizeof(float)*n);
    int peakAt = 0;
    for(int k=0;k<n;k++)
    {
        double sum = 0; int count = 0;
        for(int j=k-half;j<=k+half;j++) if(j>=0 && j<n) { sum += energy[j]; count++; }
        smooth[k] = sum/count;
        if(smooth[k] > smooth[peakAt]) peakAt = k;
    }
    // The stretch of periods around the loudest one that stay within db of it.
    float floor = smooth[peakAt]*powf(10.0f,-db/10.0f);
    int first = peakAt, last = peakAt;
    while(first > 0 && smooth[first-1] >= floor) first--;
    while(last < n-1 && smooth[last+1] >= floor) last++;
    int ok = smooth[peakAt] > 0;
    free(energy);
    free(smooth);
    if(!ok) return 0;
    *start = note->pulseLocations[first];
    *end = note->pulseLocations[last+1];
    return *end > *start;
}
