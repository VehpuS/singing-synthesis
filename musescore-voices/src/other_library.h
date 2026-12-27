// SPDX-License-Identifier: GPL-3.0-only
//
// The sound library that this computer already has, if any: the one MuseScore would load by itself, which plays Muse
// Sounds and Cantai. This library loads it, unchanged, and hands MuseScore's calls on to it, so that its sounds and
// these voices are there together.
#pragma once

#include <string>

class OtherLibrary {
public:
    /// Loads the library from where MuseScore looks for it. MUSESCORE_VOICES_BESIDE names another one, or none when it
    /// is empty.
    OtherLibrary();

    bool isLoaded() const { return m_library != nullptr; }
    /// Goes on without it. It stays in memory, since its threads may be running.
    void drop() { m_library = nullptr; }
    void* find(const char* name) const;

    /// What to tell in MuseScore's log.
    std::string message;

private:
    void* m_library = nullptr;
};
