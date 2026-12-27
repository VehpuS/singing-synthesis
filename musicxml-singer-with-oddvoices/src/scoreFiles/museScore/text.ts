import type { Metronome } from "./score";

/** The symbols a text can hold by name (`<sym>`), as the characters or words this app shows. */
const SYMBOLS: Record<string, string> = {
    lyricsElision: "‿",
    lyricsElisionNarrow: "‿",
    lyricsElisionWide: "‿",
    space: " ",
    segno: "𝄋",
    coda: "𝄌",
};

/** Note values in tempo marks, by the symbol's name and by its place in the fonts MuseScore ships. */
const BEATS: Record<string, string> = {
    metNoteDoubleWhole: "breve",
    metNoteWhole: "whole",
    metNoteHalfUp: "half",
    metNoteQuarterUp: "quarter",
    metNote8thUp: "eighth",
    metNote16thUp: "16th",
    metNote32ndUp: "32nd",
    metNote64thUp: "64th",
    "\uECA0": "breve",
    "\uECA2": "whole",
    "\uECA3": "half",
    "\uECA5": "quarter",
    "\uECA7": "eighth",
    "\uECA9": "16th",
    "\uECAB": "32nd",
    "\uECAD": "64th",
};
const DOTS = ["metAugmentationDot", "\uECB7"];

/** The joins between two syllables on one note, by their place in a music font (SMuFL). */
const ELISION = /[\uE550-\uE552]/g;

/** Characters that mean something only in a music font. */
const MUSIC_FONT = /[\uE000-\uF8FF]/g;

/** The text of a `<text>` element without its fonts and styles, with `symbol` choosing what stands for a symbol. */
const plainText = (element: Element | undefined, symbol: (name: string) => string): string => {
    if (!element) return "";
    let text = "";
    const document = element.ownerDocument;
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const node = walker.currentNode;
        const content = node.nodeValue ?? "";
        text += node.parentElement?.tagName === "sym" ? symbol(content.trim()) : content;
    }
    return text;
};

/** A lyric, a name, a title or a direction, as plain text. */
export const readText = (element: Element | undefined): string =>
    plainText(element, (name) => SYMBOLS[name] ?? "")
        .replace(ELISION, "‿")
        .replace(MUSIC_FONT, "")
        .trim();

/** A tempo mark's words, and the "♩ = 60" in it. */
export const readTempoText = (element: Element | undefined): { words: string; metronome?: Metronome } => {
    // A symbol stands in braces, so that its name isn't taken for words.
    const text = plainText(element, (name) => `{${name}}`).replace(MUSIC_FONT, (character) => `{${character}}`);
    const mark = /^(.*?)(\(?)\s*\{([^}]+)\}((?:\s*\{[^}]+\})*)\s*=\s*([^{}()]*\d[^{}()]*?)\s*(\)?)\s*$/s.exec(text);
    const beat = mark && BEATS[mark[3]];
    if (mark && beat) {
        const after = mark[4].match(/[^{}\s]+/g) ?? [];
        if (after.every((name) => DOTS.includes(name))) {
            const metronome = { beat, dots: after.length, perMinute: mark[5], inParentheses: !!mark[2] && !!mark[6] };
            return { words: mark[1].replace(/\{[^}]*\}/g, "").trim(), metronome };
        }
    }
    const words = text.replace(/\{([^}]*)\}/g, (_, name) => (BEATS[name] ? "♩" : DOTS.includes(name) ? "." : ""));
    return { words: words.trim() };
};
