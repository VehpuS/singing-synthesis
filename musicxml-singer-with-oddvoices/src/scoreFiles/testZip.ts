import { streamOf } from "./zip";

/**
 * Builds zip archives in tests (openspec/changes/open-compressed-mxl, task 1.1), so the readers are tested against
 * the packing details real exporters use without checking in binary fixtures.
 */

export interface TestZipEntry {
    name: string;
    data: string | Uint8Array;
    /** 0 stored, 8 deflated (default 8). Another number is written as is, with the data stored. */
    method?: number;
    /** Write the sizes after the data (flag bit 3) and zeros in the local header, as streaming exporters do. */
    dataDescriptor?: boolean;
    /** Set the encrypted flag (the data isn't really encrypted). */
    encrypted?: boolean;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});

const crc32 = (bytes: Uint8Array) => {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
};

export const deflateRaw = async (bytes: Uint8Array): Promise<Uint8Array> =>
    new Uint8Array(await new Response(streamOf(bytes).pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());

const concat = (parts: Uint8Array[]) => {
    const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0));
    let offset = 0;
    for (const part of parts) {
        out.set(part, offset);
        offset += part.byteLength;
    }
    return out;
};

const record = (size: number, fill: (data: DataView) => void) => {
    const bytes = new Uint8Array(size);
    fill(new DataView(bytes.buffer));
    return bytes;
};

/** A zip archive holding `entries` in order, with an optional comment after the end record. */
export const makeZip = async (entries: TestZipEntry[], { comment = "" }: { comment?: string } = {}) => {
    const encoder = new TextEncoder();
    const locals: Uint8Array[] = [];
    const centrals: Uint8Array[] = [];
    let offset = 0;
    for (const entry of entries) {
        const name = encoder.encode(entry.name);
        const raw = typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
        const method = entry.method ?? 8;
        const body = method === 8 ? await deflateRaw(raw) : raw;
        const crc = crc32(raw);
        const flags = (entry.dataDescriptor ? 0x8 : 0) | (entry.encrypted ? 0x1 : 0) | 0x800;
        const inLocal = entry.dataDescriptor
            ? { crc: 0, compressed: 0, size: 0 }
            : { crc, compressed: body.length, size: raw.length };
        const local = record(30, (d) => {
            d.setUint32(0, 0x04034b50, true);
            d.setUint16(4, 20, true);
            d.setUint16(6, flags, true);
            d.setUint16(8, method, true);
            d.setUint32(14, inLocal.crc, true);
            d.setUint32(18, inLocal.compressed, true);
            d.setUint32(22, inLocal.size, true);
            d.setUint16(26, name.length, true);
        });
        const descriptor = entry.dataDescriptor
            ? record(16, (d) => {
                  d.setUint32(0, 0x08074b50, true);
                  d.setUint32(4, crc, true);
                  d.setUint32(8, body.length, true);
                  d.setUint32(12, raw.length, true);
              })
            : new Uint8Array();
        centrals.push(
            record(46, (d) => {
                d.setUint32(0, 0x02014b50, true);
                d.setUint16(4, 20, true);
                d.setUint16(6, 20, true);
                d.setUint16(8, flags, true);
                d.setUint16(10, method, true);
                d.setUint32(16, crc, true);
                d.setUint32(20, body.length, true);
                d.setUint32(24, raw.length, true);
                d.setUint16(28, name.length, true);
                d.setUint32(42, offset, true);
            }),
            name
        );
        const parts = [local, name, body, descriptor];
        locals.push(...parts);
        offset += parts.reduce((sum, part) => sum + part.byteLength, 0);
    }
    const central = concat(centrals);
    const commentBytes = encoder.encode(comment);
    const end = record(22, (d) => {
        d.setUint32(0, 0x06054b50, true);
        d.setUint16(8, entries.length, true);
        d.setUint16(10, entries.length, true);
        d.setUint32(12, central.byteLength, true);
        d.setUint32(16, offset, true);
        d.setUint16(20, commentBytes.length, true);
    });
    return concat([...locals, central, end, commentBytes]);
};

/** A META-INF/container.xml listing `rootFiles` in order, each a path and an optional media type. */
export const containerXml = (...rootFiles: Array<{ path: string; mediaType?: string }>) =>
    `<?xml version="1.0" encoding="UTF-8"?>
<container>
  <rootfiles>
${rootFiles
    .map(({ path, mediaType }) => `    <rootfile full-path="${path}"${mediaType ? ` media-type="${mediaType}"` : ""}/>`)
    .join("\n")}
  </rootfiles>
</container>`;
