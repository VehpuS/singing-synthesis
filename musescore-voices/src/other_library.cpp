// SPDX-License-Identifier: GPL-3.0-only
#include "other_library.h"

#include <cstdlib>

#include <dlfcn.h>
#include <sys/stat.h>

namespace {

/// As in MuseScore's framework/musesampler/internal/musesamplerconfiguration.cpp.
std::string usualPath()
{
    const char* home = std::getenv("HOME");
    const std::string own = home ? home : "";
#ifdef __APPLE__
    return own + "/Library/Application Support/MuseSampler/lib/libMuseSamplerCoreLib.dylib";
#else
    const char* data = std::getenv("XDG_DATA_HOME");
    return (data && *data ? std::string(data) : own + "/.local/share") + "/MuseSampler/lib/libMuseSamplerCoreLib.so";
#endif
}

bool exists(const std::string& path)
{
    struct stat info;
    return stat(path.c_str(), &info) == 0;
}

} // namespace

OtherLibrary::OtherLibrary()
{
    const char* named = std::getenv("MUSESCORE_VOICES_BESIDE");
    const std::string path = named ? named : usualPath();
    if (path.empty() || !exists(path)) {
        message = "Score Singer: Muse Sounds isn't installed, so only these voices are here.";
        return;
    }
    m_library = dlopen(path.c_str(), RTLD_NOW | RTLD_LOCAL);
    if (!m_library) {
        const char* error = dlerror();
        message = "Score Singer: could not load Muse Sounds beside these voices: " + std::string(error ? error : path);
    }
}

void* OtherLibrary::find(const char* name) const { return m_library ? dlsym(m_library, name) : nullptr; }
