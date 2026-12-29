import { openMscx } from "..";

// Small MuseScore scores written in a test, and the MusicXML they become.

const SPELLINGS: Record<number, number> = {
    0: 14,
    1: 21,
    2: 16,
    3: 11,
    4: 18,
    5: 13,
    6: 20,
    7: 15,
    8: 22,
    9: 17,
    10: 12,
    11: 19,
};

/** A note, spelled in the simplest way unless `inside` says how. */
export const note = (pitch: number, inside = "") =>
    `<Note>${inside}<pitch>${pitch}</pitch>${inside.includes("<tpc>") ? "" : `<tpc>${SPELLINGS[pitch % 12]}</tpc>`}</Note>`;

/** A chord: its note value, its pitches or notes, and its other elements. */
export const chord = (value: string, notes: number | string, inside = "") =>
    `<Chord>${inside}<durationType>${value}</durationType>${typeof notes === "number" ? note(notes) : notes}</Chord>`;

export const lyrics = (text: string, inside = "") => `<Lyrics>${inside}<text>${text}</text></Lyrics>`;
/** A quarter note with one syllable. */
export const sung = (text: string, pitch = 60) => chord("quarter", pitch, lyrics(text));
export const rest = (value: string, inside = "") => `<Rest>${inside}<durationType>${value}</durationType></Rest>`;
export const barRest = (length = "4/4") =>
    `<Rest><durationType>measure</durationType><duration>${length}</duration></Rest>`;

export const voice = (...elements: string[]) => `<voice>${elements.join("")}</voice>`;
/** A bar of one voice, or of the `<voice>`s given. `before` comes ahead of them. */
export const bar = (content: string, before = "", attributes = "") =>
    `<Measure${attributes}>${before}${content.startsWith("<voice>") ? content : voice(content)}</Measure>`;
export const timeSignature = (beats: number, beatType: number, inside = "") =>
    `<TimeSig>${inside}<sigN>${beats}</sigN><sigD>${beatType}</sigD></TimeSig>`;

export interface SmallPart {
    name?: string;
    /** Each staff's bars. */
    staves: string[][];
    /** Inside each staff's definition, such as its clef. */
    staff?: string;
    /** Inside the instrument, such as its drums. */
    instrument?: string;
}

/** A score's text. `score` comes ahead of its parts, and `frame` ahead of its first bar. */
export const mscx = (
    parts: SmallPart[],
    { version = "4.60", score = "", frame = "" }: { version?: string; score?: string; frame?: string } = {}
) => {
    const staves = parts.flatMap((part) => part.staves);
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<museScore version="${version}"><Score>${score}`,
        ...parts.map(
            ({ name = "Voice", staves, staff = "", instrument = "" }) =>
                `<Part>${staves.map(() => `<Staff>${staff}</Staff>`).join("")}<trackName>${name}</trackName>` +
                `<Instrument><longName>${name}</longName>${instrument}</Instrument></Part>`
        ),
        ...staves.map((bars, i) => `<Staff id="${i + 1}">${i ? "" : frame}${bars.join("")}</Staff>`),
        "</Score></museScore>",
    ].join("\n");
};

/** The MusicXML of a score of one voice. */
export const oneVoice = (...bars: string[]) => openMscx(mscx([{ staves: [bars] }]), "small.mscx");

/** A bar's MusicXML (from 1) in a part (from 1). */
export const measureOf = (musicXml: string, number: number, part = 1): Element => {
    const document = new DOMParser().parseFromString(musicXml, "application/xml");
    return document.getElementsByTagName("part")[part - 1].getElementsByTagName("measure")[number - 1];
};

/** The text of every `name` in an element, in order. */
export const textsOf = (element: Element, name: string) =>
    Array.from(element.getElementsByTagName(name), (found) => found.textContent);

/** Each note of a bar as "C4 1", with its length in quarters; rests as "R 1". Time moved over is ">1" or "<1". */
export const written = (musicXml: string, number: number, part = 1): string[] => {
    const divisions = Number(/<divisions>(\d+)/.exec(musicXml)![1]);
    return Array.from(measureOf(musicXml, number, part).children).flatMap((element) => {
        const first = (name: string) => element.getElementsByTagName(name)[0]?.textContent;
        const length = Math.round((1000 * Number(first("duration") ?? 0)) / divisions) / 1000;
        if (element.tagName === "forward") return [`>${length}`];
        if (element.tagName === "backup") return [`<${length}`];
        if (element.tagName !== "note") return [];
        const alter = { "1": "#", "-1": "b", "2": "##", "-2": "bb" }[first("alter") ?? ""] ?? "";
        const pitch = first("step") ? `${first("step")}${alter}${first("octave")}` : "R";
        const start = first("chord") !== undefined ? "+" : "";
        return [`${start}${pitch}${first("grace") !== undefined ? " grace" : ` ${length}`}`];
    });
};
