// SPDX-License-Identifier: GPL-3.0-only
#include "performer.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <map>

namespace {
/// A silence this long ends a phrase. Shorter ones stay inside it, so a word's end and the next one's start keep their
/// place in the rest between them.
constexpr long long PHRASE_REST = 300000;
/// Notes closer than this sound together. MuseScore rounds times to a microsecond.
constexpr long long TOGETHER = 1000;
/// Time for the last note to fade out, after a phrase's end.
constexpr double TAIL_SECONDS = 0.5;
/// How long a note rings on when it is let go while notes are being entered.
constexpr double NOTE_FADE_SECONDS = 0.08;
constexpr double NOTE_SECONDS = 2;
/// What a note sings by itself.
const Syllable SINGLE_SYLLABLE { "la", false };

/// Brings the voices to about the same loudness (tests/plugin_test.cpp measures it), a little above that of MuseScore's
/// own sounds, and leaves room for a choir of them.
double gainOf(const std::string& voice)
{
    if (voice == "air") return 1.4;
    if (voice == "cicada") return 1.15;
    if (voice == "quake") return 1;
    return 0.35; // Sinsy.
}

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

std::string requestOf(const std::string& voice, const std::vector<SungNote>& notes, const std::string& language,
                      const std::string& script)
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
    json += "],\"language\":";
    appendString(json, language);
    if (!script.empty()) {
        json += ",\"script\":";
        appendString(json, script);
    }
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

} // namespace

std::vector<std::pair<PlacedPhrase, std::string>> phrasesOf(const Part& part, const Line& line, const std::string& voice)
{
    std::vector<Note> notes = line.notes;
    notes.erase(std::remove_if(notes.begin(), notes.end(), [](const Note& note) { return note.duration <= 0; }), notes.end());
    // The highest of a chord first: it is the first line.
    std::stable_sort(notes.begin(), notes.end(), [](const Note& a, const Note& b) {
        return a.start != b.start ? a.start < b.start : a.pitch > b.pitch;
    });

    // Which syllable goes on with a word.
    std::map<long long, bool> continuesWord;
    bool isHyphened = false;
    for (const auto& [time, syllable] : line.syllables) {
        continuesWord[time] = isHyphened;
        isHyphened = syllable.isHyphenedToNext;
    }

    std::vector<std::vector<SungNote>> singers;
    for (size_t i = 0; i < notes.size();) {
        size_t end = i + 1;
        while (end < notes.size() && notes[end].start - notes[i].start < TOGETHER) end++;
        SungNote sung;
        const auto syllable = line.syllables.lower_bound(notes[i].start - TOGETHER);
        if (syllable != line.syllables.end() && syllable->first < notes[i].start + TOGETHER) {
            sung.syllable = &syllable->second;
            sung.continuesWord = continuesWord[syllable->first];
        }
        for (size_t singer = 0; i < end; i++, singer++) {
            sung.note = notes[i];
            if (singers.size() <= singer) singers.emplace_back();
            // A voice sings one note at a time.
            if (!singers[singer].empty()) {
                Note& before = singers[singer].back().note;
                before.duration = std::min(before.duration, notes[i].start - before.start);
            }
            singers[singer].push_back(sung);
        }
    }

    std::vector<std::pair<PlacedPhrase, std::string>> phrases;
    for (const std::vector<SungNote>& sungLine : singers) {
        std::vector<SungNote> phrase;
        const auto finish = [&] {
            if (phrase.empty()) return;
            const Note& last = phrase.back().note;
            PlacedPhrase placed { phrase.front().note.start, last.start + last.duration, nullptr };
            phrases.emplace_back(placed, requestOf(voice, phrase, part.language, part.script));
            phrase.clear();
        };
        for (const SungNote& sung : sungLine) {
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

void Performer::perform(const Part& part, const std::string& voice)
{
    auto performance = std::make_shared<Performance>();
    for (const Line& line : part.lines) {
        for (auto& [placed, request] : phrasesOf(part, line, voice)) {
            placed.phrase = m_singers->sing(request);
            performance->phrases.push_back(std::move(placed));
        }
    }
    std::stable_sort(performance->phrases.begin(), performance->phrases.end(),
                     [](const PlacedPhrase& a, const PlacedPhrase& b) { return a.start < b.start; });
    performance->gain = gainOf(voice);
    std::lock_guard lock(m_mutex);
    m_performance = std::move(performance);
}

void Performer::performNothing()
{
    std::lock_guard lock(m_mutex);
    m_performance = std::make_shared<Performance>();
}

std::shared_ptr<const Performer::Performance> Performer::performance() const
{
    std::lock_guard lock(m_mutex);
    return m_performance;
}

Performer::Progress Performer::progress() const
{
    Progress progress;
    for (const PlacedPhrase& placed : performance()->phrases) {
        const Phrase::State state = placed.phrase->state();
        progress.all++;
        if (state == Phrase::State::Sung) progress.sung++;
        if (state == Phrase::State::Failed) progress.failed++;
    }
    return progress;
}

void Performer::play(float* out, int samples, long long position, double sampleRate, bool isWaiting) const
{
    const auto performance = this->performance();
    const double from = double(position) / sampleRate, to = double(position + samples) / sampleRate;
    for (const PlacedPhrase& placed : performance->phrases) {
        const double start = double(placed.start) / 1e6;
        if (start >= to) break;
        if (double(placed.end) / 1e6 + TAIL_SECONDS < from) continue;
        if (isWaiting) m_singers->wait(placed.phrase);
        if (placed.phrase->state() != Phrase::State::Sung) continue;
        const Phrase& phrase = *placed.phrase;
        const double step = phrase.sampleRate / sampleRate;
        double at = (from - start) * phrase.sampleRate;
        for (int i = 0; i < samples; i++, at += step) {
            if (at >= 0 && at < double(phrase.samples.size())) out[i] += float(performance->gain) * sampleBetween(phrase.samples, at);
        }
    }
}

void Performer::startNote(double pitch, const std::string& voice)
{
    SungNote note;
    note.note = { 0, static_cast<long long>(NOTE_SECONDS * 1e6), pitch, false };
    note.syllable = &SINGLE_SYLLABLE;
    PhrasePtr phrase = m_singers->sing(requestOf(voice, { note }, "en", "latin"));
    std::lock_guard lock(m_mutex);
    m_notes.push_back({ pitch, std::move(phrase), gainOf(voice) });
}

void Performer::stopNote(double pitch)
{
    std::lock_guard lock(m_mutex);
    for (SingleNote& note : m_notes) {
        if (std::abs(note.pitch - pitch) < 1) note.isStopping = true;
    }
}

void Performer::playNotes(float* out, int samples, double sampleRate)
{
    std::unique_lock lock(m_mutex, std::try_to_lock);
    if (!lock) return;
    const double fadeStep = 1 / (NOTE_FADE_SECONDS * sampleRate);
    for (SingleNote& note : m_notes) {
        if (note.phrase->state() != Phrase::State::Sung) continue;
        const Phrase& phrase = *note.phrase;
        const double step = phrase.sampleRate / sampleRate;
        for (int i = 0; i < samples && note.fade > 0; i++, note.at += step) {
            out[i] += float(note.gain * note.fade) * sampleBetween(phrase.samples, note.at);
            if (note.isStopping) note.fade -= fadeStep;
        }
    }
    m_notes.erase(std::remove_if(m_notes.begin(), m_notes.end(), [](const SingleNote& note) {
        const Phrase::State state = note.phrase->state();
        // A note let go before it was sung is not heard.
        return note.fade <= 0 || state == Phrase::State::Failed || (note.isStopping && state != Phrase::State::Sung)
               || (state == Phrase::State::Sung && note.at >= double(note.phrase->samples.size()));
    }), m_notes.end());
}
