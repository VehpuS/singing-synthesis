// SPDX-License-Identifier: GPL-3.0-only
//
// What the four plugins (plugin.cpp) find in this library: an instrument for each voice, in the order of VOICES.
#include "public.sdk/source/main/pluginfactory.h"

#include "instrument.h"
#include "version.h"

namespace {
template<size_t VOICE>
Steinberg::FUnknown* create(void*)
{
    return static_cast<Steinberg::Vst::IAudioProcessor*>(new Instrument(VOICES[VOICE]));
}

const Steinberg::FUID AIR(0x5C03E51E, 0x6E7241D8, 0x9A4C7B12, 0xD03F86A6);
const Steinberg::FUID CICADA(0x5C03E51E, 0x6E7241D8, 0x9A4C7B12, 0xD03F86A7);
const Steinberg::FUID QUAKE(0x5C03E51E, 0x6E7241D8, 0x9A4C7B12, 0xD03F86A8);
const Steinberg::FUID SINSY(0x5C03E51E, 0x6E7241D8, 0x9A4C7B12, 0xD03F86A9);
} // namespace

// MuseScore groups the four in its menu by the maker's name.
BEGIN_FACTORY_DEF("Score Singer", "https://github.com/VehpuS/singing-synthesis", "")
DEF_CLASS2(INLINE_UID_FROM_FUID(AIR), PClassInfo::kManyInstances, kVstAudioEffectClass, "Air", 0,
           Steinberg::Vst::PlugType::kInstrumentSynth, SCORE_SINGER_VERSION, kVstVersionString, create<0>)
DEF_CLASS2(INLINE_UID_FROM_FUID(CICADA), PClassInfo::kManyInstances, kVstAudioEffectClass, "Cicada", 0,
           Steinberg::Vst::PlugType::kInstrumentSynth, SCORE_SINGER_VERSION, kVstVersionString, create<1>)
DEF_CLASS2(INLINE_UID_FROM_FUID(QUAKE), PClassInfo::kManyInstances, kVstAudioEffectClass, "Quake", 0,
           Steinberg::Vst::PlugType::kInstrumentSynth, SCORE_SINGER_VERSION, kVstVersionString, create<2>)
DEF_CLASS2(INLINE_UID_FROM_FUID(SINSY), PClassInfo::kManyInstances, kVstAudioEffectClass, "Sinsy", 0,
           Steinberg::Vst::PlugType::kInstrumentSynth, SCORE_SINGER_VERSION, kVstVersionString, create<3>)
END_FACTORY
