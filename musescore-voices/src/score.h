// SPDX-License-Identifier: GPL-3.0-only
//
// Follows the score that MuseScore has open: the add-on (addon/score-singer) writes it as it changes, and without the
// add-on the last saved file has to do. Every Score Singer instrument in this MuseScore shares one ScoreWatch.
#pragma once

#include <atomic>
#include <condition_variable>
#include <filesystem>
#include <functional>
#include <map>
#include <memory>
#include <mutex>
#include <optional>
#include <set>
#include <string>
#include <thread>
#include <vector>

struct Note {
    long long start; // Microseconds, as everywhere here.
    long long duration;
    double pitch; // MIDI pitch, with cents as a fraction.
    bool isStaccato;
};

struct Syllable {
    std::string text;
    bool isHyphenedToNext;
    std::string language;
};

/// A staff's voice.
struct Line {
    std::vector<Note> notes;
    std::map<long long, Syllable> syllables;
};

struct Part {
    std::string name;
    /// The languages of its words, for the window.
    std::string languages;
    std::vector<Line> lines;

    bool hasWords() const;
    /// How its words begin, for the window.
    std::string firstWords() const;
    /// Whether one of its notes starts about then.
    bool hasNote(long long time, double pitch) const;
};

struct Score {
    enum class Source { None, Saved, Live };
    Source source = Source::None;
    std::vector<Part> parts;
};

using ScorePtr = std::shared_ptr<const Score>;

/// What readScore gives (playedScore.ts).
std::vector<Part> readParts(const std::string& text);

class ScoreWatch {
public:
    /// Gives false when MuseScore plays other notes than the score has, so another saved score is tried.
    using Listener = std::function<bool(const ScorePtr&)>;
    using Log = std::function<void(const std::string&)>;

    /// `directory` holds the singer, which reads the files.
    ScoreWatch(const std::string& directory, Log log);
    ~ScoreWatch();

    /// Calls the listener, on the watch's own thread, with the score there is, with each one after it, and about four
    /// times a second with the same one.
    int listen(Listener listener);
    void ignore(int listener);

    /// Has the add-on open its panel to choose the lyrics' languages. It does while it runs (Score::Source::Live).
    static void openLanguages();

    /// Waits for the first score, for as long as finding one can take.
    ScorePtr waitForScore();

private:
    void work();
    void look(class SingerProcess& reader);
    std::optional<std::filesystem::path> savedScore();

    const std::string m_directory;
    const Log m_log;
    std::mutex m_mutex;
    std::condition_variable m_changed;
    std::map<int, Listener> m_listeners;
    int m_nextListener = 1;
    ScorePtr m_score = std::make_shared<Score>();
    bool m_isStopping = false;
    /// The file the score came from, and when it was written.
    std::filesystem::path m_path;
    std::filesystem::file_time_type m_time {};
    bool m_isLive = false;
    /// Saved scores that turned out not to be the open one.
    std::set<std::filesystem::path> m_rejected;
    std::thread m_thread;
};
