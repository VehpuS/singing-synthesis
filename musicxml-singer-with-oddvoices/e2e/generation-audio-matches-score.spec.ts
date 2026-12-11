import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";

import { ALL_SCORES } from "./fixtures/index";
import { checkPartAudio, parseWav } from "./helpers/audio-analysis";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-audio-pipeline, "Every part's audio is generated" (every fixture completes without errors) and
// "Generated audio matches the score" (length, audible notes, silent rests, pitch). Full lane: real synthesis.
// Thresholds and why: AUDIO_THRESHOLDS in helpers/audio-analysis.ts and "Audio checks" in e2e/README.md.

/**
 * Scores that fail for a known product reason, with where it is tracked. Playwright reports a listed score once it
 * passes: remove it from the list then.
 */
const KNOWN_FAILURES: Record<string, string> = {
    "chord-example-2.xml":
        "no lyrics, so the converter emits no notes and every part is silent (e2e-browser-tests F.5)",
    "tempo-example.xml": "no lyrics, so the converter emits no notes and every part is silent (e2e-browser-tests F.5)",
    "two-voices.musicxml": "each voice is listed twice and voice 2's words run together (e2e-browser-tests F.11, F.12)",
};

for (const [name, path] of Object.entries(ALL_SCORES)) {
    test(`${name}: every part generates and sounds like its score @full`, async ({ page }) => {
        test.fail(name in KNOWN_FAILURES, KNOWN_FAILURES[name]);
        const errors = collectPageErrors(page);
        const app = new AppPage(page);
        await app.open();
        await app.upload(path);
        const parts = await app.partNames();
        expect(parts.length, "parts found").toBeGreaterThan(0);
        await app.waitAllReady(150_000);

        const problems: string[] = [];
        const audioByJson = new Map<string, { part: string; hash: string }>();
        for (const part of parts) {
            const wavBytes = await readFile((await (await app.downloadAudio(part)).path())!);
            const json = JSON.parse(await readFile((await (await app.downloadJson(part)).path())!, "utf8"));
            problems.push(...checkPartAudio(parseWav(wavBytes), json).map((p) => `${part}: ${p}`));
            audioByJson.set(JSON.stringify(json.events), {
                part,
                hash: createHash("sha256").update(wavBytes).digest("hex"),
            });
        }
        // Parts with different notes must not produce identical audio.
        const byHash = new Map<string, string[]>();
        for (const { part, hash } of audioByJson.values()) byHash.set(hash, [...(byHash.get(hash) ?? []), part]);
        for (const same of byHash.values()) {
            if (same.length > 1) problems.push(`${same.join(", ")}: different notes but identical audio`);
        }

        expect(problems, "audio problems").toEqual([]);
        expect(errors).toEqual([]);
    });
}
