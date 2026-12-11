import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-audio-pipeline, "Parts are found in the uploaded score" and "Every part's audio is generated" › Generation
// completes (fast lane: fake synthesis, so readiness and errors are checked, not the audio itself).

const CASES = [
    { fixture: "satbShort", parts: ["Soprano", "Alto", "Tenor", "Bass"] },
    {
        fixture: "chordExample",
        parts: ["Piano - chord level 1/3", "Piano - chord level 2/3", "Piano - chord level 3/3"],
    },
] as const;

for (const { fixture, parts } of CASES) {
    test(`uploading ${fixture} lists its parts and generates each one`, async ({ page }) => {
        const errors = collectPageErrors(page);
        const app = new AppPage(page);
        await app.open();

        await app.upload(FIXTURES[fixture]);

        await app.expectPartNames([...parts]);
        await app.waitAllReady();
        for (const part of parts) {
            expect(await app.isGenerating(part), `${part} still generating`).toBe(false);
        }
        expect(errors).toEqual([]);
    });
}
