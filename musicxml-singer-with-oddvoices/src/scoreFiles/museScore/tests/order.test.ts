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
    oneVoice,
    rest,
    sung,
    timeSignature,
    voice,
    written,
} from "./smallScores";

const whole = (pitch: number, inside = "") => chord("whole", pitch, inside);
const tempo = (bpm: number, inside = "") => `<Tempo><tempo>${bpm / 60}</tempo>${inside}</Tempo>`;
const attributesOf = (element: Element, name: string, attribute: string) =>
    Array.from(element.getElementsByTagName(name), (found) => found.getAttribute(attribute));
const tempos = (musicXml: string, number: number) =>
    attributesOf(measureOf(musicXml, number), "sound", "tempo").map(Number);

describe("the order a MuseScore score is sung in", () => {
    it("takes repeats as often as they say", () => {
        const xml = oneVoice(
            bar(whole(60), "<startRepeat/>"),
            bar(whole(62), "<endRepeat>3</endRepeat>"),
            bar(whole(64))
        );
        expect(pitchesOf(partsOf(xml)[0])).toEqual([60, 62, 60, 62, 60, 62, 64]);
    });

    it("takes each ending, each time with its own verse", () => {
        const ending = (numbers: string, bars: string) =>
            `<Spanner type="Volta"><Volta><endHookType>1</endHookType><endings>${numbers}</endings></Volta>` +
            `<next><location>${bars}</location></next></Spanner>`;
        const verses = lyrics("first") + lyrics("second", "<no>1</no>");
        const xml = oneVoice(
            bar(whole(60, verses), "<startRepeat/>"),
            bar(ending("1", "<measures>1</measures>") + whole(62, lyrics("again")), "<endRepeat>2</endRepeat>"),
            bar(ending("2", "<fractions>4/4</fractions>") + whole(64, lyrics("end", "<no>1</no>")))
        );
        const [part] = partsOf(xml);
        expect(pitchesOf(part)).toEqual([60, 62, 60, 64]);
        expect(part.generatedLyrics).toBe("first again second end");
    });

    it("goes back to the sign and on at the coda", () => {
        const marker = (label: string) => `<Marker><label>${label}</label></Marker>`;
        const jump = "<Jump><text>D.S. al Coda</text><jumpTo>segno</jumpTo><playUntil>coda</playUntil></Jump>";
        const xml = oneVoice(
            bar(whole(60)),
            bar(whole(62), marker("segno")),
            bar(whole(64), marker("coda")),
            bar(whole(65), jump),
            bar(whole(67), marker("codab"))
        );
        expect(pitchesOf(partsOf(xml)[0])).toEqual([60, 62, 64, 65, 62, 64, 67]);
    });

    it("goes back to the start and ends at the fine", () => {
        const xml = oneVoice(
            bar(whole(60)),
            bar(whole(62), "<Marker><label>fine</label></Marker>"),
            bar(whole(64), "<Jump><text>D.C. al Fine</text><jumpTo>start</jumpTo><playUntil>fine</playUntil></Jump>")
        );
        expect(pitchesOf(partsOf(xml)[0])).toEqual([60, 62, 64, 60, 62]);
    });

    it("writes out bars under a repeat sign, with the words above them", () => {
        const sign = (count: number, numeral = 1) =>
            bar(
                `<MeasureRepeat><subtype>${numeral}</subtype></MeasureRepeat>`,
                `<measureRepeatCount>${count}</measureRepeatCount>`
            );
        const xml = oneVoice(
            bar(whole(60, lyrics("one"))),
            sign(1),
            bar(whole(62, lyrics("two"))),
            bar(barRest(), "<measureRepeatCount>1</measureRepeatCount>"),
            sign(2, 2)
        );
        const [part] = partsOf(xml);
        expect(part.generatedLyrics).toBe("one one two one two");
        // The last two bars repeat the two before them: the second and third of the score's.
        expect(written(xml, 4)).toEqual(["C4 4"]);
        expect(written(xml, 5)).toEqual(["D4 4"]);
    });

    it("counts a bar drawn for several bars of rest only once", () => {
        const xml = oneVoice(
            bar(barRest("8/4"), "<multiMeasureRest>2</multiMeasureRest>", ' len="8/4"'),
            bar(barRest()),
            bar(barRest()),
            bar(whole(60))
        );
        expect(startsOf(partsOf(xml)[0])).toEqual([4]);
    });

    it("lets a pickup and a long bar last as long as they are, and doesn't count the pickup", () => {
        const xml = oneVoice(
            bar(timeSignature(4, 4) + sung("a"), "<irregular>1</irregular>", ' len="1/4"'),
            bar(whole(62, lyrics("long"))),
            bar(whole(64, lyrics("and")) + sung("longer", 65), "", ' len="5/4"'),
            bar(whole(67, lyrics("still")))
        );
        expect(startsOf(partsOf(xml)[0])).toEqual([0, 0.5, 2.5, 4.5, 5]);
        const measures = [1, 2, 3].map((number) => measureOf(xml, number));
        expect(measures.map((measure) => measure.getAttribute("number"))).toEqual(["0", "1", "2"]);
        expect(measures.map((measure) => measure.getAttribute("implicit"))).toEqual(["yes", null, null]);
    });

    it("starts a new time signature at the next bar when it stands after this one's notes", () => {
        const xml = oneVoice(
            bar(whole(60) + timeSignature(3, 4) + timeSignature(3, 4, "<isCourtesy>1</isCourtesy>")),
            bar(chord("half", 62, "<dots>1</dots>"))
        );
        expect(measureOf(xml, 1).querySelector("time")).toBeNull();
        expect(measureOf(xml, 2).querySelector("beats")?.textContent).toBe("3");
    });
});

describe("the tempo of a MuseScore score", () => {
    it("follows marks inside a bar and on a held note", () => {
        const halfway = "<location><fractions>-1/2</fractions></location>" + tempo(60);
        const xml = oneVoice(bar(tempo(120) + whole(60) + halfway), bar(whole(62)));
        // Two quarters at 120 and two at 60.
        expect(startsOf(partsOf(xml)[0])).toEqual([0, 3]);
    });

    it("follows marks that the score hides, without showing them", () => {
        const hidden = tempo(60, "<visible>0</visible><text>slower</text>");
        const xml = oneVoice(bar(tempo(120) + whole(60)), bar(hidden + whole(62)), bar(whole(64)));
        expect(startsOf(partsOf(xml)[0])).toEqual([0, 2, 6]);
        expect(xml).not.toContain("slower");
        // The score view can't draw a direction with empty words.
        expect(measureOf(xml, 2).querySelector("words")).toBeNull();
    });

    it("leaves out marks that aren't played", () => {
        const xml = oneVoice(bar(tempo(120) + whole(60)), bar(tempo(60, "<play>0</play>") + whole(62)));
        expect(tempos(xml, 2)).toEqual([]);
    });

    it('goes back at "a tempo" and "Tempo I", whatever is stored with them', () => {
        const follows = (type: string) => tempo(120, `<followText>1</followText><type>${type}</type>`);
        const xml = oneVoice(
            bar(tempo(76) + whole(60)),
            bar(tempo(92) + whole(60)),
            bar(follows("aTempo") + whole(60)),
            bar(follows("tempoPrimo") + whole(60)),
            bar(tempo(100, "<type>tempoPrimo</type>") + whole(60))
        );
        expect([1, 2, 3, 4, 5].map((number) => tempos(xml, number))).toEqual([[76], [92], [92], [76], [100]]);
    });

    it("takes a mark repeated on another staff once, and shows it when any staff does", () => {
        const staves = [
            [bar(tempo(80, "<visible>0</visible><text>Andante</text>") + whole(60))],
            [bar(tempo(80, "<text>Andante</text>") + whole(48))],
        ];
        const xml = openMscx(mscx([{ staves }]), "piano.mscx");
        expect(tempos(xml, 1)).toEqual([80]);
        expect(measureOf(xml, 1).querySelector("words")?.textContent).toBe("Andante");
    });

    it("shows a metronome mark in its beats", () => {
        const text =
            '<text>Vivace (<sym>metNoteQuarterUp</sym><sym>metAugmentationDot</sym><font size="10"/> = 104)</text>';
        const measure = measureOf(
            oneVoice(bar(timeSignature(6, 8) + tempo(156, text) + chord("half", 60, "<dots>1</dots>"))),
            1
        );
        expect(measure.querySelector("words")?.textContent).toBe("Vivace");
        const metronome = measure.querySelector("metronome")!;
        expect(metronome.getAttribute("parentheses")).toBe("yes");
        expect(Array.from(metronome.children, (at) => at.tagName)).toEqual([
            "beat-unit",
            "beat-unit-dot",
            "per-minute",
        ]);
        expect(metronome.querySelector("per-minute")?.textContent).toBe("104");
        expect(attributesOf(measure, "sound", "tempo")).toEqual(["156"]);
    });

    it("keeps the words of a mark that isn't a plain metronome mark", () => {
        const swing = "<text>Swing <sym>metNote8thUp</sym><sym>metNote8thUp</sym> = <sym>metNoteQuarterUp</sym></text>";
        const measure = measureOf(oneVoice(bar(tempo(100, swing) + whole(60))), 1);
        expect(measure.querySelector("metronome")).toBeNull();
        expect(measure.querySelector("words")?.textContent).toMatch(/^Swing/);
    });

    it("applies to parts whose first voice rests", () => {
        const parts = [
            { name: "Alto", staves: [[bar(voice(tempo(60) + barRest()))]] },
            { staves: [[bar(chord("half", 60) + rest("quarter") + sung("late"))]] },
        ];
        const read = partsOf(openMscx(mscx(parts), "two.mscx"));
        expect(startsOf(read[read.length - 1])).toEqual([3]);
    });
});
