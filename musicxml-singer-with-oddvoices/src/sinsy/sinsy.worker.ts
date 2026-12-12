// Runs the Sinsy WebAssembly module off the main thread (openspec/changes/sinsy-wasm-engine, design Decision 4).
// The worker is started only when a part first uses the Sinsy voice, so nobody else downloads the engine.

// @ts-expect-error - Built by `npm run build-sinsy` (src/sinsy/cpp/Makefile); git-ignored
import createSinsyModule from "./js/sinsy_wasm.mjs";
import wasmUrl from "./js/sinsy_wasm.wasm?url";
import dataUrl from "./js/sinsy_wasm.data?url";

import { createSinsyEngine, type SinsyModuleFactory } from "./sinsyEngine";
import { createDictionaryLoader } from "./sinsyDictionaries";
import type { SinsyWorkerRequest, SinsyWorkerResponse } from "./workerProtocol";

// Every other language's dictionary, as an asset URL; a dictionary is downloaded only when a part is sung in it.
const dictionaryUrls = import.meta.glob<string>("./espeak-ng-dicts/*_dict.gz", { query: "?url", import: "default" });
const loadDictionary = createDictionaryLoader({
    urlFor: (dictionary) => dictionaryUrls[`./espeak-ng-dicts/${dictionary}_dict.gz`]?.(),
});

const engine = createSinsyEngine({
    createModule: createSinsyModule as SinsyModuleFactory,
    wasmUrl,
    dataUrl,
    loadDictionary,
});

const reply = (response: SinsyWorkerResponse, transfer: Transferable[] = []) => {
    self.postMessage(response, { transfer });
};

self.onmessage = async (event: MessageEvent<SinsyWorkerRequest>) => {
    const request = event.data;
    try {
        switch (request.type) {
            case "init":
                await engine.init();
                reply({ id: request.id, ok: true });
                break;
            case "sing": {
                const wav = await engine.sing(request.uscore);
                reply({ id: request.id, ok: true, wav: wav.buffer as ArrayBuffer }, [wav.buffer]);
                break;
            }
        }
    } catch (e) {
        reply({ id: request.id, ok: false, error: e instanceof Error ? e.message : String(e) });
    }
};
