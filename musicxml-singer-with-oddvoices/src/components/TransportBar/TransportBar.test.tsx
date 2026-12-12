import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TransportBar } from ".";
import { createToneWav } from "../../oddvoices/fakeOddvoicesClient";
import { PlaybackEngine } from "../../playback/engine";
import { PlaybackProvider } from "../../playback/PlaybackProvider";
import { fakeContextFactory, manualTimer } from "../../playback/testing/fakeAudioContext";

const START_DELAY = 0.05;

function setUp(audioOutputs: Array<Uint8Array | undefined>, options: { rejectResume?: boolean } = {}) {
    const factory = fakeContextFactory(options);
    const engine = new PlaybackEngine<number>({
        createContext: factory.create,
        startTimer: manualTimer().start,
        startDelaySeconds: START_DELAY,
    });
    render(
        <PlaybackProvider engine={engine} audioOutputs={audioOutputs} scoreVersion={0}>
            <TransportBar />
        </PlaybackProvider>
    );
    return { engine, factory };
}

const button = (name: string) => screen.getByRole("button", { name });
const slider = () => screen.getByRole("slider", { name: "Position" });

describe("TransportBar", () => {
    it("names every control, in one group", () => {
        setUp([createToneWav(440, 185, 1000)]);

        const group = screen.getByRole("group", { name: "Playback" });
        expect(group).toContainElement(button("Play"));
        for (const name of ["Back 5 seconds", "Forward 5 seconds", "Stop"])
            expect(group).toContainElement(button(name));
        expect(slider()).toHaveAttribute("aria-valuetext", "0:00 of 3:05");
        expect(screen.getByText("0:00 / 3:05")).toBeInTheDocument();
    });

    it("is disabled until a part is ready, leaving the progress to the status area (spec: Nothing ready yet)", () => {
        setUp([undefined, undefined]);

        for (const name of ["Play", "Stop", "Back 5 seconds", "Forward 5 seconds"]) {
            expect(button(name)).toBeDisabled();
        }
        expect(slider()).toBeDisabled();
        expect(screen.getByRole("status")).toHaveTextContent("");
    });

    it("toggles one control between Play and Pause (spec: Toggle)", () => {
        const { engine } = setUp([createToneWav(440, 30, 1000)]);

        fireEvent.click(button("Play"));

        expect(engine.state).toBe("playing");
        expect(button("Pause")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Play" })).toBeNull();

        fireEvent.click(button("Pause"));
        expect(engine.state).toBe("paused");
        expect(button("Play")).toBeInTheDocument();
    });

    it("stops and returns to 0:00 (spec: Stop)", () => {
        const { engine, factory } = setUp([createToneWav(440, 200, 1000)]);
        fireEvent.click(button("Play"));
        act(() => factory.context.advanceTo(START_DELAY + 135));

        fireEvent.click(button("Stop"));

        expect(engine.state).toBe("stopped");
        expect(slider()).toHaveAttribute("aria-valuetext", "0:00 of 3:20");
    });

    it("skips 5 seconds forward and back, not before 0:00 (spec: Skip back near the start)", () => {
        const { engine } = setUp([createToneWav(440, 60, 1000)]);
        act(() => engine.seek(3));

        fireEvent.click(button("Back 5 seconds"));
        expect(engine.getPosition()).toBe(0);

        fireEvent.click(button("Forward 5 seconds"));
        fireEvent.click(button("Forward 5 seconds"));
        expect(engine.getPosition()).toBe(10);
        expect(slider()).toHaveAttribute("aria-valuetext", "0:10 of 1:00");
    });

    it("seeks with the slider and announces the position (spec: Screen reader value)", () => {
        const { engine } = setUp([createToneWav(440, 185, 1000)]);
        act(() => engine.seek(89));

        // The slider is a native range input: a keyboard step reaches it as a change event.
        fireEvent.change(slider(), { target: { value: 90 } });

        expect(engine.getPosition()).toBe(90);
        expect(slider()).toHaveAttribute("aria-valuetext", "1:30 of 3:05");
        expect(screen.getByText("1:30 / 3:05")).toBeInTheDocument();
    });

    it("arrow keys on the slider move 5 s from the exact position, not from a whole second (responsive F.6)", () => {
        const { engine } = setUp([createToneWav(440, 60, 1000)]);
        act(() => engine.seek(0.6));

        fireEvent.keyDown(slider(), { key: "ArrowRight" });
        expect(engine.getPosition()).toBeCloseTo(5.6);
        fireEvent.keyDown(slider(), { key: "ArrowUp" });
        expect(engine.getPosition()).toBeCloseTo(10.6);
        fireEvent.keyDown(slider(), { key: "ArrowLeft" });
        fireEvent.keyDown(slider(), { key: "ArrowDown" });
        fireEvent.keyDown(slider(), { key: "ArrowDown" });
        expect(engine.getPosition()).toBe(0);
        expect(slider()).toHaveAttribute("aria-valuetext", "0:00 of 1:00");

        act(() => engine.seek(58));
        fireEvent.keyDown(slider(), { key: "ArrowRight" });
        expect(engine.getPosition()).toBe(60);
    });

    it("asks for a tap when the browser refuses to start audio (spec: Browser refuses to start)", async () => {
        setUp([createToneWav(440, 30, 1000)], { rejectResume: true });

        fireEvent.click(button("Play"));

        await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Tap play to start audio"));
        expect(button("Play")).toBeInTheDocument();
    });
});
