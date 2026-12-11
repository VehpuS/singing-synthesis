// Fails if a production build contains the fake synthesizer used by the browser tests.
// Usage: node scripts/check-no-fake-client.mjs [distDir]   (default: dist)
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const MARKER = "__fake_oddvoices_synthesis__";
const distDir = process.argv[2] ?? "dist";

const files = (dir) =>
    readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? files(path) : [path];
    });

const scripts = files(distDir).filter((path) => /\.(m?js|html)$/.test(path));
if (scripts.length === 0) {
    console.error(`No built scripts found in ${distDir}; build first.`);
    process.exit(2);
}
const offenders = scripts.filter((path) => readFileSync(path, "utf8").includes(MARKER));
if (offenders.length > 0) {
    console.error(`The fake synthesis client was bundled into: ${offenders.join(", ")}`);
    process.exit(1);
}
console.log(`OK: no fake synthesis client in ${scripts.length} built scripts under ${distDir}.`);
