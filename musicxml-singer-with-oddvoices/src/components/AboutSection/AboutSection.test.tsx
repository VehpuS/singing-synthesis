import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AboutSection } from ".";
import { LicenseFooter } from "../LicenseFooter";

describe("AboutSection", () => {
    it("renders the AboutSection component", () => {
        render(<AboutSection onOpenHelp={vi.fn()} />);

        // screen.debug();
    });

    it("leaves pronunciation to Help, and the licences are a section of their own, without skipping a level", () => {
        render(
            <>
                <h2>About Score Singer</h2>
                <AboutSection onOpenHelp={vi.fn()} />
                <LicenseFooter />
            </>
        );
        expect(screen.queryByRole("heading", { name: "Phonetic entry" })).toBeNull();
        expect(screen.queryByText("Phoneme Guide")).toBeNull();
        expect(screen.getByRole("heading", { name: "Copyrights" }).tagName).toBe("H2");
    });

    it("describes both singing engines and drops the old alpha and English-only wording", () => {
        render(<AboutSection onOpenHelp={vi.fn()} />);
        expect(screen.getByText(/^Score Singer, formerly MusicXML Singer, sings every part of a choir score/)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "OddVoices" })).toBeInTheDocument();
        expect(screen.getByText(/sings in 119 languages/)).toBeInTheDocument();
        expect(screen.queryByText(/alpha software/)).not.toBeInTheDocument();
    });

    // multitrack-web-audio-playback F.8: which build is running; the unit tests run a development build.
    it("says which build is running", () => {
        render(<AboutSection onOpenHelp={vi.fn()} />);
        expect(screen.getByText("Development build")).toBeInTheDocument();
    });

    it("points to paid voices that pay their singers, and lets its dialog close", () => {
        const onFollowHelpLink = vi.fn();
        render(<AboutSection onOpenHelp={vi.fn()} onFollowHelpLink={onFollowHelpLink} />);
        expect(screen.getByRole("link", { name: "Cantai" })).toHaveAttribute("href", "https://cantai.app/");
        const link = screen.getByRole("link", { name: "pay the singers" });
        expect(link).toHaveAttribute("href", "#help-singers");
        fireEvent.click(link);
        expect(onFollowHelpLink).toHaveBeenCalledOnce();
    });

    it("opens Help from How to use it", () => {
        const onOpenHelp = vi.fn();
        render(<AboutSection onOpenHelp={onOpenHelp} />);
        fireEvent.click(screen.getByRole("button", { name: "How to use it" }));
        expect(onOpenHelp).toHaveBeenCalledOnce();
    });
});
