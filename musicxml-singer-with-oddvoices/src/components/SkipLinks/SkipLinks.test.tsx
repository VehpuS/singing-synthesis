import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { SkipLinks } from ".";

describe("SkipLinks", () => {
    const page = (withParts = true) => (
        <>
            <SkipLinks
                links={[
                    { label: "Skip to parts", target: () => document.getElementById("first-part") },
                    { label: "Skip to playback", target: () => document.getElementById("play") },
                ]}
            />
            <button type="button">Upload</button>
            {withParts && (
                <section id="first-part" tabIndex={-1} aria-label="Soprano">
                    <button type="button">Mute Soprano</button>
                </section>
            )}
            <button type="button" id="play">
                Play
            </button>
        </>
    );

    it("is the first Tab stop, and moves focus to the parts", async () => {
        const user = userEvent.setup();
        render(page());
        await user.tab();
        expect(screen.getByRole("link", { name: "Skip to parts" })).toHaveFocus();
        await user.keyboard("{Enter}");
        expect(screen.getByRole("region", { name: "Soprano" })).toHaveFocus();
        // The next Tab continues from the part, not from the top of the page.
        await user.tab();
        expect(screen.getByRole("button", { name: "Mute Soprano" })).toHaveFocus();
    });

    it("moves focus to the playback controls", async () => {
        const user = userEvent.setup();
        render(page());
        await user.tab();
        await user.tab();
        expect(screen.getByRole("link", { name: "Skip to playback" })).toHaveFocus();
        await user.keyboard("{Enter}");
        expect(screen.getByRole("button", { name: "Play" })).toHaveFocus();
    });

    it("leaves focus where it is when the target is gone", async () => {
        const user = userEvent.setup();
        render(page(false));
        await user.tab();
        await user.keyboard("{Enter}");
        expect(screen.getByRole("link", { name: "Skip to parts" })).toHaveFocus();
    });
});
