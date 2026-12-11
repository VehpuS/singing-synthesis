import React from "react";

import type { PlaybackEngine } from "../../playback/engine";

const SELF_HANDLING_ROLES = new Set(["slider", "button", "textbox", "combobox", "spinbutton", "menuitem", "option"]);

/**
 * Whether a key press belongs to the focused element: typing in a field, operating a slider or a button (Space
 * activates a button; arrows move a slider), or any other control that handles keys itself.
 */
export function isOwnKeyTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable) return true;
    if (target.closest("input, textarea, select, button, a[href], [contenteditable='true']")) return true;
    const role = target.closest("[role]")?.getAttribute("role");
    return role !== null && role !== undefined && SELF_HANDLING_ROLES.has(role);
}

/**
 * Space toggles play/pause; Left and Right seek by `skipSeconds`, unless focus is on something that uses those keys
 * (spec: Keyboard operation, "Typing lyrics").
 */
export function useTransportKeys(engine: PlaybackEngine<number>, enabled: boolean, skipSeconds: number) {
    React.useEffect(() => {
        if (!enabled) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            if (isOwnKeyTarget(event.target)) return;
            if (event.key === " ") {
                event.preventDefault(); // no page scroll
                // Inside the key handler, so the browser counts it as the gesture that may start audio.
                if (engine.state === "playing") engine.pause();
                else engine.play();
            } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                engine.seek(engine.getPosition() + (event.key === "ArrowRight" ? skipSeconds : -skipSeconds));
            }
        };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [engine, enabled, skipSeconds]);
}
