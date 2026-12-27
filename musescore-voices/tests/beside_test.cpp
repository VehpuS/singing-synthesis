// SPDX-License-Identifier: GPL-3.0-only
//
// Loads the library beside a stand-in for Muse Sounds' own, as MuseScore would: beside_test <the library> <the
// stand-in>. Both libraries' sounds must be there, play their own notes, and keep to themselves.
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <string>
#include <thread>
#include <vector>

#include <dlfcn.h>

#include "../src/api_types.h"

namespace {
void* library;
int failures = 0;

template<typename Function>
Function* function(const char* name)
{
    void* found = dlsym(library, name);
    if (!found) {
        std::printf("FAIL the library has no %s\n", name);
        std::exit(1);
    }
    return reinterpret_cast<Function*>(found);
}

void check(bool ok, const std::string& what)
{
    std::printf("%s %s\n", ok ? "ok  " : "FAIL", what.c_str());
    if (!ok) failures++;
}

constexpr int RATE = 44100, BLOCK = 1024;

/// One instrument, given its calls in the order MuseScore makes them.
struct Player {
    void* sampler = function<void*()>("ms_MuseSampler_create")();
    void* track = nullptr;
    int reported = -1;

    Player(int instrument, bool isExport)
    {
        function<ms_Result(void*, double, int, int)>("ms_MuseSampler_init_2")(sampler, RATE, BLOCK, 2);
        if (isExport) function<ms_Result(void*, double)>("ms_MuseSampler_start_offline_mode")(sampler, RATE);
        function<void(void*, const char*)>("ms_MuseSampler_set_score_id")(sampler, "score");
        track = function<void*(void*, int)>("ms_MuseSampler_add_track")(sampler, instrument);
        function<void(void*, void (*)(void*, void*, int), void*)>("ms_MuseSampler_set_rendering_state_changed_callback_2")(
            sampler, [](void* data, void* ranges, int count) {
                const auto next = function<ms_RenderRangeInfo2(void*)>("ms_RenderProgressInfo2_get_next");
                if (count == 1) static_cast<Player*>(data)->reported = int(next(ranges)._end_us);
            }, this);
        const auto change = function<ms_PresetChange(void*, void*, long long)>("ms_MuseSampler_create_preset_change")(sampler, track, 0);
        function<ms_Result(void*, void*, ms_PresetChange, const char*)>("ms_MuseSampler_add_preset")(sampler, track, change, "plain");
        function<ms_Result(void*, void*, ms_SyllableEvent2)>("ms_MuseSampler_add_track_syllable_event_2")(sampler, track, { "la", 0, false });
        function<ms_Result(void*, void*, ms_DynamicsEvent_2)>("ms_MuseSampler_add_track_dynamics_event_2")(sampler, track, { 0, 0.5 });
        ms_NoteEvent_5 note {};
        note._duration_us = 1000000;
        note._pitch = 64;
        note._tempo = 120;
        long long id = 0;
        function<ms_Result(void*, void*, ms_NoteEvent_5, long long&)>("ms_MuseSampler_add_track_note_event_6")(sampler, track, note, id);
        function<ms_Result(void*, void*)>("ms_MuseSampler_finalize_track")(sampler, track);
    }
    ~Player() { function<void(void*)>("ms_MuseSampler_destroy")(sampler); }

    std::vector<float> render(bool isExport)
    {
        function<void(void*, long long)>("ms_MuseSampler_set_position")(sampler, 0);
        for (int i = 0; i < 1000 && !function<bool(void*)>("ms_MuseSampler_ready_to_play")(sampler); i++) {
            std::this_thread::sleep_for(std::chrono::milliseconds(10));
        }
        if (!isExport) function<void(void*, int)>("ms_MuseSampler_set_playing")(sampler, 1);
        std::vector<float> all, left(BLOCK), right(BLOCK);
        float* channels[] = { left.data(), right.data() };
        while (all.size() < RATE) {
            const ms_OutputBuffer buffer { channels, BLOCK, 2 };
            if (isExport) function<ms_Result(void*, ms_OutputBuffer)>("ms_MuseSampler_process_offline")(sampler, buffer);
            else {
                function<ms_Result(void*, ms_OutputBuffer, long long)>("ms_MuseSampler_process")(
                    sampler, buffer, static_cast<long long>(all.size()));
            }
            all.insert(all.end(), left.begin(), left.end());
        }
        return all;
    }
};

/// How much of the audio is the plain tone the stand-in plays for the note: 1 for all of it.
double toneIn(const std::vector<float>& audio)
{
    double sine = 0, cosine = 0, power = 0;
    const size_t from = RATE / 4, to = RATE * 3 / 4;
    for (size_t i = from; i < to; i++) {
        const double angle = 2 * M_PI * 440 * std::pow(2, (64 - 69) / 12.0) * double(i) / RATE;
        sine += audio[i] * std::sin(angle);
        cosine += audio[i] * std::cos(angle);
        power += double(audio[i]) * audio[i];
    }
    return power < 1e-6 ? 0 : (sine * sine + cosine * cosine) * 2 / double(to - from) / power;
}
} // namespace

int main(int argc, char** argv)
{
    if (argc != 3 || setenv("MUSESCORE_VOICES_BESIDE", argv[2], 1) != 0 || !(library = dlopen(argv[1], RTLD_NOW))) {
        std::printf("cannot load the library: %s\n", argc == 3 ? dlerror() : "two paths are needed");
        return 1;
    }
    const bool fails = std::getenv("STAND_IN_FAILS");
    const bool isNew = std::getenv("STAND_IN_IS_NEW");
    check(function<int()>("ms_get_version_minor")() == (isNew ? 106 : 105), "MuseScore is told the other library's version");
    check(function<int()>("ms_get_version_build_number")() == 42, "and its build");
    check((isNew ? int(function<ms_InitResult()>("ms_init_3")()) : int(function<ms_Result()>("ms_init_2")())) == 0, "the libraries start");
    function<void(void (*)(ms_ErrorLevel, const char*))>("ms_set_logging_callback")(
        [](ms_ErrorLevel, const char* text) { std::printf("     log: %s\n", text); });

    std::vector<std::string> names;
    std::map<std::string, std::string> parts;
    void* list = function<void*()>("ms_get_instrument_list")();
    while (void* instrument = function<void*(void*)>("ms_InstrumentList_get_next")(list)) {
        names.push_back(function<const char*(void*)>("ms_Instrument_get_name")(instrument));
        parts[names.back()] = function<const char*(void*)>("ms_Instrument_get_mpe_sound")(instrument);
        const bool isTheirs = names.back().rfind("Stand-in", 0) == 0;
        check(function<const char*(void*)>("ms_Instrument_get_vendor_name")(instrument) == std::string(isTheirs ? "Stand-in" : "Score Singer"),
            names.back() + " says whose it is");
        void* presets = function<void*(void*)>("ms_Instrument_get_preset_list")(instrument);
        const char* preset = function<const char*(void*)>("ms_PresetList_get_next")(presets);
        if (isTheirs) check(preset && std::strcmp(preset, "plain") == 0, names.back() + " has its own preset");
    }
    if (fails) {
        check(!names.empty() && names.front() == "Air", "the voices go on when the other library doesn't start");
    } else {
        check(names.size() > 6 && names[0] == "Stand-in piano" && names[2] == "Stand-in singer" && names[3] == "Air",
            "the other library's sounds come first, then the voices");
        check(parts["Stand-in choir"] == "voices.choir.soprano" && parts["Soprano (Air)"].empty(),
            "a new score's parts keep the sounds they had");
        for (const bool isExport : { true, false }) {
            Player choir(12, isExport), air(77410001, isExport), singer(13, isExport), sinsy(77410011, isExport);
            const std::string how = isExport ? " exported" : " played";
            check(toneIn(choir.render(isExport)) > 0.99, "the other library's choir is heard" + how);
            const double inAir = toneIn(air.render(isExport)), inSinsy = toneIn(sinsy.render(isExport));
            check(inAir > 0 && inAir < 0.9, "Air is heard" + how);
            check(inSinsy > 0 && inSinsy < 0.9, "Sinsy is heard" + how);
            check(singer.reported == 1, "an online voice's progress comes through" + how);
            check(air.reported == -1, "a voice reports none" + how);
        }
    }
    check(function<ms_Result()>("ms_deinit")() == ms_Result_OK, "the libraries stop");
    std::printf(failures ? "%d checks failed\n" : "all checks passed\n", failures);
    return failures ? 1 : 0;
}
