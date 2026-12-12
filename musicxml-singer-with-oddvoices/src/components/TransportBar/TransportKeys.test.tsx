import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TransportBar } from ".";
import { createToneWav } from "../../oddvoices/fakeOddvoicesClient";
import { PlaybackEngine } from "../../playback/engine";
import { PlaybackProvider } from "../../playback/PlaybackProvider";
import { fakeContextFactory, manualTimer } from "../../playback/testing/fakeAudioContext";

function setUp(audio: Array<Uint8Array | undefined> = [createToneWav(440, 60, 1000)]) {
    const engine = new PlaybackEngine<number>({
        createContext: fakeContextFactory().create,
        startTimer: manualTimer().start,
    });
    render(
        <PlaybackProvider engine={engine} audioOutputs={audio} scoreVersion={0}>
            <TransportBar />
            <textarea aria-label="Lyrics" />
            <input aria-label="Name" />
            <div role="slider" aria-label="Volume" tabIndex={0} aria-valuenow={1} />
        </PlaybackProvider>
    );
    return engine;
}

describe("transport keyboard shortcuts", () => {
    it("toggles play and pause with Space on the page (spec: Space toggles)", () => {
        const engine = setUp();

        fireEvent.keyDown(document.body, { key: " " });
        expect(engine.state).toBe("playing");

        fireEvent.keyDown(document.body, { key: " " });
        expect(engine.state).toBe("paused");
    });

    it("seeks 5 seconds with the arrow keys, within the score", () => {
        const engine = setUp();

        fireEvent.keyDown(document.body, { key: "ArrowRight" });
        fireEvent.keyDown(document.body, { key: "ArrowRight" });
        expect(engine.getPosition()).toBe(10);

        fireEvent.keyDown(document.body, { key: "ArrowLeft" });
        fireEvent.keyDown(document.body, { key: "ArrowLeft" });
        fireEvent.keyDown(document.body, { key: "ArrowLeft" });
        expect(engine.getPosition()).toBe(0);
    });

    it("leaves Space to the lyrics editor and other fields (spec: Typing lyrics)", () => {
        const engine = setUp();

        for (const label of ["Lyrics", "Name"]) {
            const field = screen.getByLabelText(label);
            const event = fireEvent.keyDown(field, { key: " " });
            expect(event, "the space is typed (not prevented)").toBe(true);
        }
        fireEvent.keyDown(screen.getByLabelText("Lyrics"), { key: "ArrowRight" });

        expect(engine.state).toBe("stopped");
        expect(engine.getPosition()).toBe(0);
    });

    it("leaves Space and arrows to buttons and sliders", () => {
        const engine = setUp();

        fireEvent.keyDown(screen.getByRole("button", { name: "Stop" }), { key: " " });
        fireEvent.keyDown(screen.getByRole("slider", { name: "Volume" }), { key: "ArrowRight" });
        expect(engine.state).toBe("stopped");
        expect(engine.getPosition()).toBe(0);

        // The position slider moves itself (5 s, responsive F.6); the shortcut does not move it a second time.
        fireEvent.keyDown(screen.getByRole("slider", { name: "Position" }), { key: "ArrowRight" });
        expect(engine.getPosition()).toBe(5);
    });

    it("ignores keys with modifiers", () => {
        const engine = setUp();
        fireEvent.keyDown(document.body, { key: "ArrowRight", altKey: true });
        fireEvent.keyDown(document.body, { key: " ", metaKey: true });
        expect(engine.getPosition()).toBe(0);
        expect(engine.state).toBe("stopped");
    });

    it("does nothing before any part is ready", () => {
        const engine = setUp([undefined]);

        fireEvent.keyDown(document.body, { key: " " });

        expect(engine.state).toBe("stopped");
    });
});
