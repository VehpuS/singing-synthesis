import { render, screen } from "@testing-library/react";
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
});
