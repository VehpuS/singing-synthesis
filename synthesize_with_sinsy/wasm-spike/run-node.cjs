// Sings MusicXML or uscore files with the spike's Node build, one fresh module instance per file.
// usage: node --no-experimental-fetch run-node.cjs [--tempo 120] [--uscore] in1 [in2 ...]
//   writes <input>.wasm.wav next to each input. (--no-experimental-fetch: the older Emscripten
//   loader otherwise tries to fetch() the .wasm path under Node 18+.)
const fs = require("fs");
const path = require("path");
const out = path.join(__dirname, "work", "out");
const create = require(path.join(out, "sinsy_node.js"));

const args = process.argv.slice(2);
let tempo = "120", uscore = false;
const inputs = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--tempo") tempo = args[++i];
  else if (args[i] === "--uscore") uscore = true;
  else inputs.push(args[i]);
}
const wasm = new WebAssembly.Module(fs.readFileSync(path.join(out, "sinsy_node.wasm")));

(async () => {
  for (const input of inputs) {
    let last = "";
    // A fresh instance per song: the engine keeps state between calls, so reusing one changes the output.
    const m = await create({
      locateFile: (p) => path.join(out, p),
      printErr: (t) => (last = t),
      print: () => {},
      instantiateWasm: (imports, ok) => { WebAssembly.instantiate(wasm, imports).then((inst) => ok(inst, wasm)); return {}; },
    });
    m.FS.writeFile("/in", fs.readFileSync(input));
    const t0 = performance.now();
    const rc = uscore
      ? m.ccall("sinsy_sing_uscore", "number", ["string", "string", "string"], ["/in", "/out.wav", tempo])
      : m.ccall("sinsy_sing", "number", ["string", "string", "string", "string"], ["/in", "/out.wav", tempo, "en"]);
    const ms = Math.round(performance.now() - t0);
    fs.writeFileSync(`${input}.wasm.wav`, m.FS.readFile("/out.wav"));
    console.log(JSON.stringify({ input, rc, ms, heapMB: Math.round(m.HEAP8.length / 2 ** 20), engine: last }));
  }
})();
