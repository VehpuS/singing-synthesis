void tn_fnds_find_pulse_locations(ecantorix_note_t* note,int debug);

int tn_fnds_synth(ecantorix_note_t* note,float* x,float* y,int n,float* buffer,int buffer_size);

// The loud part of the note's voiced stretch (its vowel), in samples from the stretch's start: from the first to the
// end of the last pulse period within `db` dB of the loudest one, up to the cutoff. Returns 0 when there is none.
int tn_fnds_find_nucleus(ecantorix_note_t* note,float db,int* start,int* end);
