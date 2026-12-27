// Compares the MuseScore reader (src/scoreFiles/museScore) with MuseScore's own MusicXML export: opens each .mscz (or
// .mscx) in a folder and the .musicxml of the same name in another, and prints the voices whose notes, times or words
// aren't the same to the app. Not run on CI: the scores aren't in the repository. A large set to try it on is the
// OpenScore Lieder Corpus (https://github.com/OpenScore/Lieder), exported with `mscore -j`.
// Some differences are meant (openspec/changes/open-musescore-files): tempo marks that the score hides, which newer
// exports leave out and --shown-tempos leaves out here too, transposing parts and staves with their own time signature.
//
// usage: node scripts/compare-musescore.mjs <folder of .mscz> <folder of .musicxml> [--shown-tempos]
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Vite brings esbuild.
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const [scores, exports = scores] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
const shownTemposOnly = process.argv.includes("--shown-tempos");
if (!scores) {
    console.error("usage: node scripts/compare-musescore.mjs <folder of .mscz> <folder of .musicxml> [--shown-tempos]");
    process.exit(2);
}

const { window } = new JSDOM();
Object.assign(globalThis, { DOMParser: window.DOMParser, NodeFilter: window.NodeFilter });
// Reading a score logs every note.
const print = console.log;
for (const level of ["log", "debug", "info", "warn"]) console[level] = () => {};

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");
const bundle = await build({
    stdin: {
        contents: `export { openMscx, openMscz } from "./scoreFiles/museScore";
            export { readScore } from "./components/App/readScore";`,
        resolveDir: src,
        loader: "ts",
    },
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
    logLevel: "error",
    define: { "import.meta.env": "{}" },
});
const app = { exports: {} };
new Function("module", "exports", "require", bundle.outputFiles[0].text)(
    app,
    app.exports,
    createRequire(import.meta.url)
);
const { openMscx, openMscz, readScore } = app.exports;

const HIDDEN_TEMPO =
    /<direction placement="above"><direction-type><other-direction [^>]*>tempo<\/other-direction><\/direction-type><sound [^>]*><\/direction>/g;

const open = async (file) => {
    const bytes = new Uint8Array(fs.readFileSync(path.join(scores, file)));
    const xml = /z$/i.test(file) ? await openMscz(bytes, file) : openMscx(new TextDecoder().decode(bytes), file);
    return shownTemposOnly ? xml.replace(HIDDEN_TEMPO, "") : xml;
};

/** What each voice sings, by its place in the score, with times rounded to a tenth of a millisecond. */
const voicesOf = (musicXml) => {
    const read = readScore("score.musicxml", musicXml);
    if ("error" in read) throw new Error(read.error);
    return new Map(
        read.parts.map(({ splitParams, unparsedPartEvents, output }) => {
            const { partIdx, partName, voice, chordLevel } = splitParams;
            const notes = unparsedPartEvents.noteEvents
                .filter((event) => !event.isRest)
                .map((event) => [event.time, event.eventSeconds, event.frequency, event.lyrics, event.continuesWord]);
            const heard = JSON.stringify([notes, output.lyrics], (_, value) =>
                typeof value === "number" ? Math.round(value * 1e4) / 1e4 : value
            );
            return [`${partName} (part ${partIdx + 1}, voice ${voice}, line ${chordLevel})`, { notes, heard }];
        })
    );
};

const count = { scores: 0, same: 0, refused: 0, voices: 0, sameVoices: 0 };
for (const file of fs.readdirSync(scores).sort()) {
    const name = file.replace(/\.ms(cz|cx)$/i, "");
    const exported = path.join(exports, `${name}.musicxml`);
    if (name === file || !fs.existsSync(exported)) continue;
    count.scores++;
    let opened;
    try {
        opened = voicesOf(await open(file));
    } catch (error) {
        count.refused++;
        print(`${name}: ${error.message}`);
        continue;
    }
    const different = [];
    for (const [voice, { notes, heard }] of voicesOf(fs.readFileSync(exported, "utf8"))) {
        count.voices++;
        const same = opened.has(voice) ? opened.get(voice).heard === heard : notes.length === 0;
        if (same) count.sameVoices++;
        else different.push(voice);
    }
    if (different.length) print(`${name}: ${different.join("; ")}`);
    else count.same++;
}
print(
    `${count.same} of ${count.scores} scores are the same, and ${count.sameVoices} of ${count.voices} voices;` +
        ` ${count.refused} can't be opened.`
);
