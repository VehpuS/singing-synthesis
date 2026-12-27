// SPDX-License-Identifier: GPL-3.0-only
#include "sampler.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace {
/// A silence this long ends a phrase. Shorter ones stay inside it, so a word's end and the next one's start keep their
/// place in the rest between them.
constexpr long long PHRASE_REST = 300000;
/// Notes closer than this sound together. MuseScore rounds times to a microsecond.
constexpr long long TOGETHER = 1000;
/// Time for the last note to fade in, after a phrase's end.
constexpr double TAIL_SECONDS = 0.5;
/// How far ahead a phrase has to be sung before playback starts.
constexpr double READY_SECONDS = 4;
/// How long a note rings on when it is let go while notes are being entered.
constexpr double AUDITION_FADE_SECONDS = 0.08;
constexpr double AUDITION_SECONDS = 2;

void appendString(std::string& json, const std::string& text)
{
    json += '"';
    for (const char c : text) {
        if (c == '"' || c == '\\') json += '\\';
        if (static_cast<unsigned char>(c) < 0x20) {
            char escaped[8];
            std::snprintf(escaped, sizeof escaped, "\\u%04x", c);
            json += escaped;
        } else {
            json += c;
        }
    }
    json += '"';
}

void appendNumber(std::string& json, double value)
{
    char text[32];
    std::snprintf(text, sizeof text, "%.6f", value);
    // The user's locale may write a decimal comma.
    for (char* c = text; *c; c++) if (*c == ',') *c = '.';
    json += text;
}

struct SungNote {
    Note note;
    const Syllable* syllable = nullptr;
    bool continuesWord = false;
};

std::string requestOf(const std::string& voice, const std::vector<SungNote>& notes, const std::string& partLyrics)
{
    const long long start = notes.front().note.start;
    std::string json = "{\"voice\":";
    appendString(json, voice);
    json += ",\"notes\":[";
    bool isFirst = true;
    for (const SungNote& sung : notes) {
        if (!isFirst) json += ',';
        isFirst = false;
        json += "{\"time\":";
        appendNumber(json, double(sung.note.start - start) / 1e6);
        json += ",\"seconds\":";
        appendNumber(json, double(sung.note.duration) / 1e6);
        json += ",\"pitch\":";
        appendNumber(json, sung.note.pitch);
        if (sung.note.isStaccato) json += ",\"staccato\":true";
        if (sung.syllable) {
            json += ",\"syllable\":";
            appendString(json, sung.syllable->text);
            if (sung.continuesWord) json += ",\"continuesWord\":true";
        }
        json += '}';
    }
    json += "],\"partLyrics\":";
    appendString(json, partLyrics);
    return json + "}";
}

/// The sample between two others, from the four around it (Catmull-Rom), which keeps the voices' highs.
float sampleBetween(const std::vector<float>& samples, double at)
{
    const auto i = static_cast<long long>(std::floor(at));
    const auto n = static_cast<long long>(samples.size());
    const auto get = [&](long long k) { return k >= 0 && k < n ? samples[size_t(k)] : 0.f; };
    const float t = float(at - double(i));
    const float a = get(i - 1), b = get(i), c = get(i + 1), d = get(i + 2);
    return b + 0.5f * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

double dynamicAt(const std::map<long long, double>& dynamics, long long time)
{
    if (dynamics.empty()) return 0.5;
    auto next = dynamics.upper_bound(time);
    return next == dynamics.begin() ? next->second : std::prev(next)->second;
}
} // namespace

double gainOf(double dynamic)
{
    // MuseScore halves the number for each step below mf; to the ear that is a step of about 4 dB.
    return dynamic <= 0 ? 0 : std::pow(std::min(dynamic, 1.0), 0.7);
}

std::vector<std::pair<PlacedPhrase, std::string>> phrasesOf(const Track& track)
{
    std::vector<Note> notes = track.notes;
    notes.erase(std::remove_if(notes.begin(), notes.end(), [](const Note& note) { return note.duration <= 0; }), notes.end());
    // The highest of a chord first: it is the first line.
    std::stable_sort(notes.begin(), notes.end(), [](const Note& a, const Note& b) {
        return a.start != b.start ? a.start < b.start : a.pitch > b.pitch;
    });

    // The part's words, which tell its language, and which syllable goes on with a word.
    std::string partLyrics;
    std::map<long long, bool> continuesWord;
    bool isHyphened = false;
    for (const auto& [time, syllable] : track.syllables) {
        if (!partLyrics.empty() && !isHyphened) partLyrics += ' ';
        partLyrics += syllable.text;
        continuesWord[time] = isHyphened;
        isHyphened = syllable.isHyphenedToNext;
    }

    std::vector<std::vector<SungNote>> lines;
    for (size_t i = 0; i < notes.size();) {
        size_t end = i + 1;
        while (end < notes.size() && notes[end].start - notes[i].start < TOGETHER) end++;
        SungNote sung;
        const auto syllable = track.syllables.lower_bound(notes[i].start - TOGETHER);
        if (syllable != track.syllables.end() && syllable->first < notes[i].start + TOGETHER) {
            sung.syllable = &syllable->second;
            sung.continuesWord = continuesWord[syllable->first];
        }
        for (size_t line = 0; i < end; i++, line++) {
            sung.note = notes[i];
            if (lines.size() <= line) lines.emplace_back();
            // A voice sings one note at a time.
            if (!lines[line].empty()) {
                Note& before = lines[line].back().note;
                before.duration = std::min(before.duration, notes[i].start - before.start);
            }
            lines[line].push_back(sung);
        }
    }

    std::vector<std::pair<PlacedPhrase, std::string>> phrases;
    for (const std::vector<SungNote>& line : lines) {
        std::vector<SungNote> phrase;
        const auto finish = [&] {
            if (phrase.empty()) return;
            const Note& last = phrase.back().note;
            PlacedPhrase placed { phrase.front().note.start, last.start + last.duration, nullptr };
            phrases.emplace_back(placed, requestOf(track.voice, phrase, partLyrics));
            phrase.clear();
        };
        for (const SungNote& sung : line) {
            if (!phrase.empty()) {
                const Note& before = phrase.back().note;
                if (sung.note.start - (before.start + before.duration) >= PHRASE_REST) finish();
            }
            phrase.push_back(sung);
        }
        finish();
    }
    std::stable_sort(phrases.begin(), phrases.end(), [](const auto& a, const auto& b) { return a.first.start < b.first.start; });
    return phrases;
}

Track* Sampler::addTrack(const std::string& voice, double gain)
{
    std::lock_guard lock(m_mutex);
    m_tracks.push_back(std::make_unique<Track>(voice, gain));
    return m_tracks.back().get();
}

void Sampler::clearTrack(Track* track)
{
    std::lock_guard lock(m_mutex);
    track->notes.clear();
    track->syllables.clear();
    track->dynamics.clear();
}

void Sampler::finishTrack(Track* track)
{
    auto performance = std::make_shared<Performance>();
    for (auto& [placed, request] : phrasesOf(*track)) {
        placed.phrase = m_singers->sing(request);
        performance->phrases.push_back(std::move(placed));
    }
    performance->dynamics = track->dynamics;
    performance->gain = track->gain;
    std::lock_guard lock(m_mutex);
    m_performances[track] = std::move(performance);
}

std::vector<std::shared_ptr<const Performance>> Sampler::performances() const
{
    std::lock_guard lock(m_mutex);
    std::vector<std::shared_ptr<const Performance>> all;
    for (const auto& [track, performance] : m_performances) all.push_back(performance);
    return all;
}

bool Sampler::isReady() const
{
    const auto from = static_cast<long long>(double(m_position) / m_sampleRate * 1e6);
    const long long to = from + static_cast<long long>(READY_SECONDS * 1e6);
    for (const auto& performance : performances()) {
        for (const PlacedPhrase& placed : performance->phrases) {
            if (placed.end >= from && placed.start <= to && placed.phrase->state() == Phrase::State::Waiting) return false;
        }
    }
    return true;
}

void Sampler::startAudition(Track* track, double pitch, const std::string& syllable, double dynamic)
{
    const Syllable sung { syllable, false };
    SungNote note;
    note.note = { 0, static_cast<long long>(AUDITION_SECONDS * 1e6), pitch, false };
    if (!syllable.empty()) note.syllable = &sung;
    PhrasePtr phrase = m_singers->sing(requestOf(track->voice, { note }, syllable));
    std::lock_guard lock(m_mutex);
    m_auditions.push_back({ track, pitch, std::move(phrase), track->gain * gainOf(dynamic) });
}

void Sampler::stopAudition(Track* track, double pitch)
{
    std::lock_guard lock(m_mutex);
    for (Audition& audition : m_auditions) {
        if (audition.track == track && std::abs(audition.pitch - pitch) < 1) audition.isStopping = true;
    }
}

void Sampler::stopAuditions()
{
    std::lock_guard lock(m_mutex);
    for (Audition& audition : m_auditions) audition.isStopping = true;
}

void Sampler::mix(const Performance& performance, float* out, int samples, long long position, double sampleRate) const
{
    const double from = double(position) / sampleRate, to = double(position + samples) / sampleRate;
    const auto gainAt = [&](double time) {
        return performance.gain * gainOf(dynamicAt(performance.dynamics, static_cast<long long>(time * 1e6)));
    };
    const double gain = gainAt(from), gainStep = (gainAt(to) - gain) / samples;
    for (const PlacedPhrase& placed : performance.phrases) {
        const double start = double(placed.start) / 1e6;
        if (start >= to) break;
        if (double(placed.end) / 1e6 + TAIL_SECONDS < from || placed.phrase->state() != Phrase::State::Sung) continue;
        const Phrase& phrase = *placed.phrase;
        const double step = phrase.sampleRate / sampleRate;
        double at = (from - start) * phrase.sampleRate, level = gain;
        for (int i = 0; i < samples; i++, at += step, level += gainStep) {
            if (at >= 0 && at < double(phrase.samples.size())) out[i] += float(level) * sampleBetween(phrase.samples, at);
        }
    }
}

void Sampler::mixAuditions(float* out, int samples)
{
    std::unique_lock lock(m_mutex, std::try_to_lock);
    if (!lock) return;
    const double fadeStep = 1 / (AUDITION_FADE_SECONDS * m_sampleRate);
    for (Audition& audition : m_auditions) {
        if (audition.phrase->state() != Phrase::State::Sung) continue;
        const Phrase& phrase = *audition.phrase;
        const double step = phrase.sampleRate / m_sampleRate;
        for (int i = 0; i < samples && audition.fade > 0; i++, audition.at += step) {
            out[i] += float(audition.gain * audition.fade) * sampleBetween(phrase.samples, audition.at);
            if (audition.isStopping) audition.fade -= fadeStep;
        }
    }
    m_auditions.erase(std::remove_if(m_auditions.begin(), m_auditions.end(), [](const Audition& audition) {
        const Phrase::State state = audition.phrase->state();
        // A note let go before it was sung is not heard.
        return audition.fade <= 0 || state == Phrase::State::Failed || (audition.isStopping && state != Phrase::State::Sung)
               || (state == Phrase::State::Sung && audition.at >= double(audition.phrase->samples.size()));
    }), m_auditions.end());
}

void Sampler::process(float** channels, int channelCount, int samples, long long position)
{
    m_mix.assign(size_t(samples), 0.f);
    if (m_isPlaying) {
        for (const auto& performance : performances()) mix(*performance, m_mix.data(), samples, position, m_sampleRate);
    }
    mixAuditions(m_mix.data(), samples);
    for (int c = 0; c < channelCount; c++) std::copy(m_mix.begin(), m_mix.end(), channels[c]);
}

void Sampler::startOffline(double sampleRate) { m_offlineSampleRate = sampleRate; }
void Sampler::stopOffline() { m_offlineSampleRate.reset(); }

void Sampler::processOffline(float** channels, int channelCount, int samples)
{
    const double sampleRate = m_offlineSampleRate.value_or(m_sampleRate);
    const long long position = m_position;
    const auto to = static_cast<long long>(double(position + samples) / sampleRate * 1e6);
    m_mix.assign(size_t(samples), 0.f);
    for (const auto& performance : performances()) {
        for (const PlacedPhrase& placed : performance->phrases) {
            if (placed.start >= to) break;
            m_singers->wait(placed.phrase);
        }
        mix(*performance, m_mix.data(), samples, position, sampleRate);
    }
    m_position = position + samples;
    for (int c = 0; c < channelCount; c++) std::copy(m_mix.begin(), m_mix.end(), channels[c]);
}
