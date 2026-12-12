// Smoke test of the Sinsy WebAssembly module under Node (openspec/changes/sinsy-wasm-engine, task 2.3).
// Sings a 3-second uscore twice, each time in a fresh module instance, and checks the WAV, its length and that both
// runs are byte-identical. Needs a Node build of the module (npm run test:sinsy-smoke builds it first).
//
// usage: node scripts/sinsy-smoke.mjs <dir with sinsy_wasm.cjs, .wasm and .data>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const dir = path.resolve(process.argv[2] ?? "src/sinsy/js-node");
const createSinsy = createRequire(import.meta.url)(path.join(dir, "sinsy_wasm.cjs"));
const wasmModule = new WebAssembly.Module(fs.readFileSync(path.join(dir, "sinsy_wasm.wasm")));

// Tempo 60: 960 ticks = 1 second. One second of "la", half a second of rest, one and a half seconds of "lo".
const USCORE = ["voice en", "note 960 la 60 0 0 0 0 0", "rest 480", "note 1440 lo 64 0 0 0 0 0", ""].join("\n");
const EXPECTED_SECONDS = 3;
const TOLERANCE_SECONDS = 0.02;
const MAX_HEAP_MB = 64;

const failures = [];
const check = (ok, message) => {
    if (!ok) failures.push(message);
};

const sing = async () => {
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
    sinsy.FS.writeFile("/in.uscore", USCORE);
    const started = performance.now();
    const rc = sinsy.ccall("sinsy_sing_uscore", "number", ["string", "string", "string"], ["/in.uscore", "/out.wav", "60"]);
    const ms = performance.now() - started;
    const wav = rc === 0 ? sinsy.FS.readFile("/out.wav") : new Uint8Array();
    // HEAP8 is exported for this (src/sinsy/cpp/Makefile); current Emscripten leaves it off the module otherwise.
    return { rc, ms, wav, heapMB: sinsy.HEAP8.length / 2 ** 20 };
};

const first = await sing();
const second = await sing();

for (const [name, run] of [["first", first], ["second", second]]) {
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
    check(channels === 1 && bitsPerSample === 16, `expected 16-bit mono, got ${bitsPerSample}-bit, ${channels} channel(s)`);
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

console.log(
    JSON.stringify({
        seconds: Number(seconds.toFixed(3)),
        bytes: wav.byteLength,
        heapMB: first.heapMB,
        singMs: [Math.round(first.ms), Math.round(second.ms)],
    })
);
if (failures.length > 0) {
    console.error(`Sinsy smoke test failed:\n- ${failures.join("\n- ")}`);
    process.exit(1);
}
console.log("Sinsy smoke test passed");
