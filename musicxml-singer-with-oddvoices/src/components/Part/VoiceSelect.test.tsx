import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { VoiceSelect } from "./VoiceSelect";
import { Voice } from "../../oddvoices/oddvoicesUtils";

describe("VoiceSelect", () => {
    it("is a combobox named after its part, showing the part's voice", () => {
        render(
            <VoiceSelect
                splitIndex={0}
                partLabel="Alto"
                setCustomVoicePerPart={vi.fn()}
                customVoiceForPart={Voice.air}
            />
        );

        expect(screen.getByRole("combobox", { name: "Voice for Alto" })).toHaveTextContent(Voice.air);
    });

    it("shows its visible label, Voice, with the voice, and is a full target", () => {
        render(
            <VoiceSelect
                splitIndex={0}
                partLabel="Bass"
                setCustomVoicePerPart={vi.fn()}
                customVoiceForPart={Voice.quake}
            />
        );
        const select = screen.getByRole("combobox", { name: "Voice for Bass" });
        expect(select).toHaveTextContent(/^Voice\s*quake$/);
    });

    it("sets the part's voice when another is chosen", async () => {
        const setCustomVoicePerPart = vi.fn();
        render(
            <VoiceSelect
                splitIndex={1}
                partLabel="Bass"
                setCustomVoicePerPart={setCustomVoicePerPart}
                customVoiceForPart={Voice.air}
            />
        );
        await userEvent.click(screen.getByRole("combobox", { name: "Voice for Bass" }));
        await userEvent.click(screen.getByRole("option", { name: Voice.quake }));
        const update = setCustomVoicePerPart.mock.calls[0][0] as (prev: Voice[]) => Voice[];
        expect(update([Voice.air, Voice.air])).toEqual([Voice.air, Voice.quake]);
    });

    it("is unavailable while the part's first audio is generating", () => {
        render(<VoiceSelect splitIndex={0} partLabel="Bass" setCustomVoicePerPart={vi.fn()} disabled />);
        expect(screen.getByRole("combobox", { name: "Voice for Bass" })).toHaveAttribute("aria-disabled", "true");
    });
});
