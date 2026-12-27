// SPDX-License-Identifier: GPL-3.0-only
//
// The process that sings. The plugin that MuseScore loads (singer_process.cpp) starts it and hands it one phrase at a
// time. It is a process of its own so that a crash in an engine can't take MuseScore and an unsaved score with it, and
// so that a damaged score file can't either: the scores the plugin follows are read here too. Sinsy sings
// each phrase in one more process, because it keeps its state in static variables: only a fresh one sings the same
// phrase the same way twice (the app starts a fresh WebAssembly instance for the same reason).
//
//   singer <data directory>          reads a phrase (JSON, plan.ts) a line, and answers each with
//                                    "ok <sample rate> <samples>\n" and the samples (16-bit, mono), or "error <why>\n"
//                                    a line "read <score file>" is answered with "text <bytes>\n" and what the
//                                    score's parts sing (playedScore.ts)
//   singer --sinsy <uscore> <wav>    sings one uscore with Sinsy; the singer starts itself this way
//   singer --even-loudness <in> <out>    prepares an oddvoices voice for the data directory
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iostream>
#include <iterator>
#include <map>
#include <memory>
#include <set>
#include <sstream>
#include <string>
#include <vector>

#include <spawn.h>
#include <sys/wait.h>
#include <unistd.h>

#include "mscz.h"
#include "quickjs.h"
#include "sing.hpp"
#include "voice_loudness.h"

extern "C" {
int sinsy_sing_uscore(char* uscorePath, char* wavPath, char* tempo);
const char* sinsy_phonemes(char* voice, char* text);
}

extern char** environ;

namespace {

/// The tempo the app writes a uscore for (sinsyInput/constants.ts).
char SINSY_TEMPO[] = "60";

struct Audio {
    int sampleRate = 0;
    std::vector<int16_t> samples;
};

std::string readFile(const std::string& path)
{
    std::ifstream file(path, std::ios::binary);
    if (!file) throw std::runtime_error("cannot read " + path);
    return { std::istreambuf_iterator<char>(file), {} };
}

/// The 16-bit mono WAV files both engines write.
Audio readWav(const std::string& path)
{
    const std::string bytes = readFile(path);
    Audio audio;
    if (bytes.size() < 12 || bytes.compare(0, 4, "RIFF") != 0) throw std::runtime_error("the engine wrote no audio");
    for (size_t at = 12; at + 8 <= bytes.size();) {
        uint32_t size;
        std::memcpy(&size, bytes.data() + at + 4, 4);
        const size_t start = at + 8;
        const size_t length = std::min<size_t>(size, bytes.size() - start);
        if (bytes.compare(at, 4, "fmt ") == 0 && length >= 8) std::memcpy(&audio.sampleRate, bytes.data() + start + 4, 4);
        if (bytes.compare(at, 4, "data") == 0) {
            audio.samples.resize(length / 2);
            std::memcpy(audio.samples.data(), bytes.data() + start, audio.samples.size() * 2);
        }
        at = start + size + (size & 1);
    }
    if (audio.sampleRate <= 0) throw std::runtime_error("the engine wrote no audio");
    return audio;
}

/// A directory for the engines' files while they sing one phrase, so that a singer that is stopped leaves none.
class ScratchDirectory {
public:
    ScratchDirectory()
    {
        const char* base = std::getenv("TMPDIR");
        std::string pattern = std::string(base && *base ? base : "/tmp") + "/score-singer-phrase-XXXXXX";
        if (!mkdtemp(pattern.data())) throw std::runtime_error("cannot make a directory for the audio");
        m_path = pattern;
    }
    ~ScratchDirectory()
    {
        for (const char* name : { "phrase.uscore", "phrase.wav" }) unlink(file(name).c_str());
        rmdir(m_path.c_str());
    }
    std::string file(const std::string& name) const { return m_path + "/" + name; }

private:
    std::string m_path;
};

class Singer {
public:
    Singer(const std::string& program, const std::string& data)
        : m_program(program), m_data(data)
    {
        // eSpeak NG looks for "espeak-ng-data" in here, in this process and in the ones that sing with Sinsy.
        setenv("ESPEAK_DATA_PATH", data.c_str(), 1);
        startScript();
    }

    ~Singer()
    {
        JS_FreeContext(m_js);
        JS_FreeRuntime(m_runtime);
    }

    Audio sing(const std::string& phrase)
    {
        // The plan is JSON, but its fields are read by the script that wrote it.
        const std::string text = planOf(phrase);
        JSValue plan = JS_ParseJSON(m_js, text.c_str(), text.size(), "<plan>");
        const std::string engine = field(plan, "engine");
        const std::string voice = field(plan, "voice");
        const std::string json = field(plan, "json");
        const std::string uscore = field(plan, "uscore");
        JS_FreeValue(m_js, plan);
        return engine == "sinsy" ? singSinsy(uscore) : singOddvoices(voice, json);
    }

    std::string readScore(const std::string& path)
    {
        const std::string bytes = readFile(path);
        return textOf(bytes.compare(0, 2, "PK") == 0 ? mainScoreOf(bytes) : bytes);
    }

private:
    Audio singOddvoices(const std::string& name, const std::string& json)
    {
        std::unique_ptr<oddvoices::Voice>& voice = m_voices[name];
        if (!voice) {
            auto loading = std::make_unique<oddvoices::Voice>();
            loading->initFromFile(m_data + "/voices/" + name + ".voice");
            if (!loading->hasInitFinished()) throw std::runtime_error("cannot load the voice " + name);
            voice = std::move(loading);
        }
        const ScratchDirectory scratch;
        const std::string wav = scratch.file("phrase.wav");
        const auto [ok, error] = oddvoices::frontend::singJSON(*voice, g2p(), json, wav, "");
        if (!ok) throw std::runtime_error(error);
        return readWav(wav);
    }

    Audio singSinsy(const std::string& uscore)
    {
        const ScratchDirectory scratch;
        std::string in = scratch.file("phrase.uscore"), out = scratch.file("phrase.wav");
        std::ofstream(in, std::ios::binary) << uscore;
        std::string sinsy = "--sinsy";
        char* arguments[] = { m_program.data(), sinsy.data(), in.data(), out.data(), nullptr };
        pid_t child = 0;
        if (posix_spawn(&child, m_program.c_str(), nullptr, nullptr, arguments, environ) != 0) {
            throw std::runtime_error("cannot start Sinsy");
        }
        int status = 0;
        waitpid(child, &status, 0);
        if (!WIFEXITED(status) || WEXITSTATUS(status) != 0) throw std::runtime_error("Sinsy could not sing this phrase");
        return readWav(out);
    }

    oddvoices::g2p::G2P& g2p()
    {
        if (!m_g2p) {
            const std::string path = m_data + "/cmudict-0.7b";
            m_g2p = std::make_unique<oddvoices::g2p::G2P>(path);
            std::istringstream lines(readFile(path));
            for (std::string line; std::getline(lines, line);) {
                std::string word = line.substr(0, line.find(' '));
                for (char& c : word) c = char(std::tolower(static_cast<unsigned char>(c)));
                m_words.insert(word);
            }
        }
        return *m_g2p;
    }

    // The script: the app's own code, which writes what an engine sings for a phrase.

    void startScript()
    {
        m_runtime = JS_NewRuntime();
        m_js = JS_NewContext(m_runtime);
        JS_SetContextOpaque(m_js, this);
        JSValue global = JS_GetGlobalObject(m_js);
        JSValue engines = JS_NewObject(m_js);
        JS_SetPropertyStr(m_js, engines, "pronounce", JS_NewCFunction(m_js, pronounce, "pronounce", 1));
        JS_SetPropertyStr(m_js, engines, "isWord", JS_NewCFunction(m_js, isWord, "isWord", 1));
        JS_SetPropertyStr(m_js, engines, "phonemes", JS_NewCFunction(m_js, phonemes, "phonemes", 2));
        JS_SetPropertyStr(m_js, global, "engines", engines);
        JS_FreeValue(m_js, global);
        // The app's code logs what it reads from a score.
        run("globalThis.console = { log() {}, info() {}, warn() {}, error() {}, debug() {} };", "<console>");
        run(readFile(m_data + "/plan.js"), "plan.js");
    }

    void run(const std::string& script, const char* name)
    {
        JSValue result = JS_Eval(m_js, script.c_str(), script.size(), name, JS_EVAL_TYPE_GLOBAL);
        if (JS_IsException(result)) throw std::runtime_error(scriptError(JS_GetException(m_js)));
        JS_FreeValue(m_js, result);
    }

    std::string textOf(const std::string& score)
    {
        JSValue global = JS_GetGlobalObject(m_js);
        JSValue read = JS_GetPropertyStr(m_js, global, "readScore");
        JSValue argument = JS_NewStringLen(m_js, score.data(), score.size());
        JSValue result = JS_Call(m_js, read, global, 1, &argument);
        JS_FreeValue(m_js, argument);
        JS_FreeValue(m_js, read);
        JS_FreeValue(m_js, global);
        if (JS_IsException(result)) throw std::runtime_error(scriptError(JS_GetException(m_js)));
        const std::string text = asString(result);
        JS_FreeValue(m_js, result);
        return text;
    }

    std::string planOf(const std::string& phrase)
    {
        JSValue global = JS_GetGlobalObject(m_js);
        JSValue plan = JS_GetPropertyStr(m_js, global, "plan");
        JSValue argument = JS_NewStringLen(m_js, phrase.data(), phrase.size());
        JSValue promise = JS_Call(m_js, plan, global, 1, &argument);
        JS_FreeValue(m_js, argument);
        JS_FreeValue(m_js, plan);
        JS_FreeValue(m_js, global);
        if (JS_IsException(promise)) throw std::runtime_error(scriptError(JS_GetException(m_js)));
        JSContext* context;
        while (JS_ExecutePendingJob(m_runtime, &context) > 0) {}
        const JSPromiseStateEnum state = JS_PromiseState(m_js, promise);
        JSValue result = JS_PromiseResult(m_js, promise);
        JS_FreeValue(m_js, promise);
        if (state != JS_PROMISE_FULFILLED) throw std::runtime_error(scriptError(result));
        const std::string text = asString(result);
        JS_FreeValue(m_js, result);
        return text;
    }

    std::string field(JSValue object, const char* name)
    {
        JSValue value = JS_GetPropertyStr(m_js, object, name);
        const std::string text = JS_IsUndefined(value) ? "" : asString(value);
        JS_FreeValue(m_js, value);
        return text;
    }

    std::string asString(JSValue value) const { return asString(m_js, value); }

    static std::string asString(JSContext* js, JSValue value)
    {
        size_t length = 0;
        const char* text = JS_ToCStringLen(js, &length, value);
        if (!text) return "";
        std::string copy(text, length);
        JS_FreeCString(js, text);
        return copy;
    }

    std::string scriptError(JSValue error)
    {
        const std::string text = asString(error);
        JS_FreeValue(m_js, error);
        return text.empty() ? "the words could not be read" : text;
    }

    static Singer& of(JSContext* js) { return *static_cast<Singer*>(JS_GetContextOpaque(js)); }

    static JSValue pronounce(JSContext* js, JSValue, int, JSValue* arguments)
    {
        std::string result;
        for (const std::string& phoneme : of(js).g2p().pronounceWord(asString(js, arguments[0]))) {
            result += result.empty() ? phoneme : " " + phoneme;
        }
        return JS_NewStringLen(js, result.data(), result.size());
    }

    static JSValue isWord(JSContext* js, JSValue, int, JSValue* arguments)
    {
        Singer& singer = of(js);
        singer.g2p();
        return JS_NewBool(js, singer.m_words.count(asString(js, arguments[0])) > 0);
    }

    static JSValue phonemes(JSContext* js, JSValue, int, JSValue* arguments)
    {
        std::string language = asString(js, arguments[0]), syllable = asString(js, arguments[1]);
        return JS_NewString(js, sinsy_phonemes(language.data(), syllable.data()));
    }

    std::string m_program;
    std::string m_data;
    std::unique_ptr<oddvoices::g2p::G2P> m_g2p;
    std::set<std::string> m_words;
    std::map<std::string, std::unique_ptr<oddvoices::Voice>> m_voices;
    JSRuntime* m_runtime = nullptr;
    JSContext* m_js = nullptr;
};

int evenLoudnessOf(const std::string& in, const std::string& out)
{
    const std::string bytes = readFile(in);
    std::vector<uint8_t> voice(bytes.begin(), bytes.end());
    evenLoudness(voice);
    std::ofstream file(out, std::ios::binary);
    file.write(reinterpret_cast<const char*>(voice.data()), std::streamsize(voice.size()));
    return file ? 0 : 1;
}

} // namespace

int main(int argc, char** argv)
{
    try {
        if (argc == 4 && std::string(argv[1]) == "--even-loudness") return evenLoudnessOf(argv[2], argv[3]);
        if (argc == 4 && std::string(argv[1]) == "--sinsy") return sinsy_sing_uscore(argv[2], argv[3], SINSY_TEMPO);
        if (argc != 2) {
            std::fprintf(stderr, "usage: singer <data directory> | singer --even-loudness <in.voice> <out.voice>\n");
            return 2;
        }
        // The answers go to a copy of standard output, so nothing an engine prints gets in among them.
        FILE* answers = fdopen(dup(STDOUT_FILENO), "wb");
        dup2(STDERR_FILENO, STDOUT_FILENO);
        Singer singer(argv[0], argv[1]);
        for (std::string phrase; std::getline(std::cin, phrase);) {
            try {
                if (phrase.compare(0, 5, "read ") == 0) {
                    const std::string score = singer.readScore(phrase.substr(5));
                    std::fprintf(answers, "text %zu\n", score.size());
                    std::fwrite(score.data(), 1, score.size(), answers);
                    std::fflush(answers);
                    continue;
                }
                const Audio audio = singer.sing(phrase);
                std::fprintf(answers, "ok %d %zu\n", audio.sampleRate, audio.samples.size());
                std::fwrite(audio.samples.data(), 2, audio.samples.size(), answers);
            } catch (const std::exception& error) {
                std::string why = error.what();
                for (char& c : why) if (c == '\n') c = ' ';
                std::fprintf(answers, "error %s\n", why.c_str());
            }
            std::fflush(answers);
        }
        return 0;
    } catch (const std::exception& error) {
        std::fprintf(stderr, "singer: %s\n", error.what());
        return 1;
    }
}
