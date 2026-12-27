// SPDX-License-Identifier: GPL-3.0-only
//
// The plugin: one instrument in MuseScore's mixer, which sings one part of the score. MuseScore tells a plugin which
// notes it plays and when, but not their words, so the plugin follows the score itself (score.h) and sings what the
// score has at the position MuseScore plays. MuseScore's notes only show which part that is.
#pragma once

#include <array>
#include <atomic>
#include <memory>
#include <mutex>
#include <string>
#include <vector>

#include "public.sdk/source/vst/vstsinglecomponenteffect.h"

#include "performer.h"
#include "score.h"

/// What the plugins in one MuseScore share.
struct Shared {
    Shared();
    std::shared_ptr<Singers> singers;
    std::unique_ptr<ScoreWatch> watch;
};

class Instrument : public Steinberg::Vst::SingleComponentEffect {
public:
    static Steinberg::FUnknown* create(void*) { return static_cast<Steinberg::Vst::IAudioProcessor*>(new Instrument); }

    // What the window shows and changes, all on MuseScore's main thread.

    struct View {
        Score::Source source = Score::Source::None;
        std::vector<std::string> parts;
        int part = -1;
        std::string voice;
        std::string words;
        Performer::Progress progress;
    };
    View view() const;
    void choosePart(int part);
    void chooseVoice(const std::string& voice);
    /// Now and then while the window is open.
    void saveIfNeeded();

    Steinberg::tresult PLUGIN_API initialize(Steinberg::FUnknown* context) override;
    Steinberg::tresult PLUGIN_API terminate() override;
    Steinberg::tresult PLUGIN_API setBusArrangements(Steinberg::Vst::SpeakerArrangement* inputs, Steinberg::int32 inputCount,
                                                     Steinberg::Vst::SpeakerArrangement* outputs,
                                                     Steinberg::int32 outputCount) override;
    Steinberg::tresult PLUGIN_API setProcessing(Steinberg::TBool) override { return Steinberg::kResultOk; }
    Steinberg::tresult PLUGIN_API process(Steinberg::Vst::ProcessData& data) override;
    Steinberg::tresult PLUGIN_API setState(Steinberg::IBStream* state) override;
    Steinberg::tresult PLUGIN_API getState(Steinberg::IBStream* state) override;
    Steinberg::tresult PLUGIN_API setComponentState(Steinberg::IBStream*) override { return Steinberg::kResultOk; }
    Steinberg::IPlugView* PLUGIN_API createView(Steinberg::FIDString name) override;

private:
    /// Which part, as the score names it, so that it is still found when parts are added or moved.
    struct Choice {
        int part = -1;
        std::string name;
        /// By the person, rather than by its notes or because nobody sings it yet.
        bool isChosen = false;
    };
    /// Notes MuseScore played lately, and how many of them each part has.
    struct Evidence {
        ScorePtr score;
        int notes = 0;
        std::vector<int> found;
    };

    bool onScore(const ScorePtr& score);
    void follow();
    int findPart() const;
    int firstFreePart() const;
    void weigh(long long time, double pitch);
    bool judge();
    std::string voiceNow() const;
    /// Has MuseScore keep the choices with the score.
    void changed();
    void saveFromMainThread();

    std::shared_ptr<Shared> m_shared;
    std::unique_ptr<Performer> m_performer;
    int m_listener = 0;
    /// One at a time decides what is sung.
    std::mutex m_following;

    /// Everything below but the atomics. The audio thread only ever tries to take it.
    mutable std::mutex m_mutex;
    ScorePtr m_score = std::make_shared<Score>();
    Choice m_choice;
    std::string m_voice; // Empty for the one that suits the part.
    Evidence m_evidence;
    std::vector<float> m_mix;
    std::atomic<bool> m_isStateNew { false };
    std::atomic<bool> m_isUnsaved { false };
    bool m_hasWaited = false;
};
