import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { SINSY_LANGUAGES } from "../sinsy/sinsyDictionaries";
import { CHOIR_SAMPLE, LANGUAGE_DEMOS } from "../samples";
import { SINSY_LANGUAGE_COUNT as MENU_LANGUAGE_COUNT, Voice, voiceEngine } from "../oddvoices/oddvoicesUtils";
import {
    APP_NAME,
    BASE_PATH,
    ENGINES,
    FEATURES,
    LICENSE,
    PAGES,
    SINSY_LANGUAGE_COUNT,
    SHORT_DESCRIPTION,
    SITE_URL,
    SOURCE_URL,
} from "./content";
import { SAMPLES } from "./samples";

// The agent-facing files repeat facts that live elsewhere in the app (openspec/changes/agent-access, task 1.1).
// These tests keep the copies in step with their sources.

const appDir = resolve(__dirname, "../..");
const read = (file: string) => readFileSync(resolve(appDir, file), "utf8");
const html = new DOMParser().parseFromString(read("index.html"), "text/html");

describe("agent docs content", () => {
    it("names the app as the production page title does", () => {
        expect(read(".env.production")).toMatch(new RegExp(`^VITE_APP_TITLE=${APP_NAME}$`, "m"));
    });

    it("describes the app with the page's meta description", () => {
        expect(html.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(SHORT_DESCRIPTION);
    });

    it("uses the site address the Open Graph tags give, and the base path the Pages build uses", () => {
        expect(html.querySelector('meta[property="og:url"]')?.getAttribute("content")).toBe(SITE_URL);
        const pagesBuild = JSON.parse(read("package.json")).scripts["build-github-pages"] as string;
        expect(pagesBuild).toContain(`--base ${BASE_PATH}`);
        expect(BASE_PATH).toBe("/singing-synthesis/");
    });

    it("counts Sinsy's languages as the Voice menu does, from languages.json", () => {
        const languages = Object.keys(SINSY_LANGUAGES).filter((voice) => !voice.includes("-"));
        expect(languages).toHaveLength(SINSY_LANGUAGE_COUNT);
        expect(SINSY_LANGUAGE_COUNT).toBe(MENU_LANGUAGE_COUNT);
        const sinsy = ENGINES.find((engine) => engine.name === "Sinsy");
        expect(sinsy?.languages).toContain(`${SINSY_LANGUAGE_COUNT} languages`);
        expect(FEATURES.join(" ")).toContain(`${SINSY_LANGUAGE_COUNT} languages`);
    });

    it("lists every voice under exactly one engine, the engine that sings it", () => {
        const listed = ENGINES.flatMap((engine) => engine.voices).sort();
        expect(listed).toEqual((Object.values(Voice) as string[]).sort());
        const engineName = { oddvoices: "OddVoices", sinsy: "Sinsy" } as const;
        for (const engine of ENGINES) {
            for (const voice of engine.voices) expect(engineName[voiceEngine(voice as Voice)]).toBe(engine.name);
        }
    });

    it("lists the samples the empty state offers, in its order, with their languages and no voice of their own (keep-voice-every-language)", () => {
        const offered = [CHOIR_SAMPLE, ...LANGUAGE_DEMOS];
        expect(SAMPLES.map((sample) => sample.label)).toEqual(offered.map((sample) => sample.label));
        for (const sample of SAMPLES) expect(sample).not.toHaveProperty("voice");
        expect(SAMPLES.map((sample) => sample.language)).toEqual(offered.map((sample) => sample.language));
        expect(SAMPLES[0].id).toBe("satb-short");
        expect(new Set(SAMPLES.map((sample) => sample.id)).size).toBe(SAMPLES.length);
    });

    it("points every sample at a file in public/samples", () => {
        for (const sample of SAMPLES) {
            const path = new URL(sample.url).pathname.slice(BASE_PATH.length);
            expect(() => read(`public/${path}`), sample.url).not.toThrow();
        }
    });

    it("writes every address as https", () => {
        const urls = [SITE_URL, SOURCE_URL, LICENSE.url]
            .concat(ENGINES.map((engine) => engine.url))
            .concat(SAMPLES.map((sample) => sample.url));
        for (const url of urls) expect(new URL(url).protocol, url).toBe("https:");
    });

    it("names each markdown page once", () => {
        const files = PAGES.map((page) => page.file);
        expect(new Set(files).size).toBe(files.length);
        for (const file of files) expect(file).toMatch(/^[a-z-]+\.md$/);
    });
});
