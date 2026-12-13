// The languages Sinsy can sing, and their dictionaries (openspec/changes/sinsy-languages, design Decision 2).
// The module preloads every language file and the English dictionary; any other language's dictionary is fetched,
// gzipped, the first time a part is sung in it, and kept for the rest of the session.

import languagesJson from "./languages.json";

export interface SinsyLanguage {
    /** eSpeak NG's name for the language, such as "Hebrew" or "Spanish (Spain)". */
    name: string;
    /** Its language code, such as "he" or "es". */
    language: string;
    /** The dictionary it reads: `<dictionary>_dict` in the module's data. */
    dictionary: string;
}

/** Every language the module can sing, by the name a uscore's `voice` line gives it (eSpeak NG's language file). */
export const SINSY_LANGUAGES: Readonly<Record<string, SinsyLanguage>> = languagesJson;

/** Dictionaries in the module's preloaded data, which are never fetched. */
export const PRELOADED_DICTIONARIES: readonly string[] = ["en"];

/** Where the module reads its data (src/sinsy/cpp/Makefile, PATH_ESPEAK_DATA). */
export const ESPEAK_DATA_PATH = "/espeak-ng-data";

/** The language a uscore is sung in: its `voice` line, or English when it has none. */
export const voiceOfUscore = (uscore: string): string => /^voice[ \t]+(\S+)/.exec(uscore)?.[1] ?? "en";

/**
 * Every language a uscore is sung in, in order: its first `voice` line's and those of the words sung in another
 * language (sinsy-languages 5.4), each once; English when it has none.
 */
export const voicesOfUscore = (uscore: string): string[] => {
    const voices = [...uscore.matchAll(/^voice[ \t]+(\S+)/gm)].map((match) => match[1]);
    return voices.length > 0 ? [...new Set(voices)] : ["en"];
};

/** A dictionary file to write into a module instance before it sings. */
export interface DictionaryFile {
    path: string;
    bytes: Uint8Array;
}

/**
 * Gives the dictionary file a language needs, or undefined when it is preloaded. Rejects for a language Sinsy does not
 * have, and when the download fails (the next call tries again).
 */
export type DictionaryLoader = (voice: string) => Promise<DictionaryFile | undefined>;

export interface DictionaryLoaderOptions {
    /** The URL of a dictionary's gzipped file (`<dictionary>_dict.gz`), or undefined when there is none. */
    urlFor: (dictionary: string) => Promise<string | undefined> | string | undefined;
    languages?: Readonly<Record<string, SinsyLanguage>>;
    fetch?: typeof fetch;
}

const isGzip = (bytes: Uint8Array) => bytes[0] === 0x1f && bytes[1] === 0x8b;

/** Unzips gzipped bytes; bytes a server already unzipped (Content-Encoding) are returned as they are. */
export const gunzip = async (bytes: Uint8Array): Promise<Uint8Array> => {
    if (!isGzip(bytes)) return bytes;
    const stream = new Response(bytes).body!.pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
};

export const createDictionaryLoader = ({
    urlFor,
    languages = SINSY_LANGUAGES,
    fetch: fetchFn = (...args) => fetch(...args),
}: DictionaryLoaderOptions): DictionaryLoader => {
    const loading = new Map<string, Promise<DictionaryFile>>();

    const load = async (dictionary: string): Promise<DictionaryFile> => {
        const url = await urlFor(dictionary);
        if (!url) throw new Error(`Sinsy has no dictionary for “${dictionary}”`);
        const response = await fetchFn(url);
        if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
        const bytes = await gunzip(new Uint8Array(await response.arrayBuffer()));
        return { path: `${ESPEAK_DATA_PATH}/${dictionary}_dict`, bytes };
    };

    return async (voice) => {
        const language = Object.prototype.hasOwnProperty.call(languages, voice) ? languages[voice] : undefined;
        if (!language) throw new Error(`Sinsy can't sing the language “${voice}”`);
        const { dictionary } = language;
        if (PRELOADED_DICTIONARIES.includes(dictionary)) return undefined;
        let file = loading.get(dictionary);
        if (!file) {
            file = load(dictionary);
            loading.set(dictionary, file);
            // Allow a retry after a failure (a network error, say).
            file.catch(() => loading.delete(dictionary));
        }
        return file;
    };
};
