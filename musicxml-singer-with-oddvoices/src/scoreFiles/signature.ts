/** Whether the bytes start with a zip's local file header signature ("PK\x03\x04"), as an .mxl file does. */
export const isZip = (bytes: Uint8Array): boolean =>
    bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;

/** Whether the bytes start like a UTAU song (.ust), after blank lines. Its encoding varies, but not for these letters. */
export const isUst = (bytes: Uint8Array): boolean =>
    /^(ï»¿)?\s*\[#(VERSION|SETTING)\]/i.test(new TextDecoder("latin1").decode(bytes.subarray(0, 1024)));

/** Whether the text is an OpenUtau project (.ustx): YAML that says which version of the format it is. */
export const isUstx = (text: string): boolean => !text.trimStart().startsWith("<") && /^ustx_version:/m.test(text);

/** Whether the text is an unpacked MuseScore score (.mscx): XML that starts with MuseScore's own element. */
export const isMscx = (text: string): boolean => {
    const first = /<(?![?!])[^\s/>]*/.exec(text.slice(0, 4096));
    return first?.[0] === "<museScore" || /^\s*(<\?[^>]*>\s*)?<!DOCTYPE museScore\b/.test(text.slice(0, 4096));
};
