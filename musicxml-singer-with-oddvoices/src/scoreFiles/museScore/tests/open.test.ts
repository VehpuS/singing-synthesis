import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { openMscx, openMscz } from "..";
import { MAX_INFLATED_SCORE_BYTES } from "../../errors";
import { makeZip } from "../../testZip";
import { partsOf } from "../../utau/tests/smallSongs";
import { bar, barRest, chord, mscx, note, rest, sung, voice } from "./smallScores";

const DAMAGED = "“a.mscz” looks like a MuseScore score, but it's damaged. Save it again in MuseScore.";
const OLD =
    "“a.mscz” was saved by an old version of MuseScore. Open it in MuseScore 3 or 4, save it again, and upload that file.";
const UNREADABLE =
    "“a.mscz” has something this app can't read yet. In MuseScore, export it as MusicXML (File → Export) and upload that file.";
const NO_NOTES = "“a.mscz” has no notes to sing.";
const TOO_LARGE = "“a.mscz” holds a score over 25 MB, too large to open here.";

const SCORE = mscx([{ staves: [[bar(sung("la") + rest("quarter") + rest("half"))]] }]);
const open = (text: string) => () => openMscx(text, "a.mscz");
const oneBar = (content: string) => open(mscx([{ staves: [[bar(content)]] }]));

describe("a MuseScore score that can't be opened", () => {
    it.each([
        ["text that isn't XML", "not a score"],
        ["XML that is cut off", SCORE.slice(0, SCORE.length / 2)],
        ["a document type", SCORE.replace("<museScore", '<!DOCTYPE museScore [<!ENTITY a "&#97;">]><museScore')],
        ["elements nested without end", SCORE.replace("<Part>", `${"<a>".repeat(1e5)}${"</a>".repeat(1e5)}<Part>`)],
    ])("says that it's damaged: %s", (_, text) => expect(open(text)).toThrow(DAMAGED));

    it.each(["1.14", "2.06", "3.00"])("says that it's old: format %s", (version) =>
        expect(open(SCORE.replace("4.60", version))).toThrow(OLD)
    );

    it.each([
        ["a bar with too little in it", chord("half", 60)],
        ["a bar with too much in it", chord("whole", 60) + chord("quarter", 60)],
        ["a second voice with too much in it", voice(chord("whole", 60)) + voice(chord("breve", 60))],
        ["a note value it doesn't know", chord("2048th", 60) + chord("whole", 60)],
        ["a chord without notes", chord("whole", "")],
        ["a note without a pitch", chord("whole", "<Note><tpc>14</tpc></Note>")],
        ["a note where none is known to be", chord("whole", 60) + `<Cluster>${note(62)}</Cluster>`],
        ["something new that takes time", chord("whole", 60) + "<Slashes><durationType>half</durationType></Slashes>"],
        ["a time signature of nothing", "<TimeSig><sigN>0</sigN><sigD>4</sigD></TimeSig>" + chord("whole", 60)],
        ["a tuplet of nothing", "<Tuplet><normalNotes>2</normalNotes></Tuplet>" + chord("whole", 60)],
        [
            "times too fine to write",
            "<Tuplet><normalNotes>1</normalNotes><actualNotes>1000003</actualNotes></Tuplet>" +
                chord("16th", 60) +
                "<endTuplet/><location><fractions>16000047/16000048</fractions></location>",
        ],
    ])("says that it can't be read: %s", (_, content) => expect(oneBar(content)).toThrow(UNREADABLE));

    it("says that it can't be read when its staves don't have the same bars", () => {
        const whole = bar(chord("whole", 60));
        const long = bar(chord("breve", 60), "", ' len="2/1"');
        expect(open(mscx([{ staves: [[whole, whole], [whole]] }]))).toThrow(UNREADABLE);
        expect(open(mscx([{ staves: [[whole], [long]] }]))).toThrow(UNREADABLE);
        expect(open(SCORE.replace("<Part>", "<Part/><Part><Staff/>"))).toThrow(UNREADABLE);
        expect(open('<museScore version="4.60"/>')).toThrow(UNREADABLE);
    });

    it("says that it has no notes", () => expect(oneBar(barRest())).toThrow(NO_NOTES));

    it("says that it's too large, before it is read", () =>
        expect(open(" ".repeat(MAX_INFLATED_SCORE_BYTES + 1))).toThrow(TOO_LARGE));
});

describe("a .mscz", () => {
    const container = {
        name: "META-INF/container.xml",
        data: '<container><rootfiles><rootfile full-path="a.mscx"/></rootfiles></container>',
    };
    const part = { name: "Excerpts/0_Alto/0_Alto.mscx", data: SCORE.replace(">la<", ">wrong<") };

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("gives its score, and not one of its parts", async () => {
        const bytes = await makeZip([
            container,
            part,
            { name: "score_style.mss", data: "<museScore/>" },
            { name: "a.mscx", data: SCORE },
        ]);
        expect(partsOf(await openMscz(bytes, "a.mscz"))[0].generatedLyrics).toBe("la");
    });

    it("says that it's damaged when it is cut off or has no score", async () => {
        const bytes = await makeZip([{ name: "a.mscx", data: SCORE }]);
        await expect(openMscz(bytes.slice(0, bytes.length / 2), "a.mscz")).rejects.toThrow(DAMAGED);
        await expect(openMscz(await makeZip([container, part]), "a.mscz")).rejects.toThrow(DAMAGED);
    });

    it("says that it's too large when it unpacks to more than it may", async () => {
        const bytes = await makeZip([{ name: "a.mscx", data: new Uint8Array(MAX_INFLATED_SCORE_BYTES + 1) }]);
        await expect(openMscz(bytes, "a.mscz")).rejects.toThrow(TOO_LARGE);
    });

    it("says what to do in a browser that can't unpack it", async () => {
        const bytes = await makeZip([{ name: "a.mscx", data: SCORE }]);
        vi.stubGlobal("DecompressionStream", undefined);
        await expect(openMscz(bytes, "a.mscz")).rejects.toThrow(
            "This browser can't open “a.mscz”. Update it, or export the score from MuseScore as uncompressed MusicXML (.musicxml)."
        );
    });
});

describe("scores saved by MuseScore, beside its own exports of them", () => {
    const file = (name: string) => readFileSync(resolve(__dirname, "../../../oddVoiceJSON/tests", name));

    it.each([
        "aaToAhTest",
        "believe",
        "decide",
        "graceNote",
        "highAhhh",
        "listen",
        "lyricsSpanningMultipleNotesAndOoos",
        "restsAndChords",
        "singleNoteFullMeasure",
        "toAllTheStrangestPlaces",
    ])("%s has the same parts, notes, times and words", async (name) => {
        const opened = partsOf(await openMscz(new Uint8Array(file(`${name}.mscz`)), `${name}.mscz`));
        const exported = partsOf(file(`${name}.musicxml`).toString("utf8"));
        const heard = (parts: typeof opened) =>
            parts.map(({ splitParams, output, unparsedPartEvents, generatedLyrics }) => ({
                splitParams,
                output,
                unparsedPartEvents,
                generatedLyrics,
            }));
        expect(heard(opened)).toEqual(heard(exported));
    });
});
