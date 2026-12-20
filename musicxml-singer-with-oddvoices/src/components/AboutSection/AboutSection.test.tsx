import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AboutSection } from ".";
import { LicenseFooter } from "../LicenseFooter";

describe("AboutSection", () => {
    it("renders the AboutSection component", () => {
        render(<AboutSection />);

        // screen.debug();
    });

    it("nests its headings under About, and the licences are a section of their own, without skipping a level", () => {
        render(
            <>
                <h2>About MusicXML Singer</h2>
                <AboutSection />
                <LicenseFooter />
            </>
        );
        expect(screen.getByRole("heading", { name: "Phonetic entry" }).tagName).toBe("H3");
        expect(screen.getByRole("heading", { name: "Copyrights" }).tagName).toBe("H2");
    });

    it("describes both singing engines and drops the old alpha and English-only wording", () => {
        render(<AboutSection />);
        expect(screen.getByText(/MusicXML Singer sings every part/)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "OddVoices" })).toBeInTheDocument();
        expect(screen.getByText(/sings in 119 languages/)).toBeInTheDocument();
        expect(screen.queryByText(/alpha software/)).not.toBeInTheDocument();
    });
});
