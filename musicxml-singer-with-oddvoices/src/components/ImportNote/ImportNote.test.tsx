import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { ImportNote } from ".";

describe("ImportNote", () => {
    it("puts the text in a live region that was there before it, so it is announced", () => {
        const { rerender } = render(<ImportNote text={undefined} />);
        const region = screen.getByRole("status");
        expect(region).toBeEmptyDOMElement();
        rerender(<ImportNote text="Not used here: vibrato." />);
        expect(screen.getByRole("status")).toBe(region);
        expect(region).toHaveTextContent("Not used here: vibrato.");
        rerender(<ImportNote text={undefined} />);
        expect(region).toBeEmptyDOMElement();
    });
});
