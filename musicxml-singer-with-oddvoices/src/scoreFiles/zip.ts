/**
 * Just enough of the zip format to open an .mxl file (openspec/changes/open-compressed-mxl, Decisions 2 and 3): the
 * entries come from the central directory at the end of the archive, which has the sizes even when an exporter
 * writes them after the data, and a deflated entry is inflated with the browser's `DecompressionStream`.
 */

/** One file in the archive, as its central directory lists it. */
export interface ZipEntry {
    name: string;
    /** 0 stored, 8 deflated; anything else isn't read. */
    method: number;
    flags: number;
    compressedSize: number;
    size: number;
    localHeaderOffset: number;
}

/** The archive is damaged or isn't a zip. */
export class ZipFormatError extends Error {}
/** The entry is encrypted, or compressed with a method other than stored or deflate, or the archive is ZIP64. */
export class ZipUnsupportedError extends Error {}
/** The entry inflates past the limit it was read with. */
export class ZipTooLargeError extends Error {}
/** The browser can't inflate raw deflate data (`DecompressionStream("deflate-raw")`). */
export class NoInflaterError extends Error {}

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const END_RECORD_SIZE = 22;
const MAX_COMMENT = 0xffff;
const ENCRYPTED = 0x1;

/** Whether the bytes start with a zip's local file header signature ("PK\x03\x04"). */
export const isZip = (bytes: Uint8Array): boolean =>
    bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const findEndRecord = (bytes: Uint8Array, data: DataView): number => {
    const last = bytes.length - END_RECORD_SIZE;
    for (let at = last; at >= 0 && at >= last - MAX_COMMENT; at--) {
        if (data.getUint32(at, true) === END_OF_CENTRAL_DIRECTORY) return at;
    }
    throw new ZipFormatError("No end of central directory record");
};

/** The archive's entries, in central directory order. Throws `ZipFormatError` for anything that doesn't add up. */
export const readZipEntries = (bytes: Uint8Array): ZipEntry[] => {
    const data = view(bytes);
    if (bytes.length < END_RECORD_SIZE) throw new ZipFormatError("Too short for a zip");
    const end = findEndRecord(bytes, data);
    const count = data.getUint16(end + 10, true);
    const directorySize = data.getUint32(end + 12, true);
    const directoryOffset = data.getUint32(end + 16, true);
    if (count === 0xffff || directoryOffset === 0xffffffff || directorySize === 0xffffffff) {
        throw new ZipUnsupportedError("ZIP64 archive");
    }
    if (directoryOffset + directorySize > end) throw new ZipFormatError("Central directory past its end record");

    const decoder = new TextDecoder();
    const entries: ZipEntry[] = [];
    let at = directoryOffset;
    for (let i = 0; i < count; i++) {
        if (at + 46 > end || data.getUint32(at, true) !== CENTRAL_HEADER) {
            throw new ZipFormatError(`Bad central directory entry ${i}`);
        }
        const nameLength = data.getUint16(at + 28, true);
        const extraLength = data.getUint16(at + 30, true);
        const commentLength = data.getUint16(at + 32, true);
        if (at + 46 + nameLength > end) throw new ZipFormatError(`Entry ${i}'s name runs past the directory`);
        entries.push({
            name: decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength)),
            flags: data.getUint16(at + 8, true),
            method: data.getUint16(at + 10, true),
            compressedSize: data.getUint32(at + 20, true),
            size: data.getUint32(at + 24, true),
            localHeaderOffset: data.getUint32(at + 42, true),
        });
        at += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
};

const entryData = (bytes: Uint8Array, entry: ZipEntry): Uint8Array => {
    const data = view(bytes);
    const at = entry.localHeaderOffset;
    if (at + 30 > bytes.length || data.getUint32(at, true) !== LOCAL_HEADER) {
        throw new ZipFormatError(`No local header for ${entry.name}`);
    }
    const start = at + 30 + data.getUint16(at + 26, true) + data.getUint16(at + 28, true);
    const stop = start + entry.compressedSize;
    if (stop > bytes.length) throw new ZipFormatError(`${entry.name}'s data runs past the archive`);
    return bytes.subarray(start, stop);
};

/** A stream of `bytes` (built directly, since not every environment has `Blob.prototype.stream`). */
export const streamOf = (bytes: Uint8Array): ReadableStream<Uint8Array> =>
    new ReadableStream({
        start(controller) {
            controller.enqueue(bytes);
            controller.close();
        },
    });

const inflater = (): DecompressionStream => {
    if (typeof DecompressionStream === "undefined") throw new NoInflaterError("No DecompressionStream");
    try {
        return new DecompressionStream("deflate-raw");
    } catch {
        // Browsers that had gzip and deflate before deflate-raw (Chrome 80-102, Safari 16.0-16.3) throw here.
        throw new NoInflaterError("No deflate-raw");
    }
};

const inflate = async (compressed: Uint8Array, maxBytes: number): Promise<Uint8Array> => {
    const stream = streamOf(compressed).pipeThrough(inflater());
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            total += value.byteLength;
            if (total > maxBytes) {
                void reader.cancel().catch(() => undefined);
                throw new ZipTooLargeError(`Inflates past ${maxBytes} bytes`);
            }
            chunks.push(value);
        }
    } catch (error) {
        if (error instanceof ZipTooLargeError) throw error;
        throw new ZipFormatError(`Corrupt deflate data: ${error}`);
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return out;
};

/**
 * One entry's contents, at most `maxBytes` of them whatever sizes the archive states. Throws `ZipFormatError`,
 * `ZipUnsupportedError`, `ZipTooLargeError` or `NoInflaterError`.
 */
export const readZipEntry = async (bytes: Uint8Array, entry: ZipEntry, maxBytes: number): Promise<Uint8Array> => {
    if (entry.flags & ENCRYPTED) throw new ZipUnsupportedError(`${entry.name} is encrypted`);
    if (entry.method !== 0 && entry.method !== 8) {
        throw new ZipUnsupportedError(`${entry.name} uses compression method ${entry.method}`);
    }
    const compressed = entryData(bytes, entry);
    if (entry.method === 0) {
        if (entry.compressedSize !== entry.size) throw new ZipFormatError(`${entry.name}'s stored sizes differ`);
        if (entry.size > maxBytes) throw new ZipTooLargeError(`${entry.name} is over ${maxBytes} bytes`);
        return compressed;
    }
    return inflate(compressed, maxBytes);
};
