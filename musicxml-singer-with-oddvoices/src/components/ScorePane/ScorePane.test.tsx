import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { ScorePane, type ScorePaneProps } from ".";
import type { Layout } from "../../layout/useLayout";

const setUp = (layout: Layout, overrides: Partial<ScorePaneProps> = {}) => {
    const props = {
        layout,
        expanded: false,
        onToggleExpanded: vi.fn(),
        onClose: vi.fn(),
        ...overrides,
    };
    const view = render(
        <ScorePane {...props}>
            <p>notes</p>
        </ScorePane>
    );
    return { props, ...view };
};

describe("ScorePane", () => {
    it("is a non-modal dialog in phone portrait that takes focus and closes with Close or Escape", () => {
        const { props } = setUp("portrait");
        const dialog = screen.getByRole("dialog", { name: "Score" });
        expect(dialog).toHaveAttribute("aria-modal", "false");
        expect(screen.getByRole("button", { name: "Close score" })).toHaveFocus();
        expect(screen.queryByRole("button", { name: "Expand score" })).toBeNull();
        fireEvent.keyDown(dialog, { key: "Escape" });
        fireEvent.click(screen.getByRole("button", { name: "Close score" }));
        expect(props.onClose).toHaveBeenCalledTimes(2);
    });

    it("is a region with Expand and Close in phone landscape, and leaves focus alone", () => {
        const { props } = setUp("landscape", { expanded: true });
        expect(screen.getByRole("region", { name: "Score" })).toHaveTextContent("notes");
        const expand = screen.getByRole("button", { name: "Expand score" });
        expect(expand).toHaveAttribute("aria-pressed", "true");
        expect(expand).not.toHaveFocus();
        expect(screen.getByRole("button", { name: "Close score" })).not.toHaveFocus();
        fireEvent.click(expand);
        expect(props.onToggleExpanded).toHaveBeenCalledOnce();
        // Escape belongs to dialogs only.
        fireEvent.keyDown(screen.getByRole("region"), { key: "Escape" });
        expect(props.onClose).not.toHaveBeenCalled();
    });

    it("lets the keyboard reach the score's scroll box, a group named Score pages", () => {
        setUp("desktop");
        const pages = screen.getByRole("group", { name: "Score pages" });
        expect(pages).toHaveTextContent("notes");
        expect(pages).toHaveAttribute("tabindex", "0");
    });

    it("has no Expand or Close on desktop (the top bar shows and hides it)", () => {
        setUp("desktop");
        expect(screen.getByRole("region", { name: "Score" })).toBeInTheDocument();
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("keeps its element when the layout changes, so the score is not loaded again", () => {
        const { rerender, props } = setUp("portrait");
        const pane = screen.getByRole("dialog");
        rerender(
            <ScorePane {...props} layout="landscape">
                <p>notes</p>
            </ScorePane>
        );
        expect(screen.getByRole("region")).toBe(pane);
    });
});
