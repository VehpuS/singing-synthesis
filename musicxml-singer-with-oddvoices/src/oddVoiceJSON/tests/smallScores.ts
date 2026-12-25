import { createSplitOddVoiceJsonInputsFromMusicXml } from "..";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";
import { generateUscoreForSplit } from "../../sinsyInput";
import { EventType } from "../oddVoiceHelpers";

// Small scores written in a test, and what both engines are given for them.

export const C4 = 262;
export const E4 = 330;
export const G4 = 392;
export const A4 = 440;

/** A one-beat note; `lyrics` are its verses, in order. With no lyrics it has no lyric element at all. */
export const note = (step: string, ...lyrics: string[]) =>
    `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice>${lyrics
        .map((text, i) => `<lyric number="${i + 1}"><syllabic>single</syllabic><text>${text}</text></lyric>`)
        .join("")}</note>`;
export const chordNote = (step: string) => note(step).replace("<note>", "<note><chord/>");
export const REST = "<note><rest/><duration>1</duration><voice>1</voice></note>";

/** The MusicXML text of a one-part score with these measures, at the default 120 bpm: half a second a beat. */
export const scoreText = (...measures: string[][]) =>
    `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
<part-list><score-part id="P1"><part-name>Soprano</part-name></score-part></part-list>
<part id="P1">
${measures
    .map(
        (notes, i) => `<measure number="${i + 1}">
${i ? "" : "<attributes><divisions>1</divisions><clef><sign>G</sign><line>2</line></clef></attributes>"}
${notes.join("\n")}
</measure>`
    )
    .join("\n")}
</part>
</score-partwise>`;

/** What both engines are given for each part of such a score. */
export const readMeasures = (...measures: string[][]) => {
    const parts = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(scoreText(...measures)));
    return parts.map(({ output, splitParams, unparsedPartEvents }) => ({
        lyrics: output.lyrics,
        events: output.events,
        /** [seconds, Hz] of each pitch the voice moves to. */
        pitches: output.events
            .filter((e) => e.type === EventType.SetTargetFrequency)
            .map((e) => [e.time, Math.round(e.frequency)]),
        /** When a new syllable starts. */
        starts: output.events.filter((e) => e.type === EventType.NoteOn).map((e) => e.time),
        uscore: generateUscoreForSplit({ splitParams, noteEvents: unparsedPartEvents.noteEvents }).split("\n").slice(1),
    }));
};

/** The parts of a one-measure score. */
export const read = (...notes: string[]) => readMeasures(notes);
