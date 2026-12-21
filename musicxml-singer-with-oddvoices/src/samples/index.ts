// The scores the empty state offers to try (openspec/changes/language-demo-samples). Each is a file in
// `public/samples/`.

import { Voice } from "../oddvoices/oddvoicesUtils";

export interface SampleScore {
    /** The file's name in `public/samples/`. */
    file: string;
    /** What the menu calls it, in English ("Hebrew"). */
    label: string;
    /** The voice every part starts with. */
    voice: Voice;
    /** The Sinsy language its lyrics are sung in, as the score tags them (`<text xml:lang>`). */
    language?: string;
    /** Its title in its own language, shown under the label. */
    title?: string;
    /** Writing direction of the title. */
    dir?: "ltr" | "rtl";
}

/** "Try a sample score": four parts in English, sung by the default oddvoices voice. */
export const CHOIR_SAMPLE: SampleScore = { file: "satb-short.musicxml", label: "Choir in English", voice: Voice.air };

/**
 * One short melody per language, sung by Sinsy. Kept between C4 and A4 with no "i" on A4: higher up, closed vowels in
 * some languages fade (sinsy-languages L.11, language-demo-samples F.1).
 */
export const LANGUAGE_DEMOS: readonly SampleScore[] = [
    { file: "language-de.musicxml", label: "German", language: "de", title: "Ode an die Freude", voice: Voice.sinsy },
    {
        file: "language-he.musicxml",
        label: "Hebrew",
        language: "he",
        title: "בּוֹאוּ נָשִׁיר יַחַד",
        dir: "rtl",
        voice: Voice.sinsy,
    },
    { file: "language-ja.musicxml", label: "Japanese", language: "ja", title: "あおいそらに", voice: Voice.sinsy },
    {
        file: "language-cmn.musicxml",
        label: "Mandarin Chinese",
        language: "cmn",
        title: "大家一起唱歌",
        voice: Voice.sinsy,
    },
    { file: "language-ru.musicxml", label: "Russian", language: "ru", title: "Ветер поёт", voice: Voice.sinsy },
    { file: "language-es.musicxml", label: "Spanish", language: "es", title: "Cantamos juntos", voice: Voice.sinsy },
];

/** The `lang` attribute for a demo's title: the BCP 47 code, which for Mandarin is not eSpeak's "cmn". */
export const titleLang = (sample: SampleScore) => (sample.language === "cmn" ? "zh" : sample.language);

/** A sample's id in links and tools: its file name without the extension (`satb-short`, `language-he`). */
export const sampleId = (file: string) => file.replace(/\.[^.]+$/, "");

/** Every sample a link (`?sample=`) or the `load_sample` tool can name, by id. */
export const SAMPLES_BY_ID: ReadonlyMap<string, SampleScore> = new Map(
    [CHOIR_SAMPLE, ...LANGUAGE_DEMOS].map((sample) => [sampleId(sample.file), sample])
);
