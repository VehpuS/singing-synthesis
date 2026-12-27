import { describe, expect, it } from "vitest";

import { openMscx } from "..";
import { partsOf, pitchesOf } from "../../utau/tests/smallSongs";
import {
    bar,
    barRest,
    chord,
    measureOf,
    mscx,
    note,
    oneVoice,
    rest,
    sung,
    textsOf,
    timeSignature,
    written,
} from "./smallScores";

/** Each note's first beam in a bar, short: "b" begins, "c" goes on, "e" ends, "." has none. */
const beamsOf = (musicXml: string, number = 1) =>
    Array.from(
        measureOf(musicXml, number).getElementsByTagName("note"),
        (note) => note.querySelector("beam")?.textContent?.[0] ?? "."
    ).join("");
const eighth = (mode = "") => chord("eighth", 60, mode && `<BeamMode>${mode}</BeamMode>`);
const sixteenth = (mode = "") => chord("16th", 60, mode && `<BeamMode>${mode}</BeamMode>`);
const times = (count: number, element: string) => element.repeat(count);
const CLEF = (name: string) => `<Clef><concertClefType>${name}</concertClefType></Clef>`;

describe("the looks of a MuseScore score", () => {
    it("have its title, part names and their short names", () => {
        const title = "<VBox><Text><style>title</style><text><b>Evening</b> song</text></Text></VBox>";
        const workTitle = '<metaTag name="workTitle">Untitled score</metaTag>';
        const parts = [
            {
                name: "Soprano &amp; Alto",
                instrument: "<shortName>S. A.</shortName>",
                staves: [[bar(sung("la") + rest("half") + rest("quarter"))]],
            },
        ];
        const titled = new DOMParser().parseFromString(
            openMscx(mscx(parts, { score: workTitle, frame: title }), "a.mscx"),
            "application/xml"
        );
        expect(titled.querySelector("work-title")?.textContent).toBe("Evening song");
        expect(titled.querySelector("part-name")?.textContent).toBe("Soprano & Alto");
        expect(titled.querySelector("part-abbreviation")?.textContent).toBe("S. A.");
        expect(openMscx(mscx(parts, { score: workTitle }), "a.mscx")).toContain("<work-title>Untitled score<");
        expect(openMscx(mscx(parts), "a.mscx")).not.toContain("work-title");
    });

    it("have its clefs, from the staff and where they change", () => {
        const xml = openMscx(
            mscx([
                {
                    staff: "<defaultClef>G8vb</defaultClef>",
                    staves: [[bar(chord("half", 60) + CLEF("F") + chord("half", 48)), bar(barRest())]],
                },
            ]),
            "tenor.mscx"
        );
        const measure = measureOf(xml, 1);
        expect(textsOf(measure, "sign")).toEqual(["G", "F"]);
        expect(textsOf(measure, "clef-octave-change")).toEqual(["-1"]);
        const order = Array.from(measure.children, (element) => element.tagName);
        expect(order).toEqual(["attributes", "note", "attributes", "note"]);
    });

    it("take the reminder of an octave clef in brackets for a plain clef", () => {
        const parts = [{ staff: "<defaultClef>G8vbp</defaultClef>", staves: [[bar(chord("whole", 60))]] }];
        expect(textsOf(measureOf(openMscx(mscx(parts), "a.mscx"), 1), "clef-octave-change")).toEqual([]);
    });

    it("have its key signatures, by their sounding pitch in a transposing part", () => {
        const key = (concert: number, page?: number) =>
            `<KeySig><concertKey>${concert}</concertKey>${page ? `<actualKey>${page}</actualKey>` : ""}</KeySig>`;
        const old = "<KeySig><accidental>-3</accidental></KeySig>";
        const xml = oneVoice(bar(key(2, 4) + chord("whole", 62)), bar(old + chord("whole", 63)));
        expect(textsOf(measureOf(xml, 1), "fifths")).toEqual(["2"]);
        expect(textsOf(measureOf(xml, 2), "fifths")).toEqual(["-3"]);
        // A clarinet in B flat: the file has the sounding pitch and the spelling on the page beside it.
        const clarinet = oneVoice(bar(chord("whole", note(60, "<tpc>14</tpc><tpc2>16</tpc2>"))));
        expect(pitchesOf(partsOf(clarinet)[0])).toEqual([60]);
        expect(written(clarinet, 1)).toEqual(["C4 4"]);
    });

    it("have common and cut time as their signs", () => {
        const sign = (subtype: number) => `<subtype>${subtype}</subtype>`;
        const xml = oneVoice(
            bar(timeSignature(4, 4, sign(1)) + chord("whole", 60)),
            bar(timeSignature(2, 2, sign(2)) + chord("whole", 60)),
            bar(timeSignature(3, 4) + chord("half", 60, "<dots>1</dots>"))
        );
        const signs = [1, 2, 3].map((number) => measureOf(xml, number).querySelector("time")?.getAttribute("symbol"));
        expect(signs).toEqual(["common", "cut", null]);
    });

    it("have staccato dots", () => {
        const dotted = chord("whole", 60, "<Articulation><subtype>articStaccatoAbove</subtype></Articulation>");
        expect(measureOf(oneVoice(bar(dotted)), 1).querySelector("staccato")).not.toBeNull();
    });

    it("beam eighths by the half bar in 4/4, and shorter notes by the beat", () => {
        expect(beamsOf(oneVoice(bar(times(8, eighth()))))).toBe("bccebcce");
        expect(beamsOf(oneVoice(bar(times(8, sixteenth()) + rest("half"))))).toBe("bccebcce.");
        // A beat with shorter notes in it stands alone.
        expect(beamsOf(oneVoice(bar(eighth() + eighth() + times(4, sixteenth()) + rest("half"))))).toBe("bebcce.");
    });

    it.each([
        [3, 4, 6, "bebebe"],
        [6, 8, 6, "bcebce"],
        [5, 8, 5, "bcebe"],
        [7, 8, 7, "bcebebe"],
        [5, 4, 10, "bccccebcce"],
        [2, 2, 8, "bccebcce"],
    ])("beam eighths in %i/%i", (beats, beatType, count, expected) => {
        expect(beamsOf(oneVoice(bar(timeSignature(beats, beatType) + times(count, eighth()))))).toBe(expected);
    });

    it("break beams at rests, longer notes and tuplets", () => {
        const triplet =
            "<Tuplet><normalNotes>2</normalNotes><actualNotes>3</actualNotes></Tuplet>" +
            times(3, eighth()) +
            "<endTuplet/>";
        expect(beamsOf(oneVoice(bar(eighth() + rest("eighth") + eighth() + eighth() + chord("half", 60))))).toBe(
            "..be."
        );
        expect(beamsOf(oneVoice(bar(triplet + triplet + rest("half"))))).toBe("bcebce.");
    });

    it("beam a pickup as the end of a bar", () => {
        const xml = oneVoice(bar(timeSignature(3, 4) + times(3, eighth()), "", ' len="3/8"'));
        expect(beamsOf(xml)).toBe(".be");
    });

    it("beam as the score says where it does", () => {
        const syllabic = oneVoice(bar(times(8, eighth("no"))));
        expect(beamsOf(syllabic)).toBe("........");
        const own = [eighth(), eighth("mid"), eighth("begin"), eighth("mid"), eighth("mid"), eighth("mid")];
        expect(beamsOf(oneVoice(bar(own.join("") + rest("quarter"))))).toBe("bebcce.");
        const inner =
            [sixteenth(), sixteenth(), sixteenth("begin16"), sixteenth()].join("") + rest("half") + rest("quarter");
        const second = Array.from(measureOf(oneVoice(bar(inner)), 1).querySelectorAll('beam[number="2"]'));
        expect(second.map((beam) => beam.textContent)).toEqual(["begin", "end", "begin", "end"]);
    });

    it("give a short note beside a longer one its own hook", () => {
        const dotted = chord("eighth", 60, "<dots>1</dots>");
        const xml = oneVoice(bar(dotted + sixteenth() + sixteenth() + dotted + rest("half")));
        const second = Array.from(measureOf(xml, 1).querySelectorAll('beam[number="2"]'), (beam) => beam.textContent);
        expect(second).toEqual(["backward hook", "forward hook"]);
    });

    it("place percussion on its staff, with no pitch to sing", () => {
        const drums =
            '<useDrumset>1</useDrumset><Drum pitch="36"><line>7</line></Drum><Drum pitch="38"><line>3</line></Drum>';
        const drumBar = bar(chord("half", 36) + chord("half", note(36) + note(38)));
        const parts = [
            { name: "Drums", instrument: drums, staff: "<defaultClef>PERC</defaultClef>", staves: [[drumBar]] },
            { staves: [[bar(sung("la") + rest("quarter") + rest("half"))]] },
        ];
        const xml = openMscx(mscx(parts), "band.mscx");
        const measure = measureOf(xml, 1);
        expect(measure.querySelector("pitch")).toBeNull();
        expect(textsOf(measure, "display-step")).toEqual(["F", "F", "C"]);
        expect(textsOf(measure, "display-octave")).toEqual(["4", "4", "5"]);
        expect(textsOf(measure, "sign")).toEqual(["percussion"]);
    });

    it("mark small notes that MuseScore doesn't play as cues", () => {
        const cue = note(72, "<small>1</small><play>0</play>");
        const small = note(74, "<small>1</small>");
        const measure = measureOf(oneVoice(bar(chord("half", cue) + chord("half", small))), 1);
        expect(Array.from(measure.getElementsByTagName("note"), (at) => !!at.querySelector("cue"))).toEqual([
            true,
            false,
        ]);
    });
});
