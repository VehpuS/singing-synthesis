import { afterEach, describe, expect, it, vi } from "vitest";

import SATB_SHORT from "../../e2e/fixtures/satb-short.musicxml?raw";
import { MAX_INFLATED_SCORE_BYTES, SCORE_FILE_MESSAGES, ScoreFileError } from "./errors";
import { readMxl } from "./mxl";
import { containerXml, makeZip } from "./testZip";
import { isZip } from "./signature";
import { readZipEntries } from "./zip";

const MUSICXML = "application/vnd.recordare.musicxml+xml";
const NAME = "Ave.mxl";

const utf16 = (text: string, endian: "le" | "be") => {
    const bytes = new Uint8Array(2 + text.length * 2);
    bytes.set(endian === "le" ? [0xff, 0xfe] : [0xfe, 0xff]);
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        const [first, second] = endian === "le" ? [code & 0xff, code >> 8] : [code >> 8, code & 0xff];
        bytes[2 + i * 2] = first;
        bytes[3 + i * 2] = second;
    }
    return bytes;
};

const rejectsWith = (promise: Promise<unknown>, message: string) =>
    expect(promise).rejects.toEqual(expect.objectContaining({ name: "ScoreFileError", message }));

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("isZip", () => {
    it("looks at the first four bytes", async () => {
        expect(isZip(await makeZip([{ name: "a.xml", data: "<a/>" }]))).toBe(true);
        expect(isZip(new TextEncoder().encode(SATB_SHORT))).toBe(false);
        expect(isZip(new Uint8Array([0x50, 0x4b]))).toBe(false);
    });
});

describe("readMxl", () => {
    it("reads the score a container names, deflated", async () => {
        const zip = await makeZip([
            { name: "satb-short.musicxml", data: SATB_SHORT },
            {
                name: "META-INF/container.xml",
                data: containerXml({ path: "satb-short.musicxml", mediaType: MUSICXML }),
            },
        ]);
        expect(await readMxl(zip, NAME)).toBe(SATB_SHORT);
    });

    it("reads a container without media types", async () => {
        const zip = await makeZip([
            { name: "score.xml", data: SATB_SHORT },
            { name: "META-INF/container.xml", data: containerXml({ path: "score.xml" }) },
        ]);
        expect(await readMxl(zip, NAME)).toBe(SATB_SHORT);
    });

    it("reads a MusicXML 4.0 archive with a mimetype first and a PDF listed first", async () => {
        const zip = await makeZip([
            { name: "mimetype", data: "application/vnd.recordare.musicxml", method: 0 },
            {
                name: "META-INF/container.xml",
                data: containerXml(
                    { path: "score.pdf", mediaType: "application/pdf" },
                    { path: "score.musicxml", mediaType: MUSICXML }
                ),
            },
            { name: "score.pdf", data: "%PDF-1.4", method: 0 },
            { name: "score.musicxml", data: SATB_SHORT },
        ]);
        expect(await readMxl(zip, NAME)).toBe(SATB_SHORT);
    });

    it("reads a score in a folder, and a leading slash in the path", async () => {
        const zip = await makeZip([
            { name: "META-INF/container.xml", data: containerXml({ path: "/scores/ave.musicxml" }) },
            { name: "scores/ave.musicxml", data: SATB_SHORT },
        ]);
        expect(await readMxl(zip, NAME)).toBe(SATB_SHORT);
    });

    it("takes the only MusicXML file when there is no container", async () => {
        const zip = await makeZip([
            { name: "cover.png", data: new Uint8Array([1, 2, 3]), method: 0 },
            { name: "Ave.musicxml", data: SATB_SHORT },
        ]);
        expect(await readMxl(zip, NAME)).toBe(SATB_SHORT);
    });

    it("falls back to the only MusicXML file when the container names a missing one", async () => {
        const zip = await makeZip([
            { name: "META-INF/container.xml", data: containerXml({ path: "gone.musicxml" }) },
            { name: "Ave.xml", data: SATB_SHORT },
        ]);
        expect(await readMxl(zip, NAME)).toBe(SATB_SHORT);
    });

    it("refuses two MusicXML files and no container", async () => {
        const zip = await makeZip([
            { name: "a.musicxml", data: SATB_SHORT },
            { name: "b.musicxml", data: SATB_SHORT },
        ]);
        await rejectsWith(readMxl(zip, NAME), SCORE_FILE_MESSAGES.noScore(NAME));
    });

    it("says when there is no score inside", async () => {
        const zip = await makeZip([{ name: "score.pdf", data: "%PDF-1.4" }]);
        await rejectsWith(readMxl(zip, NAME), SCORE_FILE_MESSAGES.noScore(NAME));
    });

    it.each([
        ["UTF-16 LE", utf16(SATB_SHORT, "le")],
        ["UTF-16 BE", utf16(SATB_SHORT, "be")],
        ["UTF-8 with a byte order mark", new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(SATB_SHORT)])],
    ])("decodes %s", async (_, data) => {
        const zip = await makeZip([{ name: "score.musicxml", data }]);
        expect(await readMxl(zip, NAME)).toBe(SATB_SHORT);
    });

    it("reads entries whose sizes follow the data, and an archive comment", async () => {
        const zip = await makeZip(
            [
                { name: "score.musicxml", data: SATB_SHORT, dataDescriptor: true },
                {
                    name: "META-INF/container.xml",
                    data: containerXml({ path: "score.musicxml" }),
                    dataDescriptor: true,
                },
            ],
            { comment: "Exported by a notation program" }
        );
        expect(await readMxl(zip, NAME)).toBe(SATB_SHORT);
    });

    it("reads a stored score", async () => {
        const zip = await makeZip([{ name: "score.musicxml", data: SATB_SHORT, method: 0 }]);
        expect(await readMxl(zip, NAME)).toBe(SATB_SHORT);
    });

    describe("damaged archives", () => {
        it("an archive cut short", async () => {
            const zip = await makeZip([{ name: "score.musicxml", data: SATB_SHORT }]);
            await rejectsWith(readMxl(zip.subarray(0, zip.length / 2), NAME), SCORE_FILE_MESSAGES.damaged(NAME));
        });

        it("a bad local header offset", async () => {
            const zip = await makeZip([{ name: "score.musicxml", data: SATB_SHORT }]);
            const [entry] = readZipEntries(zip);
            const directory = zip.length - 22 - 46 - entry.name.length;
            new DataView(zip.buffer).setUint32(directory + 42, zip.length - 10, true);
            await rejectsWith(readMxl(zip, NAME), SCORE_FILE_MESSAGES.damaged(NAME));
        });

        it("corrupt deflate data", async () => {
            const zip = await makeZip([{ name: "score.musicxml", data: SATB_SHORT }]);
            const start = 30 + "score.musicxml".length;
            zip.fill(0xff, start, start + 40);
            await rejectsWith(readMxl(zip, NAME), SCORE_FILE_MESSAGES.damaged(NAME));
        });

        it("bytes that only start like a zip", async () => {
            const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode("not really a zip")]);
            await rejectsWith(readMxl(bytes, NAME), SCORE_FILE_MESSAGES.damaged(NAME));
        });
    });

    it.each([
        ["an encrypted entry", { encrypted: true }],
        ["an unknown compression method", { method: 12 }],
    ])("refuses %s", async (_, options) => {
        const zip = await makeZip([{ name: "score.musicxml", data: SATB_SHORT, ...options }]);
        await rejectsWith(readMxl(zip, NAME), SCORE_FILE_MESSAGES.unsupported(NAME));
    });

    it("stops inflating at the limit, whatever the archive says", async () => {
        const huge = new Uint8Array(MAX_INFLATED_SCORE_BYTES + 1024 * 1024).fill(0x20);
        const zip = await makeZip([{ name: "score.musicxml", data: huge }]);
        expect(zip.length).toBeLessThan(200 * 1024);
        // Claim a small size in the central directory: the limit must hold while inflating.
        const directory = zip.length - 22 - 46 - "score.musicxml".length;
        new DataView(zip.buffer).setUint32(directory + 24, 1000, true);
        await rejectsWith(readMxl(zip, NAME), SCORE_FILE_MESSAGES.tooLarge(NAME));
    });

    it("says when the browser can't inflate", async () => {
        const zip = await makeZip([{ name: "score.musicxml", data: SATB_SHORT }]);
        vi.stubGlobal("DecompressionStream", undefined);
        await rejectsWith(readMxl(zip, NAME), SCORE_FILE_MESSAGES.noInflater());
    });

    it("says when the browser has inflaters but not raw deflate", async () => {
        const zip = await makeZip([{ name: "score.musicxml", data: SATB_SHORT }]);
        vi.stubGlobal(
            "DecompressionStream",
            class {
                constructor(format: string) {
                    if (format === "deflate-raw") throw new TypeError("Unsupported format");
                }
            }
        );
        await rejectsWith(readMxl(zip, NAME), SCORE_FILE_MESSAGES.noInflater());
    });

    it("throws ScoreFileError instances", async () => {
        await expect(readMxl(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), NAME)).rejects.toBeInstanceOf(ScoreFileError);
    });
});
