import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Layout } from "../layout/useLayout";
import { HelpDialog } from "./HelpDialog";
import { useHelpLink } from "./useHelpLink";

beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
});

/** A Help button and the dialog, wired as App wires them. */
const Harness: React.FC<{ layout: Layout }> = ({ layout }) => {
    const { help, openHelp, closeHelp } = useHelpLink();
    return (
        <>
            <button type="button" onClick={openHelp}>
                Help
            </button>
            <HelpDialog layout={layout} open={help.open} section={help.section} onClose={closeHelp} />
        </>
    );
};

describe("HelpDialog", () => {
    it.each<[Layout, boolean]>([
        ["portrait", true],
        ["landscape", true],
        ["desktop", false],
    ])("opens titled Help in %s, focuses the title and gives focus back on Close", async (layout, fullScreen) => {
        render(<Harness layout={layout} />);
        const opener = screen.getByRole("button", { name: "Help" });
        await userEvent.click(opener);
        const dialog = await screen.findByRole("dialog", { name: "Help" });
        expect(dialog.className.includes("MuiDialog-paperFullScreen")).toBe(fullScreen);
        await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: "Help" })).toHaveFocus());
        expect(screen.getByRole("navigation", { name: "Help sections" })).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Close" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(opener).toHaveFocus();
    });

    it("closes with Escape", async () => {
        render(<Harness layout="desktop" />);
        await userEvent.click(screen.getByRole("button", { name: "Help" }));
        await screen.findByRole("dialog", { name: "Help" });
        await userEvent.keyboard("{Escape}");
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("opens at the section a deep link names", async () => {
        render(<HelpDialog layout="portrait" open section="languages" onClose={vi.fn()} />);
        await waitFor(() => expect(screen.getByRole("heading", { name: "Lyrics and languages" })).toHaveFocus());
    });
});
