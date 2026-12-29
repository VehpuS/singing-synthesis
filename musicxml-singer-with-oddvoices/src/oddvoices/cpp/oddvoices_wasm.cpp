#include <cstdio>
#include <map>
#include <memory>
#include <string>

#include <emscripten.h>
#include <emscripten/bind.h>
#include "sing.hpp"

// Expensive state is created once and reused across calls:
// - the G2P dictionary (cmudict, ~134k entries) is parsed on first use only;
// - each .voice file (60-95 MB) is parsed once and kept in memory by name.
// Before this, both were rebuilt for every part that was sung.

static const char *k_cmudictPath = "oddvoices/cmudict-0.7b";
static const char *k_outWAVPath = "/out.wav";

static std::unique_ptr<oddvoices::g2p::G2P> s_g2p;
static std::map<std::string, std::unique_ptr<oddvoices::Voice>> s_voices;

static oddvoices::g2p::G2P &getG2P()
{
    if (!s_g2p)
    {
        s_g2p = std::make_unique<oddvoices::g2p::G2P>(k_cmudictPath);
    }
    return *s_g2p;
}

// Parse a .voice file that was written to the virtual filesystem and keep it under `name`.
// The file is deleted afterwards since the parsed voice holds its own copy of the data.
// Returns an empty string on success, or an error message.
std::string loadVoice(std::string name, std::string path)
{
    if (s_voices.count(name))
    {
        std::remove(path.c_str());
        return "";
    }
    auto voice = std::make_unique<oddvoices::Voice>();
    voice->initFromFile(path);
    std::remove(path.c_str());
    if (!voice->hasInitFinished())
    {
        return "Failed to load voice '" + name + "' from " + path;
    }
    s_voices[name] = std::move(voice);
    return "";
}

bool hasVoice(std::string name)
{
    return s_voices.count(name) > 0;
}

// Sing `json` with a previously loaded voice. On success the WAV is written to
// outputPath() and an empty string is returned; otherwise an error message is returned.
std::string sing(std::string voiceName, std::string json, std::string lyrics)
{
    auto it = s_voices.find(voiceName);
    if (it == s_voices.end())
    {
        return "Voice not loaded: " + voiceName;
    }
    auto [ok, error] = oddvoices::frontend::singJSON(*it->second, getG2P(), json, k_outWAVPath, lyrics);
    return ok ? "" : error;
}

// The phonemes `word` (in lower case) is sung with, from the dictionary or by its letters, separated by spaces.
// The worker uses them to give each note exactly one syllable (fitSyllables.ts).
std::string pronounce(std::string word)
{
    std::string result;
    for (const auto &phoneme : getG2P().pronounceWord(word))
    {
        result += result.empty() ? phoneme : " " + phoneme;
    }
    return result;
}

// Parse the dictionary ahead of time so the first sing() call doesn't pay for it.
void warmUp()
{
    getG2P();
}

std::string outputPath()
{
    return k_outWAVPath;
}

EMSCRIPTEN_BINDINGS(oddvoices_wasm)
{
    emscripten::function("loadVoice", &loadVoice);
    emscripten::function("hasVoice", &hasVoice);
    emscripten::function("sing", &sing);
    emscripten::function("pronounce", &pronounce);
    emscripten::function("warmUp", &warmUp);
    emscripten::function("outputPath", &outputPath);
}
