import type { PlaybackEngine } from "./engine";

/**
 * Read-only view of the engine for the browser tests (`e2e/pages/app.ts`). Installed in every build, because the
 * full lane tests the production build; it exposes only what the page already holds and changes nothing.
 */
export interface PlaybackDiagnostics {
    state(): string;
    contextState(): string | undefined;
    position(): number;
    duration(): number;
    /** Loaded part indexes. */
    parts(): number[];
    /** SHA-256 (hex) of the WAV a part plays, or undefined while it has none (not generated, or regenerating). */
    partSha256(part: number): Promise<string | undefined>;
    /** The gain a part plays at after mute and solo. */
    partGain(part: number): number | undefined;
    /** Where each playing part started since the last play, seek or join (context time and score time). */
    partStarts(): Array<{ part: number; contextTime: number; scoreTime: number }>;
}

declare global {
    interface Window {
        __playbackDiagnostics?: PlaybackDiagnostics;
    }
}

export function installPlaybackDiagnostics(engine: PlaybackEngine<number>): () => void {
    const diagnostics: PlaybackDiagnostics = {
        state: () => engine.state,
        contextState: () => engine.contextState,
        position: () => engine.getPosition(),
        duration: () => engine.duration,
        parts: () => engine.partIds(),
        partSha256: async (part) => {
            const bytes = engine.loadedBytes(part);
            if (!bytes) return undefined;
            const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
            return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
        },
        partGain: (part) => engine.effectiveGain(part),
        partStarts: () => [...engine.partStarts()].map(([part, start]) => ({ part, ...start })),
    };
    window.__playbackDiagnostics = diagnostics;
    return () => {
        if (window.__playbackDiagnostics === diagnostics) delete window.__playbackDiagnostics;
    };
}
