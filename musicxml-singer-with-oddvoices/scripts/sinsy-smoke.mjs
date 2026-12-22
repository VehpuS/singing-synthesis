// Smoke test of the Sinsy WebAssembly module under Node (openspec/changes/sinsy-wasm-engine, task 2.3).
// Sings a 3-second uscore twice, each time in a fresh module instance, and checks the WAV, its length and that both
// runs are byte-identical. Then sings a short line in six other languages, each with its dictionary written into the
// instance as the worker does, and checks each note is heard (openspec/changes/sinsy-languages, task 2.2). Last, it
// sings the app's language demos (openspec/changes/language-demo-samples), and asks for the pronunciations that
// oddvoices voices use (openspec/changes/oddvoices-other-scripts).
// Needs a Node build of the module (npm run test:sinsy-smoke builds it first).
//
// usage: node scripts/sinsy-smoke.mjs <dir with sinsy_wasm.cjs, .wasm and .data>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import zlib from "node:zlib";

const dir = path.resolve(process.argv[2] ?? "src/sinsy/js-node");
const createSinsy = createRequire(import.meta.url)(path.join(dir, "sinsy_wasm.cjs"));
const wasmModule = new WebAssembly.Module(fs.readFileSync(path.join(dir, "sinsy_wasm.wasm")));
// Each instance adds its own uncaughtException and unhandledRejection listeners, one per sing below.
process.setMaxListeners(32);

// Tempo 60: 960 ticks = 1 second. One second of "la", half a second of rest, one and a half seconds of "lo".
const USCORE = ["voice en", "note 960 la 60 0 0 0 0 0", "rest 480", "note 1440 lo 64 0 0 0 0 0", ""].join("\n");
const EXPECTED_SECONDS = 3;
const TOLERANCE_SECONDS = 0.02;
const MAX_HEAP_MB = 64;

const failures = [];
const check = (ok, message) => {
    if (!ok) failures.push(message);
};

const sing = async ({ uscore = USCORE, files = [] } = {}) => {
    // A fresh instance from the compiled module, as the worker will make for each part.
    const sinsy = await createSinsy({
        locateFile: (file) => path.join(dir, file),
        print: () => {},
        printErr: () => {},
        instantiateWasm: (imports, done) => {
            WebAssembly.instantiate(wasmModule, imports).then((instance) => done(instance, wasmModule));
            return {};
        },
    });
    for (const [file, bytes] of files) sinsy.FS.writeFile(file, bytes);
    sinsy.FS.writeFile("/in.uscore", uscore);
    const started = performance.now();
    const rc = sinsy.ccall(
        "sinsy_sing_uscore",
        "number",
        ["string", "string", "string"],
        ["/in.uscore", "/out.wav", "60"]
    );
    const ms = performance.now() - started;
    const wav = rc === 0 ? sinsy.FS.readFile("/out.wav") : new Uint8Array();
    // HEAP8 is exported for this (src/sinsy/cpp/Makefile); current Emscripten leaves it off the module otherwise.
    return { rc, ms, wav, heapMB: sinsy.HEAP8.length / 2 ** 20 };
};

const first = await sing();
const second = await sing();

for (const [name, run] of [
    ["first", first],
    ["second", second],
]) {
    check(run.rc === 0, `${name} run: sinsy_sing_uscore returned ${run.rc}`);
    check(run.heapMB <= MAX_HEAP_MB, `${name} run: heap grew to ${run.heapMB} MB (limit ${MAX_HEAP_MB} MB)`);
}

const wav = first.wav;
const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
const text = (offset) => String.fromCharCode(...wav.subarray(offset, offset + 4));
check(wav.byteLength > 44 && text(0) === "RIFF" && text(8) === "WAVE", "output is not a RIFF/WAVE file");
let seconds = NaN;
if (wav.byteLength > 44) {
    const channels = view.getUint16(22, true);
    const sampleRate = view.getUint32(24, true);
    const bitsPerSample = view.getUint16(34, true);
    const dataBytes = view.getUint32(40, true);
    check(
        channels === 1 && bitsPerSample === 16,
        `expected 16-bit mono, got ${bitsPerSample}-bit, ${channels} channel(s)`
    );
    seconds = dataBytes / (sampleRate * channels * (bitsPerSample / 8));
    check(
        Math.abs(seconds - EXPECTED_SECONDS) <= TOLERANCE_SECONDS,
        `expected ${EXPECTED_SECONDS} s (±${TOLERANCE_SECONDS * 1000} ms), got ${seconds.toFixed(3)} s`
    );
}
check(
    first.wav.byteLength === second.wav.byteLength && first.wav.every((byte, i) => byte === second.wav[i]),
    "two fresh instances gave different audio"
);

// Empty and blank lines carry no command (sinsy-wasm-engine F.6): the reader skips them, so the same score with blank
// lines between its commands and several at the end sings the same bytes.
const withBlankLines = ["", ...USCORE.split("\n").flatMap((line) => [line, "   "]), "", ""].join("\n");
const blankLines = await sing({ uscore: withBlankLines });
check(blankLines.rc === 0, `blank lines: sinsy_sing_uscore returned ${blankLines.rc}`);
check(
    blankLines.wav.byteLength === first.wav.byteLength && blankLines.wav.every((byte, i) => byte === first.wav[i]),
    "blank lines in the uscore changed the audio"
);

console.log(
    JSON.stringify({
        seconds: Number(seconds.toFixed(3)),
        bytes: wav.byteLength,
        heapMB: first.heapMB,
        singMs: [Math.round(first.ms), Math.round(second.ms)],
    })
);

// Other languages: three half-second notes and a half-second rest each, in the language's own writing.
// Vietnamese "bạn" once made the pulse search in tn_fnds.c loop for ever; the time limit catches that.
const LANGUAGES = {
    he: ["שָׁ", "לוֹם", "לָה"],
    es: ["can", "ta", "mos"],
    ru: ["пе", "сня", "моя"],
    ja: ["さ", "く", "ら"],
    cmn: ["你", "好", "吗"],
    vi: ["bạn", "hát", "hay"],
};
const MAX_LANGUAGE_MS = 5000;
const MIN_NOTE_DB = -40;
const languages = JSON.parse(fs.readFileSync(new URL("../src/sinsy/languages.json", import.meta.url), "utf8"));
const dictsDir = new URL("../src/sinsy/espeak-ng-dicts/", import.meta.url);
const report = {};
for (const [voice, syllables] of Object.entries(LANGUAGES)) {
    const { dictionary } = languages[voice];
    const dict = zlib.gunzipSync(fs.readFileSync(new URL(`${dictionary}_dict.gz`, dictsDir)));
    const uscore = [
        `voice ${voice}`,
        ...syllables.map((syllable, i) => `note 480 ${syllable} ${60 + 2 * i} 0 0 0 0 0`),
        "rest 480",
    ].join("\n");
    const run = await sing({ uscore, files: [[`/espeak-ng-data/${dictionary}_dict`, dict]] });
    check(run.rc === 0, `${voice}: sinsy_sing_uscore returned ${run.rc}`);
    check(run.ms <= MAX_LANGUAGE_MS, `${voice}: took ${Math.round(run.ms)} ms (limit ${MAX_LANGUAGE_MS} ms)`);
    if (run.rc !== 0 || run.wav.byteLength <= 44) continue;
    const v = new DataView(run.wav.buffer, run.wav.byteOffset, run.wav.byteLength);
    const rate = v.getUint32(24, true);
    const samples = v.getUint32(40, true) / 2;
    check(
        Math.abs(samples / rate - 2) <= TOLERANCE_SECONDS,
        `${voice}: expected 2 s, got ${(samples / rate).toFixed(3)} s`
    );
    // Each note's loudness, in dB of full scale.
    const noteDb = syllables.map((_, i) => {
        let sum = 0;
        const from = Math.round(i * 0.5 * rate);
        const to = Math.min(samples, Math.round((i + 1) * 0.5 * rate));
        for (let n = from; n < to; n++) sum += (v.getInt16(44 + 2 * n, true) / 32768) ** 2;
        return Math.round(10 * Math.log10(sum / Math.max(1, to - from) + 1e-12));
    });
    noteDb.forEach((db, i) =>
        check(db >= MIN_NOTE_DB, `${voice}: note ${i + 1} ("${syllables[i]}") is silent (${db} dB)`)
    );
    report[voice] = { ms: Math.round(run.ms), noteDb };
}
console.log(JSON.stringify(report));

// Every syllable at the same gain (sinsy-languages L.7): Spanish and Vietnamese, in Latin letters, were sung about
// 10 dB under Hebrew, Russian, Japanese and Mandarin, and a capitalised English syllable 7.6 dB over a lower-case one.
const MAX_LEVEL_SPREAD_DB = 4;
const MAX_CAPITAL_DB = 2;
{
    const average = (dbs) => dbs.reduce((sum, db) => sum + db, 0) / dbs.length;
    const levels = Object.entries(report).map(([voice, { noteDb }]) => [voice, average(noteDb)]);
    if (levels.length === Object.keys(LANGUAGES).length) {
        levels.sort((a, b) => a[1] - b[1]);
        const [quietest, loudest] = [levels[0], levels[levels.length - 1]].map(
            ([voice, db]) => `${voice} ${db.toFixed(1)} dB`
        );
        check(
            levels[levels.length - 1][1] - levels[0][1] <= MAX_LEVEL_SPREAD_DB,
            `languages are sung at uneven levels: ${quietest}, ${loudest}`
        );
    }
    const englishDb = async (syllables) => {
        const run = await sing({
            uscore: [
                "voice en",
                ...syllables.map((syllable, i) => `note 480 ${syllable} ${60 + 2 * i} 0 0 0 0 0`),
                "rest 480",
            ].join("\n"),
        });
        if (run.rc !== 0 || run.wav.byteLength <= 44) return undefined;
        const v = new DataView(run.wav.buffer, run.wav.byteOffset, run.wav.byteLength);
        const samples = v.getUint32(40, true) / 2;
        let sum = 0;
        for (let n = 0; n < samples; n++) sum += (v.getInt16(44 + 2 * n, true) / 32768) ** 2;
        return 10 * Math.log10(sum / Math.max(1, samples) + 1e-12);
    };
    const lower = await englishDb(["sing", "la", "lo"]);
    const capital = await englishDb(["Sing", "La", "Lo"]);
    check(lower !== undefined && capital !== undefined, "capitals: sinsy_sing_uscore failed");
    if (lower !== undefined && capital !== undefined) {
        check(
            Math.abs(capital - lower) <= MAX_CAPITAL_DB,
            `capitalised syllables are sung louder: ${capital.toFixed(1)} dB against ${lower.toFixed(1)} dB`
        );
        const capitals = { lower: Number(lower.toFixed(1)), capital: Number(capital.toFixed(1)) };
        console.log(JSON.stringify({ capitals }));
    }
}

// A word in another language (sinsy-languages 5.4): a `voice` line inside the uscore switches the language for the
// notes after it. Two Hebrew notes between English ones should sound like the same notes sung in Hebrew alone, not
// like Hebrew letters read by the English voice. Compared by zero crossings per 10 ms, a rough measure of the sounds.
{
    const dict = zlib.gunzipSync(fs.readFileSync(new URL("he_dict.gz", dictsDir)));
    const files = [["/espeak-ng-data/he_dict", dict]];
    const notes = (syllables) => syllables.map((syllable, i) => `note 480 ${syllable} ${60 + i} 0 0 0 0 0`);
    // "שָׁ" with its shin dot before the vowel, as the app writes it for eSpeak (sinsy-languages L.6).
    const hebrew = ["\u05E9\u05C1\u05B8", "לוֹם"];
    const switched = await sing({
        uscore: [
            "voice en",
            ...notes(["la", "lo"]),
            "voice he",
            ...notes(hebrew),
            "voice en",
            ...notes(["sing"]),
            "rest 480",
        ].join("\n"),
        files,
    });
    const unswitched = await sing({
        uscore: ["voice en", ...notes(["la", "lo"]), ...notes(hebrew), ...notes(["sing"]), "rest 480"].join("\n"),
        files,
    });
    const alone = await sing({ uscore: ["voice he", ...notes(hebrew), "rest 480"].join("\n"), files });
    const crossings = ({ wav }, from) => {
        const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
        const rate = v.getUint32(24, true);
        const sample = (n) => v.getInt16(44 + 2 * n, true);
        return Array.from({ length: 90 }, (_, f) => {
            let count = 0;
            const start = Math.round((from + f * 0.01) * rate);
            const end = Math.round((from + (f + 1) * 0.01) * rate);
            for (let n = start + 1; n < end; n++) if (sample(n) >= 0 !== sample(n - 1) >= 0) count++;
            return count;
        });
    };
    // The first 150 ms are left out: sung alone, the first consonant starts at the note; after another note it starts
    // before it. "שָׁ" sung as "sha" (L.6) is short enough for that shift to outweigh the rest.
    const SKIP = 15;
    const distance = (a, b) =>
        a.slice(SKIP).reduce((sum, x, i) => sum + Math.abs(x - b[SKIP + i]), 0) / (a.length - SKIP);
    for (const [name, run] of [
        ["switched", switched],
        ["unswitched", unswitched],
        ["Hebrew alone", alone],
    ]) {
        check(
            run.rc === 0 && run.wav.byteLength > 44,
            `mixed languages, ${name}: sinsy_sing_uscore returned ${run.rc}`
        );
    }
    if (failures.length === 0) {
        const reference = crossings(alone, 0);
        const toSwitched = distance(crossings(switched, 1), reference);
        const toUnswitched = distance(crossings(unswitched, 1), reference);
        check(
            toSwitched * 2 < toUnswitched,
            `mixed languages: the Hebrew notes after "voice he" don't sound Hebrew (${toSwitched.toFixed(1)} vs ${toUnswitched.toFixed(1)})`
        );
        console.log(
            JSON.stringify({
                mixed: { toSwitched: Number(toSwitched.toFixed(1)), toUnswitched: Number(toUnswitched.toFixed(1)) },
            })
        );
    }
}

// Notes that sound from start to end (sinsy-languages L.4 and L.5): one second each, then a rest and "ta". For each
// note, the 10 ms frames more than 30 dB under its median frame (its first and last 40 ms left out), and the longest
// silence (every sample under 1/4096) anywhere in it. "ta" comes after a rest, so the silence before its "t" falls in
// the rest; a song whose last note starts with a consonant used to cut every other note short by that consonant.
const checkLine = async (name, voice, syllables, pitches) => {
    const { dictionary } = languages[voice];
    const files =
        voice === "en"
            ? []
            : [
                  [
                      `/espeak-ng-data/${dictionary}_dict`,
                      zlib.gunzipSync(fs.readFileSync(new URL(`${dictionary}_dict.gz`, dictsDir))),
                  ],
              ];
    const uscore = [
        `voice ${voice}`,
        ...syllables.map((syllable, i) => `note 960 ${syllable} ${pitches[i]} 0 0 0 0 0`),
        "rest 480",
        `note 960 ta ${pitches[0]} 0 0 0 0 0`,
        "rest 480",
    ].join("\n");
    const run = await sing({ uscore, files });
    check(run.rc === 0 && run.wav.byteLength > 44, `${name}: sinsy_sing_uscore returned ${run.rc}`);
    if (run.rc !== 0 || run.wav.byteLength <= 44) return;
    const v = new DataView(run.wav.buffer, run.wav.byteOffset, run.wav.byteLength);
    const rate = v.getUint32(24, true);
    const sample = (n) => v.getInt16(44 + 2 * n, true) / 32768;
    const frame = Math.round(0.01 * rate);
    const quietFrames = syllables.map((_, i) => {
        const levels = [];
        const end = Math.round((i + 0.96) * rate);
        for (let start = Math.round((i + 0.04) * rate); start + frame <= end; start += frame) {
            let sum = 0;
            for (let n = start; n < start + frame; n++) sum += sample(n) ** 2;
            levels.push(Math.sqrt(sum / frame));
        }
        const median = [...levels].sort((a, b) => a - b)[levels.length >> 1];
        // A frame 30 dB under the note's median and under -50 dBFS. Since L.11 the vowel of "luz" on E5 is 13 dB louder,
        // and its "z" (a quiet "th" in Spanish, about -40 dBFS) sits 31 dB under it while still sounding; the holes these
        // checks are for were silent.
        return levels.filter((level) => level < median * 10 ** (-30 / 20) && level < 10 ** (-50 / 20)).length;
    });
    const silenceMs = syllables.map((_, i) => {
        let longest = 0;
        let silent = 0;
        for (let n = Math.round(i * rate); n < Math.round((i + 1) * rate); n++) {
            silent = Math.abs(sample(n)) < 1 / 4096 ? silent + 1 : 0;
            longest = Math.max(longest, silent);
        }
        return Math.round((longest / rate) * 1000);
    });
    syllables.forEach((syllable, i) => {
        check(quietFrames[i] <= 3, `${name}: "${syllable}" has ${quietFrames[i]} near-silent 10 ms frames inside it`);
        check(silenceMs[i] < 3, `${name}: "${syllable}" has ${silenceMs[i]} ms of silence in it`);
    });
    console.log(JSON.stringify({ [name]: { quietFrames, silenceMs } }));
};

// Stops in a legato line (L.10): eSpeak closes for "t", "k" and "p" about 50 ms before the burst, which left that much
// silence between the notes. Around each note's start (150 ms either side), the longest stretch under 1/1024 must be
// at most MAX_STOP_GAP_MS.
const MAX_STOP_GAP_MS = 25;
{
    const syllables = ["la", "ta", "la", "ka", "la", "pa", "la"];
    const uscore = [
        "voice en",
        ...syllables.map((syllable, i) => `note 480 ${syllable} ${[67, 69, 71, 72][i % 4]} 0 0 0 0 0`),
        "rest 480",
    ].join("\n");
    const run = await sing({ uscore });
    check(run.rc === 0 && run.wav.byteLength > 44, `stops: sinsy_sing_uscore returned ${run.rc}`);
    if (run.rc === 0 && run.wav.byteLength > 44) {
        const v = new DataView(run.wav.buffer, run.wav.byteOffset, run.wav.byteLength);
        const rate = v.getUint32(24, true);
        const gapsMs = syllables.slice(1).map((_, k) => {
            const boundary = Math.round((k + 1) * 0.5 * rate);
            let longest = 0;
            let quiet = 0;
            for (let n = boundary - Math.round(0.15 * rate); n < boundary + Math.round(0.15 * rate); n++) {
                quiet = Math.abs(v.getInt16(44 + 2 * n, true)) < 32 ? quiet + 1 : 0;
                longest = Math.max(longest, quiet);
            }
            return Math.round((longest / rate) * 1000);
        });
        gapsMs.forEach((gap, k) =>
            check(gap <= MAX_STOP_GAP_MS, `stops: ${gap} ms of silence before "${syllables[k + 1]}" (limit ${MAX_STOP_GAP_MS} ms)`)
        );
        console.log(JSON.stringify({ stops: { gapsMs } }));
    }
}

// Closed vowels and nasals on high notes (L.11): "u", "i" and a final "m" have their first formant near 300 Hz, below
// a soprano's note, and were sung 15 to 25 dB under "a". Each note's middle (and the last fifth, where a final "m" is)
// must be within MAX_CLOSED_VOWEL_DROP_DB of the line's loudest note.
const MAX_CLOSED_VOWEL_DROP_DB = 6;
const checkClosedVowels = async (name, voice, syllables, pitches) => {
    const files =
        voice === "en"
            ? []
            : [
                  [
                      `/espeak-ng-data/${languages[voice].dictionary}_dict`,
                      zlib.gunzipSync(fs.readFileSync(new URL(`${languages[voice].dictionary}_dict.gz`, dictsDir))),
                  ],
              ];
    const uscore = [
        `voice ${voice}`,
        ...syllables.map((syllable, i) => `note 960 ${syllable} ${pitches[i]} 0 0 0 0 0`),
        "rest 480",
    ].join("\n");
    const run = await sing({ uscore, files });
    check(run.rc === 0 && run.wav.byteLength > 44, `${name}: sinsy_sing_uscore returned ${run.rc}`);
    if (run.rc !== 0 || run.wav.byteLength <= 44) return;
    const v = new DataView(run.wav.buffer, run.wav.byteOffset, run.wav.byteLength);
    const rate = v.getUint32(24, true);
    const levelDb = (from, to) => {
        let sum = 0;
        const [start, end] = [Math.round(from * rate), Math.round(to * rate)];
        for (let n = start; n < end; n++) sum += (v.getInt16(44 + 2 * n, true) / 32768) ** 2;
        return 10 * Math.log10(sum / (end - start) + 1e-12);
    };
    const middle = syllables.map((_, i) => Math.round(levelDb(i + 0.2, i + 0.8)));
    const end = syllables.map((_, i) => Math.round(levelDb(i + 0.8, i + 0.97)));
    const loudest = Math.max(...middle);
    syllables.forEach((syllable, i) => {
        check(
            loudest - middle[i] <= MAX_CLOSED_VOWEL_DROP_DB && loudest - end[i] <= MAX_CLOSED_VOWEL_DROP_DB,
            `${name}: "${syllable}" is ${loudest - Math.min(middle[i], end[i])} dB under the loudest note ` +
                `(limit ${MAX_CLOSED_VOWEL_DROP_DB} dB)`
        );
    });
    console.log(JSON.stringify({ [name]: { middleDb: middle, endDb: end } }));
};
const CLOSED_VOWEL_PITCHES = [76, 72, 74, 79, 77, 76]; // E5 C5 D5 G5 F5 E5
await checkClosedVowels("closed vowels on high notes", "en", ["moon", "see", "home", "la", "who", "me"], CLOSED_VOWEL_PITCHES);
await checkClosedVowels(
    "closed vowels on high notes, Hebrew",
    "he",
    ["נוּ", "שִׁיר", "יּוֹם", "לָה", "מִי", "שׁוּב"],
    CLOSED_VOWEL_PITCHES
);

// Melismas (sinsy-languages 4.3, L.13): every note carries the syllable, with slur 1 on the first note, 2 on the
// notes that hold it and 3 on the last; the held notes sing only its vowel, and the last closes the syllable.
// "שָׁ" and "さ" start with a fricative ("sh", "s"); sung again on each held note, it put 80 to 90 ms of hiss before
// every note (a note's lead-in consonant is moved before its start). Around each held note's start, from 120 ms
// before to 30 ms after, at most MAX_HELD_HISS_FRAMES 10 ms frames may cross zero more than 40 times (above about 2 kHz).
const MAX_HELD_HISS_FRAMES = 3;
const checkHeld = async (voice, syllable) => {
    const { dictionary } = languages[voice];
    const files = [
        [`/espeak-ng-data/${dictionary}_dict`, zlib.gunzipSync(fs.readFileSync(new URL(`${dictionary}_dict.gz`, dictsDir)))],
    ];
    const pitches = [67, 69, 71, 72];
    const uscore = [
        `voice ${voice}`,
        ...pitches.map((pitch, i) => `note 480 ${syllable} ${pitch} 0 0 0 ${[1, 2, 2, 3][i]} 0`),
        "rest 480",
    ].join("\n");
    const run = await sing({ uscore, files });
    check(run.rc === 0 && run.wav.byteLength > 44, `held ${voice}: sinsy_sing_uscore returned ${run.rc}`);
    if (run.rc !== 0 || run.wav.byteLength <= 44) return;
    const v = new DataView(run.wav.buffer, run.wav.byteOffset, run.wav.byteLength);
    const rate = v.getUint32(24, true);
    const frame = Math.round(0.01 * rate);
    const hissFrames = [1, 2, 3].map((i) => {
        let count = 0;
        const boundary = Math.round(i * 0.5 * rate);
        for (let start = boundary - 12 * frame; start < boundary + 3 * frame; start += frame) {
            let crossings = 0;
            for (let n = start + 1; n < start + frame; n++)
                if (v.getInt16(44 + 2 * n, true) < 0 !== v.getInt16(42 + 2 * n, true) < 0) crossings++;
            if (crossings > 40) count++;
        }
        return count;
    });
    hissFrames.forEach((count, i) =>
        check(
            count <= MAX_HELD_HISS_FRAMES,
            `held ${voice}: held note ${i + 1} of "${syllable}" has ${count} frames of hiss at its start (its consonant sung again)`
        )
    );
    console.log(JSON.stringify({ [`held ${voice}`]: { hissFrames } }));
};
await checkHeld("he", "שָׁ");
await checkHeld("ja", "さ");

// The end of a melisma's syllable comes on its last note (L.13): Spanish "mos" over four notes ends the first note on
// its vowel, where it used to end it with its "s", and closes the last note with the "s". Hiss frames as above, in the
// last 150 ms of the first note and of the last.
{
    const files = [["/espeak-ng-data/es_dict", zlib.gunzipSync(fs.readFileSync(new URL("es_dict.gz", dictsDir)))]];
    const uscore = [
        "voice es",
        ...[67, 69, 71, 72].map((pitch, i) => `note 480 mos ${pitch} 0 0 0 ${[1, 2, 2, 3][i]} 0`),
        "rest 480",
    ].join("\n");
    const run = await sing({ uscore, files });
    check(run.rc === 0 && run.wav.byteLength > 44, `melisma end: sinsy_sing_uscore returned ${run.rc}`);
    if (run.rc === 0 && run.wav.byteLength > 44) {
        const v = new DataView(run.wav.buffer, run.wav.byteOffset, run.wav.byteLength);
        const rate = v.getUint32(24, true);
        const frame = Math.round(0.01 * rate);
        const hiss = (to) => {
            let count = 0;
            for (let start = Math.round(to * rate) - 15 * frame; start < Math.round(to * rate); start += frame) {
                let crossings = 0;
                for (let n = start + 1; n < start + frame; n++)
                    if (v.getInt16(44 + 2 * n, true) < 0 !== v.getInt16(42 + 2 * n, true) < 0) crossings++;
                if (crossings > 40) count++;
            }
            return count;
        };
        const [first, last] = [hiss(0.5), hiss(2)];
        check(first <= 2, `melisma end: the first note of "mos" ends with ${first} frames of hiss (its "s")`);
        check(last >= 4, `melisma end: the last note of "mos" doesn't close with its "s" (${last} frames of hiss)`);
        console.log(JSON.stringify({ "melisma end": { firstNoteHiss: first, lastNoteHiss: last } }));
    }
}

// High notes (L.4): sung from E5 to G5, "m" and "n" used to be stretched with the vowel into a long near-silence, and
// each note ended with eSpeak's closing silence.
await checkLine("high notes", "en", ["ma", "no", "la", "mi", "a", "o"], [76, 79, 77, 76, 79, 77]);
// Syllables ending in a consonant (L.5): Spanish "mos" and "luz" had a silence between the vowel and the "s" or "z",
// the room for the last note's lead-in.
await checkLine("Spanish codas", "es", ["mos", "luz", "sol", "mar", "el", "mos"], [72, 76, 79, 77, 74, 72]);

// Voiced notes that stay voiced on high notes (sinsy-languages L.12): eSpeak sang "bo" from about D5 to F5 as noise,
// because its harmonic sum overflowed (a local change in src/sinsy/espeak-ng, see its SOURCE.md). For the middle of
// each note, the correlation of the wave with itself one pitch period later: about 0.9 or more for a sung vowel, about 0.5
// for that noise.
const MIN_PERIODICITY = 0.75;
const checkVoiced = async (name, voice, syllables, pitches) => {
    const { dictionary } = languages[voice];
    const files =
        voice === "en"
            ? []
            : [
                  [
                      `/espeak-ng-data/${dictionary}_dict`,
                      zlib.gunzipSync(fs.readFileSync(new URL(`${dictionary}_dict.gz`, dictsDir))),
                  ],
              ];
    const uscore = [
        `voice ${voice}`,
        ...syllables.map((syllable, i) => `note 960 ${syllable} ${pitches[i]} 0 0 0 0 0`),
        "rest 480",
    ].join("\n");
    const run = await sing({ uscore, files });
    check(run.rc === 0 && run.wav.byteLength > 44, `${name}: sinsy_sing_uscore returned ${run.rc}`);
    if (run.rc !== 0 || run.wav.byteLength <= 44) return;
    const v = new DataView(run.wav.buffer, run.wav.byteOffset, run.wav.byteLength);
    const rate = v.getUint32(24, true);
    const sample = (n) => v.getInt16(44 + 2 * n, true) / 32768;
    const periodicity = pitches.map((midi, i) => {
        const period = rate / (440 * 2 ** ((midi - 69) / 12));
        const start = Math.round((i + 0.3) * rate);
        const end = Math.round((i + 0.7) * rate);
        let best = 0;
        for (let lag = Math.floor(period * 0.97); lag <= Math.ceil(period * 1.03); lag++) {
            let xy = 0;
            let xx = 0;
            let yy = 0;
            for (let n = start; n < end; n++) {
                xy += sample(n) * sample(n + lag);
                xx += sample(n) ** 2;
                yy += sample(n + lag) ** 2;
            }
            if (xx > 0 && yy > 0) best = Math.max(best, xy / Math.sqrt(xx * yy));
        }
        return Number(best.toFixed(2));
    });
    syllables.forEach((syllable, i) => {
        check(
            periodicity[i] >= MIN_PERIODICITY,
            `${name}: "${syllable}" at ${pitches[i]} sounds like noise (periodicity ${periodicity[i]})`
        );
    });
    console.log(JSON.stringify({ [name]: { periodicity } }));
};

await checkVoiced("voiced high notes", "en", ["bo", "bo", "ba", "do", "bo"], [76, 74, 76, 76, 72]);
// "בּוֹ", "בּוֹ" and "בָּ", the third note of the Hebrew line that was heard as noise.
await checkVoiced(
    "voiced high notes, Hebrew",
    "he",
    ["\u05D1\u05BC\u05D5\u05B9", "\u05D1\u05BC\u05D5\u05B9", "\u05D1\u05BC\u05B8"],
    [76, 74, 76]
);

// The app's language demos (openspec/changes/language-demo-samples): each demo's uscore, as the app makes it from
// public/samples/language-*.musicxml (src/samples/samples.test.ts keeps the copies in scripts/sinsy-demos/ in step).
// Each must sing to length without clipping, and every note must be heard (not faded), sung (periodic, not noise) and
// unbroken: no silence inside a note longer than a stop's closure (sinsy-languages L.10). With SINSY_DEMO_WAV_DIR set,
// the demos are also written there as WAV files to listen to.
const DEMO_MIN_NOTE_DB = -20;
const DEMO_MIN_PERIODICITY = 0.9;
const DEMO_MAX_SILENCE_MS = 80;
const DEMO_MAX_PEAK = 0.95;
const demosDir = new URL("./sinsy-demos/", import.meta.url);
const demoReport = {};
for (const file of fs.readdirSync(demosDir).filter((name) => name.endsWith(".uscore")).sort()) {
    const name = file.replace(/\.uscore$/, "");
    const uscore = fs.readFileSync(new URL(file, demosDir), "utf8");
    const lines = uscore.split("\n").map((line) => line.split(" "));
    const files = [...new Set(lines.filter(([kind]) => kind === "voice").map(([, voice]) => voice))]
        .filter((voice) => voice !== "en")
        .map((voice) => {
            const { dictionary } = languages[voice];
            return [
                `/espeak-ng-data/${dictionary}_dict`,
                zlib.gunzipSync(fs.readFileSync(new URL(`${dictionary}_dict.gz`, dictsDir))),
            ];
        });
    // Each note's text, pitch and place in seconds (960 ticks a second at the module's tempo, 60).
    const notes = [];
    let ticks = 0;
    for (const [kind, length, text, pitch] of lines) {
        if (kind === "note") notes.push({ text, midi: Number(pitch), from: ticks / 960, to: (ticks + Number(length)) / 960 });
        if (kind === "note" || kind === "rest") ticks += Number(length);
    }
    const run = await sing({ uscore, files });
    check(run.rc === 0 && run.wav.byteLength > 44, `demo ${name}: sinsy_sing_uscore returned ${run.rc}`);
    if (run.rc !== 0 || run.wav.byteLength <= 44) continue;
    if (process.env.SINSY_DEMO_WAV_DIR) fs.writeFileSync(path.join(process.env.SINSY_DEMO_WAV_DIR, `${name}.wav`), run.wav);
    const v = new DataView(run.wav.buffer, run.wav.byteOffset, run.wav.byteLength);
    const rate = v.getUint32(24, true);
    const samples = v.getUint32(40, true) / 2;
    const sample = (n) => (n >= 0 && n < samples ? v.getInt16(44 + 2 * n, true) / 32768 : 0);
    check(
        Math.abs(samples / rate - ticks / 960) <= TOLERANCE_SECONDS,
        `demo ${name}: expected ${(ticks / 960).toFixed(3)} s, got ${(samples / rate).toFixed(3)} s`
    );
    let peak = 0;
    for (let n = 0; n < samples; n++) peak = Math.max(peak, Math.abs(sample(n)));
    check(peak <= DEMO_MAX_PEAK, `demo ${name}: peaks at ${peak.toFixed(2)} (limit ${DEMO_MAX_PEAK})`);
    const measured = notes.map(({ text, midi, from, to }) => {
        // Loudness, leaving out the first and last 40 ms, where the consonants of the joins fall.
        const start = Math.round((from + 0.04) * rate);
        const end = Math.round((to - 0.04) * rate);
        let sum = 0;
        for (let n = start; n < end; n++) sum += sample(n) ** 2;
        const db = Math.round(10 * Math.log10(sum / Math.max(1, end - start) + 1e-12));
        let longest = 0;
        let silent = 0;
        for (let n = Math.round(from * rate); n < Math.round(to * rate); n++) {
            silent = Math.abs(sample(n)) < 1 / 4096 ? silent + 1 : 0;
            longest = Math.max(longest, silent);
        }
        const silenceMs = Math.round((longest / rate) * 1000);
        // Periodicity of the middle of the note, as in checkVoiced.
        const period = rate / (440 * 2 ** ((midi - 69) / 12));
        const middle = (from + to) / 2;
        const half = Math.min(0.2, (to - from) / 4);
        const c0 = Math.round((middle - half) * rate);
        const c1 = Math.round((middle + half) * rate);
        let periodicity = 0;
        for (let lag = Math.floor(period * 0.97); lag <= Math.ceil(period * 1.03); lag++) {
            let xy = 0;
            let xx = 0;
            let yy = 0;
            for (let n = c0; n < c1; n++) {
                xy += sample(n) * sample(n + lag);
                xx += sample(n) ** 2;
                yy += sample(n + lag) ** 2;
            }
            if (xx > 0 && yy > 0) periodicity = Math.max(periodicity, xy / Math.sqrt(xx * yy));
        }
        periodicity = Number(periodicity.toFixed(2));
        check(db >= DEMO_MIN_NOTE_DB, `demo ${name}: "${text}" is faint (${db} dB, limit ${DEMO_MIN_NOTE_DB} dB)`);
        check(
            periodicity >= DEMO_MIN_PERIODICITY,
            `demo ${name}: "${text}" sounds like noise (periodicity ${periodicity})`
        );
        check(silenceMs <= DEMO_MAX_SILENCE_MS, `demo ${name}: "${text}" has ${silenceMs} ms of silence in it`);
        return { db, periodicity, silenceMs };
    });
    demoReport[name] = {
        peak: Number(peak.toFixed(2)),
        quietestDb: Math.min(...measured.map((note) => note.db)),
        minPeriodicity: Math.min(...measured.map((note) => note.periodicity)),
        longestSilenceMs: Math.max(...measured.map((note) => note.silenceMs)),
    };
}
check(Object.keys(demoReport).length >= 6, `expected the six language demos, sang ${Object.keys(demoReport).length}`);
console.log(JSON.stringify({ demos: demoReport }));

// Pronunciations for the oddvoices voices (openspec/changes/oddvoices-other-scripts, task 2.1): one instance answers
// many syllables in several languages, each syllable comes out as one stressed syllable with "|" between phonemes,
// a few are checked exactly, and an unknown voice gives "".
const PHONEME_SAMPLES = {
    he: ["שָׁ", "לוֹם"],
    ru: ["пе", "сня"],
    ja: ["さ", "く"],
    cmn: ["你", "好"],
    el: ["κα", "λη"],
    es: ["can", "ta", "mos"],
};
const PHONEMES_EXPECTED = { "he שָׁ": "ʃ|ˈa", "he לוֹם": "l|ˈo|m", "es can": "k|ˈa|n", "el λη": "l|ˈi" };
const MAX_PHONEMES_MS = 2000;
{
    const sinsy = await createSinsy({
        locateFile: (file) => path.join(dir, file),
        print: () => {},
        printErr: () => {},
        instantiateWasm: (imports, done) => {
            WebAssembly.instantiate(wasmModule, imports).then((instance) => done(instance, wasmModule));
            return {};
        },
    });
    for (const voice of Object.keys(PHONEME_SAMPLES)) {
        const { dictionary } = languages[voice];
        const dict = zlib.gunzipSync(fs.readFileSync(new URL(`${dictionary}_dict.gz`, dictsDir)));
        sinsy.FS.writeFile(`/espeak-ng-data/${dictionary}_dict`, dict);
    }
    const phonemes = (voice, text) => sinsy.ccall("sinsy_phonemes", "string", ["string", "string"], [voice, text]);
    const started = performance.now();
    const phonemeReport = {};
    for (const [voice, syllables] of Object.entries(PHONEME_SAMPLES)) {
        for (const syllable of syllables) {
            const ipa = phonemes(voice, syllable);
            phonemeReport[`${voice} ${syllable}`] = ipa;
            check(
                (ipa.match(/ˈ/g) ?? []).length === 1 && !ipa.includes(" "),
                `phonemes ${voice} "${syllable}": expected one stressed syllable, got "${ipa}"`
            );
        }
    }
    const ms = performance.now() - started;
    for (const [key, expected] of Object.entries(PHONEMES_EXPECTED))
        check(phonemeReport[key] === expected, `phonemes ${key}: expected "${expected}", got "${phonemeReport[key]}"`);
    check(phonemes("he", "שָׁ") === "ʃ|ˈa", "phonemes: asking again in the same instance gave another answer");
    check(phonemes("xx-nonsense", "la") === "", "phonemes: an unknown voice did not give an empty answer");
    check(ms <= MAX_PHONEMES_MS, `phonemes: took ${Math.round(ms)} ms (limit ${MAX_PHONEMES_MS} ms)`);
    console.log(JSON.stringify({ phonemesMs: Math.round(ms), phonemes: phonemeReport }));
}

if (failures.length > 0) {
    console.error(`Sinsy smoke test failed:\n- ${failures.join("\n- ")}`);
    process.exit(1);
}
console.log("Sinsy smoke test passed");
