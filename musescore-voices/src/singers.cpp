// SPDX-License-Identifier: GPL-3.0-only
#include "singers.h"

#include <algorithm>
#include <cerrno>
#include <csignal>
#include <cstdlib>
#include <cstring>
#include <stdexcept>

#include <fcntl.h>
#include <spawn.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <unistd.h>

#ifdef __APPLE__
#include <crt_externs.h>
// A library on a Mac can't see the program's own "environ".
#define environ (*_NSGetEnviron())
#else
extern char** environ;
#endif

namespace {
/// A singer sings about a hundred times as fast as it is heard, so two keep up with a choir. Each holds its voices'
/// recordings, 60 to 95 MB a voice.
constexpr unsigned MOST_THREADS = 2;
/// How much audio to remember beyond what scores use: about ten minutes at 48 kHz.
constexpr size_t REMEMBERED_SAMPLES = 48000 * 600;
}

/// A singer, started when first needed and again after it died.
class Singers::Process {
public:
    explicit Process(const std::string& directory)
        : m_program(directory + "/singer"), m_data(directory + "/data") {}
    ~Process() { stop(); }

    /// Sings the phrase, once more with a new singer if the one there was had died since the last phrase.
    void sing(Phrase& phrase)
    {
        try {
            singOnce(phrase);
        } catch (const Died&) {
            singOnce(phrase);
        }
    }

private:
    struct Died : std::runtime_error {
        Died()
            : std::runtime_error("the singer stopped while singing") {}
    };

    void singOnce(Phrase& phrase)
    {
        if (m_pid <= 0) start();
        const std::string line = phrase.request + "\n";
        if (!sendAll(line)) died();
        const std::string answer = readLine();
        if (answer.compare(0, 6, "error ") == 0) throw std::runtime_error(answer.substr(6));
        int sampleRate = 0;
        size_t count = 0;
        if (std::sscanf(answer.c_str(), "ok %d %zu", &sampleRate, &count) != 2) died();
        std::vector<int16_t> samples(count);
        readAll(samples.data(), count * sizeof(int16_t));
        phrase.sampleRate = sampleRate;
        phrase.samples.resize(count);
        std::transform(samples.begin(), samples.end(), phrase.samples.begin(), [](int16_t s) { return s / 32768.f; });
    }

    void start()
    {
        // A socket pair rather than pipes: writing to a singer that died gives an error, not a signal that would end
        // MuseScore.
        int sockets[2];
        if (socketpair(AF_UNIX, SOCK_STREAM, 0, sockets) != 0) throw std::runtime_error("cannot start the singer");
        for (int fd : sockets) fcntl(fd, F_SETFD, FD_CLOEXEC);
#ifdef SO_NOSIGPIPE
        int on = 1;
        setsockopt(sockets[0], SOL_SOCKET, SO_NOSIGPIPE, &on, sizeof on);
#endif
        posix_spawn_file_actions_t actions;
        posix_spawn_file_actions_init(&actions);
        posix_spawn_file_actions_adddup2(&actions, sockets[1], STDIN_FILENO);
        posix_spawn_file_actions_adddup2(&actions, sockets[1], STDOUT_FILENO);
        posix_spawnattr_t attributes;
        posix_spawnattr_init(&attributes);
#ifdef POSIX_SPAWN_CLOEXEC_DEFAULT
        // The singer needs none of the files MuseScore has open.
        posix_spawnattr_setflags(&attributes, POSIX_SPAWN_CLOEXEC_DEFAULT);
        posix_spawn_file_actions_addinherit_np(&actions, STDERR_FILENO);
#endif
        char* arguments[] = { m_program.data(), m_data.data(), nullptr };
        const int error = posix_spawn(&m_pid, m_program.c_str(), &actions, &attributes, arguments, environ);
        posix_spawnattr_destroy(&attributes);
        posix_spawn_file_actions_destroy(&actions);
        close(sockets[1]);
        m_socket = sockets[0];
        if (error != 0) {
            m_pid = 0;
            stop();
            throw std::runtime_error("cannot start " + m_program + ": " + std::strerror(error));
        }
    }

    void stop()
    {
        if (m_socket >= 0) close(m_socket); // The singer ends when it has nothing left to read.
        m_socket = -1;
        if (m_pid > 0) {
            kill(m_pid, SIGTERM);
            waitpid(m_pid, nullptr, 0);
        }
        m_pid = 0;
        m_buffer.clear();
    }

    [[noreturn]] void died()
    {
        stop();
        throw Died();
    }

    bool sendAll(const std::string& text)
    {
#ifdef MSG_NOSIGNAL
        const int flags = MSG_NOSIGNAL;
#else
        const int flags = 0;
#endif
        for (size_t sent = 0; sent < text.size();) {
            const ssize_t n = send(m_socket, text.data() + sent, text.size() - sent, flags);
            if (n < 0 && errno == EINTR) continue;
            if (n <= 0) return false;
            sent += size_t(n);
        }
        return true;
    }

    void fill()
    {
        char bytes[65536];
        ssize_t n;
        do n = read(m_socket, bytes, sizeof bytes);
        while (n < 0 && errno == EINTR);
        if (n <= 0) died();
        m_buffer.append(bytes, size_t(n));
    }

    std::string readLine()
    {
        size_t end;
        while ((end = m_buffer.find('\n')) == std::string::npos) fill();
        const std::string line = m_buffer.substr(0, end);
        m_buffer.erase(0, end + 1);
        return line;
    }

    void readAll(void* to, size_t bytes)
    {
        while (m_buffer.size() < bytes) fill();
        std::memcpy(to, m_buffer.data(), bytes);
        m_buffer.erase(0, bytes);
    }

    std::string m_program;
    std::string m_data;
    pid_t m_pid = 0;
    int m_socket = -1;
    std::string m_buffer;
};

Singers::Singers(std::string directory, Log log)
    : m_directory(std::move(directory)), m_log(std::move(log))
{
    const unsigned cores = std::max(1u, std::thread::hardware_concurrency() / 2);
    for (unsigned i = 0; i < std::min(cores, MOST_THREADS); i++) m_threads.emplace_back([this] { work(); });
}

Singers::~Singers()
{
    {
        std::lock_guard lock(m_mutex);
        m_isStopping = true;
    }
    m_wanted.notify_all();
    for (std::thread& thread : m_threads) thread.join();
}

PhrasePtr Singers::sing(const std::string& request)
{
    std::lock_guard lock(m_mutex);
    if (const auto known = m_byRequest.find(request); known != m_byRequest.end()) {
        const PhrasePtr phrase = *known->second;
        if (phrase->state() != Phrase::State::Failed) {
            m_recent.splice(m_recent.begin(), m_recent, known->second);
            return phrase;
        }
        m_recent.erase(known->second); // Try again.
        m_byRequest.erase(known);
    }
    const auto phrase = std::make_shared<Phrase>(request);
    m_recent.push_front(phrase);
    m_byRequest[request] = m_recent.begin();
    m_queue.push_back(phrase);
    m_wanted.notify_one();
    return phrase;
}

void Singers::wait(const PhrasePtr& phrase)
{
    std::unique_lock lock(m_mutex);
    m_done.wait(lock, [&] { return m_isStopping || phrase->state() != Phrase::State::Waiting; });
}

void Singers::work()
{
    Process process(m_directory);
    while (true) {
        PhrasePtr phrase;
        {
            std::unique_lock lock(m_mutex);
            m_wanted.wait(lock, [this] { return m_isStopping || !m_queue.empty(); });
            if (m_isStopping) return;
            phrase = m_queue.front();
            m_queue.pop_front();
            // Edited again before it was sung: only the lists here still know it.
            if (phrase.use_count() <= 2) {
                const auto known = m_byRequest.find(phrase->request);
                m_recent.erase(known->second);
                m_byRequest.erase(known);
                continue;
            }
        }
        auto state = Phrase::State::Sung;
        try {
            process.sing(*phrase);
        } catch (const std::exception& error) {
            m_log(std::string("A phrase could not be sung: ") + error.what());
            state = Phrase::State::Failed;
        }
        {
            std::lock_guard lock(m_mutex);
            phrase->m_state.store(state, std::memory_order_release);
            remember(phrase);
        }
        m_done.notify_all();
    }
}

/// Counts the phrase's audio, and forgets the oldest phrases that no score uses once there is too much.
void Singers::remember(const PhrasePtr& phrase)
{
    m_recentSamples += phrase->samples.size();
    for (auto it = m_recent.end(); m_recentSamples > REMEMBERED_SAMPLES && it != m_recent.begin();) {
        --it;
        if (it->use_count() > 1 || (*it)->state() == Phrase::State::Waiting) continue;
        m_recentSamples -= (*it)->samples.size();
        m_byRequest.erase((*it)->request);
        it = m_recent.erase(it);
    }
}
