import { describe, expect, it } from "vitest";

import { SINSY_LANGUAGES } from "../sinsy/sinsyDictionaries";
import { SINSY_LANGUAGE_COUNT, Voice, voiceDescriptions } from "./oddvoicesUtils";

describe("Sinsy's description", () => {
    it("counts the languages Sinsy sings, leaving out accents and other writings", () => {
        // A voice code with a hyphen is an accent or a writing of another language (en-US, cmn-Latn-pinyin).
        const languages = Object.keys(SINSY_LANGUAGES).filter((voice) => !voice.includes("-"));
        expect(languages).toContain("he");
        expect(languages).not.toContain("en-US");
        expect(SINSY_LANGUAGE_COUNT).toBe(languages.length);
    });

    it("names the number of languages in place of English only", () => {
        expect(voiceDescriptions[Voice.sinsy]).toBe(`${SINSY_LANGUAGE_COUNT} languages · robotic · small download`);
    });
});
