// SPDX-License-Identifier: GPL-3.0-only
#include "window.h"

#include <algorithm>
#include <cmath>

#ifdef __APPLE__
#include <CoreFoundation/CoreFoundation.h>
#else
#include "public.sdk/source/vst/vstgui_linux_runloop_support.h"
#include "vstgui/lib/platform/linux/linuxfactory.h"
#include "vstgui/lib/platform/platform_x11.h"
#endif

#include "vstgui/lib/cbitmap.h"
#include "vstgui/lib/cdrawcontext.h"
#include "vstgui/lib/cdrawmethods.h"
#include "vstgui/lib/cframe.h"
#include "vstgui/lib/cgraphicspath.h"
#include "vstgui/lib/controls/ctextlabel.h"
#include "vstgui/lib/cvstguitimer.h"
#include "vstgui/lib/events.h"

using namespace VSTGUI;

/// The app's own colors (src/theme/tokens.ts).
struct Colors {
    CColor background, surface, text, quiet, accent, border, divider, chosen, good;
};

namespace {
constexpr CColor hex(uint32_t rgb) { return CColor(uint8_t(rgb >> 16), uint8_t(rgb >> 8), uint8_t(rgb), 255); }

const Colors LIGHT { hex(0xf4f4f8), hex(0xffffff), hex(0x161826), hex(0x4a4d5c), hex(0x5b4fa8),
                     hex(0x75798c), hex(0xcfd3e5), hex(0xebe8fb), hex(0x1e7b3a) };
const Colors DARK { hex(0x161826), hex(0x232532), hex(0xe9e9ed), hex(0xb2b6ca), hex(0xb5abfc),
                    hex(0x75798c), hex(0x3f424d), hex(0x2b2741), hex(0x81c995) };

constexpr CCoord WIDTH = 400, HEIGHT = 368, EDGE = 20, ROUND = 8;
constexpr int REFRESH_MS = 200;
#ifndef __APPLE__
/// The windows share one event loop: the first one's.
int openWindows = 0;
#endif

CRect box(CCoord y, CCoord height) { return { EDGE, y, WIDTH - EDGE, y + height }; }

/// The computer's dark setting.
bool isDark()
{
#ifdef __APPLE__
    CFPropertyListRef style = CFPreferencesCopyAppValue(CFSTR("AppleInterfaceStyle"), kCFPreferencesAnyApplication);
    if (!style) return false;
    const bool isDark = CFGetTypeID(style) == CFStringGetTypeID()
                        && CFStringCompare(static_cast<CFStringRef>(style), CFSTR("Dark"), 0) == kCFCompareEqualTo;
    CFRelease(style);
    return isDark;
#else
    return false;
#endif
}

SharedPointer<CFontDesc> font(CCoord size, bool isBold = false)
{
    return makeOwned<CFontDesc>(kSystemFont->getName(), size, isBold ? kBoldFace : kNormalFace);
}

/// A rounded box, filled and outlined.
void drawBox(CDrawContext& context, CRect rect, const CColor& fill, const CColor& outline)
{
    rect.inset(0.5, 0.5);
    const auto path = owned(context.createGraphicsPath());
    path->addRoundRect(rect, ROUND);
    context.setDrawMode(kAntiAliasing);
    context.setFillColor(fill);
    context.drawGraphicsPath(path, CDrawContext::kPathFilled);
    context.setFrameColor(outline);
    context.setLineWidth(1);
    context.drawGraphicsPath(path, CDrawContext::kPathStroked);
}

std::string labelOf(std::string voice)
{
    if (!voice.empty()) voice[0] = char(std::toupper(static_cast<unsigned char>(voice[0])));
    return voice;
}
} // namespace

class Window::PartMenu : public COptionMenu {
public:
    PartMenu(const CRect& rect, IControlListener* listener, const Colors& colors)
        : COptionMenu(rect, listener, 0), m_colors(colors)
    {
        setFont(font(15));
        setFontColor(colors.text);
        setWantsFocus(true);
    }

    void draw(CDrawContext* context) override
    {
        const CRect rect = getViewSize();
        drawBox(*context, rect, m_colors.surface, m_colors.border);
        CMenuItem* item = getCurrent();
        context->setFont(getFont());
        context->setFontColor(getNbEntries() ? m_colors.text : m_colors.quiet);
        CRect text = rect;
        text.left += 12;
        text.right -= 36;
        context->saveGlobalState();
        context->setClipRect(text);
        context->drawString(item ? item->getTitle().data() : "No parts yet", text, kLeftText);
        context->restoreGlobalState();
        const CPoint tip(rect.right - 20, rect.getCenter().y + 3);
        const auto arrow = owned(context->createGraphicsPath());
        arrow->beginSubpath(tip);
        arrow->addLine(tip.x - 5, tip.y - 6);
        arrow->addLine(tip.x + 5, tip.y - 6);
        arrow->closeSubpath();
        context->setFillColor(m_colors.accent);
        context->drawGraphicsPath(arrow, CDrawContext::kPathFilled);
        setDirty(false);
    }

private:
    const Colors& m_colors;
};

class Window::VoiceButtons : public CControl {
public:
    VoiceButtons(const CRect& rect, IControlListener* listener, const Colors& colors)
        : CControl(rect, listener, 1), m_colors(colors)
    {
        setMax(float(VOICES.size() - 1));
        setWantsFocus(true);
    }
    CLASS_METHODS(VoiceButtons, CControl)

    size_t chosen() const { return size_t(std::lround(getValue())); }

    void draw(CDrawContext* context) override
    {
        const CRect rect = getViewSize();
        drawBox(*context, rect, m_colors.surface, m_colors.border);
        for (size_t i = 0; i < VOICES.size(); i++) {
            CRect button = buttonAt(i);
            const bool isChosen = i == chosen();
            if (isChosen) {
                CRect fill = button;
                fill.inset(1, 1);
                context->setFillColor(m_colors.chosen);
                context->drawRect(fill, kDrawFilled);
                fill.top = fill.bottom - 3;
                context->setFillColor(m_colors.accent);
                context->drawRect(fill, kDrawFilled);
            }
            if (i > 0) {
                context->setFrameColor(m_colors.divider);
                context->setLineWidth(1);
                context->drawLine(CPoint(button.left, rect.top + 1), CPoint(button.left, rect.bottom - 1));
            }
            context->setFont(font(15, true));
            context->setFontColor(isChosen ? m_colors.accent : m_colors.text);
            context->drawString(labelOf(VOICES[i]).c_str(), button, kCenterText);
        }
        setDirty(false);
    }

    void onMouseDownEvent(MouseDownEvent& event) override
    {
        if (!event.buttonState.isLeft()) return;
        for (size_t i = 0; i < VOICES.size(); i++) if (buttonAt(i).pointInside(event.mousePosition)) choose(i);
        event.consumed = true;
    }

    void onKeyboardEvent(KeyboardEvent& event) override
    {
        if (event.type != EventType::KeyDown) return;
        const bool isBack = event.virt == VirtualKey::Left;
        if (!isBack && event.virt != VirtualKey::Right) return;
        choose((chosen() + (isBack ? VOICES.size() - 1 : 1)) % VOICES.size());
        event.consumed = true;
    }

private:
    CRect buttonAt(size_t i) const
    {
        CRect rect = getViewSize();
        const CCoord width = rect.getWidth() / CCoord(VOICES.size());
        rect.left += width * CCoord(i);
        rect.setWidth(width);
        return rect;
    }

    void choose(size_t i)
    {
        beginEdit();
        setValue(float(i));
        valueChanged();
        endEdit();
        invalid();
    }

    const Colors& m_colors;
};

/// The part's first words, to see that it is the right one.
class Window::Words : public CView {
public:
    Words(const CRect& rect, const Colors& colors)
        : CView(rect), m_colors(colors) { setMouseEnabled(false); }

    void show(const std::string& words)
    {
        if (words == m_words) return;
        m_words = words;
        invalid();
    }

    void draw(CDrawContext* context) override
    {
        CRect rect = getViewSize();
        drawBox(*context, rect, m_colors.surface, m_colors.divider);
        rect.inset(12, 0);
        const auto words = CDrawMethods::createTruncatedText(CDrawMethods::kTextTruncateTail,
            m_words.empty() ? "No words in this part" : m_words.c_str(), font(16), rect.getWidth());
        context->setFont(font(16));
        context->setFontColor(m_words.empty() ? m_colors.quiet : m_colors.text);
        context->drawString(words, rect, kLeftText);
        setDirty(false);
    }

private:
    const Colors& m_colors;
    std::string m_words;
};

class Window::Status : public CView {
public:
    enum class Sign { Full, Ring, Part };

    Status(const CRect& rect, const Colors& colors)
        : CView(rect), m_colors(colors) { setMouseEnabled(false); }

    void show(Sign sign, const std::string& title, const std::string& first, const std::string& second)
    {
        if (sign == m_sign && title == m_title && first == m_first && second == m_second) return;
        m_sign = sign;
        m_title = title;
        m_first = first;
        m_second = second;
        invalid();
    }

    void draw(CDrawContext* context) override
    {
        const CRect rect = getViewSize();
        const CColor color = m_sign == Sign::Full ? m_colors.good : m_colors.accent;
        CRect dot(rect.left + 1, rect.top + 5, rect.left + 12, rect.top + 16);
        const auto path = owned(context->createGraphicsPath());
        if (m_sign == Sign::Part) path->addArc(dot, 0, 270, true);
        else path->addEllipse(dot);
        context->setDrawMode(kAntiAliasing);
        context->setFillColor(color);
        context->setFrameColor(color);
        context->setLineWidth(2);
        if (m_sign == Sign::Full) context->drawGraphicsPath(path, CDrawContext::kPathFilled);
        context->drawGraphicsPath(path, CDrawContext::kPathStroked);
        const auto write = [&](const std::string& text, CCoord y, bool isTitle) {
            context->setFont(font(isTitle ? 15 : 13, isTitle));
            context->setFontColor(isTitle ? m_colors.text : m_colors.quiet);
            context->drawString(text.c_str(), CRect(rect.left + 24, rect.top + y, rect.right, rect.top + y + 20), kLeftText);
        };
        write(m_title, 0, true);
        write(m_first, 22, false);
        write(m_second, 41, false);
        setDirty(false);
    }

private:
    const Colors& m_colors;
    Sign m_sign = Sign::Ring;
    std::string m_title, m_first, m_second;
};

Window::Window(Instrument* instrument)
    : VSTGUIEditor(static_cast<Steinberg::Vst::EditController*>(instrument)), m_instrument(instrument)
{
    Steinberg::ViewRect size(0, 0, Steinberg::int32(WIDTH), Steinberg::int32(HEIGHT));
    setRect(size);
    setIdleRate(REFRESH_MS);
}

bool PLUGIN_API Window::open(void* parent, const PlatformType& type)
{
#ifndef __APPLE__
    // MuseScore gives its event loop with each window, where the SDK looks for it only when the plugin is loaded.
    if (openWindows++ == 0) Steinberg::Linux::setupVSTGUIRunloop(plugFrame);
    X11::FrameConfig settings;
    settings.runLoop = getPlatformFactory().asLinuxFactory()->getRunLoop();
    IPlatformFrameConfig* config = &settings;
#else
    IPlatformFrameConfig* config = nullptr;
#endif
    frame = new CFrame(CRect(0, 0, WIDTH, HEIGHT), this);
    if (!frame->open(parent, type, config)) {
        close();
        return false;
    }
    build();
    return true;
}

void PLUGIN_API Window::close()
{
    m_part = nullptr;
    m_voice = nullptr;
    m_words = nullptr;
    m_status = nullptr;
    if (!frame) return;
    frame->forget();
    frame = nullptr;
#ifndef __APPLE__
    if (--openWindows == 0) getPlatformFactory().asLinuxFactory()->setRunLoop(nullptr);
#endif
}

void Window::build()
{
    m_colors = isDark() ? &DARK : &LIGHT;
    const Colors& colors = *m_colors;
    frame->removeAll();
    frame->setBackgroundColor(colors.background);
    frame->setFocusDrawingEnabled(true);
    frame->setFocusColor(colors.accent);
    frame->setFocusWidth(2);

    const auto label = [&](const char* text, const CRect& rect, CCoord size, bool isBold) {
        auto* view = new CTextLabel(rect, text);
        view->setTransparency(true);
        view->setStyle(CParamDisplay::kNoFrame);
        view->setHoriAlign(kLeftText);
        view->setFont(font(size, isBold));
        view->setFontColor(isBold ? colors.text : colors.quiet);
        frame->addView(view);
    };
    auto* icon = new CView(CRect(EDGE, 18, EDGE + 30, 48));
    icon->setBackground(makeOwned<CBitmap>("icon.png"));
    icon->setMouseEnabled(false);
    frame->addView(icon);
    label("Score Singer", CRect(EDGE + 40, 18, WIDTH - EDGE, 48), 18, true);
    label("Part it sings", box(62, 18), 13, false);
    frame->addView(m_part = new PartMenu(box(84, 44), this, colors));
    label("Voice", box(142, 18), 13, false);
    frame->addView(m_voice = new VoiceButtons(box(164, 44), this, colors));
    frame->addView(m_words = new Words(box(224, 44), colors));
    frame->addView(m_status = new Status(box(284, 66), colors));
    m_view = {};
    refresh();
}

/// Shows how things are, every REFRESH_MS.
void Window::refresh()
{
    if (!frame) return;
    if ((isDark() ? &DARK : &LIGHT) != m_colors) {
        build();
        return;
    }
    m_instrument->saveIfNeeded();
    const Instrument::View view = m_instrument->view();
    if (view.parts != m_view.parts || view.part != m_view.part) {
        m_part->removeAllEntry();
        for (const std::string& part : view.parts) m_part->addEntry(part.c_str());
        if (view.part >= 0) m_part->setCurrent(view.part);
        m_part->setMouseEnabled(!view.parts.empty());
        m_part->invalid();
    }
    const auto voice = std::find(VOICES.begin(), VOICES.end(), view.voice.empty() ? VOICES[0] : view.voice);
    if (size_t(voice - VOICES.begin()) != m_voice->chosen()) {
        m_voice->setValue(float(voice - VOICES.begin()));
        m_voice->invalid();
    }
    m_words->setVisible(view.part >= 0);
    m_words->show(view.words);

    const Performer::Progress& progress = view.progress;
    const size_t finished = progress.sung + progress.failed;
    if (view.source == Score::Source::None) {
        m_status->show(Status::Sign::Ring, "No score to read yet", "Choose Plugins → Score Singer, or save your score.", "");
    } else if (finished < progress.all) {
        m_status->show(Status::Sign::Part, "Getting the voice ready",
                       std::to_string(progress.sung) + " of " + std::to_string(progress.all) + " phrases sung.",
                       "You can press play now.");
    } else if (progress.failed) {
        m_status->show(Status::Sign::Ring, "Some of it can’t be sung",
                       std::to_string(progress.failed) + " of " + std::to_string(progress.all) + " phrases stay silent.",
                       "Another voice may sing them.");
    } else if (view.source == Score::Source::Live) {
        m_status->show(Status::Sign::Full, "Live", "It sings your score as you type.", "");
    } else {
        m_status->show(Status::Sign::Ring, "From your last save", "To hear changes without saving, choose",
                       "Plugins → Score Singer.");
    }
    m_view = view;
}

void Window::valueChanged(CControl* control)
{
    if (control == m_part) m_instrument->choosePart(m_part->getCurrentIndex());
    if (control == m_voice) m_instrument->chooseVoice(VOICES[m_voice->chosen()]);
}

CMessageResult Window::notify(CBaseObject* sender, const char* message)
{
    if (message == CVSTGUITimer::kMsgTimer) refresh();
    return VSTGUIEditor::notify(sender, message);
}
