const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** Text without the control characters XML can't hold. */
export const printable = (text: string): string =>
    // eslint-disable-next-line no-control-regex
    text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|\p{Surrogate}/gu, "");

/** Text as XML content, or between an attribute's double quotes. */
export const escapeXml = (text: string): string => printable(text).replace(/[&<>"]/g, (char) => ESCAPES[char]);
