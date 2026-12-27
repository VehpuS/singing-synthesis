// SPDX-License-Identifier: GPL-3.0-only
//
// What one MuseScore instrument plays: its notes and words, cut into phrases that singers sing, and mixed at the
// position MuseScore asks for.
#pragma once

#include <map>
#include <memory>
#include <mutex>
#include <optional>
#include <set>
#include <string>
#include <vector>

#include "singers.h"

struct Note {
    long long start; // Microseconds, as everywhere here.
    long long duration;
    double pitch; // MIDI pitch, with cents as a fraction.
    bool isStaccato;
};

struct Syllable {
    std::string text;
    bool isHyphenedToNext;
};

/// A line of the score: a staff's voice.
class Track {
public:
    Track(std::string voice, double gain)
        : voice(std::move(voice)), gain(gain) {}

    const std::string voice;
    const double gain;
    std::vector<Note> notes;
    std::map<long long, Syllable> syllables;
    std::map<long long, double> dynamics;
};

/// A phrase in its place in the score.
struct PlacedPhrase {
    long long start;
    long long end; // Of its last note.
    PhrasePtr phrase;
};

/// Everything a track plays, never changed once made, so that the audio thread can keep using the one it has.
struct Performance {
    std::vector<PlacedPhrase> phrases;
    std::map<long long, double> dynamics;
    double gain = 1;
};

/// The requests for a track's phrases (plan.ts), in order. Notes that sound together are sung as lines of their own.
std::vector<std::pair<PlacedPhrase, std::string>> phrasesOf(const Track& track);

/// How loud a note is at one of MuseScore's dynamics (0 to 1, with mf at a half).
double gainOf(double dynamic);

class Sampler {
public:
    explicit Sampler(std::shared_ptr<Singers> singers)
        : m_singers(std::move(singers)) {}

    void setSampleRate(double sampleRate) { m_sampleRate = sampleRate; }

    Track* addTrack(const std::string& voice, double gain);
    void clearTrack(Track* track);
    /// The track has all its notes: has them sung.
    void finishTrack(Track* track);

    void setPlaying(bool isPlaying) { m_isPlaying = isPlaying; }
    void setPosition(long long sample) { m_position = sample; }
    /// Whether what comes next can be heard.
    bool isReady() const;

    void startAudition(Track* track, double pitch, const std::string& syllable, double dynamic);
    void stopAudition(Track* track, double pitch);
    void stopAuditions();

    /// Fills the buffers with what plays at the position.
    void process(float** channels, int channelCount, int samples, long long position);

    void startOffline(double sampleRate);
    void stopOffline();
    /// As process, from one call to the next, waiting for phrases that are not sung yet.
    void processOffline(float** channels, int channelCount, int samples);

private:
    struct Audition {
        const Track* track;
        double pitch;
        PhrasePtr phrase;
        double gain;
        double at = 0; // In the phrase's samples.
        double fade = 1;
        bool isStopping = false;
    };

    std::vector<std::shared_ptr<const Performance>> performances() const;
    void mix(const Performance& performance, float* out, int samples, long long position, double sampleRate) const;
    void mixAuditions(float* out, int samples);

    const std::shared_ptr<Singers> m_singers;
    double m_sampleRate = 48000;
    std::optional<double> m_offlineSampleRate;
    std::atomic<bool> m_isPlaying { false };
    std::atomic<long long> m_position { 0 };
    std::vector<float> m_mix;

    // MuseScore calls everything here on its audio engine's thread today, but its interface doesn't promise that.
    mutable std::mutex m_mutex;
    std::vector<std::unique_ptr<Track>> m_tracks;
    std::map<const Track*, std::shared_ptr<const Performance>> m_performances;
    std::vector<Audition> m_auditions;
};
