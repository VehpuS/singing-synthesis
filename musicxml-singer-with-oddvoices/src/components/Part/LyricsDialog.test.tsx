import React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LyricsDialog, type LyricsDialogProps } from "./LyricsDialog";
import type { LyricsWord } from "../App/readScore";
import type { WordLanguages } from "./wordLanguages";

/** The dialog opened from a button, as from the part's menu. */
function Harness(props: Partial<LyricsDialogProps>) {
    const [open, setOpen] = React.useState(false);
    const button = React.useRef<HTMLButtonElement>(null);
    return (
        <>
            <button type="button" ref={button} onClick={() => setOpen(true)}>
                More actions for Alto
            </button>
            <LyricsDialog
                partLabel="Alto"
                lyrics="Sing we now"
                generatedLyrics="Sing we now"
                {...props}
                open={open}
                onSave={(...args) => {
                    props.onSave?.(...args);
                    setOpen(false);
                }}
                onClose={() => setOpen(false)}
                returnFocusTo={button}
            />
        </>
    );
}

const open = async () => {
    await userEvent.click(screen.getByRole("button", { name: "More actions for Alto" }));
    return screen.findByRole("dialog", { name: "Edit lyrics: Alto" });
};

describe("LyricsDialog", () => {
    it("edits in a labeled field that takes focus; Save is the only primary action and waits for a change", async () => {
        const onSave = vi.fn();
        render(<Harness onSave={onSave} />);
        await open();
        const field = screen.getByRole("textbox", { name: "Lyrics" });
        await waitFor(() => expect(field).toHaveFocus());
        expect(field).toHaveValue("Sing we now");
        const save = screen.getByRole("button", { name: "Save" });
        expect(save).toBeDisabled();

        await userEvent.type(field, " a song");
        expect(save).toBeEnabled();
        await userEvent.click(save);
        expect(onSave).toHaveBeenCalledWith("Sing we now a song");
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        // Focus goes back to the menu button (spec: Save edited lyrics).
        await waitFor(() => expect(screen.getByRole("button", { name: "More actions for Alto" })).toHaveFocus());
    });

    it("keeps nothing on Cancel (spec: Cancel keeps nothing), and starts over on the next opening", async () => {
        const onSave = vi.fn();
        render(<Harness onSave={onSave} />);
        await open();
        await userEvent.type(screen.getByRole("textbox", { name: "Lyrics" }), " draft");
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(onSave).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        await open();
        expect(screen.getByRole("textbox", { name: "Lyrics" })).toHaveValue("Sing we now");
    });

    it("closes on Escape and returns focus to the menu button (spec: Escape closes)", async () => {
        render(<Harness />);
        await open();
        await userEvent.keyboard("{Escape}");
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        await waitFor(() => expect(screen.getByRole("button", { name: "More actions for Alto" })).toHaveFocus());
    });

    it("restores the generated lyrics only after a confirmation", async () => {
        const onSave = vi.fn();
        render(<Harness onSave={onSave} lyrics="Sung my way" generatedLyrics="Sing we now" />);
        await open();
        await userEvent.click(screen.getByRole("button", { name: "Restore generated lyrics" }));
        const confirm = await screen.findByRole("dialog", { name: "Restore the generated lyrics?" });
        expect(onSave).not.toHaveBeenCalled();
        await userEvent.click(screen.getByRole("button", { name: "Keep my lyrics" }));
        await waitFor(() => expect(confirm).not.toBeInTheDocument());
        expect(onSave).not.toHaveBeenCalled();

        await userEvent.click(screen.getByRole("button", { name: "Restore generated lyrics" }));
        await userEvent.click(await screen.findByRole("button", { name: "Restore" }));
        expect(onSave).toHaveBeenCalledWith("Sing we now");
    });

    it("has nothing to restore while the lyrics are the generated ones", async () => {
        render(<Harness />);
        await open();
        expect(screen.getByRole("button", { name: "Restore generated lyrics" })).toBeDisabled();
    });

    it("says how many syllables a Sinsy part sings, and how many the lyrics have (sinsy-wasm-engine F.8)", async () => {
        render(<Harness syllableCount={3} />);
        const dialog = await open();
        expect(dialog).toHaveTextContent("This part sings 3 syllables; separate them with spaces or hyphens.");
        const field = screen.getByRole("textbox", { name: "Lyrics" });
        await userEvent.clear(field);
        await userEvent.type(field, "Sing-ing");
        expect(dialog).toHaveTextContent("Your lyrics have 2, so the last one is held to the end.");
        await userEvent.type(field, " we now");
        expect(dialog).toHaveTextContent("Your lyrics have 4, so the last 1 won't be sung.");
    });

    it("gives no syllable hint for a part oddvoices sings", async () => {
        render(<Harness />);
        expect(await open()).not.toHaveTextContent("syllable");
    });

    describe("the language of each word (sinsy-languages 5.5)", () => {
        // One syllable per word; a word in Hebrew letters is Hebrew by itself, any other English.
        const wordsOf = (lyrics: string, chosen: WordLanguages): LyricsWord[] =>
            lyrics
                .split(/\s+/)
                .filter(Boolean)
                .map((text, i) => {
                    const automatic = /\p{Script=Hebrew}/u.test(text) ? "he" : "en";
                    return { text, syllables: [i], language: chosen[i] ?? automatic, automatic, chosen: i in chosen };
                });
        const words = () => within(screen.getByRole("list", { name: "Language of each word" })).getAllByRole("button");

        it("lists the words for a Sinsy part, each with the language it is sung in", async () => {
            render(<Harness lyrics="Sing שִׁיר now" wordsOf={wordsOf} />);
            await open();
            expect(words().map((word) => word.getAttribute("aria-label"))).toEqual([
                "Sing: English (Great Britain)",
                "שִׁיר: Hebrew",
                "now: English (Great Britain)",
            ]);
            // The list follows the lyrics being typed.
            await userEvent.type(screen.getByRole("textbox", { name: "Lyrics" }), " Amen");
            expect(words()).toHaveLength(4);
        });

        it("gives an oddvoices part no word list", async () => {
            render(<Harness />);
            await open();
            expect(screen.queryByRole("list", { name: "Language of each word" })).toBeNull();
        });

        it("picks a word's language with a tap; Save keeps it with the lyrics, and focus returns to the word", async () => {
            const onSave = vi.fn();
            render(<Harness lyrics="Sing שִׁיר now" wordsOf={wordsOf} onSave={onSave} />);
            await open();
            const save = screen.getByRole("button", { name: "Save" });
            expect(save).toBeDisabled();

            await userEvent.click(screen.getByRole("button", { name: "שִׁיר: Hebrew" }));
            const picker = await screen.findByRole("dialog", { name: "Language of “שִׁיר”" });
            // "Automatic" names the language the word gets by itself, and is the current choice.
            expect(within(picker).getByRole("button", { name: "Automatic (Hebrew)" })).toHaveAttribute(
                "aria-current",
                "true"
            );
            await userEvent.type(within(picker).getByRole("textbox", { name: "Search languages" }), "english");
            await userEvent.click(within(picker).getByRole("button", { name: "English (Great Britain)" }));
            await waitFor(() => expect(picker).not.toBeInTheDocument());
            const word = screen.getByRole("button", { name: "שִׁיר: English (Great Britain), chosen by you" });
            await waitFor(() => expect(word).toHaveFocus());

            expect(save).toBeEnabled();
            await userEvent.click(save);
            expect(onSave).toHaveBeenCalledWith("Sing שִׁיר now", { 1: "en" });
        });

        it("sets a word back to automatic, and restoring the generated lyrics clears every choice", async () => {
            const onSave = vi.fn();
            render(<Harness lyrics="Sing שִׁיר now" wordsOf={wordsOf} wordLanguages={{ 1: "en" }} onSave={onSave} />);
            await open();
            await userEvent.click(
                screen.getByRole("button", { name: "שִׁיר: English (Great Britain), chosen by you" })
            );
            const picker = await screen.findByRole("dialog", { name: "Language of “שִׁיר”" });
            await userEvent.click(within(picker).getByRole("button", { name: "Automatic (Hebrew)" }));
            await waitFor(() => expect(picker).not.toBeInTheDocument());
            expect(screen.getByRole("button", { name: "שִׁיר: Hebrew" })).toBeInTheDocument();

            await userEvent.click(screen.getByRole("button", { name: "Restore generated lyrics" }));
            const confirm = await screen.findByRole("dialog", { name: "Restore the generated lyrics?" });
            expect(confirm).toHaveTextContent("The languages you chose for its words go back to automatic.");
            await userEvent.click(within(confirm).getByRole("button", { name: "Restore" }));
            expect(onSave).toHaveBeenCalledWith("Sing we now", {});
        });
    });
});
