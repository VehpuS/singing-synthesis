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
 * How long the engine's position may stay put while playing before the display moves on by the page's own clock.
 * Some browsers (seen on iPhone, multitrack-web-audio-playback F.7) play the audio while the audio clock the page
 * reads stays put between taps, so the slider stood still until Pause read it again.
 */
export const STALLED_CLOCK_MS = 500;
/** A second, slower way to read the position, in case animation frames don't come while audio plays. */
export const POSITION_POLL_MS = 250;

export interface PlaybackPositionOptions {
    /** Milliseconds on the page's clock; `performance.now` by default. */
    now?: () => number;
}

/**
 * The shared position in seconds. Updated every animation frame (and every {@link POSITION_POLL_MS}) while playing,
 * and on any engine change (a seek while paused, a stop) otherwise, so only components that show the position
 * re-render with it. While playing, a position that stays put for {@link STALLED_CLOCK_MS} with the audio running
 * moves on by the page's clock until the engine's own reading changes again.
 */
export function usePlaybackPosition({ now = () => performance.now() }: PlaybackPositionOptions = {}) {
    const { engine, state } = usePlayback();
    const [position, setPosition] = React.useState(() => engine.getPosition());
    const nowRef = React.useRef(now);
    nowRef.current = now;

    React.useEffect(() => engine.subscribe(() => setPosition(engine.getPosition())), [engine]);

    React.useEffect(() => {
        setPosition(engine.getPosition());
        if (state !== "playing") return;
        let last = { position: engine.getPosition(), at: nowRef.current() };
        const update = () => {
            const read = engine.getPosition();
            const at = nowRef.current();
            if (read !== last.position) {
                last = { position: read, at };
                setPosition(read);
                return;
            }
            const stalledFor = at - last.at;
            setPosition(
                stalledFor >= STALLED_CLOCK_MS && engine.contextState === "running"
                    ? Math.min(read + stalledFor / 1000, engine.duration)
                    : read
            );
        };
        let frame = requestAnimationFrame(function loop() {
            update();
            frame = requestAnimationFrame(loop);
        });
        const poll = setInterval(update, POSITION_POLL_MS);
        return () => {
            cancelAnimationFrame(frame);
            clearInterval(poll);
        };
    }, [engine, state]);

    return position;
}
