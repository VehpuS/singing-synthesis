/** Why a MuseScore score isn't opened (openspec/changes/open-musescore-files, Decision 6); `index.ts` words them. */

/** The file isn't the XML that MuseScore writes. */
export class DamagedScoreError extends Error {}
/** It was saved by MuseScore 1 or 2, or by an early test of 3. */
export class OldScoreError extends Error {}
/** It holds something that this reader doesn't know, or that doesn't add up. */
export class UnreadableScoreError extends Error {}

export const unreadable = (what: string): never => {
    throw new UnreadableScoreError(what);
};
