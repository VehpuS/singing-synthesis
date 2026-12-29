import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

import { EmptyState } from ".";
import { readHelpHash } from "../../help/useHelpLink";
import { LANGUAGE_DEMOS } from "../../samples";

const upload = <button type="button">Upload MusicXML</button>;

describe("EmptyState", () => {
    it("explains the app and MusicXML, offers Upload and a sample", () => {
        const onTrySample = vi.fn();
        render(
            <EmptyState
                layout="portrait"
                upload={upload}
                onTrySample={onTrySample}
                onTryLanguageDemo={vi.fn()}
                onOpenHelp={vi.fn()}
            />
        );
        expect(screen.getByRole("region", { name: "Hear every part of your choir score" })).toBeInTheDocument();
        expect(screen.getByText(/MusicXML is the score format/)).toBeInTheDocument();
        expect(screen.getByText(/Songs from UTAU and OpenUtau \(\.ust, \.ustx\) open too\./)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Upload MusicXML" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Try a sample score" }));
        expect(onTrySample).toHaveBeenCalledOnce();
        expect(screen.queryByText(/or drop a file/)).toBeNull();
    });

    it("says a file can be dropped on desktop", () => {
        render(
            <EmptyState
                layout="desktop"
                upload={upload}
                onTrySample={vi.fn()}
                onTryLanguageDemo={vi.fn()}
                onOpenHelp={vi.fn()}
            />
        );
        expect(
            screen.getByText("or drop a file (.musicxml, .mxl, .ust or .ustx) anywhere on this window")
        ).toBeInTheDocument();
    });

    it("waits with the sample while the app loads", () => {
        render(
            <EmptyState
                layout="landscape"
                upload={upload}
                onTrySample={vi.fn()}
                onTryLanguageDemo={vi.fn()}
                onOpenHelp={vi.fn()}
                disabled
            />
        );
        expect(screen.getByRole("button", { name: "Try a sample score" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Try a language demo" })).toBeDisabled();
    });

    it("offers a demo in each language, titled in its own writing, and loads the one chosen", () => {
        const onTryLanguageDemo = vi.fn();
        render(
            <EmptyState
                layout="portrait"
                upload={upload}
                onTrySample={vi.fn()}
                onTryLanguageDemo={onTryLanguageDemo}
                onOpenHelp={vi.fn()}
            />
        );
        const button = screen.getByRole("button", { name: "Try a language demo" });
        expect(button).toHaveAttribute("aria-haspopup", "menu");
        expect(button).toHaveAttribute("aria-expanded", "false");
        fireEvent.click(button);
        expect(button).toHaveAttribute("aria-expanded", "true");
        const menu = screen.getByRole("menu", { name: "Language demos" });
        const items = within(menu).getAllByRole("menuitem");
        expect(items.map((item) => item.textContent)).toEqual(LANGUAGE_DEMOS.map((demo) => demo.label + demo.title));
        // Each title is marked with its language (and Hebrew's direction) so screen readers and fonts get it right.
        const hebrewTitle = within(menu).getByText("בּוֹאוּ נָשִׁיר יַחַד");
        expect(hebrewTitle).toHaveAttribute("lang", "he");
        expect(hebrewTitle).toHaveAttribute("dir", "rtl");
        expect(within(menu).getByText("大家一起唱歌")).toHaveAttribute("lang", "zh");

        fireEvent.click(within(menu).getByRole("menuitem", { name: /^Hebrew/ }));
        expect(onTryLanguageDemo).toHaveBeenCalledWith(LANGUAGE_DEMOS.find((demo) => demo.language === "he"));
        expect(screen.queryByRole("menu")).toBeNull();
    });

    it("points to paid voices that pay their singers, in the guide", () => {
        render(
            <EmptyState
                layout="portrait"
                upload={upload}
                onTrySample={vi.fn()}
                onTryLanguageDemo={vi.fn()}
                onOpenHelp={vi.fn()}
            />
        );
        const link = screen.getByRole("link", { name: "Support human artists" });
        expect(link).toHaveAttribute("href", "#help-singers");
        expect(readHelpHash("#help-singers")).toEqual({ open: true, section: "singers" });
    });

    it("offers How it works, which opens Help", () => {
        const onOpenHelp = vi.fn();
        render(
            <EmptyState
                layout="portrait"
                upload={upload}
                onTrySample={vi.fn()}
                onTryLanguageDemo={vi.fn()}
                onOpenHelp={onOpenHelp}
            />
        );
        fireEvent.click(screen.getByRole("button", { name: "How it works" }));
        expect(onOpenHelp).toHaveBeenCalledOnce();
    });
});
