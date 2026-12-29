// Evens out an oddvoices voice as it is loaded (openspec/changes/oddvoices-words-on-time, Decision 5). Some of a voice's
// recorded transitions are far louder than the vowels they join: air's "El", from "e" into "l", by 14 dB. Sung joined
// up, the first note of "celebration" was that much louder than the next. They are turned down to about their vowels.

/** "ODDVOICES", padded with zeros. */
const MAGIC = "ODDVOICES\0\0\0";
/** The most that a transition may be louder than the voice's held vowels: 3.5 dB. */
const LOUDEST_OVER_VOWELS = 1.5;

interface Segment {
    /** A sound that the engine holds, as against a transition from one to another. */
    isVowel: boolean;
    frames: number;
}

/** What a .voice file holds before its frames of 16-bit samples (Voice::initFromFile in liboddvoices.cpp). */
const readHeader = (view: DataView): { frameLength: number; segments: Segment[]; start: number } | undefined => {
    let at = 0;
    const int32 = () => {
        at += 4;
        return view.getInt32(at - 4, true);
    };
    const string = () => {
        let text = "";
        for (let code = view.getUint8(at++); code !== 0; code = view.getUint8(at++)) text += String.fromCharCode(code);
        return text;
    };
    for (; at < MAGIC.length; at++) if (view.getUint8(at) !== MAGIC.charCodeAt(at)) return undefined;
    int32(); // The sample rate.
    const frameLength = int32();
    while (string()); // The names of the phonemes, up to an empty one.
    const segments: Segment[] = [];
    while (string()) segments.push({ frames: int32(), isVowel: int32() !== 0 });
    return { frameLength, segments, start: at };
};

const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** Turns down, in place, the frames of a .voice file's transitions that are much louder than its vowels. */
export const evenLoudness = (voice: Uint8Array): void => {
    const view = new DataView(voice.buffer, voice.byteOffset, voice.byteLength);
    const header = voice.byteLength > MAGIC.length ? readHeader(view) : undefined;
    if (!header) return; // The engine says what is wrong with it.
    const { frameLength, segments, start } = header;

    const vowels: number[] = [];
    const transitions: Array<{ offset: number; loudness: number }> = [];
    let offset = start;
    for (const { isVowel, frames } of segments) {
        for (let i = 0; i < frames; i++, offset += frameLength * 2) {
            let sum = 0;
            for (let at = offset; at < offset + frameLength * 2; at += 2) sum += view.getInt16(at, true) ** 2;
            const loudness = Math.sqrt(sum / frameLength);
            if (isVowel) vowels.push(loudness);
            else transitions.push({ offset, loudness });
        }
    }
    const loudest = median(vowels) * LOUDEST_OVER_VOWELS;
    if (loudest === 0) return;
    for (const { offset, loudness } of transitions) {
        if (loudness <= loudest) continue;
        const gain = loudest / loudness;
        for (let at = offset; at < offset + frameLength * 2; at += 2) {
            view.setInt16(at, Math.round(view.getInt16(at, true) * gain), true);
        }
    }
};
