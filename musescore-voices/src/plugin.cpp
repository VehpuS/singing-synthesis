// SPDX-License-Identifier: GPL-3.0-only
//
// One voice's plugin. MuseScore lists one sound for each plugin file, so each voice has a small file of its own, and
// what they do is in a library that they share ("shared" beside them). They load it once in a MuseScore, which is also
// how its instruments know of each other, whatever their voices.
#include <atomic>
#include <cstdio>
#include <filesystem>
#include <string>

#include <dlfcn.h>

#include "pluginterfaces/base/ipluginbase.h"

using namespace Steinberg;

#define EXPORT extern "C" __attribute__((visibility("default")))

namespace {
const int HERE = 0;

/// The library, or null where it isn't: then this plugin has nothing to offer.
void* library()
{
    static void* const library = [] {
        Dl_info info;
        if (!dladdr(&HERE, &info) || !info.dli_fname) return static_cast<void*>(nullptr);
        // <folder>/Air.vst3/Contents/MacOS/Air
        std::filesystem::path folder = std::filesystem::absolute(info.dli_fname);
        for (int i = 0; i < 4; i++) folder = folder.parent_path();
        const std::string path = (folder / "shared" / LIBRARY_NAME).string();
        void* const loaded = dlopen(path.c_str(), RTLD_NOW | RTLD_LOCAL);
        if (!loaded) std::fprintf(stderr, "Score Singer: %s\n", dlerror());
        return loaded;
    }();
    return library;
}

template<typename Function>
Function* find(const char* name)
{
    return library() ? reinterpret_cast<Function*>(dlsym(library(), name)) : nullptr;
}

/// The library's factory, with only this voice in it.
class Factory : public IPluginFactory3 {
public:
    explicit Factory(IPluginFactory* all)
        : m_all(all), m_all2(all), m_all3(all) {}

    tresult PLUGIN_API queryInterface(const TUID id, void** object) override
    {
        QUERY_INTERFACE(id, object, FUnknown::iid, IPluginFactory3)
        QUERY_INTERFACE(id, object, IPluginFactory::iid, IPluginFactory3)
        QUERY_INTERFACE(id, object, IPluginFactory2::iid, IPluginFactory3)
        QUERY_INTERFACE(id, object, IPluginFactory3::iid, IPluginFactory3)
        *object = nullptr;
        return kNoInterface;
    }
    uint32 PLUGIN_API addRef() override { return ++m_users; }
    uint32 PLUGIN_API release() override
    {
        const uint32 left = --m_users;
        if (!left) delete this;
        return left;
    }

    tresult PLUGIN_API getFactoryInfo(PFactoryInfo* info) override { return m_all->getFactoryInfo(info); }
    int32 PLUGIN_API countClasses() override { return 1; }
    tresult PLUGIN_API getClassInfo(int32 i, PClassInfo* info) override
    {
        return i ? kInvalidArgument : m_all->getClassInfo(VOICE_NUMBER, info);
    }
    tresult PLUGIN_API getClassInfo2(int32 i, PClassInfo2* info) override
    {
        return i || !m_all2 ? kInvalidArgument : m_all2->getClassInfo2(VOICE_NUMBER, info);
    }
    tresult PLUGIN_API getClassInfoUnicode(int32 i, PClassInfoW* info) override
    {
        return i || !m_all3 ? kInvalidArgument : m_all3->getClassInfoUnicode(VOICE_NUMBER, info);
    }
    tresult PLUGIN_API createInstance(FIDString id, FIDString interface, void** object) override
    {
        return m_all->createInstance(id, interface, object);
    }
    tresult PLUGIN_API setHostContext(FUnknown* context) override { return m_all3 ? m_all3->setHostContext(context) : kNotImplemented; }

private:
    virtual ~Factory() = default;

    std::atomic<uint32> m_users { 1 };
    const IPtr<IPluginFactory> m_all;
    const FUnknownPtr<IPluginFactory2> m_all2;
    const FUnknownPtr<IPluginFactory3> m_all3;
};
} // namespace

EXPORT IPluginFactory* PLUGIN_API GetPluginFactory()
{
    auto* const get = find<IPluginFactory* PLUGIN_API()>("GetPluginFactory");
    if (!get) return nullptr;
    IPluginFactory* const all = get();
    auto* const factory = new Factory(all);
    all->release();
    return factory;
}

#ifdef __APPLE__
#define ENTER "bundleEntry"
#define LEAVE "bundleExit"
EXPORT bool bundleEntry(void* bundle)
#else
#define ENTER "ModuleEntry"
#define LEAVE "ModuleExit"
EXPORT bool ModuleEntry(void* bundle)
#endif
{
    auto* const enter = find<bool(void*)>(ENTER);
    return enter && enter(bundle);
}

#ifdef __APPLE__
EXPORT bool bundleExit()
#else
EXPORT bool ModuleExit()
#endif
{
    auto* const leave = find<bool()>(LEAVE);
    return leave && leave();
}
