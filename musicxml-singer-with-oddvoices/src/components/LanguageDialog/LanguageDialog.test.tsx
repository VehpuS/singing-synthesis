import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LanguageDialog } from ".";
import { filterLanguages, LANGUAGE_CHOICES, languageName } from "./languageNames";
import { SINSY_LANGUAGES } from "../../sinsy/sinsyDictionaries";

// sinsy-languages 5.2: the picker for the score's lyrics language and a part's own.

describe("language names", () => {
    it("lists every language Sinsy has, by name, sorted", () => {
        expect(LANGUAGE_CHOICES).toHaveLength(Object.keys(SINSY_LANGUAGES).length);
        const names = LANGUAGE_CHOICES.map((choice) => choice.name);
        expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
        expect(languageName("he")).toBe("Hebrew");
        expect(languageName("xx")).toBe("xx");
    });

    it("finds languages by name, ignoring case and accents, or by their exact code", () => {
        expect(filterLanguages("spanish").map((choice) => choice.language)).toEqual(
            expect.arrayContaining(["es", "es-419"])
        );
        expect(filterLanguages("HEB").map((choice) => choice.language)).toEqual(["he"]);
        expect(filterLanguages("he").map((choice) => choice.language)).toContain("he");
        expect(filterLanguages("zzz")).toEqual([]);
    });
});

describe("LanguageDialog", () => {
    it("marks the current language, filters by search and chooses one", async () => {
        const onChoose = vi.fn();
        render(<LanguageDialog open title="Lyrics language" value="en" onChoose={onChoose} onClose={vi.fn()} />);
        const dialog = screen.getByRole("dialog", { name: "Lyrics language" });
        const list = within(dialog).getByRole("list", { name: "Languages" });
        expect(within(list).getByRole("button", { name: "English (Great Britain)" }).getAttribute("aria-current")).toBe(
            "true"
        );
        expect(within(list).queryByRole("button", { name: /Same as the score/ })).toBeNull();
        // A list holds only items, each with its one button (axe's "list" rule).
        expect([...list.children].every((child) => child.tagName === "LI")).toBe(true);
        expect(within(list).getAllByRole("listitem")).toHaveLength(LANGUAGE_CHOICES.length);

        await userEvent.type(within(dialog).getByRole("textbox", { name: "Search languages" }), "hebr");
        expect(
            within(list)
                .getAllByRole("button")
                .map((button) => button.textContent)
        ).toEqual(["Hebrew"]);
        await userEvent.click(within(list).getByRole("button", { name: "Hebrew" }));
        expect(onChoose).toHaveBeenCalledWith("he");
    });

    it("offers a part the score's language first", async () => {
        const onChoose = vi.fn();
        render(
            <LanguageDialog
                open
                title="Lyrics language: Alto"
                value="es"
                scoreLanguage="he"
                onChoose={onChoose}
                onClose={vi.fn()}
            />
        );
        const list = screen.getByRole("list", { name: "Languages" });
        const [first] = within(list).getAllByRole("button");
        expect(first.textContent).toBe("Same as the score (Hebrew)");
        await userEvent.click(first);
        expect(onChoose).toHaveBeenCalledWith(undefined);
    });

    it("says when no language matches", async () => {
        render(<LanguageDialog open title="Lyrics language" onChoose={vi.fn()} onClose={vi.fn()} />);
        await userEvent.type(screen.getByRole("textbox", { name: "Search languages" }), "zzz");
        expect(screen.getByRole("status").textContent).toBe("No language matches “zzz”.");
    });
});
