import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";

import type { LyricsLanguages } from "../../lyricsLanguages";
import { type ReadScore, readScore, verseNumbers } from "../App/readScore";
import { LyricsLanguagesDialog } from ".";
import { ScoreLanguagesControl } from "./ScoreLanguagesControl";

import SATB_SHORT from "../../../e2e/fixtures/satb-short.musicxml?raw";
import TWO_VERSES from "../../../e2e/fixtures/two-verses.musicxml?raw";

const read = (text: string, verses?: number): ReadScore => {
    const score = readScore("score.musicxml", text, verses);
    if ("error" in score) throw new Error(score.error);
    return score;
};

/** The line above the parts and its dialog, as the page has them. */
function Harness({
    score,
    onDone,
    initialPart = 0,
}: {
    score: ReadScore;
    onDone?: (languages: LyricsLanguages) => void;
    initialPart?: number;
}) {
    const [open, setOpen] = React.useState(false);
    const [languages, setLanguages] = React.useState(score.languages);
    const opener = React.useRef<HTMLElement | null>(null);
    return (
        <>
            <ScoreLanguagesControl
                languages={languages}
                onOpen={(button) => {
                    opener.current = button;
                    setOpen(true);
                }}
            />
            <LyricsLanguagesDialog
                open={open}
                initialPart={initialPart}
                parts={score.parts}
                bars={score.bars}
                verses={verseNumbers(score.verses)}
                languages={languages}
                guessedLanguage={score.guessedLanguage}
                onDone={(next) => {
                    setLanguages(next);
                    onDone?.(next);
                }}
                onClose={() => setOpen(false)}
                returnFocusTo={opener}
            />
        </>
    );
}

const openDialog = async (score: ReadScore, props: Partial<React.ComponentProps<typeof Harness>> = {}) => {
    const onDone = vi.fn<[LyricsLanguages], void>();
    render(<Harness score={score} onDone={onDone} {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "Lyrics languages" }));
    const dialog = await screen.findByRole("dialog", { name: "Lyrics languages" });
    const click = (name: string | RegExp) => userEvent.click(within(dialog).getByRole("button", { name }));
    const words = within(dialog).getByRole("group", { name: "Words by bar" });
    /** The listed changes: "Spanish (Spain) Bars 2 to 3 · All parts". */
    const changes = () =>
        within(within(dialog).getByRole("region", { name: "Changes" }))
            .queryAllByRole("listitem")
            .map((item) => within(item).getAllByRole("button")[0].textContent);
    const done = async () => {
        await click("Done");
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        return onDone.mock.calls[0]?.[0];
    };
    return { dialog, click, words, changes, done, onDone };
};

/** Picks a language from the whole list. */
const pickOther = async (dialog: HTMLElement, search: string, name: string) => {
    await userEvent.click(within(dialog).getByRole("button", { name: "Other…" }));
    const picker = await screen.findByRole("dialog", { name: /^Sing in: / });
    // In one go: each letter typed draws the long list again.
    fireEvent.change(within(picker).getByLabelText("Search languages"), { target: { value: search } });
    await userEvent.click(within(picker).getByRole("button", { name }));
    await waitFor(() => expect(picker).not.toBeInTheDocument());
};

// Finding buttons by role is slow among this many, and slower on a busy machine.
describe("Lyrics languages (align-lyrics-languages)", { timeout: 20_000 }, () => {
    let satb: ReadScore;
    let twoVerses: ReadScore;
    beforeAll(() => {
        satb = read(SATB_SHORT);
        twoVerses = read(TWO_VERSES);
    });

    it("says above the parts what the lyrics are sung in, and opens from there", async () => {
        const { dialog, changes } = await openDialog(satb);
        expect(screen.getByText(/The lyrics are sung in/)).toHaveTextContent(
            "The lyrics are sung in English (Great Britain) (guessed from the lyrics)"
        );
        expect(
            within(dialog).getByRole("button", { name: "Song sung in English (Great Britain). Change" })
        ).toBeVisible();
        expect(changes()).toEqual([]);
    });

    it("sings a range of bars in another language: press one bar's number, then another (1.1)", async () => {
        const { dialog, click, words, changes, done } = await openDialog(satb);
        await userEvent.click(within(words).getByRole("button", { name: "Bar 2" }));
        expect(within(dialog).getByRole("heading", { name: "Bar 2" })).toBeVisible();
        await userEvent.click(within(words).getByRole("button", { name: "Bar 4" }));
        expect(within(dialog).getByRole("heading", { name: "Bars 2 to 4" })).toBeVisible();
        expect(within(words).getByRole("button", { name: "Bar 3" })).toHaveAttribute("aria-pressed", "true");
        expect(within(words).getByRole("button", { name: "Bar 5" })).toHaveAttribute("aria-pressed", "false");
        // Bars are for every part unless it says otherwise.
        expect(within(dialog).getByRole("button", { name: "All parts" })).toHaveAttribute("aria-pressed", "true");

        await pickOther(dialog, "spanish", "Spanish (Spain)");
        expect(within(dialog).getByRole("status")).toHaveTextContent("Bars 2 to 4: Spanish (Spain).");
        expect(changes()).toEqual(["Spanish (Spain)Bars 2 to 4 · All parts"]);
        // The bar says it once for its words.
        expect(within(words).getByRole("button", { name: "Bar 3, Spanish (Spain)" })).toBeVisible();

        // The next bars take it with one press, and join the ones beside them.
        await userEvent.click(within(words).getByRole("button", { name: "Bar 5" }));
        await click("Spanish (Spain)");
        expect(changes()).toEqual(["Spanish (Spain)Bars 2 to 5 · All parts"]);

        expect(await done()).toEqual({
            song: { language: "en", guessed: true },
            changes: [{ language: "es", place: { kind: "bars", from: 1, to: 4 } }],
        });
        expect(screen.getByText(/The lyrics are sung in/)).toHaveTextContent(/, with 1 change$/);
        await waitFor(() => expect(screen.getByRole("button", { name: "Lyrics languages" })).toHaveFocus());
    });

    it("takes the bars as two numbers, and says when there is no such bar", async () => {
        const { dialog } = await openDialog(satb);
        const [from, to] = ["From bar", "To bar"].map((name) => within(dialog).getByRole("textbox", { name }));
        await userEvent.type(from, "3");
        await userEvent.tab();
        expect(to).toHaveFocus();
        // Going on to the second number selects nothing yet.
        expect(to).toHaveValue("");
        await userEvent.type(to, "6{Enter}");
        expect(within(dialog).getByRole("heading", { name: "Bars 3 to 6" })).toBeVisible();
        await userEvent.clear(to);
        await userEvent.type(to, "99{Enter}");
        expect(to).toBeInvalid();
        expect(within(dialog).getByText("No bar 99")).toBeVisible();
        expect(within(dialog).getByRole("heading", { name: "Bars 3 to 6" })).toBeVisible();
    });

    it("sings one word in another language, in its part or wherever it is sung then (1.2)", async () => {
        const { dialog, click, words, changes, done } = await openDialog(satb, { initialPart: 1 });
        await userEvent.click(within(words).getAllByRole("button", { name: /^Sing, .*, bar 1$/ })[0]);
        expect(within(dialog).getByRole("heading", { name: "“Sing”, bar 1" })).toBeVisible();
        expect(within(dialog).getByRole("button", { name: "Alto only" })).toHaveAttribute("aria-pressed", "true");
        await pickOther(dialog, "german", "German");
        expect(changes()).toEqual(["German“Sing”, bar 1 · Alto"]);

        await userEvent.click(within(words).getByRole("button", { name: "Sing, German, bar 1" }));
        await click("Same words in every part");
        await click("German");
        expect(changes()).toEqual(["German“Sing”, bar 1 · All parts"]);
        const languages = await done();
        expect(languages?.changes).toMatchObject([
            { language: "de", place: { kind: "words", from: { bar: 0, at: 0 } } },
        ]);
    });

    it("keeps smaller choices inside, and offers to change them too", async () => {
        const { dialog, click, words, changes } = await openDialog(satb);
        await userEvent.click(within(words).getAllByRole("button", { name: /^Sing, .*, bar 1$/ })[0]);
        await pickOther(dialog, "german", "German");
        await click("Select all");
        await click("Soprano only");
        await pickOther(dialog, "spanish", "Spanish (Spain)");
        expect(within(dialog).getByRole("status")).toHaveTextContent("One choice inside keeps its language.");
        expect(changes()).toHaveLength(2);
        await click("Change them too");
        expect(changes()).toEqual(["Spanish (Spain)Whole part · Soprano"]);
        expect(within(dialog).getByRole("status")).toHaveTextContent("Everything there is sung in Spanish (Spain).");
        // One step back, then another.
        await click("Undo");
        expect(changes()).toHaveLength(2);
        await click("Undo");
        expect(changes()).toEqual(["German“Sing”, bar 1 · Soprano"]);
    });

    it("selects a listed change to give it another language, and removes one", async () => {
        const { dialog, click, words, changes } = await openDialog(satb);
        await userEvent.click(within(words).getByRole("button", { name: "Bar 2" }));
        await pickOther(dialog, "spanish", "Spanish (Spain)");
        // Automatic for one part leaves it in the others.
        await userEvent.click(within(words).getByRole("button", { name: "Bar 2, Spanish (Spain)" }));
        await click("Soprano only");
        await click("Automatic");
        expect(changes()).toEqual(["Spanish (Spain)Bar 2 · Alto, Tenor, Bass"]);

        // Picked from the list, it is for those parts still.
        await click(/^Spanish \(Spain\) ?Bar 2/);
        expect(within(dialog).getByRole("heading", { name: "Bar 2" })).toBeVisible();
        expect(within(dialog).getByRole("button", { name: "Alto, Tenor, Bass" })).toHaveAttribute(
            "aria-pressed",
            "true"
        );
        await pickOther(dialog, "german", "German");
        expect(changes()).toEqual(["GermanBar 2 · Alto, Tenor, Bass"]);

        await click("Remove German, Bar 2");
        expect(changes()).toEqual([]);
        expect(within(dialog).getByRole("status")).toHaveTextContent("German removed from Bar 2.");
    });

    it("changes the song's language, and goes back to the guess", async () => {
        const { dialog, click, done } = await openDialog(satb);
        await click(/^Song sung in/);
        const picker = await screen.findByRole("dialog", { name: "Song’s language" });
        fireEvent.change(within(picker).getByLabelText("Search languages"), { target: { value: "spanish" } });
        await userEvent.click(within(picker).getByRole("button", { name: "Spanish (Spain)" }));
        await waitFor(() => expect(picker).not.toBeInTheDocument());
        const song = within(dialog).getByRole("button", { name: "Song sung in Spanish (Spain). Change" });
        await waitFor(() => expect(song).toHaveFocus());
        expect(within(dialog).queryByText("guessed from the lyrics")).toBeNull();

        await click("Select all");
        expect(within(dialog).getByRole("heading", { name: "Whole song" })).toBeVisible();
        await click("Automatic");
        expect(within(dialog).getByText("guessed from the lyrics")).toBeVisible();
        expect(await done(), "back as it was: nothing is sung again").toBeUndefined();
    });

    it("keeps nothing on Cancel, and starts over on the next opening", async () => {
        const { dialog, click, words, onDone } = await openDialog(satb);
        await userEvent.click(within(words).getByRole("button", { name: "Bar 2" }));
        await pickOther(dialog, "spanish", "Spanish (Spain)");
        await click("Cancel");
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(onDone).not.toHaveBeenCalled();
        await userEvent.click(screen.getByRole("button", { name: "Lyrics languages" }));
        expect(await screen.findByText(/None yet/)).toBeVisible();
    });

    it("works from the keyboard: one Tab stop, arrows, and Shift to select more", async () => {
        const { words } = await openDialog(satb);
        const stops = () =>
            within(words)
                .getAllByRole("button")
                .filter((button) => button.tabIndex === 0);
        expect(stops()).toHaveLength(1);
        stops()[0].focus();
        await userEvent.keyboard("{ArrowDown}");
        expect(document.activeElement).toBe(within(words).getByRole("button", { name: "Bar 2" }));
        expect(stops()).toEqual([document.activeElement]);
        await userEvent.keyboard(" ");
        expect(document.activeElement).toHaveAttribute("aria-pressed", "true");
        fireEvent.keyDown(document.activeElement!, { key: "ArrowRight", shiftKey: true });
        expect(document.activeElement).toBe(within(words).getByRole("button", { name: "Bar 3" }));
        for (const name of ["Bar 2", "Bar 3"]) {
            expect(within(words).getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
        }
        await userEvent.keyboard("{Home}");
        expect(document.activeElement).toBe(within(words).getByRole("button", { name: "Bar 1" }));
    });

    it("shows one verse at a time, and chooses for one or both", async () => {
        const { dialog, click, words, changes, done } = await openDialog(twoVerses);
        expect(within(words).getByRole("button", { name: /^love, .*, bar 1$/ })).toBeVisible();
        expect(within(words).queryByRole("button", { name: /^hope, / })).toBeNull();
        await userEvent.click(within(dialog).getByRole("combobox", { name: "Verse" }));
        await userEvent.click(screen.getByRole("option", { name: "2" }));
        await userEvent.click(within(words).getByRole("button", { name: /^hope, .*, bar 1$/ }));
        // A word is of its verse.
        expect(within(dialog).getByRole("button", { name: "Verse 2 only" })).toHaveAttribute("aria-pressed", "true");
        await pickOther(dialog, "spanish", "Spanish (Spain)");
        expect(changes()[0]).toMatch(/^Spanish \(Spain\)“hope”, bar 1 · .* · Verse 2$/);

        await userEvent.click(within(words).getByRole("button", { name: "Bar 1" }));
        expect(within(dialog).getByRole("button", { name: "Both verses" })).toHaveAttribute("aria-pressed", "true");
        await click("Spanish (Spain)");
        const languages = await done();
        expect(languages?.changes.map(({ verse }) => verse)).toEqual([2, undefined]);
    });

    it("says which verse a word is of while only that verse is sung", async () => {
        const { dialog, words, done } = await openDialog(read(TWO_VERSES, 2));
        await userEvent.click(within(words).getByRole("button", { name: /^hope, .*, bar 1$/ }));
        await pickOther(dialog, "spanish", "Spanish (Spain)");
        expect((await done())?.changes).toMatchObject([{ language: "es", verse: 2 }]);
    });
});
