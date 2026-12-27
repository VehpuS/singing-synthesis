// SPDX-License-Identifier: GPL-3.0-only
//
// Starts the singer (singer.cpp) and talks to it: one process for each of these, started when first needed and again
// after it died.
#pragma once

#include <cstddef>
#include <cstdint>
#include <string>
#include <vector>

#include <sys/types.h>

struct Audio {
    int sampleRate = 0;
    std::vector<float> samples;
};

/// Not safe to use from two threads at once. Everything here throws a std::runtime_error when it can't be done.
class SingerProcess {
public:
    /// `directory` holds the singer and its data.
    explicit SingerProcess(const std::string& directory);
    ~SingerProcess();
    SingerProcess(const SingerProcess&) = delete;
    SingerProcess& operator=(const SingerProcess&) = delete;

    /// Sings what plan.ts reads.
    Audio sing(const std::string& phrase);

    /// What the parts of a score sing (playedScore.ts), from the add-on's file or a saved MuseScore score.
    std::string readScore(const std::string& path);

private:
    template<typename Answer>
    Answer ask(const std::string& request, Answer (SingerProcess::*read)(const std::string&));
    Audio readAudio(const std::string& answer);
    std::string readText(const std::string& answer);

    void start();
    void stop();
    [[noreturn]] void died();
    bool sendAll(const std::string& text);
    void fill();
    std::string readLine();
    void readAll(void* to, size_t bytes);

    std::string m_program;
    std::string m_data;
    pid_t m_pid = 0;
    int m_socket = -1;
    std::string m_buffer;
};
