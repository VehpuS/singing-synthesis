// SPDX-License-Identifier: GPL-3.0-only
//
// The sound library that MuseScore Studio loads. MuseScore plays Muse Sounds through a library with these functions
// (framework/musesampler/internal/libhandler.h), and loads whichever one MUSESAMPLER_PATH names. It tells the library
// each instrument's notes and, since 4.6, its lyrics, so singing voices fit in the same place.
#include <cstdlib>
#include <cstring>
#include <memory>
#include <mutex>
#include <string>
#include <vector>

#include <dlfcn.h>

#include "api_types.h"
#include "sampler.h"

#define EXPORT extern "C" __attribute__((visibility("default")))

namespace {

struct Instrument {
    int id;
    const char* name;
    const char* pack;
    const char* category;
    /// The kind of part that gets this sound by itself when a score uses the Muse Sounds profile, as MuseScore names it
    /// (engraving/playback/mapping/voicessetupdataresolver.cpp). It has to match exactly, and an instrument has one.
    const char* part;
    const char* voice; // plan.ts
    /// Brings the voices to about the same loudness, and about MuseScore's own sounds'.
    double gain;
};

// The ids are saved in scores, so they never change.
const Instrument INSTRUMENTS[] = {
    { 77410001, "Air", "OddVoices", "Voices", "voices.choir", "air", 1.75 },
    { 77410002, "Cicada", "OddVoices", "Voices", "", "cicada", 1 },
    { 77410003, "Quake", "OddVoices", "Voices", "", "quake", 1 },
    { 77410011, "Sinsy", "Sinsy", "Voices", "", "sinsy", 0.4 },
    // A sound for each part of a choir, so that a score's parts are given one that suits them: Air is an alto, Cicada a
    // baritone and Quake a bass.
    { 77410101, "Soprano (Air)", "OddVoices", "Choir parts", "voices.choir.soprano", "air", 1.75 },
    { 77410102, "Alto (Air)", "OddVoices", "Choir parts", "voices.choir.alto", "air", 1.75 },
    { 77410103, "Contralto (Air)", "OddVoices", "Choir parts", "voices.choir.contra_alto", "air", 1.75 },
    { 77410104, "Countertenor (Air)", "OddVoices", "Choir parts", "voices.choir.counter_tenor", "air", 1.75 },
    { 77410105, "Tenor (Cicada)", "OddVoices", "Choir parts", "voices.choir.tenor", "cicada", 1 },
    { 77410106, "Baritone (Cicada)", "OddVoices", "Choir parts", "voices.choir.baritone", "cicada", 1 },
    { 77410107, "Bass (Quake)", "OddVoices", "Choir parts", "voices.choir.bass", "quake", 1 },
    { 77410108, "Women (Air)", "OddVoices", "Choir parts", "voices.choir.female", "air", 1.75 },
    { 77410109, "Men (Cicada)", "OddVoices", "Choir parts", "voices.choir.male", "cicada", 1 },
};

const Instrument* instrumentWithId(int id)
{
    for (const Instrument& instrument : INSTRUMENTS) if (instrument.id == id) return &instrument;
    return nullptr;
}

void (*s_log)(ms_ErrorLevel, const char*) = nullptr;
std::shared_ptr<Singers> s_singers;
std::mutex s_mutex;

void log(ms_ErrorLevel level, const std::string& text)
{
    if (s_log) s_log(level, text.c_str());
}

/// The directory this library is in, which holds the singer and its data too.
std::string ownDirectory()
{
    Dl_info info;
    if (!dladdr(reinterpret_cast<const void*>(&ownDirectory), &info) || !info.dli_fname) return ".";
    const std::string path = info.dli_fname;
    const size_t slash = path.rfind('/');
    return slash == std::string::npos ? "." : path.substr(0, slash);
}

std::shared_ptr<Singers> singers()
{
    std::lock_guard lock(s_mutex);
    if (!s_singers) {
        s_singers = std::make_shared<Singers>(ownDirectory(), [](const std::string& text) { log(ms_ErrorLevel_Error, text); });
    }
    return s_singers;
}

/// MuseScore walks a list with "next" until it gets null, and never frees it.
struct InstrumentList {
    std::vector<const Instrument*> instruments;
    size_t next = 0;
};

const Instrument& instrumentOf(void* instrument) { return *static_cast<const Instrument*>(instrument); }
Sampler& samplerOf(void* sampler) { return *static_cast<Sampler*>(sampler); }
Track& trackOf(void* track) { return *static_cast<Track*>(track); }

double pitchOf(int pitch, int cents) { return pitch + cents / 100.0; }

} // namespace

// The library

// The interface's version, not this library's. Version 0.106 has every function that MuseScore 4.7 and its next release
// use. A higher number than Muse Sounds has keeps MuseScore from offering to update this library to Muse Sounds.
EXPORT int ms_get_version_major() { return 0; }
EXPORT int ms_get_version_minor() { return 999; }
EXPORT int ms_get_version_revision() { return 0; }
EXPORT int ms_get_version_build_number() { return 1; }

EXPORT ms_Result ms_init_2() { return ms_Result_OK; }
EXPORT ms_InitResult ms_init_3() { return ms_InitResult_OK; }
EXPORT ms_Result ms_deinit()
{
    std::lock_guard lock(s_mutex);
    s_singers.reset();
    s_log = nullptr;
    return ms_Result_OK;
}
EXPORT ms_Result ms_disable_reverb() { return ms_Result_OK; }
EXPORT void ms_set_logging_callback(void (*callback)(ms_ErrorLevel, const char*)) { s_log = callback; }
EXPORT ms_Result ms_reload_all_instruments() { return ms_Result_OK; }

// Its instruments

EXPORT void* ms_get_instrument_list()
{
    static thread_local InstrumentList list;
    list = {};
    for (const Instrument& instrument : INSTRUMENTS) list.instruments.push_back(&instrument);
    return &list;
}

EXPORT void* ms_get_matching_instrument_list(const char* part, const char* /*musicXmlSound*/)
{
    static thread_local InstrumentList list;
    list = {};
    for (const Instrument& instrument : INSTRUMENTS) {
        if (*instrument.part && std::strcmp(instrument.part, part) == 0) list.instruments.push_back(&instrument);
    }
    return &list;
}

EXPORT void* ms_InstrumentList_get_next(void* instruments)
{
    auto& list = *static_cast<InstrumentList*>(instruments);
    return list.next < list.instruments.size() ? const_cast<Instrument*>(list.instruments[list.next++]) : nullptr;
}

EXPORT int ms_Instrument_get_id(void* instrument) { return instrumentOf(instrument).id; }
EXPORT const char* ms_Instrument_get_name(void* instrument) { return instrumentOf(instrument).name; }
EXPORT const char* ms_Instrument_get_category(void* instrument) { return instrumentOf(instrument).category; }
EXPORT const char* ms_Instrument_get_pack_name(void* instrument) { return instrumentOf(instrument).pack; }
EXPORT const char* ms_Instrument_get_vendor_name(void*) { return "MusicXML Singer"; }
EXPORT const char* ms_Instrument_get_info_json(void*) { return "{}"; }
EXPORT const char* ms_Instrument_get_musicxml_sound(void*) { return "voice.vocals"; }
EXPORT const char* ms_Instrument_get_mpe_sound(void* instrument) { return instrumentOf(instrument).part; }
EXPORT float ms_Instrument_get_reverb_level(void*) { return 15; }
EXPORT bool ms_Instrument_is_online(void*) { return false; }

// Each instrument has one sound, which MuseScore takes an empty list for.
EXPORT void* ms_Instrument_get_preset_list(void*) { return nullptr; }
EXPORT const char* ms_PresetList_get_next(void*) { return nullptr; }
EXPORT const char* ms_get_text_articulations(int, const char*) { return ""; }
EXPORT const char* ms_get_drum_mapping(int) { return nullptr; }

// A sampler: one instrument of the score

EXPORT void* ms_MuseSampler_create() { return new Sampler(singers()); }
EXPORT void ms_MuseSampler_destroy(void* sampler) { delete static_cast<Sampler*>(sampler); }

EXPORT ms_Result ms_MuseSampler_init(void* sampler, double sampleRate, int /*blockSize*/, int /*channels*/)
{
    samplerOf(sampler).setSampleRate(sampleRate);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_init_2(void* sampler, double sampleRate, int blockSize, int channels)
{
    return ms_MuseSampler_init(sampler, sampleRate, blockSize, channels);
}

EXPORT void ms_MuseSampler_set_score_id(void*, const char*) {}

// Its tracks: one for each voice of each staff

EXPORT void* ms_MuseSampler_add_track(void* sampler, int instrumentId)
{
    const Instrument* instrument = instrumentWithId(instrumentId);
    return instrument ? samplerOf(sampler).addTrack(instrument->voice, instrument->gain) : nullptr;
}
EXPORT ms_Result ms_MuseSampler_clear_track(void* sampler, void* track)
{
    samplerOf(sampler).clearTrack(&trackOf(track));
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_finalize_track(void* sampler, void* track)
{
    samplerOf(sampler).finishTrack(&trackOf(track));
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_finalize_score(void*) { return ms_Result_OK; }

EXPORT ms_Result ms_MuseSampler_add_track_note_event_6(void*, void* track, ms_NoteEvent_5 note, long long& id)
{
    std::vector<Note>& notes = trackOf(track).notes;
    id = static_cast<long long>(notes.size());
    const int shortened = ms_NoteArticulation_Staccato | ms_NoteArticulation_Staccatissimo;
    notes.push_back({ note._location_us, note._duration_us, pitchOf(note._pitch, note._offset_cents),
        (note._articulation & shortened) != 0 });
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_track_syllable_event_2(void*, void* track, ms_SyllableEvent2 syllable)
{
    trackOf(track).syllables[syllable._position_us] = { syllable._text, syllable._hyphened_to_next };
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_track_dynamics_event_2(void*, void* track, ms_DynamicsEvent_2 dynamic)
{
    trackOf(track).dynamics[dynamic._location_us] = dynamic._value;
    return ms_Result_OK;
}

// What the voices don't do: they take the notes without it.
EXPORT ms_Result ms_MuseSampler_add_track_pedal_event_2(void*, void*, ms_PedalEvent_2) { return ms_Result_OK; }
EXPORT ms_Result ms_MuseSampler_add_pitch_bend(void*, void*, ms_PitchBendInfo) { return ms_Result_OK; }
EXPORT ms_Result ms_MuseSampler_add_vibrato(void*, void*, ms_VibratoInfo) { return ms_Result_OK; }
EXPORT ms_Result ms_MuseSampler_add_track_text_articulation_event(void*, void*, ms_TextArticulationEvent) { return ms_Result_OK; }
EXPORT ms_PresetChange ms_MuseSampler_create_preset_change(void*, void*, long long) { return 0; }
EXPORT ms_Result ms_MuseSampler_add_preset(void*, void*, ms_PresetChange, const char*) { return ms_Result_OK; }
EXPORT int ms_MuseSampler_is_ranged_articulation(ms_NoteArticulation) { return 0; }
EXPORT ms_Result ms_MuseSampler_add_track_event_range_start(void*, void*, int, ms_NoteArticulation) { return ms_Result_OK; }
EXPORT ms_Result ms_MuseSampler_add_track_event_range_end(void*, void*, int, ms_NoteArticulation) { return ms_Result_OK; }

// Playing

EXPORT void ms_MuseSampler_set_position(void* sampler, long long samples) { samplerOf(sampler).setPosition(samples); }
EXPORT void ms_MuseSampler_set_playing(void* sampler, int isPlaying) { samplerOf(sampler).setPlaying(isPlaying != 0); }
EXPORT bool ms_MuseSampler_ready_to_play(void* sampler) { return samplerOf(sampler).isReady(); }
EXPORT ms_Result ms_MuseSampler_process(void* sampler, ms_OutputBuffer buffer, long long position)
{
    samplerOf(sampler).process(buffer._channels, buffer._num_channels, buffer._num_data_pts, position);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_all_notes_off(void* sampler)
{
    samplerOf(sampler).stopAuditions();
    return ms_Result_OK;
}

// Exporting audio

EXPORT ms_Result ms_MuseSampler_start_offline_mode(void* sampler, double sampleRate)
{
    samplerOf(sampler).startOffline(sampleRate);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_stop_offline_mode(void* sampler)
{
    samplerOf(sampler).stopOffline();
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_process_offline(void* sampler, ms_OutputBuffer buffer)
{
    samplerOf(sampler).processOffline(buffer._channels, buffer._num_channels, buffer._num_data_pts);
    return ms_Result_OK;
}

// Notes heard while the score is written

EXPORT ms_Result ms_MuseSampler_start_audition_note_5(void* sampler, void* track, ms_AuditionStartNoteEvent_5 note)
{
    samplerOf(sampler).startAudition(&trackOf(track), pitchOf(note._pitch, note._offset_cents),
        note._active_syllable ? note._active_syllable : "", note._dynamics);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_stop_audition_note(void* sampler, void* track, ms_AuditionStopNoteEvent note)
{
    samplerOf(sampler).stopAudition(&trackOf(track), note._pitch);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_audition_cc_event(void*, void*, int, float) { return ms_Result_OK; }

// Muse Sounds' online voices report their progress through these. Ours are sung on this computer.
EXPORT void ms_MuseSampler_set_rendering_state_changed_callback_2(void*, void (*)(void*, void*, int), void*) {}
EXPORT ms_RenderRangeInfo2 ms_RenderProgressInfo2_get_next(void*) { return {}; }
EXPORT void ms_MuseSampler_set_auto_render_interval(void*, double) {}
EXPORT void ms_MuseSampler_trigger_render(void*) {}
EXPORT void ms_MuseSampler_clear_online_cache(void*) {}
EXPORT void ms_MuseSampler_set_lazy_render(void*, bool) {}
