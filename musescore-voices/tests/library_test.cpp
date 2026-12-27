// SPDX-License-Identifier: GPL-3.0-only
//
// Loads the library as MuseScore does and has it sing: library_test <the library>. It needs the installed directory,
// with the singer and its data beside the library.
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <thread>
#include <vector>

#include <dlfcn.h>
#include <unistd.h>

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

constexpr int RATE = 44100;
constexpr int BLOCK = 1024;

struct TestNote { double start, seconds; int pitch; const char* syllable; bool isHyphened; };

struct Player {
    void* sampler;
    void* track;

    explicit Player(int instrument)
        : sampler(function<void*()>("ms_MuseSampler_create")())
    {
        function<ms_Result(void*, double, int, int)>("ms_MuseSampler_init_2")(sampler, RATE, BLOCK, 2);
        track = function<void*(void*, int)>("ms_MuseSampler_add_track")(sampler, instrument);
    }
    ~Player() { function<void(void*)>("ms_MuseSampler_destroy")(sampler); }

    void write(const std::vector<TestNote>& notes)
    {
        function<ms_Result(void*, void*)>("ms_MuseSampler_clear_track")(sampler, track);
        for (const TestNote& note : notes) {
            const auto start = static_cast<long long>(note.start * 1e6);
            if (note.syllable) {
                function<ms_Result(void*, void*, ms_SyllableEvent2)>("ms_MuseSampler_add_track_syllable_event_2")(
                    sampler, track, { note.syllable, start, note.isHyphened });
            }
            ms_NoteEvent_5 event {};
            event._location_us = start;
            event._duration_us = static_cast<long long>(note.seconds * 1e6);
            event._pitch = note.pitch;
            event._tempo = 120;
            long long id = 0;
            function<ms_Result(void*, void*, ms_NoteEvent_5, long long&)>("ms_MuseSampler_add_track_note_event_6")(
                sampler, track, event, id);
        }
        function<ms_Result(void*, void*)>("ms_MuseSampler_finalize_track")(sampler, track);
    }

    std::vector<float> render(double seconds, bool isExport)
    {
        function<void(void*, long long)>("ms_MuseSampler_set_position")(sampler, 0);
        if (isExport) {
            function<ms_Result(void*, double)>("ms_MuseSampler_start_offline_mode")(sampler, RATE);
        } else {
            for (int i = 0; i < 1000 && !function<bool(void*)>("ms_MuseSampler_ready_to_play")(sampler); i++) {
                std::this_thread::sleep_for(std::chrono::milliseconds(10));
            }
            function<void(void*, int)>("ms_MuseSampler_set_playing")(sampler, 1);
        }
        std::vector<float> all, left(BLOCK), right(BLOCK);
        float* channels[] = { left.data(), right.data() };
        while (double(all.size()) < seconds * RATE) {
            const ms_OutputBuffer buffer { channels, BLOCK, 2 };
            if (isExport) function<ms_Result(void*, ms_OutputBuffer)>("ms_MuseSampler_process_offline")(sampler, buffer);
            else {
                function<ms_Result(void*, ms_OutputBuffer, long long)>("ms_MuseSampler_process")(
                    sampler, buffer, static_cast<long long>(all.size()));
            }
            all.insert(all.end(), left.begin(), left.end());
        }
        if (isExport) function<ms_Result(void*)>("ms_MuseSampler_stop_offline_mode")(sampler);
        else function<void(void*, int)>("ms_MuseSampler_set_playing")(sampler, 0);
        return all;
    }
};

double loudness(const std::vector<float>& audio, double from, double to)
{
    double sum = 0;
    const size_t a = size_t(from * RATE), b = std::min(size_t(to * RATE), audio.size());
    for (size_t i = a; i < b; i++) sum += double(audio[i]) * audio[i];
    return std::sqrt(sum / double(b - a));
}

/// The MIDI pitch around a time, by autocorrelation.
double pitchAt(const std::vector<float>& audio, double time)
{
    const size_t middle = size_t(time * RATE), half = RATE / 25;
    size_t best = 0;
    double most = 0;
    for (size_t lag = RATE / 900; lag < RATE / 80; lag++) {
        double sum = 0;
        for (size_t i = middle - half; i < middle + half - lag; i++) sum += double(audio[i]) * audio[i + lag];
        if (sum > most) { most = sum; best = lag; }
    }
    return best ? 69 + 12 * std::log2(double(RATE) / double(best) / 440) : 0;
}

const std::vector<TestNote> LINE = {
    { 0.0, 0.6, 67, "Cel", true }, { 0.6, 0.6, 69, "e", true }, { 1.2, 0.6, 71, "bra", true }, { 1.8, 0.6, 72, "tion", false },
    { 2.4, 0.6, 71, "love", false }, { 3.0, 0.6, 69, nullptr, false }, // "love" is held on.
    { 5.0, 1.0, 64, "שָׁ", true }, { 6.0, 1.0, 67, "לוֹם", false },
};

void checkLine(const std::vector<float>& audio, const std::string& name)
{
    for (const TestNote& note : LINE) {
        const double sung = pitchAt(audio, note.start + note.seconds * 0.6);
        check(std::abs(sung - note.pitch) < 0.7, name + " sings " + std::to_string(note.pitch) + " at "
            + std::to_string(note.start) + " s (heard " + std::to_string(sung) + ")");
    }
    check(loudness(audio, 4.3, 4.9) < 0.002, name + " is silent in the rest");
}
} // namespace

int main(int argc, char** argv)
{
    if (argc != 2 || !(library = dlopen(argv[1], RTLD_NOW))) {
        std::printf("cannot load the library: %s\n", argc == 2 ? dlerror() : "no path given");
        return 1;
    }
    check(function<ms_InitResult()>("ms_init_3")() == ms_InitResult_OK, "the library starts");
    function<void(void (*)(ms_ErrorLevel, const char*))>("ms_set_logging_callback")(
        [](ms_ErrorLevel, const char* text) { std::printf("     log: %s\n", text); });

    std::vector<int> ids;
    void* list = function<void*()>("ms_get_instrument_list")();
    while (void* instrument = function<void*(void*)>("ms_InstrumentList_get_next")(list)) {
        ids.push_back(function<int(void*)>("ms_Instrument_get_id")(instrument));
    }
    std::vector<int> unique = ids;
    std::sort(unique.begin(), unique.end());
    check(ids.size() >= 4 && std::adjacent_find(unique.begin(), unique.end()) == unique.end(), "every instrument has an id of its own");

    for (const auto& [id, name] : { std::pair { 77410001, "Air" }, { 77410002, "Cicada" }, { 77410003, "Quake" }, { 77410011, "Sinsy" } }) {
        Player player(id);
        player.write(LINE);
        const std::vector<float> exported = player.render(7.5, true);
        checkLine(exported, name);
        const std::vector<float> played = player.render(7.5, false);
        check(exported == played, std::string(name) + " plays what it exports");
    }

    {
        Player player(77410001);
        player.write(LINE);
        const std::vector<float> before = player.render(3, true);
        std::vector<TestNote> edited = LINE;
        edited[1].pitch = 74;
        player.write(edited);
        const std::vector<float> after = player.render(3, true);
        check(std::abs(pitchAt(after, 0.96) - 74) < 0.7, "an edited note is sung on its new pitch");
        player.write(LINE);
        check(player.render(3, true) == before, "undoing the edit brings back the same audio");
        edited = LINE;
        edited[4].syllable = "la";
        player.write(edited);
        check(player.render(3, true) != before, "an edited word changes the audio");
    }
    {
        Player player(77410001);
        std::vector<TestNote> chord = { { 0, 1, 60, "la", false }, { 0, 1, 67, nullptr, false } };
        player.write(chord);
        const std::vector<float> both = player.render(1, true);
        player.write({ chord[0] });
        check(loudness(both, 0.3, 0.8) > 1.1 * loudness(player.render(1, true), 0.3, 0.8), "both notes of a chord are sung");
    }
    {
        const std::string kill = "pkill -9 -P " + std::to_string(getpid()) + " singer";
        check(std::system(kill.c_str()) == 0, "the singers are killed");
        Player player(77410001);
        std::vector<TestNote> unsung = LINE;
        unsung[0].pitch = 60;
        player.write(unsung);
        check(std::abs(pitchAt(player.render(3, true), 0.36) - 60) < 0.7, "the next phrase is sung after the singers died");
    }
    check(function<ms_Result()>("ms_deinit")() == ms_Result_OK, "the library stops");
    std::printf(failures ? "%d checks failed\n" : "all checks passed\n", failures);
    return failures ? 1 : 0;
}
