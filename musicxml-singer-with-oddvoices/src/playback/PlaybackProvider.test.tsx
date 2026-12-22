import React from "react";
import { act, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createToneWav } from "../oddvoices/fakeOddvoicesClient";
import { PlaybackEngine } from "./engine";
import { PlaybackProvider } from "./PlaybackProvider";
import { fakeContextFactory, manualTimer } from "./testing/fakeAudioContext";
import { POSITION_POLL_MS, usePlayback, usePlaybackPosition } from "./usePlayback";

const wav = (seconds: number) => createToneWav(440, seconds, 1000);
const SOPRANO = wav(10);
const ALTO = wav(12);

const newEngine = () => {
    const factory = fakeContextFactory();
    const engine = new PlaybackEngine<number>({ createContext: factory.create, startTimer: manualTimer().start });
    return { engine, factory };
};

function Status() {
    const { state, duration } = usePlayback();
    const position = usePlaybackPosition();
    return (
        <p>
            {state} {duration} {position}
        </p>
    );
}

interface Props {
    audioOutputs: Array<Uint8Array | undefined>;
    regeneratingParts?: boolean[];
    scoreVersion?: number;
}

describe("PlaybackProvider", () => {
    let engine: PlaybackEngine<number>;

    beforeEach(() => {
        ({ engine } = newEngine());
    });

    const renderProvider = (props: Props) => {
        const ui = (next: Props) => (
            <PlaybackProvider engine={engine} scoreVersion={0} {...next}>
                <Status />
            </PlaybackProvider>
        );
        const view = render(ui(props));
        return { ...view, update: (next: Props) => view.rerender(ui(next)) };
    };

    it("loads each part that has audio, and follows audioOutputs as parts arrive and change", () => {
        const { update } = renderProvider({ audioOutputs: [SOPRANO, undefined] });

        expect(engine.has(0)).toBe(true);
        expect(engine.has(1)).toBe(false);
        expect(screen.getByText("stopped 10 0")).toBeInTheDocument();

        update({ audioOutputs: [SOPRANO, ALTO] });
        expect(engine.has(1)).toBe(true);
        expect(screen.getByText("stopped 12 0")).toBeInTheDocument();

        update({ audioOutputs: [SOPRANO] });
        expect(engine.has(1)).toBe(false);
        expect(engine.duration).toBe(10);
    });

    it("loads a part again only when its audio changes", () => {
        const load = vi.spyOn(engine, "load");
        const { update } = renderProvider({ audioOutputs: [SOPRANO, ALTO] });
        expect(load).toHaveBeenCalledTimes(2);

        update({ audioOutputs: [SOPRANO, ALTO] });
        expect(load).toHaveBeenCalledTimes(2);

        const newAlto = wav(12);
        update({ audioOutputs: [SOPRANO, newAlto] });
        expect(load).toHaveBeenCalledTimes(3);
        expect(load).toHaveBeenLastCalledWith(1, newAlto);
    });

    it("silences a regenerating part and keeps playing the others", () => {
        const { update } = renderProvider({ audioOutputs: [SOPRANO, ALTO] });
        act(() => engine.play());

        update({ audioOutputs: [SOPRANO, ALTO], regeneratingParts: [false, true] });

        expect(engine.has(1)).toBe(false);
        expect(engine.state).toBe("playing");

        update({ audioOutputs: [SOPRANO, ALTO], regeneratingParts: [false, false] });
        expect(engine.has(1)).toBe(true);
    });

    it("stops and releases every part when a new score is uploaded", () => {
        const { update } = renderProvider({ audioOutputs: [SOPRANO, ALTO], scoreVersion: 1 });
        act(() => engine.play());

        update({ audioOutputs: [], scoreVersion: 2 });

        expect(engine.state).toBe("stopped");
        expect(engine.has(0) || engine.has(1)).toBe(false);

        const newScore = wav(5);
        update({ audioOutputs: [newScore], scoreVersion: 2 });
        expect(engine.has(0)).toBe(true);
        expect(engine.duration).toBe(5);
    });

    it("leaves out audio the engine can't read, with a warning", () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

        renderProvider({ audioOutputs: [new Uint8Array([1, 2, 3]), ALTO] });

        expect(engine.has(0)).toBe(false);
        expect(engine.has(1)).toBe(true);
        expect(warn).toHaveBeenCalledWith("Part 1's audio can't be played.", expect.any(Error));
        warn.mockRestore();
    });

    it("shows a seek while paused, and releases the engine on unmount", () => {
        const { unmount } = renderProvider({ audioOutputs: [SOPRANO] });

        act(() => engine.seek(4));
        expect(screen.getByText("stopped 10 4")).toBeInTheDocument();

        unmount();
        expect(engine.has(0)).toBe(false);
    });

    it("requires a provider", () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        expect(() => renderHook(() => usePlayback())).toThrow(/inside a PlaybackProvider/);
        vi.mocked(console.error).mockRestore();
    });

    it("creates its own engine when none is given", () => {
        const { result } = renderHook(() => usePlayback(), {
            wrapper: ({ children }: { children: React.ReactNode }) => (
                <PlaybackProvider audioOutputs={[]} scoreVersion={0}>
                    {children}
                </PlaybackProvider>
            ),
        });
        expect(result.current.engine).toBeInstanceOf(PlaybackEngine);
        expect(result.current.state).toBe("stopped");
    });
});

describe("usePlaybackPosition", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    // multitrack-web-audio-playback F.7: on an iPhone the slider stood still while the score played.
    it("moves on by the page's clock while playing when the audio clock the page reads stays put", async () => {
        vi.useFakeTimers();
        const { engine, factory } = newEngine();
        engine.load(0, SOPRANO);
        let now = 0;
        const { result } = renderHook(() => usePlaybackPosition({ now: () => now }), {
            wrapper: ({ children }) => (
                <PlaybackProvider engine={engine} scoreVersion={0} audioOutputs={[SOPRANO]}>
                    {children}
                </PlaybackProvider>
            ),
        });
        await act(async () => engine.play());
        // That phone didn't report its audio as running either; the position moves all the same.
        factory.contexts[0].state = "suspended";

        // The audio clock moves: the position follows it.
        now = 1000;
        act(() => factory.contexts[0].advanceTo(1.05));
        await act(async () => vi.advanceTimersByTime(POSITION_POLL_MS));
        expect(result.current).toBeCloseTo(1, 5);

        // It stays put: the position moves on by the page's clock from the last reading.
        now = 1300;
        await act(async () => vi.advanceTimersByTime(POSITION_POLL_MS));
        expect(result.current).toBeCloseTo(1.3, 5);
        now = 3000;
        await act(async () => vi.advanceTimersByTime(POSITION_POLL_MS));
        expect(result.current).toBeCloseTo(3, 5);

        // The audio clock's next reading wins again.
        act(() => factory.contexts[0].advanceTo(3.55));
        await act(async () => vi.advanceTimersByTime(POSITION_POLL_MS));
        expect(result.current).toBeCloseTo(3.5, 5);

        // A seek while playing starts from the new place, not from the page's clock.
        now = 3500;
        act(() => engine.seek(8));
        await act(async () => vi.advanceTimersByTime(POSITION_POLL_MS));
        expect(result.current).toBeCloseTo(8, 1);

        // Paused, it shows the engine's position, not the page's clock.
        act(() => engine.pause());
        const paused = engine.getPosition();
        now = 9000;
        await act(async () => vi.advanceTimersByTime(POSITION_POLL_MS * 4));
        expect(result.current).toBeCloseTo(paused, 5);
    });
});
