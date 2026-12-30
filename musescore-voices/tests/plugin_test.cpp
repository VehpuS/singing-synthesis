// SPDX-License-Identifier: GPL-3.0-only
//
// Loads the four finished plugins as MuseScore does, and checks what it sings:
//   plugin_test <Score Singer>                 the score that the add-on writes, with changes to it
//   plugin_test <Score Singer> <score.mscz>    a saved score, without the add-on
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <functional>
#include <string>
#include <thread>
#include <vector>

#include <unistd.h>

#include "pluginterfaces/gui/iplugview.h"
#include "pluginterfaces/vst/ivstaudioprocessor.h"
#include "pluginterfaces/vst/ivstcomponent.h"
#include "pluginterfaces/vst/ivsteditcontroller.h"
#include "pluginterfaces/vst/ivstprocesscontext.h"
#include "public.sdk/source/common/memorystream.h"
#include "public.sdk/source/vst/hosting/eventlist.h"
#include "public.sdk/source/vst/hosting/hostclasses.h"
#include "public.sdk/source/vst/hosting/module.h"
#include "public.sdk/source/vst/hosting/processdata.h"

using namespace Steinberg;
using namespace Steinberg::Vst;
namespace fs = std::filesystem;

#ifdef __APPLE__
int colorsInWindow(IPlugView* view); // mac_window.mm
#endif

namespace {
constexpr int RATE = 44100;
constexpr int BLOCK = 1024;

int s_failures = 0;
void check(bool isOk, const std::string& what)
{
    std::printf("%s %s\n", isOk ? "ok  " : "FAIL", what.c_str());
    std::fflush(stdout);
    if (!isOk) s_failures++;
}

struct Played {
    double start;
    int pitch;
};

/// One Score Singer in a mixer.
class Instrument {
public:
    Instrument(const VST3::Hosting::PluginFactory& factory, const VST3::UID& id, FUnknown* host)
        : m_component(factory.createInstance<IComponent>(id)), m_processor(m_component)
    {
        m_component->initialize(host);
        m_component->activateBus(kAudio, kOutput, 0, true);
        m_component->activateBus(kEvent, kInput, 0, true);
    }
    ~Instrument() { m_component->terminate(); }

    std::string state() const
    {
        MemoryStream stream;
        m_component->getState(&stream);
        return { stream.getData(), size_t(stream.getSize()) };
    }

    IPtr<IPlugView> window() const
    {
        return owned(FUnknownPtr<IEditController>(m_component)->createView(ViewType::kEditor));
    }

    void setState(std::string state)
    {
        MemoryStream stream(state.data(), TSize(state.size()));
        m_component->setState(&stream);
    }

    /// Plays from the start, exporting, or as fast as it goes with whatever is sung by then.
    std::vector<float> play(double seconds, bool isExport, const std::vector<Played>& notes = {})
    {
        ProcessSetup setup { isExport ? kOffline : kRealtime, kSample32, BLOCK, RATE };
        m_processor->setupProcessing(setup);
        m_component->setActive(true);
        HostProcessData data;
        data.prepare(*m_component, BLOCK, kSample32);
        ProcessContext context {};
        context.state = ProcessContext::kPlaying;
        context.sampleRate = RATE;
        EventList events;
        data.processContext = &context;
        data.inputEvents = &events;
        std::vector<float> sung;
        for (long long at = 0; at < seconds * RATE; at += BLOCK) {
            events.clear();
            for (const Played& note : notes) {
                const long long start = std::llround(note.start * RATE);
                if (start < at || start >= at + BLOCK) continue;
                Event event {};
                event.type = Event::kNoteOnEvent;
                event.sampleOffset = int32(start - at);
                event.noteOn.pitch = int16(note.pitch);
                event.noteOn.velocity = 0.8f;
                events.addEvent(event);
            }
            context.projectTimeSamples = at;
            data.numSamples = BLOCK;
            m_processor->process(data);
            sung.insert(sung.end(), data.outputs[0].channelBuffers32[0], data.outputs[0].channelBuffers32[0] + BLOCK);
        }
        m_component->setActive(false);
        return sung;
    }

private:
    IPtr<IComponent> m_component;
    FUnknownPtr<IAudioProcessor> m_processor;
};

double loudness(const std::vector<float>& sound, double from, double to)
{
    double sum = 0;
    const size_t first = size_t(from * RATE), end = std::min(sound.size(), size_t(to * RATE));
    for (size_t i = first; i < end; i++) sum += double(sound[i]) * sound[i];
    return std::sqrt(sum / double(end - first));
}

/// The MIDI pitch around a time, by autocorrelation.
double pitchAt(const std::vector<float>& sound, double time)
{
    const size_t from = size_t((time - 0.05) * RATE), length = RATE / 10;
    double most = 0;
    size_t best = 1;
    for (size_t lag = RATE / 900; lag < RATE / 60; lag++) {
        double sum = 0;
        for (size_t i = from; i < from + length - lag; i++) sum += double(sound[i]) * sound[i + lag];
        if (sum > most * 1.02) {
            most = sum;
            best = lag;
        }
    }
    return 69 + 12 * std::log2(double(RATE) / double(best) / 440);
}

void checkNotes(const std::vector<float>& sound, const std::vector<Played>& notes, const std::string& who)
{
    for (const Played& note : notes) {
        const double heard = pitchAt(sound, note.start + 0.6);
        char text[120];
        std::snprintf(text, sizeof text, "%s sings %d at %.0f s (heard %.2f)", who.c_str(), note.pitch, note.start, heard);
        check(std::abs(heard - note.pitch) < 0.7, text);
    }
}

bool waitFor(const std::function<bool()>& isTrue)
{
    for (int i = 0; i < 100; i++) {
        if (isTrue()) return true;
        std::this_thread::sleep_for(std::chrono::milliseconds(100));
    }
    return false;
}

bool has(const std::string& text, const std::string& part) { return text.find(part) != std::string::npos; }

// The live score: 120 beats a minute, half notes, and a half rest at 4 s.
const std::vector<Played> HIGH = { { 0, 67 }, { 1, 69 }, { 2, 71 }, { 3, 72 }, { 5, 71 }, { 6, 69 }, { 7, 67 } };
const std::vector<Played> LOW = { { 0, 48 }, { 1, 50 }, { 2, 52 }, { 3, 53 }, { 5, 52 }, { 6, 50 }, { 7, 48 } };
const std::vector<std::string> WORDS = { "Sing", "we", "now", "a", "song", "of", "light" };

std::string partJson(int index, const std::string& name, const std::vector<Played>& notes, const std::string& fifthWord)
{
    std::string json = "{\"index\":" + std::to_string(index) + ",\"name\":\"" + name + "\",\"lines\":[[";
    for (size_t i = 0; i < notes.size(); i++) {
        const int beat = int(notes[i].start) * 2;
        json += (i ? ",[" : "[") + std::to_string(beat / 4) + "," + std::to_string(beat % 4 * 480) + ",960,[["
                + std::to_string(notes[i].pitch) + ",0]],0,[[1,0,\"" + (i == 4 ? fifthWord : WORDS[i]) + "\"]]]";
    }
    return json + "]]}";
}

class AddOn {
public:
    explicit AddOn(const fs::path& folder) : m_file((folder / ("score-singer-" + std::to_string(getpid()))).string()) {}

    void write(const std::vector<Played>& high, const std::vector<Played>& low, const std::string& fifthWord = "song",
               const std::string& languages = "") const
    {
        std::string json = "{\"name\":\"test\",\"bars\":[";
        for (int bar = 0; bar < 4; bar++) {
            json += std::string(bar ? "," : "") + "{\"length\":1920,\"clock\":[[0," + std::to_string(bar * 2000)
                    + ",2]],\"end\":" + std::to_string(bar * 2000 + 2000) + "}";
        }
        json += "],\"parts\":[" + partJson(0, "High", high, fifthWord) + "," + partJson(1, "Low", low, fifthWord)
                + "],\"languages\":\"" + languages + "\"}";
        std::ofstream(m_file + ".json") << json;
        std::ofstream(m_file + ".on") << "on";
    }

private:
    const std::string m_file;
};

/// An instrument with a voice: 0 to 3 for Air, Cicada, Quake and Sinsy.
using Make = std::function<std::unique_ptr<Instrument>(int voice)>;
const std::vector<std::string> NAMES { "Air", "Cicada", "Quake", "Sinsy" };

void testLive(const Make& make, const fs::path& folder)
{
    const AddOn addOn(folder);
    addOn.write(HIGH, LOW);
    const auto high = make(0);
    check(waitFor([&] { return has(high->state(), "name\tHigh\n"); }), "the first instrument takes the first part");
    const auto low = make(2);
    check(waitFor([&] { return has(low->state(), "name\tLow\n"); }), "the second instrument, with another voice, takes the next part");

    std::vector<float> sound = high->play(8.5, true);
    checkNotes(sound, HIGH, "the high part");
    check(loudness(sound, 4.4, 4.9) < loudness(sound, 0.1, 3.9) / 20, "the rest is silent");
    checkNotes(low->play(8.5, true), LOW, "the low part");

    const auto window = high->window();
    check(bool(window), "it has a window");
#ifdef __APPLE__
    const int colors = colorsInWindow(window);
    check(colors > 20, "the window is drawn (" + std::to_string(colors) + " colors)");
#endif

    // Changes that aren't saved.
    std::vector<Played> changed = HIGH;
    changed[1].pitch = 64;
    std::this_thread::sleep_for(std::chrono::milliseconds(50));
    addOn.write(changed, LOW);
    check(waitFor([&] { return std::abs(pitchAt(high->play(2, true), 1.6) - 64) < 0.7; }), "a changed note is sung");

    const std::vector<float> before = high->play(8.5, true);
    std::this_thread::sleep_for(std::chrono::milliseconds(50));
    addOn.write(changed, LOW, "sea");
    check(waitFor([&] {
        const std::vector<float> after = high->play(8.5, true);
        // The word is the first of the second phrase, after the rest, and the first phrase stays as it was.
        return !std::equal(after.begin() + 5 * RATE, after.end(), before.begin() + 5 * RATE)
               && std::equal(after.begin(), after.begin() + 4 * RATE, before.begin());
    }), "a changed word is sung, and only there");

    // Bars 3 and 4 in German, for the low part only, as the panel keeps it in the score.
    const std::vector<float> highBefore = high->play(8.5, true), lowBefore = low->play(8.5, true);
    std::this_thread::sleep_for(std::chrono::milliseconds(50));
    addOn.write(changed, LOW, "sea",
                R"({\"version\":1,\"changes\":[{\"language\":\"de\",\"bars\":[2,3],\"parts\":[{\"part\":1,\"name\":\"Low\"}]}]})");
    check(waitFor([&] {
        const std::vector<float> after = low->play(8.5, true);
        return !std::equal(after.begin() + 5 * RATE, after.end(), lowBefore.begin() + 5 * RATE)
               && std::equal(after.begin(), after.begin() + 4 * RATE, lowBefore.begin());
    }), "bars in another language are sung in it, and only they");
    check(high->play(8.5, true) == highBefore, "another part keeps its language");

    // Each voice, about as loud as the others.
    double quietest = 1, loudest = 0;
    for (int i = 0; i < 4; i++) {
        const std::string& voice = NAMES[size_t(i)];
        const auto singer = make(i);
        singer->setState("score-singer\t1\npart\t0\nname\tHigh\nchosen\t1\n");
        std::this_thread::sleep_for(std::chrono::milliseconds(600));
        sound = singer->play(8.5, true);
        const double level = loudness(sound, 0, 8);
        const float peak = *std::max_element(sound.begin(), sound.end());
        std::printf("     %s: %.1f dB, at most %.1f dB\n", voice.c_str(), 20 * std::log10(level), 20 * std::log10(peak));
        quietest = std::min(quietest, level);
        loudest = std::max(loudest, level);
        check(peak < 0.7, voice + " leaves room for other parts");
        if (voice == "Sinsy") checkNotes(sound, changed, "Sinsy");
    }
    check(loudest / quietest < 1.6, "the voices are about as loud as each other");

    // What a score keeps.
    const std::string kept = "score-singer\t1\npart\t1\nname\tLow\nchosen\t1\n";
    const auto again = make(3);
    again->setState(kept);
    check(waitFor([&] { return again->state() == kept; }), "the choice of a part is kept");

    // MuseScore plays the low part's notes with an instrument that took the high one.
    const auto unsure = make(1);
    unsure->setState("score-singer\t1\npart\t0\nname\tHigh\n");
    std::this_thread::sleep_for(std::chrono::milliseconds(600));
    unsure->play(8.5, false, LOW);
    check(waitFor([&] { return has(unsure->state(), "name\tLow\n"); }), "an instrument goes over to the part it is played");
}

/// tests/saved: "Sing we now", with its audio settings naming Score Singer.
void testSaved(const Make& make)
{
    const auto instrument = make(3);
    check(waitFor([&] { return has(instrument->state(), "name\tVoice\n"); }), "the saved score's part is found");
    checkNotes(instrument->play(4.2, true), { { 0, 67 }, { 1, 69 }, { 2, 71 } }, "the saved part");
}
} // namespace

int main(int count, char** values)
{
    if (count < 2) return 2;
    const fs::path folder = fs::temp_directory_path() / ("score-singer-test-" + std::to_string(getpid()));
    fs::create_directories(folder);
    // Where the plugin looks for the add-on's files, and for the scores that MuseScore opened.
    setenv("TMPDIR", folder.c_str(), 1);
    setenv("HOME", folder.c_str(), 1);
    unsetenv("XDG_DATA_HOME");

    auto host = owned(new HostApplication);
    std::vector<VST3::Hosting::Module::Ptr> modules;
    for (const std::string& name : NAMES) {
        std::string error;
        modules.push_back(VST3::Hosting::Module::create((fs::absolute(values[1]) / (name + ".vst3")).string(), error));
        const auto classes = modules.back() ? modules.back()->getFactory().classInfos() : VST3::Hosting::PluginFactory::ClassInfos {};
        check(classes.size() == 1 && classes[0].name() == name && classes[0].vendor() == "Score Singer", name + " loads " + error);
    }
    if (!s_failures) {
        const Make make = [&](int voice) {
            const auto& factory = modules[size_t(voice)]->getFactory();
            return std::make_unique<Instrument>(factory, factory.classInfos()[0].ID(), host);
        };
        if (count > 2) testSaved(make);
        else testLive(make, folder);
    }
    modules.clear();
    fs::remove_all(folder);
    std::printf(s_failures ? "%d failed\n" : "All passed\n", s_failures);
    return s_failures ? 1 : 0;
}
