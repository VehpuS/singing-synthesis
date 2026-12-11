import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { ScoreAppearanceControl } from "./ScoreAppearanceControl";

describe("ScoreAppearanceControl", () => {
    it("offers Match theme, Light page and Dark page as one named group, showing the choice", () => {
        render(<ScoreAppearanceControl value="dark" onChange={vi.fn()} />);
        expect(screen.getByRole("group", { name: "Score appearance" })).toBeInTheDocument();
        const pressed = ["Match theme", "Light page", "Dark page"].map((name) =>
            screen.getByRole("button", { name }).getAttribute("aria-pressed")
        );
        expect(pressed).toEqual(["false", "false", "true"]);
    });

    it("reports a new choice, and keeps the current one when it is pressed again", () => {
        const onChange = vi.fn();
        render(<ScoreAppearanceControl value="match" onChange={onChange} />);
        fireEvent.click(screen.getByRole("button", { name: "Light page" }));
        expect(onChange).toHaveBeenCalledWith("light");
        fireEvent.click(screen.getByRole("button", { name: "Match theme" }));
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it("shows short labels when compact, keeping the full names", () => {
        render(<ScoreAppearanceControl value="match" onChange={vi.fn()} compact />);
        expect(screen.getByRole("button", { name: "Light page" })).toHaveTextContent(/^Light$/);
        expect(screen.getByRole("button", { name: "Match theme" })).toHaveTextContent(/^Match$/);
    });
});
