// SPDX-License-Identifier: GPL-3.0-only
//
// What a program that loads the plugin finds in it.
#include "public.sdk/source/main/pluginfactory.h"

#include "instrument.h"
#include "version.h"

// Saved in scores, so it never changes.
static const Steinberg::FUID ID(0x5C03E51E, 0x6E7241D8, 0x9A4C7B12, 0xD03F86A5);

BEGIN_FACTORY_DEF("Score Singer", "https://github.com/VehpuS/singing-synthesis", "")
DEF_CLASS2(INLINE_UID_FROM_FUID(ID), PClassInfo::kManyInstances, kVstAudioEffectClass, "Score Singer", 0,
           Steinberg::Vst::PlugType::kInstrumentSynth, SCORE_SINGER_VERSION, kVstVersionString, Instrument::create)
END_FACTORY
