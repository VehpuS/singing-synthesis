import fs from "fs";
import { resolve } from "path";
import { describe, expect, it } from "vitest";

import { SAMPLES } from "../agentDocs/samples";
import { SINSY_LANGUAGE_COUNT, SKILL_FILE } from "../agentDocs/content";
import { GUIDE, guideTexts } from "./guide";
import { boldNames, isExternal, links } from "./markup";

const SRC = resolve(__dirname, "..");
const PUBLIC = resolve(__dirname, "../../public");

/** The source of every component (tests left out) and of the voices' names, where the app's labels are written. */
const appSource = (() => {
    const files: string[] = [];
    const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const path = resolve(dir, entry.name);
            if (entry.isDirectory()) walk(path);
            else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) files.push(path);
        }
    };
    walk(resolve(SRC, "components"));
    files.push(resolve(SRC, "oddvoices/oddvoicesUtils.tsx"));
    return files.map((file) => fs.readFileSync(file, "utf8")).join("\n");
})();

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether the app writes this label as a string or as JSX text (`"Play"`, `>Score<`, `` `Mute ${part}` ``). */
const isAppLabel = (label: string) =>
    new RegExp(`(?:["'\`]|>\\s*)${escape(label)}(?:["'\`]|\\s*<| \\$\\{|\\s*\\n)`).test(appSource);

describe("the guide", () => {
    it("has sections with unique ids and titles, each with something in it", () => {
        const ids = GUIDE.map((section) => section.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(new Set(GUIDE.map((section) => section.title)).size).toBe(GUIDE.length);
        for (const section of GUIDE) {
            expect(section.id).toMatch(/^[a-z]+$/);
            expect(section.blocks.length).toBeGreaterThan(0);
        }
    });

    it("covers the ten topics in order, agents last", () => {
        expect(GUIDE.map((section) => section.id)).toEqual([
            "start",
            "scores",
            "voices",
            "singers",
            "languages",
            "play",
            "save",
            "pronunciation",
            "trouble",
            "agents",
        ]);
    });

    it("names every control as the app labels it", () => {
        const names = [...new Set(guideTexts().flatMap(boldNames))];
        expect(names.length).toBeGreaterThan(20);
        const missing = names.filter((name) => !isAppLabel(name));
        expect(missing, `bold names the app doesn't use as a label: ${missing.join(", ")}`).toEqual([]);
    });

    it("catches a renamed control", () => {
        expect(isAppLabel("Upload MusicXML")).toBe(true);
        expect(isAppLabel("Upload a score")).toBe(false);
    });

    it("links to files the site serves, samples it has, and full https addresses", () => {
        const sampleIds = new Set(SAMPLES.map((sample) => sample.id));
        for (const href of guideTexts().flatMap(links)) {
            if (isExternal(href)) {
                expect(href).toMatch(/^https?:\/\/[^/]+/);
            } else if (href.startsWith("./?sample=")) {
                expect(sampleIds.has(href.slice("./?sample=".length)), href).toBe(true);
            } else {
                expect(fs.existsSync(resolve(PUBLIC, href)), `${href} is in public/`).toBe(true);
            }
        }
    });

    it("points agents to agents.md, llms.txt and the current skill", () => {
        const agents = guideTexts(GUIDE.filter((section) => section.id === "agents")).flatMap(links);
        expect(agents).toEqual(expect.arrayContaining(["agents.md", "llms.txt", SKILL_FILE]));
    });

    // Spec: user-guide, "The guide names the UTAU formats" (import-utau-projects 4.1).
    it("names the UTAU formats in Get started, and what isn't used from them", () => {
        const start = guideTexts(GUIDE.filter((section) => section.id === "start")).join("\n");
        for (const words of [".musicxml", ".mxl", "UTAU (.ust)", "OpenUtau (.ustx)", "Pitch bends, vibrato"]) {
            expect(start).toContain(words);
        }
    });

    it("keeps the paid services to the app, where people read about them", () => {
        const naming = GUIDE.filter((section) => /cantai|acestudio/i.test(guideTexts([section]).join("\n")));
        expect(naming.map((section) => section.id)).toEqual(["singers"]);
        expect(naming[0].peopleOnly).toBe(true);
    });

    it("gives the number of languages the app counts", () => {
        expect(guideTexts().join("\n")).toContain(`${SINSY_LANGUAGE_COUNT} languages`);
    });
});
