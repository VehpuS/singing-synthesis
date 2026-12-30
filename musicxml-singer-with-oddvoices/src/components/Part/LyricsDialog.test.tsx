import React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LyricsDialog, type LyricsDialogProps } from "./LyricsDialog";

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

    // align-lyrics-languages: languages have their own dialog, and stay with the notes.
    it("only edits words: it lists no languages", async () => {
        render(<Harness syllableCount={3} />);
        const dialog = await open();
        expect(within(dialog).queryByRole("list")).toBeNull();
        expect(dialog).not.toHaveTextContent(/English/);
        expect(dialog).toHaveTextContent("use Lyrics languages in the part’s menu");
    });
});
