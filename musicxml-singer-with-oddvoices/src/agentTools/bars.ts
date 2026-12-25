// Bar numbers for `control_playback` (openspec/changes/agent-access, follow-up A.10): singers name places in a score by
// the bar (measure) number printed on it, so a seek can take one and move to the time that bar starts.

import type { ScorePart } from "../components/App/readScore";
import { findAllChildrenByTagName, getAttributeValue, parseXmlText } from "../musicXmlParsing/xmlHelpers";

/** The printed number of each bar, in order, from the score's first part (every part has the same bars). */
const barNumbers = (musicXml: string): string[] => {
    const scorePartwise = parseXmlText(musicXml)[1];
    const [firstPart] = findAllChildrenByTagName(scorePartwise, "part");
    if (!firstPart) return [];
    return findAllChildrenByTagName(firstPart, "measure").map(
        (measure, index) => getAttributeValue(measure, "number")?.trim() || String(index + 1)
    );
};

/**
 * The time, in seconds from the start of the score, at which the bar printed as `bar` starts: the earliest note or
 * rest any part has in it, the first time it is sung. Throws an error that names the score's bars when it has no such bar.
 */
export const barStartSeconds = (
    musicXml: string,
    parts: ReadonlyArray<Pick<ScorePart, "unparsedPartEvents">>,
    bar: number | string
): number => {
    const numbers = barNumbers(musicXml);
    const index = numbers.indexOf(String(bar).trim());
    const starts = parts
        .flatMap((part) => part.unparsedPartEvents.noteEvents)
        .filter((event) => (event.writtenMeasureIdx ?? event.measureIdx) === index && Number.isFinite(Number(event.time)))
        .map((event) => Number(event.time));
    if (index < 0 || starts.length === 0) {
        const range = numbers.length ? ` Its bars are numbered ${numbers[0]} to ${numbers[numbers.length - 1]}.` : "";
        throw new Error(`The score has no bar ${bar}.${range}`);
    }
    return Math.min(...starts);
};
