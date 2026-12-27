import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { colors } from "../theme/tokens";
import { contrastRatio } from "../theme/contrast";
import { APP_NAME, FORMER_APP_NAME, PAGES, SHORT_DESCRIPTION, SITE_URL } from "./content";
import { structuredData, transformIndexHtml } from "./indexHtml";

// index.html as the Vite plugin leaves it (openspec/changes/agent-access, tasks 2.1 and 2.2).

const appDir = resolve(__dirname, "../..");
const html = transformIndexHtml(readFileSync(resolve(appDir, "index.html"), "utf8"));
const doc = new DOMParser().parseFromString(html, "text/html");
const root = doc.getElementById("root")!;

describe("index.html for readers that don't run the app", () => {
    it("describes the app inside #root, with one h1 naming it", () => {
        expect(root.querySelectorAll("h1")).toHaveLength(1);
        expect(root.querySelector("h1")?.textContent).toBe(APP_NAME);
        expect(root.querySelector("main")).not.toBeNull();
        expect(root.textContent).toContain(SHORT_DESCRIPTION);
        expect(root.textContent).toContain("Features");
        expect(root.textContent).toContain("How to use it");
    });

    it("keeps the heading levels in order", () => {
        const levels = [...root.querySelectorAll("h1, h2, h3")].map((h) => Number(h.tagName[1]));
        levels.forEach((level, i) => i > 0 && expect(level - levels[i - 1]).toBeLessThanOrEqual(1));
    });

    it("links every markdown page and llms.txt to files the site serves", () => {
        const hrefs = [...root.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
        for (const file of [...PAGES.map((p) => p.file), "llms.txt"]) {
            expect(hrefs).toContain(file);
            expect(existsSync(resolve(appDir, "public", file)), file).toBe(true);
        }
        for (const a of root.querySelectorAll("a")) expect(a.textContent?.trim()).not.toBe("");
    });

    it("says it is loading, and without JavaScript says the app needs it", () => {
        expect(root.querySelector(".agent-docs-loading")?.textContent).toBe("The app is loading.");
        expect(root.querySelector("noscript")?.textContent).toContain("needs JavaScript");
        expect(doc.head.querySelector("noscript")?.textContent).toContain(".agent-docs-loading { display: none; }");
    });

    it("links the sitemap, llms.txt and the markdown pages from <head>, and allows indexing", () => {
        const link = (rel: string) => [...doc.head.querySelectorAll(`link[rel="${rel}"]`)].map((l) => l.getAttribute("href"));
        expect(link("sitemap")).toEqual(["sitemap.xml"]);
        expect(link("describedby")).toEqual(["llms.txt"]);
        expect(link("ai-catalog")).toEqual(["ai-catalog.json"]);
        expect(link("alternate")).toEqual(PAGES.map((p) => p.file));
        expect(doc.head.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("index, follow");
    });

    it("carries one WebApplication JSON-LD block that matches the page", () => {
        const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
        expect(scripts).toHaveLength(1);
        const data = JSON.parse(scripts[0].textContent ?? "");
        expect(data).toEqual(structuredData());
        expect(data["@type"]).toBe("WebApplication");
        expect(data.name).toBe(APP_NAME);
        expect(data.alternateName).toBe(FORMER_APP_NAME);
        expect(data.description).toBe(doc.querySelector('meta[name="description"]')?.getAttribute("content"));
        expect(data.url).toBe(SITE_URL);
        expect(existsSync(resolve(appDir, "public", new URL(data.image).pathname.slice(new URL(SITE_URL).pathname.length)))).toBe(true);
    });

    it("refuses an index.html it can't place the description in", () => {
        expect(() => transformIndexHtml("<html><head></head><body></body></html>")).toThrow(/#root/);
    });

    it.each(["light", "dark"] as const)("meets AA contrast for the description's text and links (%s)", (scheme) => {
        const { bg, text, textSecondary, accent } = colors[scheme];
        expect(contrastRatio(text, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(textSecondary, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(accent, bg)).toBeGreaterThanOrEqual(4.5);
    });

    it("styles the description from the tokens in both schemes", () => {
        const css = [...doc.head.querySelectorAll("style")].map((s) => s.textContent).join("\n");
        const [light, dark] = css.split("@media (prefers-color-scheme: dark)").slice(-2);
        expect(light).toContain(`.agent-docs { color: ${colors.light.text}; }`);
        expect(dark).toContain(`.agent-docs { color: ${colors.dark.text}; }`);
        expect(css).toContain("max-width: 40rem");
    });
});
