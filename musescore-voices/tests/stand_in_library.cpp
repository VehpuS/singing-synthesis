// SPDX-License-Identifier: GPL-3.0-only
//
// Stands in for Muse Sounds' own library in the tests, which can't have that one. It has the functions of version
// 0.105 and three instruments that play plain sine tones. Every handle it gets must be one it gave, so a call for one
// of the voices that ends up here, or one of its own that is changed on the way, stops the test.
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <iterator>
#include <memory>
#include <vector>

#include "../src/api_types.h"

#define EXPORT extern "C" __attribute__((visibility("default")))

namespace {
struct Instrument { int id; const char* name; const char* part; bool isOnline; };
Instrument INSTRUMENTS[] = {
    { 11, "Stand-in piano", "keyboard.piano", false },
    { 12, "Stand-in choir", "voices.choir.soprano", false },
    { 13, "Stand-in singer", "", true },
};

void fail(const char* what)
{
    std::printf("FAIL the other library got a wrong %s\n", what);
    std::fflush(stdout);
    std::_Exit(3);
}

struct List { int magic = 1001; size_t next = 0; };
struct Track { int magic = 1002; std::vector<ms_NoteEvent_5> notes; int syllables = 0; };
struct Sampler {
    int magic = 1003;
    std::vector<std::unique_ptr<Track>> tracks;
    double sampleRate = 0;
    long long position = 0;
    bool isPlaying = false;
    void (*callback)(void*, void*, int) = nullptr;
    void* data = nullptr;
};

template<typename Kind>
Kind& checked(void* handle, const char* what)
{
    if (!handle || static_cast<Kind*>(handle)->magic != Kind().magic) fail(what);
    return *static_cast<Kind*>(handle);
}
Sampler& samplerOf(void* sampler) { return checked<Sampler>(sampler, "sampler"); }
Track& trackOf(void* track) { return checked<Track>(track, "track"); }
Instrument& instrumentOf(void* instrument)
{
    for (Instrument& own : INSTRUMENTS) if (&own == instrument) return own;
    fail("instrument");
    return INSTRUMENTS[0];
}

void play(Sampler& sampler, ms_OutputBuffer buffer, long long position)
{
    for (int i = 0; i < buffer._num_data_pts; i++) {
        const double time = double(position + i) / sampler.sampleRate;
        double sum = 0;
        for (const auto& track : sampler.tracks) for (const ms_NoteEvent_5& note : track->notes) {
            const double from = note._location_us / 1e6;
            if (time < from || time >= from + note._duration_us / 1e6) continue;
            sum += 0.1 * std::sin(2 * M_PI * 440 * std::pow(2, (note._pitch - 69) / 12.0) * time);
        }
        for (int channel = 0; channel < buffer._num_channels; channel++) buffer._channels[channel][i] = float(sum);
    }
}
} // namespace

EXPORT int ms_get_version_major() { return 0; }
EXPORT int ms_get_version_minor() { return std::getenv("STAND_IN_IS_NEW") ? 106 : 105; }
EXPORT int ms_get_version_revision() { return 3; }
EXPORT int ms_get_version_build_number() { return 42; }
EXPORT ms_Result ms_init_2() { return std::getenv("STAND_IN_FAILS") ? ms_Result_Error : ms_Result_OK; }
EXPORT ms_InitResult ms_init_3() { return std::getenv("STAND_IN_FAILS") ? ms_InitResult_ReceiptRejected : ms_InitResult_OK; }
EXPORT ms_Result ms_deinit() { return ms_Result_OK; }
EXPORT ms_Result ms_disable_reverb() { return ms_Result_OK; }
EXPORT void ms_set_logging_callback(void (*)(ms_ErrorLevel, const char*)) {}
EXPORT ms_Result ms_reload_all_instruments() { return ms_Result_OK; }

EXPORT void* ms_get_instrument_list() { return new List; }
EXPORT void* ms_get_matching_instrument_list(const char*, const char*) { return new List; }
EXPORT void* ms_InstrumentList_get_next(void* instruments)
{
    List& list = checked<List>(instruments, "list");
    if (list.next < std::size(INSTRUMENTS)) return &INSTRUMENTS[list.next++];
    list.magic = 0; // Asking an ended list again would be a mistake, as it may be gone.
    return nullptr;
}
EXPORT int ms_Instrument_get_id(void* instrument) { return instrumentOf(instrument).id; }
EXPORT const char* ms_Instrument_get_name(void* instrument) { return instrumentOf(instrument).name; }
EXPORT const char* ms_Instrument_get_category(void* instrument) { instrumentOf(instrument); return "Tones"; }
EXPORT const char* ms_Instrument_get_pack_name(void* instrument) { instrumentOf(instrument); return "Tones"; }
EXPORT const char* ms_Instrument_get_vendor_name(void* instrument) { instrumentOf(instrument); return "Stand-in"; }
EXPORT const char* ms_Instrument_get_info_json(void* instrument) { instrumentOf(instrument); return "{}"; }
EXPORT const char* ms_Instrument_get_musicxml_sound(void* instrument) { instrumentOf(instrument); return ""; }
EXPORT const char* ms_Instrument_get_mpe_sound(void* instrument) { return instrumentOf(instrument).part; }
EXPORT float ms_Instrument_get_reverb_level(void* instrument) { instrumentOf(instrument); return 20; }
EXPORT bool ms_Instrument_is_online(void* instrument) { return instrumentOf(instrument).isOnline; }
EXPORT void* ms_Instrument_get_preset_list(void* instrument) { instrumentOf(instrument); return new List; }
EXPORT const char* ms_PresetList_get_next(void* presets) { return checked<List>(presets, "list of presets").next++ ? nullptr : "plain"; }
EXPORT const char* ms_get_text_articulations(int, const char*) { return ""; }
EXPORT const char* ms_get_drum_mapping(int) { return nullptr; }

EXPORT void* ms_MuseSampler_create() { return new Sampler; }
EXPORT void ms_MuseSampler_destroy(void* sampler) { samplerOf(sampler).magic = 0; }
EXPORT ms_Result ms_MuseSampler_init_2(void* sampler, double sampleRate, int, int)
{
    samplerOf(sampler).sampleRate = sampleRate;
    return ms_Result_OK;
}
EXPORT void* ms_MuseSampler_add_track(void* sampler, int id)
{
    for (const Instrument& own : INSTRUMENTS) if (own.id == id) {
        samplerOf(sampler).tracks.push_back(std::make_unique<Track>());
        return samplerOf(sampler).tracks.back().get();
    }
    return nullptr;
}
EXPORT ms_Result ms_MuseSampler_clear_track(void* sampler, void* track)
{
    samplerOf(sampler);
    trackOf(track).notes.clear();
    trackOf(track).syllables = 0;
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_finalize_track(void* sampler, void* track)
{
    // Reports as an online voice does: a list of one stretch, with the syllables as its length to check by.
    Sampler& own = samplerOf(sampler);
    if (own.callback) own.callback(own.data, &trackOf(track), 1);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_track_note_event_6(void* sampler, void* track, ms_NoteEvent_5 note, long long& id)
{
    samplerOf(sampler);
    id = static_cast<long long>(trackOf(track).notes.size()) + 500;
    trackOf(track).notes.push_back(note);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_track_syllable_event_2(void* sampler, void* track, ms_SyllableEvent2)
{
    samplerOf(sampler);
    trackOf(track).syllables++;
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_track_dynamics_event_2(void* sampler, void* track, ms_DynamicsEvent_2)
{
    samplerOf(sampler), trackOf(track);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_track_pedal_event_2(void* sampler, void* track, ms_PedalEvent_2)
{
    samplerOf(sampler), trackOf(track);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_pitch_bend(void* sampler, void* track, ms_PitchBendInfo)
{
    samplerOf(sampler), trackOf(track);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_vibrato(void* sampler, void* track, ms_VibratoInfo)
{
    samplerOf(sampler), trackOf(track);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_track_text_articulation_event(void* sampler, void* track, ms_TextArticulationEvent)
{
    samplerOf(sampler), trackOf(track);
    return ms_Result_OK;
}
EXPORT ms_PresetChange ms_MuseSampler_create_preset_change(void* sampler, void* track, long long)
{
    samplerOf(sampler), trackOf(track);
    return 7;
}
EXPORT ms_Result ms_MuseSampler_add_preset(void* sampler, void* track, ms_PresetChange change, const char*)
{
    samplerOf(sampler), trackOf(track);
    if (change != 7) fail("preset change");
    return ms_Result_OK;
}
EXPORT int ms_MuseSampler_is_ranged_articulation(ms_NoteArticulation articulation) { return articulation == ms_NoteArticulation_Slur; }
EXPORT ms_Result ms_MuseSampler_add_track_event_range_start(void* sampler, void* track, int, ms_NoteArticulation)
{
    samplerOf(sampler), trackOf(track);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_track_event_range_end(void* sampler, void* track, int, ms_NoteArticulation)
{
    samplerOf(sampler), trackOf(track);
    return ms_Result_OK;
}

EXPORT void ms_MuseSampler_set_position(void* sampler, long long samples) { samplerOf(sampler).position = samples; }
EXPORT void ms_MuseSampler_set_playing(void* sampler, int isPlaying) { samplerOf(sampler).isPlaying = isPlaying != 0; }
EXPORT bool ms_MuseSampler_ready_to_play(void* sampler) { samplerOf(sampler); return true; }
EXPORT ms_Result ms_MuseSampler_process(void* sampler, ms_OutputBuffer buffer, long long position)
{
    Sampler silent;
    silent.sampleRate = samplerOf(sampler).sampleRate;
    play(samplerOf(sampler).isPlaying ? samplerOf(sampler) : silent, buffer, position);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_all_notes_off(void* sampler) { samplerOf(sampler); return ms_Result_OK; }
EXPORT ms_Result ms_MuseSampler_start_offline_mode(void* sampler, double sampleRate)
{
    samplerOf(sampler).sampleRate = sampleRate;
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_stop_offline_mode(void* sampler) { samplerOf(sampler); return ms_Result_OK; }
EXPORT ms_Result ms_MuseSampler_process_offline(void* sampler, ms_OutputBuffer buffer)
{
    play(samplerOf(sampler), buffer, samplerOf(sampler).position);
    samplerOf(sampler).position += buffer._num_data_pts;
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_start_audition_note_5(void* sampler, void* track, ms_AuditionStartNoteEvent_5)
{
    samplerOf(sampler), trackOf(track);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_stop_audition_note(void* sampler, void* track, ms_AuditionStopNoteEvent)
{
    samplerOf(sampler), trackOf(track);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_audition_cc_event(void* sampler, void* track, int, float)
{
    samplerOf(sampler), trackOf(track);
    return ms_Result_OK;
}

EXPORT void ms_MuseSampler_set_score_id(void* sampler, const char*) { samplerOf(sampler); }
EXPORT void ms_MuseSampler_set_rendering_state_changed_callback_2(void* sampler, void (*callback)(void*, void*, int), void* data)
{
    samplerOf(sampler).callback = callback;
    samplerOf(sampler).data = data;
}
EXPORT ms_RenderRangeInfo2 ms_RenderProgressInfo2_get_next(void* ranges)
{
    return { 0, trackOf(ranges).syllables, ms_RenderingState_Rendering, "as it came" };
}
EXPORT void ms_MuseSampler_set_auto_render_interval(void* sampler, double) { samplerOf(sampler); }
EXPORT void ms_MuseSampler_trigger_render(void* sampler) { samplerOf(sampler); }
EXPORT void ms_MuseSampler_clear_online_cache(void* sampler) { samplerOf(sampler); }
EXPORT void ms_MuseSampler_set_lazy_render(void* sampler, bool) { samplerOf(sampler); }
