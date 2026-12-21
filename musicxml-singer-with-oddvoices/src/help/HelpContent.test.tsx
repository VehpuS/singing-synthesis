import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { GUIDE, helpSectionId } from "./guide";
import { HelpContent } from "./HelpContent";
import { renderInline } from "./renderInline";

describe("HelpContent", () => {
    it("lists the sections, then gives each a heading under the dialog's title", () => {
        render(
            <>
                <h2>Help</h2>
                <HelpContent />
            </>
        );
        const nav = screen.getByRole("navigation", { name: "Help sections" });
        expect(
            within(nav)
                .getAllByRole("link")
                .map((link) => link.textContent)
        ).toEqual(GUIDE.map((section) => section.title));
        for (const section of GUIDE) {
            const heading = screen.getByRole("heading", { name: section.title });
            expect(heading.tagName).toBe("H3");
            expect(heading.id).toBe(helpSectionId(section.id));
        }
    });

    it("moves focus to a section's heading from the list", async () => {
        const onGoToSection = vi.fn();
        Element.prototype.scrollIntoView = vi.fn();
        render(<HelpContent onGoToSection={onGoToSection} />);
        await userEvent.click(screen.getByRole("link", { name: "Play and mix" }));
        expect(screen.getByRole("heading", { name: "Play and mix" })).toHaveFocus();
        expect(onGoToSection).toHaveBeenCalledWith("play");
    });

    it("draws steps as a numbered list, names in bold, and the phoneme table", () => {
        render(<HelpContent />);
        expect(screen.getAllByRole("list").some((list) => list.tagName === "OL")).toBe(true);
        expect(screen.getAllByText("Upload MusicXML", { selector: "strong" }).length).toBeGreaterThan(0);
        expect(screen.getByText("Phoneme Guide")).toBeInTheDocument();
    });

    it("links relative pages under the site's path", () => {
        render(
            <p>
                {renderInline("Read [For agents](agents.md) or [GitHub](https://github.com/)", "/singing-synthesis/")}
            </p>
        );
        expect(screen.getByRole("link", { name: "For agents" })).toHaveAttribute(
            "href",
            "/singing-synthesis/agents.md"
        );
        expect(screen.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/");
    });
});
