import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

import { TopBar, type TopBarProps } from ".";
import type { Layout } from "../../layout/useLayout";

const setUp = (layout: Layout, overrides: Partial<TopBarProps> = {}) => {
    const props: TopBarProps = {
        layout,
        status: <div role="status">4 parts ready</div>,
        hasScore: true,
        scoreOpen: false,
        onToggleScore: vi.fn(),
        onOpenAbout: vi.fn(),
        upload: (compact) => (
            <button type="button" aria-label={compact ? "Upload MusicXML" : undefined}>
                {compact ? "" : "Upload"}
            </button>
        ),
        ...overrides,
    };
    render(<TopBar {...props} />);
    return props;
};

describe("TopBar", () => {
    it.each<[Layout, string]>([
        ["portrait", "Singer"],
        ["landscape", "MusicXML Singer"],
        ["desktop", "MusicXML Singer"],
    ])("shows the title, status, Score and Upload in %s", (layout, title) => {
        setUp(layout);
        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(new RegExp(`^${title}$`));
        expect(screen.getByRole("status")).toHaveTextContent("4 parts ready");
        expect(screen.getByRole("button", { name: "Score" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /^Upload/ })).toBeInTheDocument();
    });

    it("uses icon-only actions in phone portrait once a score is loaded, and text elsewhere", () => {
        setUp("portrait");
        expect(screen.getByRole("button", { name: "Score" })).toHaveTextContent("");
        expect(screen.getByRole("button", { name: "Upload MusicXML" })).toBeInTheDocument();
    });

    it.each<Layout>(["landscape", "desktop"])("labels the actions with text in %s", (layout) => {
        setUp(layout);
        expect(screen.getByRole("button", { name: "Score" })).toHaveTextContent("Score");
        expect(screen.getByRole("button", { name: "Upload" })).toHaveTextContent("Upload");
    });

    it("offers Score only when a score is loaded, with full-text Upload", () => {
        setUp("portrait", { hasScore: false });
        expect(screen.queryByRole("button", { name: "Score" })).toBeNull();
        expect(screen.getByRole("button", { name: "Upload" })).toBeInTheDocument();
    });

    it("toggles the score and reports whether it is shown", () => {
        const props = setUp("landscape", { scoreOpen: true });
        const score = screen.getByRole("button", { name: "Score" });
        expect(score).toHaveAttribute("aria-pressed", "true");
        fireEvent.click(score);
        expect(props.onToggleScore).toHaveBeenCalledOnce();
    });

    it("opens About from the More menu on desktop", () => {
        const props = setUp("desktop");
        fireEvent.click(screen.getByRole("button", { name: "More" }));
        fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: "About" }));
        expect(props.onOpenAbout).toHaveBeenCalledOnce();
    });

    it.each<Layout>(["portrait", "landscape"])("has no More menu in %s (About follows the parts)", (layout) => {
        setUp(layout);
        expect(screen.queryByRole("button", { name: "More" })).toBeNull();
    });
});
