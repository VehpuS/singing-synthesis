// SPDX-License-Identifier: GPL-3.0-only
//
// The sound library that MuseScore Studio loads. MuseScore plays Muse Sounds through a library with these functions
// (framework/musesampler/internal/libhandler.h), and loads whichever one MUSESAMPLER_PATH names. It tells the library
// each instrument's notes and, since 4.6, its lyrics, so singing voices fit in the same place.
//
// MuseScore loads one library, so this one loads Muse Sounds' own too (other_library.h) and adds the voices to it. What
// belongs to an instrument of the other library goes to that library as it came; the functions here answer for the
// voices alone.
#include <cstdlib>
#include <cstring>
#include <memory>
#include <mutex>
#include <string>
#include <type_traits>
#include <utility>
#include <vector>

#include <dlfcn.h>

#include "api_types.h"
#include "other_library.h"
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

using LogCallback = void (*)(ms_ErrorLevel, const char*);
LogCallback s_log = nullptr;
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

/// Calls a function of the other library, or gives what stands for "nothing" when it has none of that name.
template<typename Result, typename... Parameters, typename... Arguments>
Result callOther(Result (*function)(Parameters...), Arguments&&... arguments)
{
    if (function) return function(std::forward<Arguments>(arguments)...);
    if constexpr (std::is_same_v<Result, ms_Result>) return ms_Result_Error;
    else if constexpr (!std::is_void_v<Result>) return Result {};
}

/// The other library, loaded when MuseScore first asks this one something.
OtherLibrary& other()
{
    static OtherLibrary library = [] {
        OtherLibrary loading;
        const auto major = reinterpret_cast<int (*)()>(loading.find("ms_get_version_major"));
        const auto minor = reinterpret_cast<int (*)()>(loading.find("ms_get_version_minor"));
        // The versions that MuseScore takes. With any other it would leave out these voices as well.
        if (loading.isLoaded() && (!major || !minor || major() != 0 || minor() < 101)) {
            loading.message = "Score Singer: this version of Muse Sounds doesn't fit this version of the voices.";
            loading.drop();
        }
        return loading;
    }();
    return library;
}

/// The function of the same name in the other library, looked up once.
#define OTHER(name) ([] { static const auto found = reinterpret_cast<decltype(&name)>(other().find(#name)); return found; }())

/// MuseScore walks a list with "next" until it gets null, and never frees it.
struct InstrumentList {
    void* others = nullptr; // First, so that a score's parts get the sounds they always got.
    std::vector<const Instrument*> instruments;
    size_t next = 0;
};

bool isOurs(const void* instrument)
{
    return instrument >= std::begin(INSTRUMENTS) && instrument < std::end(INSTRUMENTS);
}

const Instrument& instrumentOf(void* instrument) { return *static_cast<const Instrument*>(instrument); }

/// One instrument of the score. Which library plays it is known when its first track names the instrument, so until
/// then it is both's.
struct ScoreInstrument {
    void* theirs = nullptr;
    std::unique_ptr<Sampler> ours;
    double sampleRate = 48000;
    double offlineSampleRate = 0;
};

ScoreInstrument& scoreInstrumentOf(void* sampler) { return *static_cast<ScoreInstrument*>(sampler); }
/// The voices' part of it, or null when the other library plays it.
Sampler* ours(void* sampler) { return scoreInstrumentOf(sampler).ours.get(); }
void* theirs(void* sampler) { return scoreInstrumentOf(sampler).theirs; }
Track& trackOf(void* track) { return *static_cast<Track*>(track); }

double pitchOf(int pitch, int cents) { return pitch + cents / 100.0; }

} // namespace

// The library

// The interface's version, not this library's. MuseScore calls the functions of the version it is told, so it is told
// the other library's. Without that one, version 0.106 has every function that MuseScore 4.7 and its next release use,
// and a higher number than Muse Sounds has keeps MuseScore from offering to update this library to Muse Sounds.
EXPORT int ms_get_version_major() { return other().isLoaded() ? callOther(OTHER(ms_get_version_major)) : 0; }
EXPORT int ms_get_version_minor() { return other().isLoaded() ? callOther(OTHER(ms_get_version_minor)) : 999; }
EXPORT int ms_get_version_revision() { return other().isLoaded() ? callOther(OTHER(ms_get_version_revision)) : 0; }
EXPORT int ms_get_version_build_number() { return other().isLoaded() ? callOther(OTHER(ms_get_version_build_number)) : 1; }

namespace {
/// The other library didn't start, and says why itself. The voices go on without it.
void goOnAlone(int error)
{
    other().message = "Score Singer: Muse Sounds didn't start (" + std::to_string(error) + "), so only these voices are here.";
    other().drop();
}
} // namespace

EXPORT ms_Result ms_init()
{
    if (other().isLoaded()) if (const int error = callOther(OTHER(ms_init))) goOnAlone(error);
    return ms_Result_OK;
}
EXPORT ms_Result ms_init_2()
{
    if (other().isLoaded()) if (const int error = callOther(OTHER(ms_init_2))) goOnAlone(error);
    return ms_Result_OK;
}
EXPORT ms_InitResult ms_init_3()
{
    if (other().isLoaded()) if (const int error = callOther(OTHER(ms_init_3))) goOnAlone(error);
    return ms_InitResult_OK;
}
EXPORT ms_Result ms_deinit()
{
    if (other().isLoaded()) callOther(OTHER(ms_deinit));
    std::lock_guard lock(s_mutex);
    s_singers.reset();
    s_log = nullptr;
    return ms_Result_OK;
}
EXPORT ms_Result ms_disable_reverb()
{
    return other().isLoaded() ? callOther(OTHER(ms_disable_reverb)) : ms_Result_OK;
}
EXPORT void ms_set_logging_callback(void (*callback)(ms_ErrorLevel, const char*))
{
    s_log = callback;
    if (other().isLoaded()) callOther(OTHER(ms_set_logging_callback), callback);
    if (!other().message.empty()) log(ms_ErrorLevel_Info, other().message);
}
EXPORT ms_Result ms_reload_all_instruments()
{
    return other().isLoaded() ? callOther(OTHER(ms_reload_all_instruments)) : ms_Result_OK;
}

// The instruments

EXPORT void* ms_get_instrument_list()
{
    static thread_local InstrumentList list;
    list = {};
    if (other().isLoaded()) list.others = callOther(OTHER(ms_get_instrument_list));
    for (const Instrument& instrument : INSTRUMENTS) list.instruments.push_back(&instrument);
    return &list;
}

EXPORT void* ms_get_matching_instrument_list(const char* part, const char* musicXmlSound)
{
    static thread_local InstrumentList list;
    list = {};
    if (other().isLoaded()) list.others = callOther(OTHER(ms_get_matching_instrument_list), part, musicXmlSound);
    for (const Instrument& instrument : INSTRUMENTS) {
        if (*instrument.part && std::strcmp(instrument.part, part) == 0) list.instruments.push_back(&instrument);
    }
    return &list;
}

EXPORT void* ms_InstrumentList_get_next(void* instruments)
{
    auto& list = *static_cast<InstrumentList*>(instruments);
    if (list.others) {
        if (void* instrument = callOther(OTHER(ms_InstrumentList_get_next), list.others)) return instrument;
        list.others = nullptr;
    }
    return list.next < list.instruments.size() ? const_cast<Instrument*>(list.instruments[list.next++]) : nullptr;
}

EXPORT int ms_Instrument_get_id(void* instrument)
{
    return isOurs(instrument) ? instrumentOf(instrument).id : callOther(OTHER(ms_Instrument_get_id), instrument);
}
EXPORT const char* ms_Instrument_get_name(void* instrument)
{
    return isOurs(instrument) ? instrumentOf(instrument).name : callOther(OTHER(ms_Instrument_get_name), instrument);
}
EXPORT const char* ms_Instrument_get_category(void* instrument)
{
    return isOurs(instrument) ? instrumentOf(instrument).category : callOther(OTHER(ms_Instrument_get_category), instrument);
}
EXPORT const char* ms_Instrument_get_pack_name(void* instrument)
{
    return isOurs(instrument) ? instrumentOf(instrument).pack : callOther(OTHER(ms_Instrument_get_pack_name), instrument);
}
EXPORT const char* ms_Instrument_get_vendor_name(void* instrument)
{
    return isOurs(instrument) ? "Score Singer" : callOther(OTHER(ms_Instrument_get_vendor_name), instrument);
}
EXPORT const char* ms_Instrument_get_info_json(void* instrument)
{
    return isOurs(instrument) ? "{}" : callOther(OTHER(ms_Instrument_get_info_json), instrument);
}
EXPORT const char* ms_Instrument_get_musicxml_sound(void* instrument)
{
    return isOurs(instrument) ? "voice.vocals" : callOther(OTHER(ms_Instrument_get_musicxml_sound), instrument);
}
/// The kind of part that gets the sound by itself. Beside Muse Sounds the voices claim none, so that new scores sound as
/// they did and a voice is there for who chooses it.
EXPORT const char* ms_Instrument_get_mpe_sound(void* instrument)
{
    if (!isOurs(instrument)) return callOther(OTHER(ms_Instrument_get_mpe_sound), instrument);
    return other().isLoaded() ? "" : instrumentOf(instrument).part;
}
EXPORT float ms_Instrument_get_reverb_level(void* instrument)
{
    return isOurs(instrument) ? 15 : callOther(OTHER(ms_Instrument_get_reverb_level), instrument);
}
EXPORT bool ms_Instrument_is_online(void* instrument)
{
    return isOurs(instrument) ? false : callOther(OTHER(ms_Instrument_is_online), instrument);
}

// Each voice has one sound, which MuseScore takes an empty list for.
EXPORT void* ms_Instrument_get_preset_list(void* instrument)
{
    return isOurs(instrument) ? nullptr : callOther(OTHER(ms_Instrument_get_preset_list), instrument);
}
EXPORT const char* ms_PresetList_get_next(void* presets)
{
    return presets ? callOther(OTHER(ms_PresetList_get_next), presets) : nullptr;
}
EXPORT const char* ms_get_text_articulations(int instrumentId, const char* preset)
{
    return instrumentWithId(instrumentId) ? "" : callOther(OTHER(ms_get_text_articulations), instrumentId, preset);
}
EXPORT const char* ms_get_drum_mapping(int instrumentId)
{
    return instrumentWithId(instrumentId) ? nullptr : callOther(OTHER(ms_get_drum_mapping), instrumentId);
}

// A sampler: one instrument of the score

EXPORT void* ms_MuseSampler_create()
{
    auto created = std::make_unique<ScoreInstrument>();
    if (other().isLoaded()) created->theirs = callOther(OTHER(ms_MuseSampler_create));
    return created.release();
}
EXPORT void ms_MuseSampler_destroy(void* sampler)
{
    if (theirs(sampler)) callOther(OTHER(ms_MuseSampler_destroy), theirs(sampler));
    delete static_cast<ScoreInstrument*>(sampler);
}

namespace {
void setSampleRate(void* sampler, double sampleRate)
{
    scoreInstrumentOf(sampler).sampleRate = sampleRate;
    if (Sampler* voices = ours(sampler)) voices->setSampleRate(sampleRate);
}
} // namespace

EXPORT ms_Result ms_MuseSampler_init(void* sampler, double sampleRate, int blockSize, int channels)
{
    setSampleRate(sampler, sampleRate);
    return theirs(sampler) ? callOther(OTHER(ms_MuseSampler_init), theirs(sampler), sampleRate, blockSize, channels) : ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_init_2(void* sampler, double sampleRate, int blockSize, int channels)
{
    setSampleRate(sampler, sampleRate);
    return theirs(sampler) ? callOther(OTHER(ms_MuseSampler_init_2), theirs(sampler), sampleRate, blockSize, channels) : ms_Result_OK;
}

// Its tracks: one for each voice of each staff

EXPORT void* ms_MuseSampler_add_track(void* sampler, int instrumentId)
{
    ScoreInstrument& played = scoreInstrumentOf(sampler);
    const Instrument* instrument = instrumentWithId(instrumentId);
    if (!instrument) return played.theirs ? callOther(OTHER(ms_MuseSampler_add_track), played.theirs, instrumentId) : nullptr;
    if (!played.ours) {
        if (played.theirs) callOther(OTHER(ms_MuseSampler_destroy), played.theirs);
        played.theirs = nullptr;
        played.ours = std::make_unique<Sampler>(singers());
        played.ours->setSampleRate(played.sampleRate);
        if (played.offlineSampleRate) played.ours->startOffline(played.offlineSampleRate);
    }
    return played.ours->addTrack(instrument->voice, instrument->gain);
}

/// Hands the rest of a function on to the other library when that plays the instrument.
#define TO_OTHER(name, ...) if (!ours(sampler)) return callOther(OTHER(name), theirs(sampler), ##__VA_ARGS__)

EXPORT ms_Result ms_MuseSampler_clear_track(void* sampler, void* track)
{
    TO_OTHER(ms_MuseSampler_clear_track, track);
    ours(sampler)->clearTrack(&trackOf(track));
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_finalize_track(void* sampler, void* track)
{
    TO_OTHER(ms_MuseSampler_finalize_track, track);
    ours(sampler)->finishTrack(&trackOf(track));
    return ms_Result_OK;
}

namespace {
ms_Result addNote(void* track, long long start, long long duration, double pitch, ms_NoteArticulation articulation, long long& id)
{
    std::vector<Note>& notes = trackOf(track).notes;
    id = static_cast<long long>(notes.size());
    const int shortened = ms_NoteArticulation_Staccato | ms_NoteArticulation_Staccatissimo;
    notes.push_back({ start, duration, pitch, (articulation & shortened) != 0 });
    return ms_Result_OK;
}
} // namespace

// Of two functions that differ by their number, MuseScore calls the one that the version has.
EXPORT ms_Result ms_MuseSampler_add_track_note_event_5(void* sampler, void* track, ms_NoteEvent_4 note, long long& id)
{
    TO_OTHER(ms_MuseSampler_add_track_note_event_5, track, note, id);
    return addNote(track, note._location_us, note._duration_us, pitchOf(note._pitch, note._offset_cents), note._articulation, id);
}
EXPORT ms_Result ms_MuseSampler_add_track_note_event_6(void* sampler, void* track, ms_NoteEvent_5 note, long long& id)
{
    TO_OTHER(ms_MuseSampler_add_track_note_event_6, track, note, id);
    return addNote(track, note._location_us, note._duration_us, pitchOf(note._pitch, note._offset_cents), note._articulation, id);
}
EXPORT ms_Result ms_MuseSampler_add_track_syllable_event(void* sampler, void* track, ms_SyllableEvent syllable)
{
    TO_OTHER(ms_MuseSampler_add_track_syllable_event, track, syllable);
    trackOf(track).syllables[syllable._position_us] = { syllable._text, false };
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_track_syllable_event_2(void* sampler, void* track, ms_SyllableEvent2 syllable)
{
    TO_OTHER(ms_MuseSampler_add_track_syllable_event_2, track, syllable);
    trackOf(track).syllables[syllable._position_us] = { syllable._text, syllable._hyphened_to_next };
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_track_dynamics_event_2(void* sampler, void* track, ms_DynamicsEvent_2 dynamic)
{
    TO_OTHER(ms_MuseSampler_add_track_dynamics_event_2, track, dynamic);
    trackOf(track).dynamics[dynamic._location_us] = dynamic._value;
    return ms_Result_OK;
}

// What the voices don't do: they take the notes without it.
EXPORT ms_Result ms_MuseSampler_add_track_pedal_event_2(void* sampler, void* track, ms_PedalEvent_2 pedal)
{
    TO_OTHER(ms_MuseSampler_add_track_pedal_event_2, track, pedal);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_pitch_bend(void* sampler, void* track, ms_PitchBendInfo bend)
{
    TO_OTHER(ms_MuseSampler_add_pitch_bend, track, bend);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_vibrato(void* sampler, void* track, ms_VibratoInfo vibrato)
{
    TO_OTHER(ms_MuseSampler_add_vibrato, track, vibrato);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_track_text_articulation_event(void* sampler, void* track, ms_TextArticulationEvent articulation)
{
    TO_OTHER(ms_MuseSampler_add_track_text_articulation_event, track, articulation);
    return ms_Result_OK;
}
EXPORT ms_PresetChange ms_MuseSampler_create_preset_change(void* sampler, void* track, long long position)
{
    TO_OTHER(ms_MuseSampler_create_preset_change, track, position);
    return 0;
}
EXPORT ms_Result ms_MuseSampler_add_preset(void* sampler, void* track, ms_PresetChange change, const char* preset)
{
    TO_OTHER(ms_MuseSampler_add_preset, track, change, preset);
    return ms_Result_OK;
}
// Asked without saying for which instrument, so the other library answers. The voices take the ranges and leave them.
EXPORT int ms_MuseSampler_is_ranged_articulation(ms_NoteArticulation articulation)
{
    return other().isLoaded() ? callOther(OTHER(ms_MuseSampler_is_ranged_articulation), articulation) : 0;
}
EXPORT ms_Result ms_MuseSampler_add_track_event_range_start(void* sampler, void* track, int voice, ms_NoteArticulation articulation)
{
    TO_OTHER(ms_MuseSampler_add_track_event_range_start, track, voice, articulation);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_track_event_range_end(void* sampler, void* track, int voice, ms_NoteArticulation articulation)
{
    TO_OTHER(ms_MuseSampler_add_track_event_range_end, track, voice, articulation);
    return ms_Result_OK;
}

// Playing

EXPORT void ms_MuseSampler_set_position(void* sampler, long long samples)
{
    TO_OTHER(ms_MuseSampler_set_position, samples);
    ours(sampler)->setPosition(samples);
}
EXPORT void ms_MuseSampler_set_playing(void* sampler, int isPlaying)
{
    TO_OTHER(ms_MuseSampler_set_playing, isPlaying);
    ours(sampler)->setPlaying(isPlaying != 0);
}
EXPORT bool ms_MuseSampler_ready_to_play(void* sampler)
{
    if (!ours(sampler) && !theirs(sampler)) return true; // It has no track yet.
    TO_OTHER(ms_MuseSampler_ready_to_play);
    return ours(sampler)->isReady();
}
EXPORT ms_Result ms_MuseSampler_process(void* sampler, ms_OutputBuffer buffer, long long position)
{
    TO_OTHER(ms_MuseSampler_process, buffer, position);
    ours(sampler)->process(buffer._channels, buffer._num_channels, buffer._num_data_pts, position);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_all_notes_off(void* sampler)
{
    TO_OTHER(ms_MuseSampler_all_notes_off);
    ours(sampler)->stopAuditions();
    return ms_Result_OK;
}

// Exporting audio

EXPORT ms_Result ms_MuseSampler_start_offline_mode(void* sampler, double sampleRate)
{
    scoreInstrumentOf(sampler).offlineSampleRate = sampleRate;
    if (Sampler* voices = ours(sampler)) voices->startOffline(sampleRate);
    else if (theirs(sampler)) return callOther(OTHER(ms_MuseSampler_start_offline_mode), theirs(sampler), sampleRate);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_stop_offline_mode(void* sampler)
{
    scoreInstrumentOf(sampler).offlineSampleRate = 0;
    if (Sampler* voices = ours(sampler)) voices->stopOffline();
    else if (theirs(sampler)) return callOther(OTHER(ms_MuseSampler_stop_offline_mode), theirs(sampler));
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_process_offline(void* sampler, ms_OutputBuffer buffer)
{
    TO_OTHER(ms_MuseSampler_process_offline, buffer);
    ours(sampler)->processOffline(buffer._channels, buffer._num_channels, buffer._num_data_pts);
    return ms_Result_OK;
}

// Notes heard while the score is written

EXPORT ms_Result ms_MuseSampler_start_audition_note_4(void* sampler, void* track, ms_AuditionStartNoteEvent_4 note)
{
    TO_OTHER(ms_MuseSampler_start_audition_note_4, track, note);
    ours(sampler)->startAudition(&trackOf(track), pitchOf(note._pitch, note._offset_cents),
        note._active_syllable ? note._active_syllable : "", note._dynamics);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_start_audition_note_5(void* sampler, void* track, ms_AuditionStartNoteEvent_5 note)
{
    TO_OTHER(ms_MuseSampler_start_audition_note_5, track, note);
    ours(sampler)->startAudition(&trackOf(track), pitchOf(note._pitch, note._offset_cents),
        note._active_syllable ? note._active_syllable : "", note._dynamics);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_stop_audition_note(void* sampler, void* track, ms_AuditionStopNoteEvent note)
{
    TO_OTHER(ms_MuseSampler_stop_audition_note, track, note);
    ours(sampler)->stopAudition(&trackOf(track), note._pitch);
    return ms_Result_OK;
}
EXPORT ms_Result ms_MuseSampler_add_audition_cc_event(void* sampler, void* track, int control, float value)
{
    TO_OTHER(ms_MuseSampler_add_audition_cc_event, track, control, value);
    return ms_Result_OK;
}

// Cantai and Muse Sounds' online voices report their progress through these. The voices are sung on this computer and
// take none of it. MuseScore gives the score's id before the first track, when the instrument is still both's.

EXPORT void ms_MuseSampler_set_score_id(void* sampler, const char* id) { TO_OTHER(ms_MuseSampler_set_score_id, id); }
EXPORT void ms_MuseSampler_set_rendering_state_changed_callback(void* sampler, void (*callback)(void*, void*, int), void* data)
{
    TO_OTHER(ms_MuseSampler_set_rendering_state_changed_callback, callback, data);
}
EXPORT void ms_MuseSampler_set_rendering_state_changed_callback_2(void* sampler, void (*callback)(void*, void*, int), void* data)
{
    TO_OTHER(ms_MuseSampler_set_rendering_state_changed_callback_2, callback, data);
}
EXPORT ms_RenderRangeInfo ms_RenderProgressInfo_get_next(void* ranges) { return callOther(OTHER(ms_RenderProgressInfo_get_next), ranges); }
EXPORT ms_RenderRangeInfo2 ms_RenderProgressInfo2_get_next(void* ranges) { return callOther(OTHER(ms_RenderProgressInfo2_get_next), ranges); }
EXPORT void ms_MuseSampler_set_auto_render_interval(void* sampler, double seconds)
{
    TO_OTHER(ms_MuseSampler_set_auto_render_interval, seconds);
}
EXPORT void ms_MuseSampler_trigger_render(void* sampler) { TO_OTHER(ms_MuseSampler_trigger_render); }
EXPORT void ms_MuseSampler_clear_online_cache(void* sampler) { TO_OTHER(ms_MuseSampler_clear_online_cache); }
EXPORT void ms_MuseSampler_set_lazy_render(void* sampler, bool isLazy) { TO_OTHER(ms_MuseSampler_set_lazy_render, isLazy); }
