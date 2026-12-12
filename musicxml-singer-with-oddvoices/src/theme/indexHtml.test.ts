import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { colors } from "./tokens";

// index.html is read before any JavaScript runs, so it repeats a few token values; this keeps them in step.
const html = readFileSync(resolve(__dirname, "../../index.html"), "utf8");
const doc = new DOMParser().parseFromString(html, "text/html");

describe("index.html", () => {
    it("lets the page reach under the notch (the theme pads it back with safe-area insets)", () => {
        const viewport = doc.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "";
        expect(viewport).toContain("width=device-width");
        expect(viewport).toContain("viewport-fit=cover");
        // No `interactive-widget`: WebKit logs an error for keys it does not know, and the browser tests fail on
        // console errors. The lyrics dialog follows the keyboard itself (`useKeepCaretInView`).
        expect(viewport).not.toContain("interactive-widget");
    });

    it.each([
        ["light", "(prefers-color-scheme: light)"],
        ["dark", "(prefers-color-scheme: dark)"],
    ] as const)("colours the browser bars with the %s surface token", (scheme, media) => {
        const meta = doc.querySelector(`meta[name="theme-color"][media="${media}"]`);
        expect(meta?.getAttribute("content")).toBe(colors[scheme].surface);
    });

    it("paints the page background from the bg tokens before the app loads", () => {
        const css = doc.querySelector("style")?.textContent ?? "";
        const [light, dark] = css.split("@media (prefers-color-scheme: dark)");
        expect(light).toContain(`background-color: ${colors.light.bg}`);
        expect(dark).toContain(`background-color: ${colors.dark.bg}`);
    });

    it("declares both colour schemes and links the app icons", () => {
        expect(doc.querySelector('meta[name="color-scheme"]')?.getAttribute("content")).toBe("light dark");
        expect(doc.querySelector('link[rel="icon"]')?.getAttribute("href")).toBe("/icon.svg");
        expect(doc.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href")).toBe("/apple-touch-icon.png");
    });

    it("gives link previews an absolute image on the Pages site that the build ships", () => {
        const site = "https://vehpus.github.io/singing-synthesis/";
        const property = (name: string) => doc.querySelector(`meta[property="${name}"]`)?.getAttribute("content") ?? "";
        const image = property("og:image");
        expect(image.startsWith(site)).toBe(true);
        expect(existsSync(resolve(__dirname, "../../public", image.slice(site.length)))).toBe(true);
        expect(property("og:url")).toBe(site);
        expect(property("og:title")).not.toBe("");
        expect(property("og:description")).not.toBe("");
        expect(doc.querySelector('meta[name="twitter:card"]')?.getAttribute("content")).toBe("summary_large_image");
    });
});
