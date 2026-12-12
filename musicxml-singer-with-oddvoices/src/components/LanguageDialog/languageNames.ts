// The languages Sinsy can sing, by name, for the lyrics language picker (sinsy-languages 5.2).

import { SINSY_LANGUAGES } from "../../sinsy/sinsyDictionaries";

/** A language's name as eSpeak NG gives it ("Hebrew", "Spanish (Latin America)"), or its code when it has none. */
export const languageName = (language: string): string =>
    Object.prototype.hasOwnProperty.call(SINSY_LANGUAGES, language) ? SINSY_LANGUAGES[language].name : language;

/** Every language Sinsy can sing, accents and other writings included, sorted by name. */
export const LANGUAGE_CHOICES: ReadonlyArray<{ language: string; name: string }> = Object.keys(SINSY_LANGUAGES)
    .map((language) => ({ language, name: languageName(language) }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));

/** The choices whose name or code contains the search text, ignoring case and accents. */
export const filterLanguages = (search: string) => {
    const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const query = fold(search.trim());
    if (!query) return LANGUAGE_CHOICES;
    return LANGUAGE_CHOICES.filter(({ language, name }) => fold(name).includes(query) || fold(language) === query);
};
