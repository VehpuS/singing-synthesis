import { describe, expect, it, vi } from "vitest";

import { createSinsyEngine, type SinsyModule, type SinsyModuleOptions } from "./sinsyEngine";

// openspec/changes/sinsy-wasm-engine task 4.1 (design Decision 4), with a stand-in for the Emscripten module.
// The real module is sung under Node by scripts/sinsy-smoke.mjs in CI.

const WAV = new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4]);
const DATA = new Uint8Array([9, 8, 7]).buffer;

const setup = ({ result = 0, failFetch = false }: { result?: number; failFetch?: boolean } = {}) => {
    const compiled = { compiled: true } as unknown as WebAssembly.Module;
    const fetch = vi.fn(async (url: string) =>
        failFetch && url === "/sinsy.data"
            ? new Response(null, { status: 503, statusText: "Service Unavailable" })
            : new Response(url === "/sinsy.data" ? DATA : new Uint8Array([0]))
    );
    const compile = vi.fn(async (response: Promise<Response>) => {
        await response;
        return compiled;
    });
    const instances: Array<{ options: SinsyModuleOptions; files: Map<string, unknown>; calls: unknown[][] }> = [];
    const createModule = vi.fn(async (options: SinsyModuleOptions): Promise<SinsyModule> => {
        const instance = { options, files: new Map<string, unknown>(), calls: [] as unknown[][] };
        instances.push(instance);
        return {
            FS: {
                writeFile: (path, data) => void instance.files.set(path, data),
                readFile: () => WAV,
            },
            ccall: (...args) => {
                instance.calls.push(args);
                if (args[0] === "sinsy_phonemes") return `ipa of ${(args[3] as string[]).join(" ")}`;
                options.printErr("NOTE SILLABLES1");
                return result;
            },
        };
    });
    const engine = createSinsyEngine({
        createModule,
        wasmUrl: "/sinsy.wasm",
        dataUrl: "/sinsy.data",
        fetch: fetch as unknown as typeof globalThis.fetch,
        compile,
    });
    return { engine, fetch, compile, createModule, instances, compiled };
};

describe("createSinsyEngine", () => {
    it("sings each part in a fresh instance, from one compiled module and one download of the data", async () => {
        const { engine, fetch, compile, instances } = setup();
        await engine.init();
        const first = await engine.sing("voice en\nnote 960 la 69 0 0 0 0 0");
        const second = await engine.sing("voice en\nnote 960 lo 60 0 0 0 0 0");

        expect(compile).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual(["/sinsy.data", "/sinsy.wasm"]);
        expect(instances).toHaveLength(2);
        expect(instances[0].files.get("/part.uscore")).toBe("voice en\nnote 960 la 69 0 0 0 0 0");
        expect(instances[1].files.get("/part.uscore")).toBe("voice en\nnote 960 lo 60 0 0 0 0 0");
        // Sung at the tempo the uscore was written for.
        expect(instances[0].calls[0]).toEqual([
            "sinsy_sing_uscore",
            "number",
            ["string", "string", "string"],
            ["/part.uscore", "/part.wav", "60"],
        ]);
        expect(first).toEqual(WAV);
        expect(second).toEqual(WAV);
        // The bytes are a copy, not a view of the instance's memory.
        expect(first.buffer).not.toBe(WAV.buffer);
    });

    it("hands each instance its own copy of the fetched data and the files' addresses", async () => {
        const { engine, instances } = setup();
        await engine.sing("voice en");
        await engine.sing("voice en");
        const [a, b] = instances.map(({ options }) => options.getPreloadedPackage("sinsy_wasm.data", DATA.byteLength));
        expect(new Uint8Array(a)).toEqual(new Uint8Array(DATA));
        expect(a).not.toBe(b);
        expect(a).not.toBe(DATA);
        expect(instances[0].options.locateFile("sinsy_wasm.wasm")).toBe("/sinsy.wasm");
        expect(instances[0].options.locateFile("sinsy_wasm.data")).toBe("/sinsy.data");
    });

    it("instantiates the compiled module rather than compiling again", async () => {
        const { engine, instances, compiled } = setup();
        await engine.sing("voice en");
        const instance = { exports: {} } as WebAssembly.Instance;
        const instantiate = vi.spyOn(WebAssembly, "instantiate").mockResolvedValue(instance as never);
        const done = vi.fn();
        instances[0].options.instantiateWasm({}, done);
        await vi.waitFor(() => expect(done).toHaveBeenCalledWith(instance, compiled));
        expect(instantiate).toHaveBeenCalledWith(compiled, {});
        instantiate.mockRestore();
    });

    it("rejects with Sinsy's last message when it cannot sing", async () => {
        const { engine } = setup({ result: 1 });
        await expect(engine.sing("voice en")).rejects.toThrow(
            "Sinsy could not sing this part (error 1): NOTE SILLABLES1"
        );
    });

    it("rejects when the engine cannot be downloaded, and tries again on the next call", async () => {
        const { engine, fetch } = setup({ failFetch: true });
        await expect(engine.init()).rejects.toThrow("Failed to fetch /sinsy.data: 503 Service Unavailable");
        await expect(engine.sing("voice en")).rejects.toThrow("503");
        expect(fetch.mock.calls.filter(([url]) => url === "/sinsy.data")).toHaveLength(2);
    });

    it("writes the dictionary a part's language needs into its instance before singing (sinsy-languages 3.2)", async () => {
        const { instances, createModule } = setup();
        const loadDictionary = vi.fn(async (voice: string) =>
            voice === "he" ? { path: "/espeak-ng-data/he_dict", bytes: new Uint8Array([5]) } : undefined
        );
        const engine = createSinsyEngine({
            createModule,
            wasmUrl: "/sinsy.wasm",
            dataUrl: "/sinsy.data",
            fetch: (async (url: string) =>
                new Response(url.endsWith(".data") ? DATA : new Uint8Array([0]))) as typeof fetch,
            compile: async () => ({}) as WebAssembly.Module,
            loadDictionary,
        });
        await engine.sing("voice he\nnote 960 la 69 0 0 0 0 0");
        await engine.sing("voice en\nnote 960 la 69 0 0 0 0 0");
        expect(loadDictionary.mock.calls).toEqual([["he"], ["en"]]);
        expect(instances[0].files.get("/espeak-ng-data/he_dict")).toEqual(new Uint8Array([5]));
        expect([...instances[0].files.keys()]).toEqual(["/espeak-ng-data/he_dict", "/part.uscore"]);
        expect(instances[1].files.has("/espeak-ng-data/he_dict")).toBe(false);
    });

    it("writes every dictionary a uscore with words in other languages needs (sinsy-languages 5.4)", async () => {
        const { instances, createModule } = setup();
        const loadDictionary = vi.fn(async (voice: string) =>
            voice === "en"
                ? undefined
                : { path: `/espeak-ng-data/${voice}_dict`, bytes: new Uint8Array([voice.length]) }
        );
        const engine = createSinsyEngine({
            createModule,
            wasmUrl: "/sinsy.wasm",
            dataUrl: "/sinsy.data",
            fetch: (async (url: string) =>
                new Response(url.endsWith(".data") ? DATA : new Uint8Array([0]))) as typeof fetch,
            compile: async () => ({}) as WebAssembly.Module,
            loadDictionary,
        });
        await engine.sing(
            "voice en\nnote 960 la 69 0 0 0 0 0\nvoice he\nnote 960 לָה 69 0 0 0 0 0\nvoice ja\nvoice en"
        );
        expect(loadDictionary.mock.calls).toEqual([["en"], ["he"], ["ja"]]);
        expect([...instances[0].files.keys()]).toEqual([
            "/espeak-ng-data/he_dict",
            "/espeak-ng-data/ja_dict",
            "/part.uscore",
        ]);
    });

    it("answers pronunciations from one instance for the session, writing each dictionary into it once", async () => {
        const { instances, createModule } = setup();
        const loadDictionary = vi.fn(async (voice: string) =>
            voice === "en" ? undefined : { path: `/espeak-ng-data/${voice}_dict`, bytes: new Uint8Array([1]) }
        );
        const engine = createSinsyEngine({
            createModule,
            wasmUrl: "/sinsy.wasm",
            dataUrl: "/sinsy.data",
            fetch: (async (url: string) =>
                new Response(url.endsWith(".data") ? DATA : new Uint8Array([0]))) as typeof fetch,
            compile: async () => ({}) as WebAssembly.Module,
            loadDictionary,
        });
        expect(await engine.phonemes("he", ["שָׁ", "לוֹם"])).toEqual(["ipa of he שָׁ", "ipa of he לוֹם"]);
        expect(await engine.phonemes("he", ["לָה"])).toEqual(["ipa of he לָה"]);
        expect(await engine.phonemes("es", ["can"])).toEqual(["ipa of es can"]);
        expect(await engine.phonemes("en", ["la"])).toEqual(["ipa of en la"]);
        expect(instances).toHaveLength(1);
        expect([...instances[0].files.keys()]).toEqual(["/espeak-ng-data/he_dict", "/espeak-ng-data/es_dict"]);
        expect(instances[0].calls[0]).toEqual(["sinsy_phonemes", "string", ["string", "string"], ["he", "שָׁ"]]);
        expect(loadDictionary.mock.calls).toEqual([["he"], ["he"], ["es"], ["en"]]);
    });

    it("rejects pronunciations in a language whose dictionary can't be loaded", async () => {
        const { createModule } = setup();
        const engine = createSinsyEngine({
            createModule,
            wasmUrl: "/sinsy.wasm",
            dataUrl: "/sinsy.data",
            fetch: (async (url: string) =>
                new Response(url.endsWith(".data") ? DATA : new Uint8Array([0]))) as typeof fetch,
            compile: async () => ({}) as WebAssembly.Module,
            loadDictionary: async () => {
                throw new Error("Failed to fetch /assets/he_dict.gz: 503 Service Unavailable");
            },
        });
        await expect(engine.phonemes("he", ["שָׁ"])).rejects.toThrow("Failed to fetch");
    });

    it("fails a part whose language can't be loaded, without starting an instance", async () => {
        const { createModule } = setup();
        const engine = createSinsyEngine({
            createModule,
            wasmUrl: "/sinsy.wasm",
            dataUrl: "/sinsy.data",
            fetch: (async (url: string) =>
                new Response(url.endsWith(".data") ? DATA : new Uint8Array([0]))) as typeof fetch,
            compile: async () => ({}) as WebAssembly.Module,
            loadDictionary: async () => {
                throw new Error("Failed to fetch /assets/he_dict.gz: 503 Service Unavailable");
            },
        });
        await expect(engine.sing("voice he\nnote 960 la 69 0 0 0 0 0")).rejects.toThrow("Failed to fetch");
        expect(createModule).not.toHaveBeenCalled();
    });
});
