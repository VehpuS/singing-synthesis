// SPDX-License-Identifier: GPL-3.0-only
#include "score.h"

#include <algorithm>
#include <chrono>
#include <climits>
#include <cmath>
#include <cstdlib>
#include <fstream>
#include <iterator>
#include <sstream>

#include <unistd.h>
#ifdef __APPLE__
#include <crt_externs.h>
#endif

#include "mscz.h"
#include "singer_process.h"

namespace fs = std::filesystem;
using namespace std::chrono_literals;

namespace {
constexpr auto LOOK_EVERY = 250ms;
/// The add-on shows every two seconds that it still runs. An older sign was left by another MuseScore.
constexpr auto SIGN_OF_LIFE = 8s;
/// Time for MuseScore to add the score it opens to its list, and for the reader to start.
constexpr auto FIRST_SCORE = 10s;
/// How far MuseScore may play a note from where the score has it: grace notes and swing move some.
constexpr long long NEAR = 80000;
constexpr size_t PREVIEW = 60;
/// How a score file names whose sound these are.
constexpr const char* MAKER = "Score Singer";

std::vector<std::string> fieldsOf(const std::string& line)
{
    std::vector<std::string> fields;
    size_t at = 0;
    while (true) {
        const size_t tab = line.find('\t', at);
        fields.push_back(line.substr(at, tab - at));
        if (tab == std::string::npos) return fields;
        at = tab + 1;
    }
}

/// A number written with a decimal point, whatever the user's locale writes.
double decimal(const std::string& text)
{
    std::istringstream in(text);
    in.imbue(std::locale::classic());
    double value = 0;
    in >> value;
    return value;
}

std::string contentsOf(const fs::path& path)
{
    std::ifstream file(path, std::ios::binary);
    return { std::istreambuf_iterator<char>(file), {} };
}

/// The folder the add-on can write in (Qt's QDir::tempPath, which this process shares with it).
fs::path temporaryFolder()
{
    const char* folder = std::getenv("TMPDIR");
#ifdef __APPLE__
    static char own[PATH_MAX];
    if (!folder || !*folder) folder = confstr(_CS_DARWIN_USER_TEMP_DIR, own, sizeof own) ? own : nullptr;
#endif
    return folder && *folder ? folder : "/tmp";
}

fs::path addOnFile(const char* extension)
{
    return temporaryFolder() / ("score-singer-" + std::to_string(getpid()) + extension);
}

/// The scores this MuseScore was started with.
std::vector<fs::path> scoresItWasOpenedWith()
{
    std::vector<std::string> arguments;
#ifdef __APPLE__
    char** values = *_NSGetArgv();
    for (int i = 0; i < *_NSGetArgc(); i++) arguments.emplace_back(values[i]);
#else
    std::istringstream all(contentsOf("/proc/self/cmdline"));
    for (std::string argument; std::getline(all, argument, '\0');) arguments.push_back(argument);
#endif
    std::vector<fs::path> scores;
    for (const std::string& argument : arguments) {
        const std::string extension = fs::path(argument).extension().string();
        if (extension == ".mscz" || extension == ".mscx") scores.emplace_back(argument);
    }
    return scores;
}

/// The scores last opened, the latest first, as MuseScore remembers them (a JSON list of paths).
std::vector<fs::path> recentScores()
{
    const char* home = std::getenv("HOME");
    if (!home) return {};
#ifdef __APPLE__
    const fs::path data = fs::path(home) / "Library/Application Support";
#else
    const char* shared = std::getenv("XDG_DATA_HOME");
    const fs::path data = shared && *shared ? fs::path(shared) : fs::path(home) / ".local/share";
#endif
    const std::string json = contentsOf(data / "MuseScore/MuseScore4/recent_files.json");
    std::vector<fs::path> scores;
    std::string text;
    bool isInside = false;
    for (size_t i = 0; i < json.size(); i++) {
        const char c = json[i];
        if (!isInside) {
            isInside = c == '"';
            continue;
        }
        if (c == '"') {
            if (!text.empty() && text[0] == '/') scores.emplace_back(text);
            text.clear();
            isInside = false;
        } else if (c == '\\' && i + 1 < json.size()) {
            const char escaped = json[++i];
            if (escaped != 'u') {
                text += escaped;
                continue;
            }
            // Written only for control characters, which no path that can be opened here has.
            i += 4;
        } else {
            text += c;
        }
    }
    return scores;
}

/// Whether a saved score plays a part with one of these voices. A folder of its own (.mscx) keeps its sounds beside it.
bool hasThisSound(const fs::path& path)
{
    try {
        const std::string sounds = path.extension() == ".mscz" ? fileIn(contentsOf(path), "audiosettings.json")
                                                               : contentsOf(path.parent_path() / "audiosettings.json");
        return sounds.find(MAKER) != std::string::npos;
    } catch (const std::exception&) {
        return false; // Damaged, or being written.
    }
}

/// The same, looking into a file only once for each time it is written. Only the watch's thread asks.
bool usesThisPlugin(const fs::path& path)
{
    static auto& known = *new std::map<fs::path, std::pair<fs::file_time_type, bool>>; // The watch can outlive the globals.
    std::error_code error;
    const auto time = fs::last_write_time(path, error);
    if (error) return false;
    const auto before = known.find(path);
    if (before != known.end() && before->second.first == time) return before->second.second;
    const bool uses = hasThisSound(path);
    known[path] = { time, uses };
    return uses;
}
} // namespace

bool Part::hasWords() const
{
    return std::any_of(lines.begin(), lines.end(), [](const Line& line) { return !line.syllables.empty(); });
}

std::string Part::firstWords() const
{
    std::string words;
    for (const Line& line : lines) {
        for (const auto& [time, syllable] : line.syllables) {
            if (words.size() > PREVIEW) return words;
            words += syllable.text + (syllable.isHyphenedToNext ? "-" : " ");
        }
        if (!words.empty()) return words;
    }
    return words;
}

bool Part::hasNote(long long time, double pitch) const
{
    for (const Line& line : lines) {
        auto note = std::lower_bound(line.notes.begin(), line.notes.end(), time - NEAR,
                                     [](const Note& note, long long start) { return note.start < start; });
        for (; note != line.notes.end() && note->start <= time + NEAR; ++note) {
            if (std::abs(note->pitch - pitch) < 0.6) return true;
        }
    }
    return false;
}

std::vector<Part> readParts(const std::string& text)
{
    std::vector<Part> parts;
    std::istringstream lines(text);
    for (std::string line; std::getline(lines, line);) {
        const std::vector<std::string> fields = fieldsOf(line);
        const std::string& kind = fields[0];
        if (kind == "part" && fields.size() >= 3) {
            parts.push_back({ fields[1], fields[2], {} });
        } else if (kind == "line" && !parts.empty()) {
            parts.back().lines.emplace_back();
        } else if (!parts.empty() && !parts.back().lines.empty()) {
            Line& into = parts.back().lines.back();
            if (kind == "note" && fields.size() >= 5) {
                into.notes.push_back({ std::atoll(fields[1].c_str()), std::atoll(fields[2].c_str()), decimal(fields[3]),
                                       fields[4] == "1" });
            } else if (kind == "syllable" && fields.size() >= 5) {
                into.syllables[std::atoll(fields[1].c_str())] = { fields[3], fields[2] == "1", fields[4] };
            }
        }
    }
    for (Part& part : parts) {
        for (Line& line : part.lines) {
            std::stable_sort(line.notes.begin(), line.notes.end(),
                             [](const Note& a, const Note& b) { return a.start < b.start; });
        }
    }
    return parts;
}

ScoreWatch::ScoreWatch(const std::string& directory, Log log)
    : m_directory(directory), m_log(std::move(log)), m_thread([this] { work(); })
{
    // The add-on runs with every score, and reads one only while there is an instrument to sing it.
    std::ofstream(addOnFile(".wanted")) << "wanted";
}

ScoreWatch::~ScoreWatch()
{
    {
        std::lock_guard lock(m_mutex);
        m_isStopping = true;
    }
    m_changed.notify_all();
    m_thread.join();
    std::error_code error;
    fs::remove(addOnFile(".wanted"), error);
}

int ScoreWatch::listen(Listener listener)
{
    std::lock_guard lock(m_mutex);
    m_listeners[m_nextListener] = std::move(listener);
    return m_nextListener++;
}

void ScoreWatch::ignore(int listener)
{
    // The watch calls its listeners with this held, so none is called once this returns.
    std::lock_guard lock(m_mutex);
    m_listeners.erase(listener);
}

void ScoreWatch::openLanguages()
{
    std::ofstream(addOnFile(".languages")) << "open";
}

ScorePtr ScoreWatch::waitForScore()
{
    std::unique_lock lock(m_mutex);
    m_changed.wait_for(lock, FIRST_SCORE, [this] { return m_isStopping || m_score->source != Score::Source::None; });
    return m_score;
}

void ScoreWatch::work()
{
    SingerProcess reader(m_directory);
    while (true) {
        look(reader);
        std::unique_lock lock(m_mutex);
        bool isRight = true;
        for (const auto& [id, listener] : m_listeners) isRight = listener(m_score) && isRight;
        if (!isRight && m_score->source == Score::Source::Saved) m_rejected.insert(m_path);
        if (m_changed.wait_for(lock, LOOK_EVERY, [this] { return m_isStopping; })) return;
    }
}

/// Finds the score that is there now, and reads it if it isn't the one that was read.
void ScoreWatch::look(SingerProcess& reader)
{
    std::error_code error;
    const fs::path live = addOnFile(".json");
    if (!m_isLive) {
        const auto sign = fs::last_write_time(addOnFile(".on"), error);
        m_isLive = !error && fs::file_time_type::clock::now() - sign < SIGN_OF_LIFE && fs::exists(live, error);
    }
    fs::path path = live;
    if (!m_isLive) {
        const std::optional<fs::path> saved = savedScore();
        if (!saved) return;
        path = *saved;
    }
    const auto time = fs::last_write_time(path, error);
    if (error) return;
    {
        std::lock_guard lock(m_mutex);
        if (path == m_path && time == m_time) return;
    }
    const auto remember = [&] {
        m_path = path;
        m_time = time;
    };
    try {
        auto score = std::make_shared<Score>();
        score->parts = readParts(reader.readScore(path.string()));
        score->source = m_isLive ? Score::Source::Live : Score::Source::Saved;
        std::lock_guard lock(m_mutex);
        remember();
        m_score = std::move(score);
        m_changed.notify_all();
    } catch (const std::exception& problem) {
        // It may be half written, and is read again once it is written on.
        m_log(std::string("The score could not be read: ") + problem.what());
        std::lock_guard lock(m_mutex);
        remember();
    }
}

std::optional<fs::path> ScoreWatch::savedScore()
{
    // The open score is most likely one that MuseScore was started with, or else the last one it opened. That one may
    // have been saved before it was given this sound. An older one is looked at only if it has it.
    std::vector<fs::path> scores = scoresItWasOpenedWith();
    const std::vector<fs::path> recent = recentScores();
    const size_t likely = scores.size() + 1;
    scores.insert(scores.end(), recent.begin(), recent.end());
    std::set<fs::path> rejected;
    {
        std::lock_guard lock(m_mutex);
        rejected = m_rejected;
        // Goes on with the one it has, without looking into every file four times a second.
        if (!m_path.empty() && !rejected.count(m_path) && std::find(scores.begin(), scores.end(), m_path) != scores.end()) {
            return m_path;
        }
    }
    for (size_t i = 0; i < scores.size(); i++) {
        std::error_code error;
        if (rejected.count(scores[i]) || !fs::exists(scores[i], error)) continue;
        if (i < likely || usesThisPlugin(scores[i])) return scores[i];
    }
    return std::nullopt;
}
