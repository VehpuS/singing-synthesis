import { render, screen, within } from "@testing-library/react";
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

    it("groups the voices under oddvoices and Sinsy, and describes the Sinsy voice", async () => {
        render(<VoiceSelect splitIndex={0} partLabel="Bass" setCustomVoicePerPart={vi.fn()} customVoiceForPart={Voice.air} />);
        await userEvent.click(screen.getByRole("combobox", { name: "Voice for Bass" }));

        const listbox = screen.getByRole("listbox");
        const groups = within(listbox).getAllByRole("group");
        expect(groups.map((group) => group.getAttribute("aria-label"))).toEqual(["oddvoices", "Sinsy"]);
        const owned = (group: HTMLElement) =>
            (group.getAttribute("aria-owns") ?? "")
                .split(" ")
                .map((id) => document.getElementById(id)?.getAttribute("data-value"));
        expect(owned(groups[0])).toEqual([Voice.air, Voice.cicada, Voice.quake]);
        expect(owned(groups[1])).toEqual([Voice.sinsy]);

        // Options are named by the voice alone; group labels are not options.
        expect(within(listbox).getAllByRole("option").map((option) => option.getAttribute("data-value"))).toEqual([
            Voice.air,
            Voice.cicada,
            Voice.quake,
            Voice.sinsy,
        ]);
        // Each option is named by what it shows: the voice, then any description.
        expect(within(listbox).getByRole("option", { name: Voice.quake })).toBeInTheDocument();
        expect(within(listbox).getByRole("option", { name: /^sinsy\s*119 languages · robotic · small download$/ })).toBeInTheDocument();
    });

    it("chooses Sinsy, and the closed menu shows its name only", async () => {
        const setCustomVoicePerPart = vi.fn();
        const { rerender } = render(
            <VoiceSelect splitIndex={0} partLabel="Bass" setCustomVoicePerPart={setCustomVoicePerPart} customVoiceForPart={Voice.air} />
        );
        await userEvent.click(screen.getByRole("combobox", { name: "Voice for Bass" }));
        await userEvent.click(screen.getByRole("option", { name: /^sinsy/ }));
        const update = setCustomVoicePerPart.mock.calls[0][0] as (prev: Voice[]) => Voice[];
        expect(update([Voice.air])).toEqual([Voice.sinsy]);

        rerender(
            <VoiceSelect splitIndex={0} partLabel="Bass" setCustomVoicePerPart={setCustomVoicePerPart} customVoiceForPart={Voice.sinsy} />
        );
        expect(screen.getByRole("combobox", { name: "Voice for Bass" })).toHaveTextContent(/^Voice\s*sinsy$/);
    });

    it("does nothing when a group label is clicked", async () => {
        const setCustomVoicePerPart = vi.fn();
        render(<VoiceSelect splitIndex={0} partLabel="Bass" setCustomVoicePerPart={setCustomVoicePerPart} customVoiceForPart={Voice.air} />);
        await userEvent.click(screen.getByRole("combobox", { name: "Voice for Bass" }));
        await userEvent.click(screen.getAllByRole("group")[1]);
        expect(setCustomVoicePerPart).not.toHaveBeenCalled();
        expect(screen.getByRole("listbox")).toBeInTheDocument();
    });

    it("skips the group labels with the arrow keys", async () => {
        const setCustomVoicePerPart = vi.fn();
        render(<VoiceSelect splitIndex={0} partLabel="Bass" setCustomVoicePerPart={setCustomVoicePerPart} customVoiceForPart={Voice.quake} />);
        await userEvent.click(screen.getByRole("combobox", { name: "Voice for Bass" }));
        expect(screen.getByRole("option", { name: Voice.quake })).toHaveFocus();
        await userEvent.keyboard("{ArrowDown}");
        expect(screen.getByRole("option", { name: /^sinsy/ })).toHaveFocus();
        await userEvent.keyboard("{Enter}");
        const update = setCustomVoicePerPart.mock.calls[0][0] as (prev: Voice[]) => Voice[];
        expect(update([Voice.quake])).toEqual([Voice.sinsy]);
    });
});
