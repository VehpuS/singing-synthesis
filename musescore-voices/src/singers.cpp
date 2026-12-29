// SPDX-License-Identifier: GPL-3.0-only
#include "singers.h"

#include <algorithm>
#include <stdexcept>

#include "singer_process.h"

namespace {
/// A singer sings about a hundred times as fast as it is heard, so two keep up with a choir. Each holds its voices'
/// recordings, 60 to 95 MB a voice.
constexpr unsigned MOST_THREADS = 2;
/// How much audio to remember beyond what scores use: about ten minutes at 48 kHz.
constexpr size_t REMEMBERED_SAMPLES = 48000 * 600;
}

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
    SingerProcess process(m_directory);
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
            Audio audio = process.sing(phrase->request);
            phrase->sampleRate = audio.sampleRate;
            phrase->samples = std::move(audio.samples);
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
