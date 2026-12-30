// SPDX-License-Identifier: GPL-3.0-only
//
// The instrument's window: the part it sings, and where the words come from.
#pragma once

#include "public.sdk/source/vst/vstguieditor.h"
#include "vstgui/lib/controls/coptionmenu.h"

#include "instrument.h"

struct Colors;

class Window : public Steinberg::Vst::VSTGUIEditor, public VSTGUI::IControlListener {
public:
    explicit Window(Instrument* instrument);

    bool PLUGIN_API open(void* parent, const VSTGUI::PlatformType& type) override;
    void PLUGIN_API close() override;
    void valueChanged(VSTGUI::CControl* control) override;
    VSTGUI::CMessageResult notify(VSTGUI::CBaseObject* sender, const char* message) override;

private:
    class PartMenu;
    class Words;
    class Languages;
    class Button;
    class Status;

    void build();
    void refresh();

    Instrument* const m_instrument;
    Instrument::View m_view;
    const Colors* m_colors = nullptr;
    PartMenu* m_part = nullptr;
    Words* m_words = nullptr;
    Languages* m_languages = nullptr;
    Button* m_openLanguages = nullptr;
    Status* m_status = nullptr;
};
