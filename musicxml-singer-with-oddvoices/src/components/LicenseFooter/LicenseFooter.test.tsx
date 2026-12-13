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

    it("credits Sinsy and eSpeak NG, which sing the Sinsy voice, and links their licences", () => {
        render(<LicenseFooter />);
        const files = "https://github.com/VehpuS/singing-synthesis/blob/main/synthesize_with_sinsy/synthesisSoftware";
        expect(screen.getByText(/Sinsy is copyright © 2009-2015 Nagoya Institute of Technology/)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Modified BSD License" })).toHaveAttribute(
            "href",
            `${files}/Sinsy-NG-0.0.1/License`
        );
        expect(screen.getByRole("link", { name: "eSpeak NG" })).toHaveAttribute(
            "href",
            "https://github.com/espeak-ng/espeak-ng"
        );
        expect(screen.getByRole("link", { name: "GNU General Public License v3.0" })).toHaveAttribute(
            "href",
            "https://github.com/VehpuS/singing-synthesis/blob/main/musicxml-singer-with-oddvoices/src/sinsy/espeak-ng/COPYING"
        );
    });
});
