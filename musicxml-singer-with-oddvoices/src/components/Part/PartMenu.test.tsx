import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PartMenu, type PartMenuProps } from "./PartMenu";

const { clipboard } = vi.hoisted(() => ({ clipboard: { text: "", copy: vi.fn() } }));
vi.mock("react-use-clipboard", () => ({
    default: (text: string) => {
        clipboard.text = text;
        return [false, clipboard.copy];
    },
}));

const splitParams = { partIdx: 2, partName: "Tenor", voice: 1, chordLevel: 1, largestChordLvl: 1, numVoices: 1 };

const renderMenu = (props: Partial<PartMenuProps> = {}) => {
    const onEditLyrics = vi.fn();
    const onShowDetails = vi.fn();
    render(
        <PartMenu
            partLabel="Tenor"
            output={{ lyrics: "now a song of light", events: [] }}
            splitParams={splitParams}
            audioOutput={new Uint8Array([1, 2, 3])}
            ready
            onEditLyrics={onEditLyrics}
            onShowDetails={onShowDetails}
            {...props}
        />
    );
    return { onEditLyrics, onShowDetails };
};

const openMenu = async () => {
    await userEvent.click(screen.getByRole("button", { name: "More actions for Tenor" }));
    return screen.getByRole("menu", { name: "More actions for Tenor" });
};

describe("PartMenu", () => {
    it("offers Lyrics languages, with the part's languages, for a part with words (align-lyrics-languages)", async () => {
        const onOpenLanguages = vi.fn();
        renderMenu({ languagesLabel: "Spanish, with 2 changes", onOpenLanguages });
        const menu = await openMenu();
        await userEvent.click(
            within(menu).getByRole("menuitem", { name: /Lyrics languages\s*Spanish, with 2 changes/ })
        );
        expect(onOpenLanguages).toHaveBeenCalledTimes(1);
    });

    it("has no Lyrics languages item for a part without words", async () => {
        renderMenu();
        const menu = await openMenu();
        expect(within(menu).queryByRole("menuitem", { name: /Lyrics languages/ })).toBeNull();
    });

    beforeEach(() => {
        URL.createObjectURL = vi.fn(() => "blob:tenor");
        URL.revokeObjectURL = vi.fn();
    });

    it("offers the five actions in order (spec: Menu order)", async () => {
        renderMenu();
        const button = screen.getByRole("button", { name: "More actions for Tenor" });
        expect(button).toHaveAttribute("aria-haspopup", "menu");
        expect(button).toHaveAttribute("aria-expanded", "false");
        const menu = await openMenu();
        expect(button).toHaveAttribute("aria-expanded", "true");
        expect(
            within(menu)
                .getAllByRole("menuitem")
                .map((item) => item.textContent)
        ).toEqual(["Edit lyrics", "Download audio (.wav)", "Download JSON", "Copy lyrics", "Show conversion details"]);
    });

    it("downloads under the part's file names", async () => {
        renderMenu();
        const menu = await openMenu();
        const audio = within(menu).getByRole("menuitem", { name: "Download audio (.wav)" });
        expect(audio).toHaveAttribute("href", "blob:tenor");
        expect(audio).toHaveAttribute("download", "Tenor.wav");
        const json = within(menu).getByRole("menuitem", { name: "Download JSON" });
        expect(json).toHaveAttribute("download", "Tenor.json");
        expect(decodeURIComponent(json.getAttribute("href")!)).toContain('"lyrics": "now a song of light"');
    });

    it("leaves downloads and copy unavailable until the part is ready; editing and details stay available", async () => {
        renderMenu({ ready: false, audioOutput: undefined });
        const menu = await openMenu();
        for (const name of ["Download audio (.wav)", "Download JSON", "Copy lyrics"]) {
            const item = within(menu).getByRole("menuitem", { name });
            expect(item, name).toHaveAttribute("aria-disabled", "true");
            expect(item, name).not.toHaveAttribute("href");
        }
        for (const name of ["Edit lyrics", "Show conversion details"]) {
            expect(within(menu).getByRole("menuitem", { name })).not.toHaveAttribute("aria-disabled");
        }
    });

    it("opens the lyrics and details dialogs, closing the menu", async () => {
        const { onEditLyrics, onShowDetails } = renderMenu();
        await userEvent.click(within(await openMenu()).getByRole("menuitem", { name: "Edit lyrics" }));
        expect(onEditLyrics).toHaveBeenCalledTimes(1);
        await userEvent.click(within(await openMenu()).getByRole("menuitem", { name: "Show conversion details" }));
        expect(onShowDetails).toHaveBeenCalledTimes(1);
    });

    it("copies the lyrics and says so in a status message", async () => {
        renderMenu();
        await userEvent.click(within(await openMenu()).getByRole("menuitem", { name: "Copy lyrics" }));
        expect(clipboard.copy).toHaveBeenCalledTimes(1);
        expect(clipboard.text).toBe("now a song of light");
        expect(await screen.findByRole("status")).toHaveTextContent("Lyrics of Tenor copied");
    });
});
