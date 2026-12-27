// SPDX-License-Identifier: GPL-3.0-only
#include "voice_loudness.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <string>

static const char MAGIC[12] = { 'O', 'D', 'D', 'V', 'O', 'I', 'C', 'E', 'S', 0, 0, 0 };
static const double LOUDEST_OVER_VOWELS = 1.5;

namespace {
struct Segment { size_t frames; bool isVowel; };

struct Reader {
    const std::vector<uint8_t>& bytes;
    size_t at;
    bool ok = true;

    int32_t int32()
    {
        if (at + 4 > bytes.size()) { ok = false; return 0; }
        const uint32_t value = bytes[at] | bytes[at + 1] << 8 | bytes[at + 2] << 16 | uint32_t(bytes[at + 3]) << 24;
        at += 4;
        return int32_t(value);
    }

    std::string string()
    {
        std::string text;
        while (true) {
            if (at >= bytes.size()) { ok = false; return ""; }
            const char c = char(bytes[at++]);
            if (!c) return text;
            text += c;
        }
    }
};
}

static int16_t sampleAt(const std::vector<uint8_t>& bytes, size_t at)
{
    return int16_t(uint16_t(bytes[at] | bytes[at + 1] << 8));
}

void evenLoudness(std::vector<uint8_t>& voice)
{
    if (voice.size() <= sizeof MAGIC || std::memcmp(voice.data(), MAGIC, sizeof MAGIC) != 0) return;
    Reader reader { voice, sizeof MAGIC };
    reader.int32(); // The sample rate.
    const int32_t frameLength = reader.int32();
    while (!reader.string().empty()) {} // The names of the phonemes, up to an empty one.
    std::vector<Segment> segments;
    while (!reader.string().empty()) {
        const int32_t frames = reader.int32();
        const bool isVowel = reader.int32() != 0;
        if (frames < 0) return;
        segments.push_back({ size_t(frames), isVowel });
    }
    if (!reader.ok || frameLength <= 0) return;

    const size_t frameBytes = size_t(frameLength) * 2;
    std::vector<double> vowels;
    std::vector<std::pair<size_t, double>> transitions;
    size_t offset = reader.at;
    for (const Segment& segment : segments) {
        for (size_t i = 0; i < segment.frames; i++, offset += frameBytes) {
            if (offset + frameBytes > voice.size()) return;
            double sum = 0;
            for (size_t at = offset; at < offset + frameBytes; at += 2) {
                const double sample = sampleAt(voice, at);
                sum += sample * sample;
            }
            const double loudness = std::sqrt(sum / frameLength);
            if (segment.isVowel) vowels.push_back(loudness);
            else transitions.push_back({ offset, loudness });
        }
    }
    if (vowels.empty()) return;
    std::nth_element(vowels.begin(), vowels.begin() + vowels.size() / 2, vowels.end());
    const double loudest = vowels[vowels.size() / 2] * LOUDEST_OVER_VOWELS;
    if (loudest == 0) return;
    for (const auto& [start, loudness] : transitions) {
        if (loudness <= loudest) continue;
        const double gain = loudest / loudness;
        for (size_t at = start; at < start + frameBytes; at += 2) {
            // Rounded as JavaScript's Math.round does, so the app and the library sing the same.
            const int16_t sample = int16_t(std::floor(sampleAt(voice, at) * gain + 0.5));
            voice[at] = uint8_t(sample & 0xff);
            voice[at + 1] = uint8_t(uint16_t(sample) >> 8);
        }
    }
}
