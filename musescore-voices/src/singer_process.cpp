// SPDX-License-Identifier: GPL-3.0-only
#include "singer_process.h"

#include <algorithm>
#include <cerrno>
#include <csignal>
#include <cstdio>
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
struct Died : std::runtime_error {
    Died()
        : std::runtime_error("the singer stopped while singing") {}
};
} // namespace

SingerProcess::SingerProcess(const std::string& directory)
    : m_program(directory + "/singer"), m_data(directory + "/data") {}

SingerProcess::~SingerProcess() { stop(); }

Audio SingerProcess::sing(const std::string& phrase) { return ask(phrase, &SingerProcess::readAudio); }

std::string SingerProcess::readScore(const std::string& path) { return ask("read " + path, &SingerProcess::readText); }

/// Asks once more with a new singer if the one there was had died since the last time.
template<typename Answer>
Answer SingerProcess::ask(const std::string& request, Answer (SingerProcess::*read)(const std::string&))
{
    const auto once = [&] {
        if (m_pid <= 0) start();
        if (!sendAll(request + "\n")) died();
        const std::string answer = readLine();
        if (answer.compare(0, 6, "error ") == 0) throw std::runtime_error(answer.substr(6));
        return (this->*read)(answer);
    };
    try {
        return once();
    } catch (const Died&) {
        return once();
    }
}

Audio SingerProcess::readAudio(const std::string& answer)
{
    Audio audio;
    size_t count = 0;
    if (std::sscanf(answer.c_str(), "ok %d %zu", &audio.sampleRate, &count) != 2) died();
    std::vector<int16_t> samples(count);
    readAll(samples.data(), count * sizeof(int16_t));
    audio.samples.resize(count);
    std::transform(samples.begin(), samples.end(), audio.samples.begin(), [](int16_t s) { return s / 32768.f; });
    return audio;
}

std::string SingerProcess::readText(const std::string& answer)
{
    size_t length = 0;
    if (std::sscanf(answer.c_str(), "text %zu", &length) != 1) died();
    std::string text(length, '\0');
    readAll(text.data(), length);
    return text;
}

void SingerProcess::start()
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

void SingerProcess::stop()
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

void SingerProcess::died()
{
    stop();
    throw Died();
}

bool SingerProcess::sendAll(const std::string& text)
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

void SingerProcess::fill()
{
    char bytes[65536];
    ssize_t n;
    do n = read(m_socket, bytes, sizeof bytes);
    while (n < 0 && errno == EINTR);
    if (n <= 0) died();
    m_buffer.append(bytes, size_t(n));
}

std::string SingerProcess::readLine()
{
    size_t end;
    while ((end = m_buffer.find('\n')) == std::string::npos) fill();
    const std::string line = m_buffer.substr(0, end);
    m_buffer.erase(0, end + 1);
    return line;
}

void SingerProcess::readAll(void* to, size_t bytes)
{
    while (m_buffer.size() < bytes) fill();
    std::memcpy(to, m_buffer.data(), bytes);
    m_buffer.erase(0, bytes);
}
