// SPDX-License-Identifier: GPL-3.0-only
#include "instrument.h"

#include <algorithm>
#include <cstdio>
#include <set>
#include <sstream>
#include <utility>

#include <dlfcn.h>
#ifdef __APPLE__
#include <dispatch/dispatch.h>
#endif

#include "pluginterfaces/base/ibstream.h"
#include "pluginterfaces/vst/ivsteditcontroller.h"
#include "pluginterfaces/vst/ivstevents.h"
#include "pluginterfaces/vst/ivstprocesscontext.h"

#include "window.h"

using namespace Steinberg;
using namespace Steinberg::Vst;

namespace {
/// After this many notes it is clear which part MuseScore plays.
constexpr int ENOUGH_NOTES = 6;

void writeLog(const std::string& text) { std::fprintf(stderr, "Score Singer: %s\n", text.c_str()); }

/// Where the plugin's bundle keeps the singer and its data: beside the folder this library is in.
std::string resources()
{
    Dl_info info;
    if (!dladdr(reinterpret_cast<const void*>(&resources), &info) || !info.dli_fname) return ".";
    const std::filesystem::path library = std::filesystem::absolute(info.dli_fname);
    return (library.parent_path().parent_path() / "Resources").string();
}

bool isVoice(const std::string& name) { return std::find(VOICES.begin(), VOICES.end(), name) != VOICES.end(); }

/// The instruments in this MuseScore, for giving each new one a part that nobody sings yet.
struct Choir {
    std::mutex mutex;
    std::set<const Instrument*> instruments;
    std::weak_ptr<Shared> shared;
};

/// Never deleted: after an export, MuseScore ends its instruments only once this library's globals are gone.
Choir& choir()
{
    static Choir* const choir = new Choir;
    return *choir;
}

std::shared_ptr<Shared> shared()
{
    std::lock_guard lock(choir().mutex);
    std::shared_ptr<Shared> shared = choir().shared.lock();
    if (!shared) choir().shared = shared = std::make_shared<Shared>();
    return shared;
}
} // namespace

Shared::Shared()
    : singers(std::make_shared<Singers>(resources(), writeLog)), watch(std::make_unique<ScoreWatch>(resources(), writeLog)) {}

tresult PLUGIN_API Instrument::initialize(FUnknown* context)
{
    const tresult result = SingleComponentEffect::initialize(context);
    if (result != kResultOk) return result;
    addAudioOutput(STR16("Voice"), SpeakerArr::kStereo);
    addEventInput(STR16("Notes"), 1);
    m_shared = shared();
    m_performer = std::make_unique<Performer>(m_shared->singers);
    {
        std::lock_guard lock(choir().mutex);
        choir().instruments.insert(this);
    }
    m_listener = m_shared->watch->listen([this](const ScorePtr& score) { return onScore(score); });
    return kResultOk;
}

tresult PLUGIN_API Instrument::terminate()
{
    if (m_shared) {
        m_shared->watch->ignore(m_listener);
        {
            std::lock_guard lock(choir().mutex);
            choir().instruments.erase(this);
        }
        m_performer.reset();
        m_shared.reset();
    }
    return SingleComponentEffect::terminate();
}

tresult PLUGIN_API Instrument::setBusArrangements(SpeakerArrangement*, int32 inputCount, SpeakerArrangement* outputs,
                                                  int32 outputCount)
{
    return inputCount == 0 && outputCount == 1 && outputs[0] == SpeakerArr::kStereo ? kResultTrue : kResultFalse;
}

// The score and the part

/// On the watch's thread, about four times a second.
bool Instrument::onScore(const ScorePtr& score)
{
    const bool isRight = judge();
    const bool isStateNew = m_isStateNew.exchange(false);
    {
        std::lock_guard lock(m_mutex);
        if (score == m_score && !isStateNew) return isRight;
        m_score = score;
    }
    follow();
    return isRight;
}

/// Has the part sung that this instrument is for, in the score there is now.
void Instrument::follow()
{
    std::lock_guard following(m_following);
    ScorePtr score;
    int part;
    std::string voice;
    {
        std::lock_guard lock(m_mutex);
        score = m_score;
        part = findPart();
        voice = m_voice;
    }
    if (part < 0 && !score->parts.empty()) part = firstFreePart();
    {
        std::lock_guard lock(m_mutex);
        if (score != m_score) return; // The next one is on its way.
        if (part >= 0) {
            m_choice.part = part;
            m_choice.name = score->parts[size_t(part)].name;
        }
    }
    if (part < 0) {
        m_performer->performNothing();
        return;
    }
    const Part& sung = score->parts[size_t(part)];
    m_performer->perform(sung, voice.empty() ? sung.voice : voice);
}

/// The part of the choice in the score there is, or -1. With m_mutex held.
int Instrument::findPart() const
{
    const std::vector<Part>& parts = m_score->parts;
    const auto isNamed = [&](size_t i) { return i < parts.size() && parts[i].name == m_choice.name; };
    if (m_choice.part < 0) return -1;
    if (isNamed(size_t(m_choice.part))) return m_choice.part;
    for (size_t i = 0; i < parts.size(); i++) if (isNamed(i)) return int(i);
    // Renamed.
    return size_t(m_choice.part) < parts.size() ? m_choice.part : -1;
}

/// The first part with words that no other instrument sings, or else the first that none sings.
int Instrument::firstFreePart() const
{
    std::lock_guard lock(choir().mutex);
    std::set<int> taken;
    for (const Instrument* other : choir().instruments) {
        if (other == this) continue;
        std::lock_guard otherLock(other->m_mutex);
        taken.insert(other->m_choice.part);
    }
    std::lock_guard own(m_mutex);
    const std::vector<Part>& parts = m_score->parts;
    for (const bool needsWords : { true, false }) {
        for (size_t i = 0; i < parts.size(); i++) {
            if (!taken.count(int(i)) && (!needsWords || parts[i].hasWords())) return int(i);
        }
    }
    return parts.empty() ? -1 : 0;
}

/// Counts which parts have a note that MuseScore plays. With m_mutex held.
void Instrument::weigh(long long time, double pitch)
{
    if (m_evidence.score != m_score) m_evidence = { m_score, 0, std::vector<int>(m_score->parts.size()) };
    if (m_score->parts.empty()) return;
    m_evidence.notes++;
    for (size_t i = 0; i < m_score->parts.size(); i++) {
        if (m_score->parts[i].hasNote(time, pitch)) m_evidence.found[i]++;
    }
}

/// Goes over to the part whose notes MuseScore plays, unless the person chose one. False when no part has them.
bool Instrument::judge()
{
    std::lock_guard lock(m_mutex);
    if (m_evidence.notes < ENOUGH_NOTES || m_evidence.score != m_score) return true;
    const Evidence evidence = std::exchange(m_evidence, {});
    const auto best = std::max_element(evidence.found.begin(), evidence.found.end());
    const int part = m_choice.part;
    const int own = part >= 0 && size_t(part) < evidence.found.size() ? evidence.found[size_t(part)] : 0;
    if (*best * 4 < evidence.notes) return false;
    if (!m_choice.isChosen && own * 4 < evidence.notes * 3 && *best * 10 >= evidence.notes * 9) {
        m_choice.part = int(best - evidence.found.begin());
        m_choice.name = m_score->parts[size_t(m_choice.part)].name;
        m_isStateNew = true;
        m_isUnsaved = true;
        saveFromMainThread();
    }
    return true;
}

Instrument::View Instrument::view() const
{
    View view;
    std::lock_guard lock(m_mutex);
    view.source = m_score->source;
    for (const Part& part : m_score->parts) view.parts.push_back(part.name);
    view.part = findPart();
    view.voice = m_voice;
    if (view.part >= 0) {
        const Part& part = m_score->parts[size_t(view.part)];
        if (view.voice.empty()) view.voice = part.voice;
        view.words = part.firstWords();
    }
    view.progress = m_performer->progress();
    return view;
}

void Instrument::choosePart(int part)
{
    {
        std::lock_guard lock(m_mutex);
        if (part < 0 || size_t(part) >= m_score->parts.size()) return;
        m_choice = { part, m_score->parts[size_t(part)].name, true };
    }
    changed();
}

void Instrument::chooseVoice(const std::string& voice)
{
    {
        std::lock_guard lock(m_mutex);
        m_voice = voice;
    }
    changed();
}

void Instrument::changed()
{
    follow();
    m_isUnsaved = true;
    saveIfNeeded();
}

void Instrument::saveIfNeeded()
{
    if (!m_isUnsaved.exchange(false)) return;
    if (FUnknownPtr<IComponentHandler2> handler { getComponentHandler() }) handler->setDirty(true);
}

/// Elsewhere than on a Mac, the window does this while it is open, and MuseScore itself when it closes.
void Instrument::saveFromMainThread()
{
#ifdef __APPLE__
    addRef();
    dispatch_async_f(dispatch_get_main_queue(), this, [](void* self) {
        static_cast<Instrument*>(self)->saveIfNeeded();
        static_cast<Instrument*>(self)->release();
    });
#endif
}

// Sound

tresult PLUGIN_API Instrument::process(ProcessData& data)
{
    const bool isOffline = processSetup.processMode == kOffline;
    const bool isPlaying = data.processContext && (data.processContext->state & ProcessContext::kPlaying);
    const double sampleRate = processSetup.sampleRate;
    const long long position = data.processContext ? data.processContext->projectTimeSamples : 0;
    if (isOffline && isPlaying && !m_hasWaited) {
        m_hasWaited = true;
        ScorePtr score = m_shared->watch->waitForScore();
        {
            std::lock_guard lock(m_mutex);
            m_score = std::move(score);
        }
        follow();
    }

    if (data.inputEvents) {
        std::unique_lock lock(m_mutex, std::try_to_lock);
        for (int32 i = 0; lock && i < data.inputEvents->getEventCount(); i++) {
            Event event;
            if (data.inputEvents->getEvent(i, event) != kResultOk) continue;
            if (event.type == Event::kNoteOnEvent) {
                const double pitch = event.noteOn.pitch + event.noteOn.tuning / 100;
                if (isPlaying) weigh(static_cast<long long>(double(position + event.sampleOffset) / sampleRate * 1e6), pitch);
                else m_performer->startNote(pitch, voiceNow());
            } else if (event.type == Event::kNoteOffEvent && !isPlaying) {
                m_performer->stopNote(event.noteOff.pitch);
            }
        }
    }

    if (data.numOutputs < 1 || data.numSamples <= 0 || !data.outputs[0].channelBuffers32) return kResultOk;
    m_mix.assign(size_t(data.numSamples), 0.f);
    if (isPlaying) m_performer->play(m_mix.data(), data.numSamples, position, sampleRate, isOffline);
    m_performer->playNotes(m_mix.data(), data.numSamples, sampleRate);
    AudioBusBuffers& out = data.outputs[0];
    for (int32 c = 0; c < out.numChannels; c++) std::copy(m_mix.begin(), m_mix.end(), out.channelBuffers32[c]);
    out.silenceFlags = 0;
    return kResultOk;
}

/// With m_mutex held.
std::string Instrument::voiceNow() const
{
    if (!m_voice.empty()) return m_voice;
    const int part = findPart();
    return part < 0 ? "air" : m_score->parts[size_t(part)].voice;
}

// What is saved with the score: lines of a name and its value, with a tab between them.

tresult PLUGIN_API Instrument::getState(IBStream* state)
{
    std::string text;
    {
        std::lock_guard lock(m_mutex);
        text = "score-singer\t1\n";
        if (!m_voice.empty()) text += "voice\t" + m_voice + "\n";
        if (m_choice.part >= 0) {
            text += "part\t" + std::to_string(m_choice.part) + "\n";
            text += "name\t" + m_choice.name + "\n";
            if (m_choice.isChosen) text += "chosen\t1\n";
        }
    }
    return state->write(text.data(), int32(text.size()), nullptr);
}

tresult PLUGIN_API Instrument::setState(IBStream* state)
{
    std::string text;
    char bytes[1024];
    int32 count = 0;
    while (state->read(bytes, sizeof bytes, &count) == kResultOk && count > 0) text.append(bytes, size_t(count));
    if (text.compare(0, 13, "score-singer\t") != 0) return kResultFalse;
    Choice choice;
    std::string voice;
    std::istringstream lines(text);
    for (std::string line; std::getline(lines, line);) {
        const size_t tab = line.find('\t');
        if (tab == std::string::npos) continue;
        const std::string name = line.substr(0, tab), value = line.substr(tab + 1);
        if (name == "voice" && isVoice(value)) voice = value;
        if (name == "part") choice.part = std::atoi(value.c_str());
        if (name == "name") choice.name = value;
        if (name == "chosen") choice.isChosen = value == "1";
    }
    {
        std::lock_guard lock(m_mutex);
        m_choice = choice;
        m_voice = voice;
    }
    m_isStateNew = true;
    return kResultOk;
}

IPlugView* PLUGIN_API Instrument::createView(FIDString name)
{
    return FIDStringsEqual(name, ViewType::kEditor) ? new Window(this) : nullptr;
}
