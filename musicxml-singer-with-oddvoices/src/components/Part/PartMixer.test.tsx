import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { PartToggles, PartVolume } from "./PartMixer";
import { createToneWav } from "../../oddvoices/fakeOddvoicesClient";
import { PlaybackEngine } from "../../playback/engine";
import { PlaybackProvider } from "../../playback/PlaybackProvider";
import { fakeContextFactory } from "../../playback/testing/fakeAudioContext";

function setUp({ compact = false, disabled = false } = {}) {
    const engine = new PlaybackEngine<number>({ createContext: fakeContextFactory().create });
    const audio = [createToneWav(440, 1, 1000), createToneWav(330, 1, 1000)];
    render(
        <PlaybackProvider engine={engine} audioOutputs={audio} scoreVersion={0}>
            <PartToggles splitIndex={0} partLabel="Alto" compact={compact} disabled={disabled} />
            <PartVolume splitIndex={0} partLabel="Alto" disabled={disabled} />
        </PlaybackProvider>
    );
    return { engine };
}

describe("PartMixer", () => {
    it("mutes and solos the part, with the part in each name and the state in aria-pressed (spec: Solo announced)", async () => {
        const { engine } = setUp();
        const mute = screen.getByRole("button", { name: "Mute Alto" });
        const solo = screen.getByRole("button", { name: "Solo Alto" });
        expect(mute).toHaveAttribute("aria-pressed", "false");
        expect(solo).toHaveAttribute("aria-pressed", "false");

        await userEvent.click(solo);
        expect(solo).toHaveAttribute("aria-pressed", "true");
        expect(engine.getPartMix(0).soloed).toBe(true);
        expect(engine.effectiveGain(1)).toBe(0); // the other part is silenced by the solo

        await userEvent.click(mute);
        expect(mute).toHaveAttribute("aria-pressed", "true");
        expect(engine.effectiveGain(0)).toBe(0);

        await userEvent.click(mute);
        await userEvent.click(solo);
        expect([engine.effectiveGain(0), engine.effectiveGain(1)]).toEqual([1, 1]);
    });

    it("shows the state by icon and text, not colour alone", async () => {
        setUp();
        const mute = screen.getByRole("button", { name: "Mute Alto" });
        expect(mute).toHaveTextContent("Mute");
        expect(mute.querySelector('[data-testid="VolumeUpIcon"]')).not.toBeNull();
        await userEvent.click(mute);
        expect(mute.querySelector('[data-testid="VolumeOffIcon"]')).not.toBeNull();

        const solo = screen.getByRole("button", { name: "Solo Alto" });
        expect(solo.querySelector('[data-testid="HeadphonesOutlinedIcon"]')).not.toBeNull();
        await userEvent.click(solo);
        expect(solo.querySelector('[data-testid="HeadphonesIcon"]')).not.toBeNull();
    });

    it("drops the visible words in compact layouts and keeps the names", () => {
        setUp({ compact: true });
        expect(screen.getByRole("button", { name: "Mute Alto" })).toHaveTextContent(/^$/);
        expect(screen.getByRole("button", { name: "Solo Alto" })).toHaveTextContent(/^$/);
    });

    it("sets the part's volume, announced as a percentage", () => {
        const { engine } = setUp();
        const volume = screen.getByRole("slider", { name: "Alto volume" });
        expect(volume).toHaveAttribute("aria-valuetext", "100%");
        fireEvent.change(volume, { target: { value: 70 } });
        expect(engine.getPartMix(0).volume).toBeCloseTo(0.7);
        expect(screen.getByRole("slider", { name: "Alto volume" })).toHaveAttribute("aria-valuetext", "70%");
        expect(engine.effectiveGain(0)).toBeCloseTo(0.7);
    });

    it("is unavailable while the part has no audio", () => {
        setUp({ disabled: true });
        expect(screen.getByRole("button", { name: "Mute Alto" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Solo Alto" })).toBeDisabled();
        expect(screen.getByRole("slider", { name: "Alto volume" })).toBeDisabled();
    });
});
