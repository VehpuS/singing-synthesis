// Stand-in for libsamplerate: linear-interpolation stand-in for libsamplerate's src_simple (unused unless "resample" is set).
#pragma once
#define SRC_SINC_BEST_QUALITY 0
typedef struct { const float* data_in; float* data_out; long input_frames, output_frames, input_frames_used, output_frames_gen; int end_of_input; double src_ratio; } SRC_DATA;
static int src_simple(SRC_DATA* d, int, int) {
    for (long i = 0; i < d->output_frames; i++) {
        double p = i / d->src_ratio; long k = (long)p; double t = p - k;
        float a = k < d->input_frames ? d->data_in[k] : 0, b = k + 1 < d->input_frames ? d->data_in[k + 1] : a;
        d->data_out[i] = (float)(a + (b - a) * t);
    }
    d->output_frames_gen = d->output_frames; return 0;
}
