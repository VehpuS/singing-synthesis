// Checks what the browser tests' full lane (real synthesis) needs before it builds and runs, and says how to get
// what is missing. Usage: node scripts/check-full-lane.mjs [voice ...]
// Default voices: air, plus cicada when E2E_NIGHTLY is set (the @nightly scenarios use it).
import { existsSync, openSync, readSync, statSync, closeSync } from "node:fs";

const voices = process.argv.length > 2 ? process.argv.slice(2) : ["air", ...(process.env.E2E_NIGHTLY ? ["cicada"] : [])];
const problems = [];

const startsWith = (path, prefix) => {
    const buffer = Buffer.alloc(prefix.length);
    const fd = openSync(path, "r");
    try {
        readSync(fd, buffer, 0, prefix.length, 0);
    } finally {
        closeSync(fd);
    }
    return buffer.toString("latin1") === prefix;
};
const isLfsPointer = (path) => startsWith(path, "version https://git-lfs");

// The oddvoices WebAssembly module, built by Emscripten from the submodule.
const MODULE_FILES = ["oddvoices_wasm.mjs", "oddvoices_wasm.wasm", "oddvoices_wasm.data"].map((f) => `src/oddvoices/js/${f}`);
const missingModule = MODULE_FILES.filter((path) => !existsSync(path));
if (missingModule.length) {
    problems.push(
        `The oddvoices WebAssembly module is not built (missing ${missingModule.join(", ")}).\n` +
            "  Install Emscripten (https://emscripten.org/docs/getting_started/downloads.html), activate it so `emcc` is\n" +
            "  on PATH, fetch the pronunciation dictionary, then build the module:\n" +
            "    git submodule update --init --recursive\n" +
            "    git -C src/oddvoices/cpp/oddvoices lfs pull --include cmudict-0.7b\n" +
            "    npm run build-oddvoices"
    );
} else if (statSync("src/oddvoices/js/oddvoices_wasm.data").size < 1_000_000) {
    problems.push(
        "The module's data file is under 1 MB: it was built from the Git LFS pointer of the pronunciation dictionary.\n" +
            "    git -C src/oddvoices/cpp/oddvoices lfs pull --include cmudict-0.7b\n" +
            "    npm run build-oddvoices"
    );
}

// The Sinsy WebAssembly module: the app bundles its worker, so the build needs it even if no test sings with Sinsy.
const SINSY_FILES = ["sinsy_wasm.mjs", "sinsy_wasm.wasm", "sinsy_wasm.data"].map((f) => `src/sinsy/js/${f}`);
const missingSinsy = SINSY_FILES.filter((path) => !existsSync(path));
if (missingSinsy.length) {
    problems.push(
        `The Sinsy WebAssembly module is not built (missing ${missingSinsy.join(", ")}).\n` +
            "  With Emscripten active (as for oddvoices above), build it:\n" +
            "    npm run build-sinsy"
    );
}

// Voice files, served from public/voices. They are plain files in git now; a pointer means a checkout from before
// they left Git LFS.
for (const voice of voices) {
    const path = `public/voices/${voice}.voice`;
    if (!existsSync(path)) {
        problems.push(`Voice file ${path} is missing.`);
    } else if (isLfsPointer(path)) {
        problems.push(
            `Voice file ${path} is a Git LFS pointer, not the voice (a checkout from before the voices left Git LFS). ` +
                `Update the checkout from main: the voices are plain files in git.`
        );
    }
}

if (problems.length) {
    console.error(`The full browser-test lane cannot run yet:\n\n${problems.map((p) => `- ${p}`).join("\n\n")}\n`);
    process.exit(1);
}
console.log(`Full lane prerequisites present: oddvoices and Sinsy WebAssembly modules, voices ${voices.join(", ")}.`);
