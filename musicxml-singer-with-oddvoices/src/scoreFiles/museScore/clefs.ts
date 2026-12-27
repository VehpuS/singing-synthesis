/*
 * Follows MuseScore Studio's clef table (src/engraving/dom/clef.cpp), Copyright (C) 2021 MuseScore Limited and
 * others, under the GNU General Public License version 3, as this file is.
 */

/** A MusicXML clef: its sign, line and octave change. */
interface Clef {
    sign: string;
    line?: number;
    octaves?: number;
}

const G: Clef = { sign: "G", line: 2 };
const F: Clef = { sign: "F", line: 4 };
const TAB: Clef = { sign: "TAB", line: 5 };

/** MuseScore's clefs by the names its files use (`ClefInfo::clefTable`). */
const CLEFS: Record<string, Clef> = {
    G,
    G15mb: { ...G, octaves: -2 },
    G8vb: { ...G, octaves: -1 },
    G8vbo: { ...G, octaves: -1 },
    // The 8 in brackets is only a reminder: the notes are written where they sound.
    G8vbp: G,
    G8vbc: { ...G, octaves: -1 },
    G8va: { ...G, octaves: 1 },
    G15ma: { ...G, octaves: 2 },
    G1: { sign: "G", line: 1 },
    C1: { sign: "C", line: 1 },
    C2: { sign: "C", line: 2 },
    C3: { sign: "C", line: 3 },
    C4: { sign: "C", line: 4 },
    C5: { sign: "C", line: 5 },
    C_19C: G,
    C1_F18C: { sign: "C", line: 1 },
    C3_F18C: { sign: "C", line: 3 },
    C4_F18C: { sign: "C", line: 4 },
    C1_F20C: { sign: "C", line: 1 },
    C3_F20C: { sign: "C", line: 3 },
    C4_F20C: { sign: "C", line: 4 },
    C4_8vb: { sign: "C", line: 4, octaves: -1 },
    F,
    F15mb: { ...F, octaves: -2 },
    F8vb: { ...F, octaves: -1 },
    F_8va: { ...F, octaves: 1 },
    F_15ma: { ...F, octaves: 2 },
    F3: { sign: "F", line: 3 },
    F5: { sign: "F", line: 5 },
    F_F18C: F,
    F_19C: F,
    PERC: { sign: "percussion" },
    PERC2: { sign: "percussion" },
    TAB,
    TAB2: TAB,
    TAB4: TAB,
    TAB_SERIF: TAB,
    TAB4_SERIF: TAB,
};

/** A clef's MusicXML by MuseScore's name for it; a treble clef for a name this app doesn't know. */
export const clefXml = (name: string): string => {
    const { sign, line, octaves } = CLEFS[name] ?? G;
    return [
        `<sign>${sign}</sign>`,
        line ? `<line>${line}</line>` : "",
        octaves ? `<clef-octave-change>${octaves}</clef-octave-change>` : "",
    ].join("");
};
