import React from "react";

import { installPlaybackDiagnostics } from "./diagnostics";
import { PlaybackEngine } from "./engine";
import { PlaybackContext } from "./usePlayback";

export interface PlaybackProviderProps {
    /** One WAV per part, by part index; a missing entry means the part has no audio yet. */
    audioOutputs: ReadonlyArray<Uint8Array | undefined>;
    /** Parts generating new audio; they are silent until it arrives (spec: Voice changed during playback). */
    regeneratingParts?: ReadonlyArray<boolean | undefined>;
    /** Changes when a new score is uploaded: playback stops and every part is released. */
    scoreVersion: number;
    /** For tests: an engine with a fake audio context. */
    engine?: PlaybackEngine<number>;
    children: React.ReactNode;
}

/** Keeps one playback engine in step with the parts' generated audio. */
export function PlaybackProvider({
    audioOutputs,
    regeneratingParts,
    scoreVersion,
    engine: injectedEngine,
    children,
}: PlaybackProviderProps) {
    const [engine] = React.useState(() => injectedEngine ?? new PlaybackEngine<number>());
    // The bytes loaded into the engine per part, to load only what changed.
    const loaded = React.useRef(new Map<number, Uint8Array>());

    React.useEffect(() => {
        engine.reset();
        loaded.current.clear();
    }, [engine, scoreVersion]);

    React.useEffect(() => {
        const wanted = new Map<number, Uint8Array>();
        audioOutputs.forEach((bytes, i) => {
            if (bytes && !regeneratingParts?.[i]) wanted.set(i, bytes);
        });
        for (const id of [...loaded.current.keys()]) {
            if (!wanted.has(id)) {
                engine.unload(id);
                loaded.current.delete(id);
            }
        }
        for (const [id, bytes] of wanted) {
            if (loaded.current.get(id) === bytes) continue;
            try {
                engine.load(id, bytes);
                loaded.current.set(id, bytes);
            } catch (error) {
                console.warn(`Part ${id + 1}'s audio can't be played.`, error);
                engine.unload(id);
                loaded.current.delete(id);
            }
        }
    }, [engine, audioOutputs, regeneratingParts, scoreVersion]);

    React.useEffect(() => {
        const uninstall = installPlaybackDiagnostics(engine);
        const loadedParts = loaded.current;
        return () => {
            uninstall();
            engine.dispose();
            loadedParts.clear();
        };
    }, [engine]);

    return <PlaybackContext.Provider value={engine}>{children}</PlaybackContext.Provider>;
}
