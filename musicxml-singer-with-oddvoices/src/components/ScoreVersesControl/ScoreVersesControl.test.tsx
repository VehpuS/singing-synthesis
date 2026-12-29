import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ScoreVersesControl } from ".";
import type { ScoreVerses } from "../App/readScore";

// sing-repeats-and-verses 2.2: choosing which verses a score sings.

const VERSES: ScoreVerses = { choices: ["written", "every", 1, 2], choice: "written" };

const choose = async (option: string) => {
    await userEvent.click(screen.getByRole("combobox", { name: "Verses" }));
    await userEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: option }));
};

describe("ScoreVersesControl", () => {
    it("shows how the verses are sung and offers the score's other ways", async () => {
        const onChange = vi.fn();
        render(<ScoreVersesControl verses={VERSES} editedLyrics={false} onChange={onChange} />);
        expect(screen.getByRole("combobox", { name: "Verses" }).textContent).toContain("As the repeats are written");
        await userEvent.click(screen.getByRole("combobox", { name: "Verses" }));
        expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
            "As the repeats are written",
            "All, one after another",
            "Verse 1",
            "Verse 2",
        ]);
        await userEvent.click(screen.getByRole("option", { name: "Verse 2" }));
        expect(onChange).toHaveBeenCalledWith(2);
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("asks before it replaces lyrics the user edited", async () => {
        const onChange = vi.fn();
        render(<ScoreVersesControl verses={VERSES} editedLyrics onChange={onChange} />);
        await choose("Verse 1");
        await userEvent.click(screen.getByRole("button", { name: "Keep my lyrics" }));
        expect(onChange).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

        await choose("All, one after another");
        await userEvent.click(screen.getByRole("button", { name: "Change verses" }));
        expect(onChange).toHaveBeenCalledWith("every");
        expect(onChange).toHaveBeenCalledTimes(1);
    });
});
