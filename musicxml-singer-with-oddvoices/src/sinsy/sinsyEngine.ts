// The Sinsy engine as the worker runs it (openspec/changes/sinsy-wasm-engine, design Decision 4): the .wasm is
// compiled once and the phoneme data fetched once; every song gets a fresh module instance, which is the only way the
// same part sung twice gives the same audio, and which keeps memory to one song's heap.
// Kept apart from sinsy.worker.ts so it can be tested with a stand-in module factory.

import { SINSY_TEMPO } from "../sinsyInput/constants";
import { type DictionaryLoader, voicesOfUscore } from "./sinsyDictionaries";

/** The parts of the Emscripten module (src/sinsy/cpp/Makefile, EXPORTED_RUNTIME_METHODS) that the engine uses. */
export interface SinsyModule {
    FS: {
        writeFile: (path: string, data: string | Uint8Array) => void;
        readFile: (path: string) => Uint8Array;
    };
    /** `sinsy_sing_uscore` returns a number, `sinsy_phonemes` a string. */
    ccall: (name: string, returnType: "number" | "string", argTypes: string[], args: unknown[]) => unknown;
}

/** The options the engine passes to Emscripten's module factory. */
export interface SinsyModuleOptions {
    locateFile: (path: string) => string;
    /** Hands Emscripten the phoneme data already fetched, instead of fetching it again. */
    getPreloadedPackage: (name: string, size: number) => ArrayBuffer;
    /** Instantiates the module compiled once, instead of compiling it again. */
    instantiateWasm: (
        imports: WebAssembly.Imports,
        done: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void
    ) => object;
    print: (text: string) => void;
    printErr: (text: string) => void;
}

export type SinsyModuleFactory = (options: SinsyModuleOptions) => Promise<SinsyModule>;

export interface SinsyEngineOptions {
    createModule: SinsyModuleFactory;
    wasmUrl: string;
    dataUrl: string;
    fetch?: typeof fetch;
    /** Compiles the fetched .wasm; WebAssembly.compileStreaming by default. */
    compile?: (response: Promise<Response>) => Promise<WebAssembly.Module>;
    /** Gives the dictionary each of a uscore's languages needs (sinsyDictionaries.ts). Without it, only English is sung. */
    loadDictionary?: DictionaryLoader;
}

export interface SinsyEngine {
    /** Fetches and compiles the engine. Safe to call again; after a failure, the next call tries again. */
    init(): Promise<void>;
    /** Sings uscore text (src/sinsyInput) in a fresh instance. Resolves with WAV file bytes. */
    sing(uscore: string): Promise<Uint8Array>;
    /**
     * eSpeak's pronunciation of each syllable in the language `voice` (a uscore `voice` name), in IPA with "|" between
     * phonemes, for the oddvoices voices (openspec/changes/oddvoices-other-scripts, design Decision 1). "" for a
     * syllable eSpeak can't read. Rejects for a language Sinsy doesn't have or a failed download.
     */
    phonemes(voice: string, syllables: readonly string[]): Promise<string[]>;
}

const INPUT_PATH = "/part.uscore";
const OUTPUT_PATH = "/part.wav";

export const createSinsyEngine = ({
    createModule,
    wasmUrl,
    dataUrl,
    fetch: fetchFn = (...args) => fetch(...args),
    compile = (response) => WebAssembly.compileStreaming(response),
    loadDictionary,
}: SinsyEngineOptions): SinsyEngine => {
    let ready: Promise<{ wasmModule: WebAssembly.Module; data: ArrayBuffer }> | undefined;

    const fetchOk = async (url: string) => {
        const response = await fetchFn(url);
        if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
        return response;
    };

    const prepare = () => {
        if (!ready) {
            ready = Promise.all([
                compile(fetchOk(wasmUrl)),
                fetchOk(dataUrl).then((response) => response.arrayBuffer()),
            ]).then(([wasmModule, data]) => ({ wasmModule, data }));
            // Allow a retry after a failure (a network error, say).
            ready.catch(() => (ready = undefined));
        }
        return ready;
    };

    const instantiate = (wasmModule: WebAssembly.Module, data: ArrayBuffer, printErr: (text: string) => void) =>
        createModule({
            locateFile: (path) => (path.endsWith(".wasm") ? wasmUrl : path.endsWith(".data") ? dataUrl : path),
            // A copy for each instance: its file system may keep the buffer.
            getPreloadedPackage: () => data.slice(0),
            instantiateWasm: (imports, done) => {
                WebAssembly.instantiate(wasmModule, imports).then((instance) => done(instance, wasmModule));
                return {};
            },
            print: () => {},
            printErr,
        });

    // One instance answers every pronunciation for the session: sinsy_phonemes, unlike singing, can be called again
    // and again in one instance. Dictionaries are written into it once each.
    let pronouncer: Promise<{ module: SinsyModule; written: Set<string> }> | undefined;
    const getPronouncer = () => {
        if (!pronouncer) {
            pronouncer = prepare().then(async ({ wasmModule, data }) => ({
                module: await instantiate(wasmModule, data, () => {}),
                written: new Set<string>(),
            }));
            pronouncer.catch(() => (pronouncer = undefined));
        }
        return pronouncer;
    };

    return {
        init: async () => {
            await prepare();
        },
        sing: async (uscore) => {
            const [{ wasmModule, data }, ...dictionaries] = await Promise.all([
                prepare(),
                ...(loadDictionary ? voicesOfUscore(uscore).map((voice) => loadDictionary(voice)) : []),
            ]);
            // Sinsy-NG writes a lot of progress to stderr; the last line is kept for the error message.
            let lastError = "";
            const module = await instantiate(wasmModule, data, (text) => {
                if (text.trim()) lastError = text.trim();
            });
            // Each instance has its own file system, so a fetched dictionary is written into every one that needs it.
            // Two languages can share a dictionary; writing it again is harmless.
            for (const dictionary of dictionaries)
                if (dictionary) module.FS.writeFile(dictionary.path, dictionary.bytes);
            module.FS.writeFile(INPUT_PATH, uscore);
            const result = module.ccall(
                "sinsy_sing_uscore",
                "number",
                ["string", "string", "string"],
                [INPUT_PATH, OUTPUT_PATH, String(SINSY_TEMPO)]
            );
            if (result !== 0) {
                throw new Error(`Sinsy could not sing this part (error ${result})${lastError ? `: ${lastError}` : ""}`);
            }
            // A copy that does not share the instance's memory, so the instance can be dropped.
            return new Uint8Array(module.FS.readFile(OUTPUT_PATH));
        },
        phonemes: async (voice, syllables) => {
            const [{ module, written }, dictionary] = await Promise.all([getPronouncer(), loadDictionary?.(voice)]);
            if (dictionary && !written.has(dictionary.path)) {
                module.FS.writeFile(dictionary.path, dictionary.bytes);
                written.add(dictionary.path);
            }
            return syllables.map((syllable) =>
                String(module.ccall("sinsy_phonemes", "string", ["string", "string"], [voice, syllable]) ?? "")
            );
        },
    };
};
