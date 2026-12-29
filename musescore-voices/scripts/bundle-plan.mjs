// Bundles the app's lyrics code (src/musescoreVoices/singer.ts) into the one script that the singer runs in QuickJS.
// Uses the app's own esbuild, which comes with Vite: run `npm ci` in musicxml-singer-with-oddvoices first.
//   node scripts/bundle-plan.mjs <out.js>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const app = fileURLToPath(new URL("../../musicxml-singer-with-oddvoices/", import.meta.url));
const { build } = createRequire(`${app}package.json`)("esbuild");

await build({
    entryPoints: [`${app}src/musescoreVoices/singer.ts`],
    outfile: process.argv[2],
    bundle: true,
    format: "iife",
    target: "es2022",
    charset: "utf8",
});
