import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";

import {
    SINSY_LANGUAGES,
    createDictionaryLoader,
    gunzip,
    voiceOfUscore,
    voicesOfUscore,
    type SinsyLanguage,
} from "./sinsyDictionaries";

// openspec/changes/sinsy-languages task 3.2 (design Decision 2), with a stand-in for fetch.

const HE_DICT = new Uint8Array([1, 2, 3, 4, 5]);
const LANGUAGES: Record<string, SinsyLanguage> = {
    en: { name: "English (Great Britain)", language: "en-gb", dictionary: "en" },
    "en-US": { name: "English (America)", language: "en-us", dictionary: "en" },
    he: { name: "Hebrew", language: "he", dictionary: "he" },
    nb: { name: "Norwegian Bokmål", language: "nb", dictionary: "no" },
};

const setup = ({ failFirst = false } = {}) => {
    let calls = 0;
    const fetch = vi.fn(async (url: string) => {
        calls += 1;
        if (failFirst && calls === 1) return new Response(null, { status: 503, statusText: "Service Unavailable" });
        return new Response(gzipSync(url.includes("he_dict") ? HE_DICT : new Uint8Array([9])));
    });
    const urlFor = vi.fn((dictionary: string) =>
        dictionary === "missing" ? undefined : `/assets/${dictionary}_dict.gz`
    );
    const load = createDictionaryLoader({
        urlFor,
        languages: LANGUAGES,
        fetch: fetch as unknown as typeof globalThis.fetch,
    });
    return { load, fetch, urlFor };
};

describe("createDictionaryLoader", () => {
    it("fetches a language's dictionary once, unzipped, as a file for the module's data folder", async () => {
        const { load, fetch } = setup();
        const first = await load("he");
        const second = await load("he");
        expect(first).toEqual({ path: "/espeak-ng-data/he_dict", bytes: HE_DICT });
        expect(second).toBe(first);
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch).toHaveBeenCalledWith("/assets/he_dict.gz");
    });

    it("fetches nothing for English, whose dictionary is preloaded, in any of its accents", async () => {
        const { load, fetch } = setup();
        expect(await load("en")).toBeUndefined();
        expect(await load("en-US")).toBeUndefined();
        expect(fetch).not.toHaveBeenCalled();
    });

    it("fetches the dictionary a language file names, not one named after the language", async () => {
        const { load, fetch } = setup();
        expect((await load("nb"))?.path).toBe("/espeak-ng-data/no_dict");
        expect(fetch).toHaveBeenCalledWith("/assets/no_dict.gz");
    });

    it("rejects a language Sinsy does not have, without fetching", async () => {
        const { load, fetch } = setup();
        await expect(load("xx")).rejects.toThrow("Sinsy can't sing the language “xx”");
        await expect(load("constructor")).rejects.toThrow("Sinsy can't sing the language “constructor”");
        expect(fetch).not.toHaveBeenCalled();
    });

    it("reports a failed download, and tries again on the next call", async () => {
        const { load, fetch } = setup({ failFirst: true });
        await expect(load("he")).rejects.toThrow("Failed to fetch /assets/he_dict.gz: 503 Service Unavailable");
        expect(await load("he")).toEqual({ path: "/espeak-ng-data/he_dict", bytes: HE_DICT });
        expect(fetch).toHaveBeenCalledTimes(2);
    });
});

describe("gunzip", () => {
    it("unzips gzipped bytes, and keeps bytes a server already unzipped", async () => {
        expect(await gunzip(gzipSync(HE_DICT))).toEqual(HE_DICT);
        expect(await gunzip(HE_DICT)).toBe(HE_DICT);
    });
});

describe("voiceOfUscore", () => {
    it("reads the language from the voice line, English when there is none", () => {
        expect(voiceOfUscore("voice he\nnote 960 la 69 0 0 0 0 0")).toBe("he");
        expect(voiceOfUscore("voice cmn-Latn-pinyin")).toBe("cmn-Latn-pinyin");
        expect(voiceOfUscore("note 960 la 69 0 0 0 0 0")).toBe("en");
    });
});

describe("voicesOfUscore", () => {
    it("lists every language a uscore switches to, once each, English when it names none", () => {
        expect(
            voicesOfUscore("voice en\nnote 960 la 69 0 0 0 0 0\nvoice he\nnote 960 לָה 69 0 0 0 0 0\nvoice en")
        ).toEqual(["en", "he"]);
        expect(voicesOfUscore("note 960 la 69 0 0 0 0 0")).toEqual(["en"]);
    });
});

describe("SINSY_LANGUAGES", () => {
    it("has every eSpeak NG language, each with a name and a dictionary", () => {
        expect(Object.keys(SINSY_LANGUAGES)).toHaveLength(141);
        expect(SINSY_LANGUAGES.he).toEqual({ name: "Hebrew", language: "he", dictionary: "he" });
        expect(SINSY_LANGUAGES.cmn.dictionary).toBe("cmn");
        expect(SINSY_LANGUAGES.en.dictionary).toBe("en");
    });

    it("has a committed dictionary for every language that is not preloaded", () => {
        const files = Object.keys(import.meta.glob("./espeak-ng-dicts/*_dict.gz"));
        for (const { dictionary } of Object.values(SINSY_LANGUAGES)) {
            if (dictionary !== "en") expect(files).toContain(`./espeak-ng-dicts/${dictionary}_dict.gz`);
        }
    });
});
