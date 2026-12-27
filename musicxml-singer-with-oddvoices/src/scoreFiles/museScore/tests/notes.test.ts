import { describe, expect, it } from "vitest";

import { openMscx } from "..";
import { partsOf, pitchesOf, startsOf } from "../../utau/tests/smallSongs";
import {
    bar,
    barRest,
    chord,
    lyrics,
    measureOf,
    mscx,
    note,
    oneVoice,
    rest,
    sung,
    textsOf,
    timeSignature,
    voice,
    written,
} from "./smallScores";

const tuplet = (actual: number, normal: number, ...elements: string[]) =>
    `<Tuplet><normalNotes>${normal}</normalNotes><actualNotes>${actual}</actualNotes></Tuplet>${elements.join("")}<endTuplet/>`;
const location = (fractions: string) => `<location><fractions>${fractions}</fractions></location>`;
const tie = (end: "next" | "prev") => `<Spanner type="Tie">${end === "next" ? "<Tie/>" : ""}<${end}/></Spanner>`;

describe("the notes of a MuseScore score", () => {
    it.each(["3.01", "3.02", "4.00", "4.20", "4.60", "4.70", "5.10"])("are read from format %s", (version) => {
        const bars = [bar(sung("one", 60) + sung("two", 62) + sung("three", 64) + rest("quarter"))];
        const [part] = partsOf(openMscx(mscx([{ name: "Alto", staves: [bars] }], { version }), "a.mscx"));
        expect(part.splitParams.partName).toBe("Alto");
        expect(pitchesOf(part)).toEqual([60, 62, 64]);
        expect(startsOf(part)).toEqual([0, 0.5, 1]);
        expect(part.generatedLyrics).toBe("one two three");
    });

    it("keep their dots and rests", () => {
        const xml = oneVoice(
            bar(chord("quarter", 60, "<dots>1</dots>") + rest("eighth") + chord("half", 62)),
            bar(chord("half", 64, "<dots>2</dots>") + rest("eighth"))
        );
        expect(written(xml, 1)).toEqual(["C4 1.5", "R 0.5", "D4 2"]);
        expect(written(xml, 2)).toEqual(["E4 3.5", "R 0.5"]);
        expect(measureOf(xml, 2).getElementsByTagName("dot")).toHaveLength(2);
    });

    it("are written with exact lengths in triplets, quintuplets and tuplets inside them", () => {
        const eighth = chord("eighth", 60);
        const sixteenth = chord("16th", 60);
        const xml = oneVoice(
            bar(
                tuplet(3, 2, eighth, eighth, eighth) +
                    tuplet(5, 4, sixteenth, sixteenth, sixteenth, sixteenth, sixteenth) +
                    tuplet(3, 2, chord("quarter", 60), tuplet(3, 2, eighth, eighth, eighth), chord("quarter", 60))
            )
        );
        const measure = measureOf(xml, 1);
        const divisions = Number(textsOf(measure, "divisions")[0]);
        const lengths = textsOf(measure, "duration").map(Number);
        expect(lengths.reduce((a, b) => a + b)).toBe(4 * divisions);
        expect(lengths.every(Number.isInteger)).toBe(true);
        expect(new Set(textsOf(measure, "actual-notes"))).toEqual(new Set(["3", "5", "9"]));
        const ends = Array.from(measure.getElementsByTagName("tuplet"), (at) => at.getAttribute("type")).sort();
        expect(ends).toEqual([...Array(4).fill("start"), ...Array(4).fill("stop")]);
    });

    it("stand in chords from low to high, with their spelling", () => {
        const xml = oneVoice(bar(chord("whole", note(67) + note(61, "<tpc>9</tpc>") + note(64))));
        expect(written(xml, 1)).toEqual(["Db4 4", "+E4 4", "+G4 4"]);
    });

    it("keep the octave of a B sharp and a C flat", () => {
        const xml = oneVoice(bar(chord("half", note(60, "<tpc>26</tpc>")) + chord("half", note(59, "<tpc>7</tpc>"))));
        expect(written(xml, 1)).toEqual(["B#3 2", "Cb4 2"]);
    });

    it("are tied", () => {
        const xml = oneVoice(
            bar(chord("whole", note(60, tie("next")), lyrics("ah"))),
            bar(chord("whole", note(60, tie("prev"))))
        );
        expect(startsOf(partsOf(xml)[0])).toEqual([0]);
        expect(measureOf(xml, 1).querySelector("tie")?.getAttribute("type")).toBe("start");
        expect(measureOf(xml, 2).querySelector("tied")?.getAttribute("type")).toBe("stop");
    });

    it("have their grace notes before them, also those after the note before", () => {
        const xml = oneVoice(
            bar(
                chord("eighth", 59, "<acciaccatura/>") +
                    chord("16th", 61, "<grace16after/>") +
                    chord("half", 60) +
                    chord("eighth", 64, "<appoggiatura/>") +
                    chord("half", 62)
            )
        );
        expect(written(xml, 1)).toEqual(["B3 grace", "C4 2", "C#4 grace", "E4 grace", "D4 2"]);
        const slashes = Array.from(measureOf(xml, 1).getElementsByTagName("grace"), (at) => at.getAttribute("slash"));
        expect(slashes).toEqual(["yes", null, null]);
    });

    it("stay in their voices, with the gaps a voice leaves", () => {
        const second = voice(location("1/4"), chord("quarter", 48), location("1/4"), chord("quarter", 50));
        const xml = oneVoice(bar(voice(chord("whole", 72)) + second));
        expect(written(xml, 1)).toEqual(["C5 4", "<3", "C3 1", ">1", "D3 1"]);
        expect(textsOf(measureOf(xml, 1), "voice")).toEqual(["1", "2", "2"]);
    });

    it("may be followed by marks that stand before the end of the bar, or past it", () => {
        const xml = oneVoice(
            bar(chord("whole", 60) + location("-3/8") + '<Spanner type="HairPin"><prev/></Spanner>'),
            bar(voice(chord("whole", 60)) + voice(chord("half", 62) + location("4/3")))
        );
        expect(written(xml, 1)).toEqual(["C4 4"]);
        expect(written(xml, 2)).toEqual(["C4 4", "<4", "D4 2", ">2"]);
    });

    it("of a tremolo between two notes last half of what each shows", () => {
        const half = "<duration>1/4</duration><TremoloTwoChord/>";
        const xml = oneVoice(bar(chord("half", 60, half) + chord("half", 64, half) + rest("half")));
        expect(written(xml, 1)).toEqual(["C4 1", "E4 1", "R 2"]);
        expect(textsOf(measureOf(xml, 1), "type")).toEqual(["half", "half", "half"]);
    });

    it("hidden rests take their time without being shown", () => {
        const xml = oneVoice(bar(chord("half", 60) + rest("half", "<visible>0</visible>")));
        expect(written(xml, 1)).toEqual(["C4 2", ">2"]);
    });

    it("under an ottava sound where the line says", () => {
        const line = (subtype: string) =>
            `<Spanner type="Ottava"><Ottava><subtype>${subtype}</subtype></Ottava><next/></Spanner>`;
        const end = '<Spanner type="Ottava"><prev/></Spanner>';
        const xml = oneVoice(
            bar(line("8va") + chord("half", 72) + end + chord("half", 72)),
            bar(line("15mb") + chord("half", 72) + end + chord("half", 72))
        );
        expect(written(xml, 1)).toEqual(["C6 2", "C5 2"]);
        expect(written(xml, 2)).toEqual(["C3 2", "C5 2"]);
    });

    it("of a part with two staves go to the staff they are written on", () => {
        const piano = [
            [bar(chord("half", 60) + chord("half", 55, "<staffMove>1</staffMove>"))],
            [bar(chord("whole", 43))],
        ];
        const xml = openMscx(mscx([{ staves: piano }]), "piano.mscx");
        const measure = measureOf(xml, 1);
        expect(textsOf(measure, "staves")).toEqual(["2"]);
        expect(textsOf(measure, "staff")).toEqual(["1", "2", "2"]);
        expect(textsOf(measure, "voice")).toEqual(["1", "1", "5"]);
    });

    it("leave out the note that a trill's sign goes to", () => {
        const trill = `<Spanner type="Trill"><Trill><Ornament><Chord>${note(62)}</Chord></Ornament></Trill><next/></Spanner>`;
        const turn = `<Ornament><subtype>ornamentTurn</subtype><Chord>${note(64)}</Chord></Ornament>`;
        const xml = oneVoice(bar(trill + chord("half", 60) + chord("half", 62, turn)));
        expect(written(xml, 1)).toEqual(["C4 2", "D4 2"]);
    });

    it("last as long as the other staff's bar under a time signature of their own", () => {
        const own = timeSignature(4, 4, "<stretchN>4</stretchN><stretchD>6</stretchD>");
        const quarters = [60, 62, 64, 65].map((pitch) => chord("quarter", pitch)).join("");
        const parts = [
            { name: "Piano", staves: [[bar(timeSignature(6, 4) + barRest("6/4")), bar(barRest("6/4"))]] },
            { staves: [[bar(own + quarters), bar(barRest("4/4"))]] },
        ];
        const xml = openMscx(mscx(parts), "two.mscx");
        expect(written(xml, 1, 2)).toEqual(["C4 1.5", "D4 1.5", "E4 1.5", "F4 1.5"]);
        expect(written(xml, 1, 1)).toEqual(["R 6"]);
        expect(written(xml, 2, 2)).toEqual(["R 6"]);
    });
});
