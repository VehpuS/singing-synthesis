// SPDX-License-Identifier: GPL-3.0-only
//
// Sings phrases in the background, with the singer process (singer.cpp), and remembers them. All of a score's
// instruments share one Singers, so a phrase that two parts have, or that comes back after an undo, is sung once.
#pragma once

#include <atomic>
#include <condition_variable>
#include <cstdint>
#include <functional>
#include <list>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <unordered_map>
#include <vector>

/// One phrase's audio, filled in once by a singing thread. The audio thread may look at any time.
class Phrase {
public:
    explicit Phrase(std::string request)
        : request(std::move(request)) {}

    enum class State { Waiting, Sung, Failed };
    State state() const { return m_state.load(std::memory_order_acquire); }

    /// What plan.ts reads.
    const std::string request;

    /// Only to be read once the state is Sung, and never written after that.
    int sampleRate = 0;
    std::vector<float> samples;

private:
    friend class Singers;
    std::atomic<State> m_state { State::Waiting };
};

using PhrasePtr = std::shared_ptr<Phrase>;

class Singers {
public:
    using Log = std::function<void(const std::string&)>;

    /// `directory` holds the singer and its data.
    Singers(std::string directory, Log log);
    ~Singers();

    /// The phrase for a request, being sung or sung already.
    PhrasePtr sing(const std::string& request);

    /// Waits until the phrase is sung or has failed.
    void wait(const PhrasePtr& phrase);

private:
    class Process;
    void work();
    void remember(const PhrasePtr& phrase);

    const std::string m_directory;
    const Log m_log;

    std::mutex m_mutex;
    std::condition_variable m_wanted;
    std::condition_variable m_done;
    bool m_isStopping = false;
    std::list<PhrasePtr> m_queue;
    /// Every phrase in use or lately sung, by its request, the latest first.
    std::list<PhrasePtr> m_recent;
    std::unordered_map<std::string, std::list<PhrasePtr>::iterator> m_byRequest;
    size_t m_recentSamples = 0;
    std::vector<std::thread> m_threads;
};
