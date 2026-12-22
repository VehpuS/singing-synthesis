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
 * How often the position is also read on a timer, in case animation frames don't come while audio plays.
 */
export const POSITION_POLL_MS = 250;

export interface PlaybackPositionOptions {
    /** Milliseconds on the page's clock; `performance.now` by default. */
    now?: () => number;
}

/**
 * The shared position in seconds, for the slider, the time and the current lyric. Updated every animation frame (and
 * every {@link POSITION_POLL_MS}) while playing, and on any engine change (a play, a seek, a pause, a stop).
 *
 * While playing it runs on the page's own clock from the engine's last new reading, and takes each new reading of the
 * engine as it comes (multitrack-web-audio-playback F.7). On Moshe's iPhone the audio clock the page reads stayed put
 * between taps while the sound played, so a slider that only showed the engine's reading stood still until Pause read
 * it again; the first fix waited for the audio to report itself running, which that phone didn't. Where the audio clock
 * moves (every desktop browser), each frame brings a new reading and the page's clock only fills the gaps.
 */
export function usePlaybackPosition({ now = () => performance.now() }: PlaybackPositionOptions = {}) {
    const { engine, state } = usePlayback();
    const [position, setPosition] = React.useState(() => engine.getPosition());
    const nowRef = React.useRef(now);
    nowRef.current = now;
    // The engine's last new reading, and when on the page's clock it came.
    const anchor = React.useRef({ position: engine.getPosition(), at: 0 });

    React.useEffect(
        () =>
            engine.subscribe(() => {
                const read = engine.getPosition();
                anchor.current = { position: read, at: nowRef.current() };
                setPosition(read);
            }),
        [engine]
    );

    React.useEffect(() => {
        anchor.current = { position: engine.getPosition(), at: nowRef.current() };
        setPosition(anchor.current.position);
        if (state !== "playing") return;
        const update = () => {
            const read = engine.getPosition();
            const at = nowRef.current();
            if (read !== anchor.current.position) {
                anchor.current = { position: read, at };
                setPosition(read);
                return;
            }
            setPosition(Math.min(read + Math.max(0, at - anchor.current.at) / 1000, engine.duration));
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
