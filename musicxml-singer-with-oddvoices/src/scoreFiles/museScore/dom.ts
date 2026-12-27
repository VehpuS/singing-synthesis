import { DamagedScoreError } from "./problems";

/** Far deeper than any score: MuseScore's own go about fifteen elements deep. */
const MAX_DEPTH = 100;

/** Whether elements stand inside each other deeper than a score's do, which some parsers take minutes over. */
const isTooDeep = (text: string): boolean => {
    let depth = 0;
    for (const [tag, closes] of text.matchAll(/<(\/)?[^\s!?/>][^>]*>/g)) {
        if (closes) depth--;
        else if (!tag.endsWith("/>")) depth++;
        if (depth > MAX_DEPTH) return true;
    }
    return false;
};

/** The score file's XML. MuseScore writes no document type, and one can hide entities that expand without end. */
export const parseScoreXml = (text: string): Element => {
    if (/<!DOCTYPE/i.test(text)) throw new DamagedScoreError("It has a document type");
    if (isTooDeep(text)) throw new DamagedScoreError("It is nested without end");
    const document = new DOMParser().parseFromString(text, "application/xml");
    const root = document.documentElement;
    if (!root || document.getElementsByTagName("parsererror").length) throw new DamagedScoreError("It isn't XML");
    return root;
};

export const child = (element: Element | undefined, tag: string): Element | undefined => {
    for (let at = element?.firstElementChild; at; at = at.nextElementSibling) if (at.tagName === tag) return at;
    return undefined;
};

export const children = (element: Element | undefined, tag?: string): Element[] => {
    const found: Element[] = [];
    for (let at = element?.firstElementChild; at; at = at.nextElementSibling) {
        if (!tag || at.tagName === tag) found.push(at);
    }
    return found;
};

/** A child's text, trimmed. */
export const childText = (element: Element | undefined, tag: string): string | undefined =>
    child(element, tag)?.textContent?.trim();

export const childNumber = (element: Element | undefined, tag: string): number | undefined => {
    const text = childText(element, tag);
    return text ? Number(text) : undefined;
};

/** Whether a child says 1. */
export const isOn = (element: Element | undefined, tag: string) => childText(element, tag) === "1";
