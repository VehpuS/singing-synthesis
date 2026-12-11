import React from "react";

import type { PlaybackEngine } from "./engine";

export const PlaybackContext = React.createContext<PlaybackEngine<number> | null>(null);

/** The engine and its state (`state`, `duration`, `mix`); re-renders only when those change. */
export function usePlayback() {
    const engine = React.useContext(PlaybackContext);
    if (!engine) throw new Error("usePlayback must be used inside a PlaybackProvider");
    const snapshot = React.useSyncExternalStore(engine.subscribe, engine.getSnapshot);
    return { engine, ...snapshot };
}

/**
 * The shared position in seconds. Updated every animation frame while playing, and on any engine change (a seek
 * while paused, a stop) otherwise, so only components that show the position re-render with it.
 */
export function usePlaybackPosition() {
    const { engine, state } = usePlayback();
    const [position, setPosition] = React.useState(() => engine.getPosition());

    React.useEffect(() => engine.subscribe(() => setPosition(engine.getPosition())), [engine]);

    React.useEffect(() => {
        setPosition(engine.getPosition());
        if (state !== "playing") return;
        let frame = requestAnimationFrame(function update() {
            setPosition(engine.getPosition());
            frame = requestAnimationFrame(update);
        });
        return () => cancelAnimationFrame(frame);
    }, [engine, state]);

    return position;
}
