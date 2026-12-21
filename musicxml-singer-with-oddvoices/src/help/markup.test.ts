import { describe, expect, it } from "vitest";

import { boldNames, isExternal, links, parseInline, resolveHref } from "./markup";

describe("parseInline", () => {
    it("splits bold names, code and links from plain text", () => {
        expect(parseInline("Choose **Play**, type `/hEloU/` or read [the guide](use.md).")).toEqual([
            { kind: "text", text: "Choose " },
            { kind: "bold", text: "Play" },
            { kind: "text", text: ", type " },
            { kind: "code", text: "/hEloU/" },
            { kind: "text", text: " or read " },
            { kind: "link", text: "the guide", href: "use.md" },
            { kind: "text", text: "." },
        ]);
    });

    it("leaves a lone asterisk, bracket or backtick as text", () => {
        expect(parseInline("2 * 3 [not a link] ` alone")).toEqual([
            { kind: "text", text: "2 * 3 [not a link] ` alone" },
        ]);
    });

    it("lists the bold names and the links", () => {
        const line = "**Mute** or **Solo**, see [agents.md](agents.md) and [GitHub](https://github.com/)";
        expect(boldNames(line)).toEqual(["Mute", "Solo"]);
        expect(links(line)).toEqual(["agents.md", "https://github.com/"]);
    });
});

describe("resolveHref", () => {
    it("puts relative links under the site's path and leaves the rest alone", () => {
        expect(resolveHref("use.md", "/singing-synthesis/")).toBe("/singing-synthesis/use.md");
        expect(resolveHref("./?sample=satb-short", "/singing-synthesis/")).toBe(
            "/singing-synthesis/?sample=satb-short"
        );
        expect(resolveHref("agents.md", "/")).toBe("/agents.md");
        expect(resolveHref("#help-start", "/singing-synthesis/")).toBe("#help-start");
        expect(resolveHref("https://example.org/a", "/x/")).toBe("https://example.org/a");
        expect(isExternal("http://www.speech.cs.cmu.edu/")).toBe(true);
    });
});
