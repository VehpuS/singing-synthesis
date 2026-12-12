import React from "react";

/** The caret's bottom edge in a textarea, in px from the textarea's top, counting wrapped lines. */
export function caretBottom(textarea: HTMLTextAreaElement): number {
    const mirror = document.createElement("textarea");
    const style = getComputedStyle(textarea);
    for (const property of ["font", "letterSpacing", "lineHeight", "padding", "border", "boxSizing", "whiteSpace"]) {
        mirror.style.setProperty(
            property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`),
            style.getPropertyValue(property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`))
        );
    }
    Object.assign(mirror.style, {
        position: "absolute",
        visibility: "hidden",
        height: "0",
        overflow: "hidden",
        width: `${textarea.getBoundingClientRect().width}px`,
    });
    mirror.value = textarea.value.slice(0, textarea.selectionEnd);
    document.body.appendChild(mirror);
    const bottom = mirror.scrollHeight - parseFloat(style.paddingBottom || "0");
    mirror.remove();
    return bottom;
}

/**
 * While `field` has focus, keeps the caret's line inside `scroller` when the page resizes (the on-screen keyboard
 * opening with `interactive-widget=resizes-content`, or the visual viewport shrinking): scrolls `scroller` by as
 * little as needed. `margin` leaves room below the line.
 */
export function useKeepCaretInView(
    field: React.RefObject<HTMLTextAreaElement>,
    scroller: React.RefObject<HTMLElement>,
    active: boolean,
    margin = 16
) {
    React.useEffect(() => {
        if (!active) return;
        const keep = () => {
            const textarea = field.current;
            const box = scroller.current;
            if (!textarea || !box || document.activeElement !== textarea) return;
            const lineHeight = parseFloat(getComputedStyle(textarea).lineHeight) || 20;
            const bottom = textarea.getBoundingClientRect().top + caretBottom(textarea);
            const view = box.getBoundingClientRect();
            if (bottom + margin > view.bottom) box.scrollTop += bottom + margin - view.bottom;
            else if (bottom - lineHeight < view.top) box.scrollTop -= view.top - (bottom - lineHeight);
        };
        window.addEventListener("resize", keep);
        window.visualViewport?.addEventListener("resize", keep);
        return () => {
            window.removeEventListener("resize", keep);
            window.visualViewport?.removeEventListener("resize", keep);
        };
    }, [field, scroller, active, margin]);
}
