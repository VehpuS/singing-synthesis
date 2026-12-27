// SPDX-License-Identifier: GPL-3.0-only
//
// Performs one part of the score: cuts its notes and words into phrases for the singers, and mixes them at the position
// MuseScore asks for.
#pragma once

#include <memory>
#include <mutex>
#include <string>
#include <utility>
#include <vector>

#include "score.h"
#include "singers.h"

/// The voices plan.ts knows, in the order of the plugins (entry.cpp).
inline const std::vector<std::string> VOICES { "air", "cicada", "quake", "sinsy" };

/// A phrase in its place in the score.
struct PlacedPhrase {
    long long start;
    long long end; // Of its last note.
    PhrasePtr phrase;
};

/// The requests for a line's phrases (plan.ts), in order. Notes that sound together are sung as lines of their own.
std::vector<std::pair<PlacedPhrase, std::string>> phrasesOf(const Part& part, const Line& line, const std::string& voice);

class Performer {
public:
    explicit Performer(std::shared_ptr<Singers> singers)
        : m_singers(std::move(singers)) {}

    /// Has a part sung from now on. What was sung before goes on until then.
    void perform(const Part& part, const std::string& voice);
    void performNothing();

    struct Progress {
        size_t sung = 0;
        size_t failed = 0;
        size_t all = 0;
    };
    Progress progress() const;

    /// Adds what the part sings at a position, in samples from the start of the score. With `isWaiting` it waits for
    /// phrases that aren't sung yet, for an export.
    void play(float* out, int samples, long long position, double sampleRate, bool isWaiting) const;

    /// A note sung by itself, while notes are being entered.
    void startNote(double pitch, const std::string& voice);
    void stopNote(double pitch);
    void playNotes(float* out, int samples, double sampleRate);

private:
    /// Never changed once made, so that the audio thread can keep using the one it has.
    struct Performance {
        std::vector<PlacedPhrase> phrases;
        double gain = 1;
    };
    struct SingleNote {
        double pitch;
        PhrasePtr phrase;
        double gain;
        double at = 0; // In the phrase's samples.
        double fade = 1;
        bool isStopping = false;
    };

    std::shared_ptr<const Performance> performance() const;

    const std::shared_ptr<Singers> m_singers;
    mutable std::mutex m_mutex;
    std::shared_ptr<const Performance> m_performance = std::make_shared<Performance>();
    std::vector<SingleNote> m_notes;
};
