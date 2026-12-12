import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LicenseFooter } from ".";

describe("LicenseFooter", () => {
    it("credits the app icon's Material Symbols glyph and links its Apache licence", () => {
        render(<LicenseFooter />);
        expect(screen.getByText(/The app icon uses the .Lyrics. symbol/)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Material Symbols" })).toHaveAttribute(
            "href",
            "https://github.com/google/material-design-icons"
        );
        expect(screen.getByRole("link", { name: "Apache License 2.0" })).toHaveAttribute(
            "href",
            "https://github.com/google/material-design-icons/blob/master/LICENSE"
        );
    });
});
