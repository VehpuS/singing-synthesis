import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { AppShell } from ".";

describe("AppShell", () => {
    it("puts the top bar in the header, the content in main and docks the transport after it", () => {
        render(
            <AppShell layout="portrait" top={<span>Top</span>} transport={<button type="button">Play</button>}>
                <p>Parts</p>
            </AppShell>
        );
        const header = screen.getByRole("banner");
        const main = screen.getByRole("main");
        expect(header).toHaveTextContent("Top");
        expect(main).toHaveTextContent("Parts");
        // Focus order follows the screen: top bar, content, then the docked transport.
        const play = screen.getByRole("button", { name: "Play" });
        expect(main.compareDocumentPosition(play) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(main).not.toContainElement(play);
    });

    it("docks nothing while there is no transport, and reports its layout", () => {
        const { container } = render(
            <AppShell layout="landscape" top={null}>
                <p>Empty</p>
            </AppShell>
        );
        expect(container.firstElementChild).toHaveAttribute("data-layout", "landscape");
        expect(container.firstElementChild?.children).toHaveLength(2);
    });

    it("keeps the part list and the score mounted when the layout changes", () => {
        const view = (layout: "portrait" | "landscape" | "desktop", scoreExpanded = false) => (
            <AppShell layout={layout} top={null} score={<p>Score</p>} scoreExpanded={scoreExpanded}>
                <p>Parts</p>
            </AppShell>
        );
        const { rerender } = render(view("portrait"));
        const parts = screen.getByText("Parts");
        const score = screen.getByText("Score");
        for (const [layout, expanded] of [
            ["landscape", false],
            ["landscape", true],
            ["desktop", false],
        ] as const) {
            rerender(view(layout, expanded));
            expect(screen.getByText("Parts")).toBe(parts);
            expect(screen.getByText("Score")).toBe(score);
        }
    });
});
