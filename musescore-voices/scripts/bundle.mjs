// Bundles the app's lyrics code into one script. Uses the app's own esbuild, which comes with Vite: run `npm ci` in
// musicxml-singer-with-oddvoices first.
//   node scripts/bundle.mjs singer <out.js>    what the singer runs in QuickJS
//   node scripts/bundle.mjs addon <out.js>     what the add-on's QML imports, as `ScoreSinger`
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const app = fileURLToPath(new URL("../../musicxml-singer-with-oddvoices/", import.meta.url));
const { build } = createRequire(`${app}package.json`)("esbuild");
const [entry, outfile] = process.argv.slice(2);

const FORMATS = {
    singer: { target: "es2022" },
    addon: {
        target: "es2016",
        // Written out below.
        supported: { "regexp-unicode-property-escapes": true },
        globalName: "ScoreSinger",
        // One copy, shared by the add-on's files.
        banner: { js: ".pragma library" },
        inject: [fileURLToPath(new URL("oldJavaScript.js", import.meta.url))],
    },
};

/** The characters with a Unicode property, as ranges for a character class. */
const rangesOf = (property) => {
    const has = new RegExp(`\\p{${property}}`, "u");
    const hex = (code) => `\\u{${code.toString(16)}}`;
    let ranges = "";
    for (let code = 0, start = -1; code <= 0x110000; code++) {
        const isIn = code < 0x110000 && !(code >= 0xd800 && code < 0xe000) && has.test(String.fromCodePoint(code));
        if (isIn && start < 0) start = code;
        if (isIn || start < 0) continue;
        ranges += start === code - 1 ? hex(start) : `${hex(start)}-${hex(code - 1)}`;
        start = -1;
    }
    return ranges;
};

/** Qt's regular expressions know no Unicode properties (`\p{L}`), so they get the characters themselves. */
const writeOutProperties = (code) => {
    const known = new Map();
    return code.replace(/\\p\{([^}]+)\}/g, (_, property, at) => {
        if (!known.has(property)) known.set(property, rangesOf(property));
        const line = code.slice(code.lastIndexOf("\n", at) + 1, at);
        const isInClass = line.lastIndexOf("[") > line.lastIndexOf("]") && line.lastIndexOf("[") > line.lastIndexOf("/");
        return isInClass ? known.get(property) : `[${known.get(property)}]`;
    });
};

const { outputFiles } = await build({
    entryPoints: [`${app}src/musescoreVoices/${entry}.ts`],
    outfile,
    bundle: true,
    format: "iife",
    charset: "utf8",
    write: false,
    ...FORMATS[entry],
});
mkdirSync(dirname(outfile), { recursive: true });
writeFileSync(outfile, entry === "addon" ? writeOutProperties(outputFiles[0].text) : outputFiles[0].contents);
