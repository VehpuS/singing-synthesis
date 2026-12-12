import { expect, test, type Page } from "@playwright/test";

import { SINSY_CALLS } from "../src/sinsy/fakeSinsyClient";
import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: sinsy-wasm-engine (task 5.2). Choosing "sinsy" for one part regenerates only that part, and Sinsy is not
// started before a part chooses it. Runs in both lanes (@both): the fast lane's fake Sinsy logs its calls, and the
// full lane fetches the real module and worker, so "Sinsy was used" is either of the two.

const PARTS = ["Soprano", "Alto", "Tenor", "Bass"];

/** What Sinsy has done so far: the fake's calls (fast lane) and the requests for the real module or worker (full lane). */
const watchSinsy = (page: Page) => {
    const requests: string[] = [];
    page.on("request", (request) => {
        if (/sinsy_wasm|sinsy\.worker/.test(request.url())) requests.push(request.url());
    });
    return async () => [
        ...requests,
        ...(await page.evaluate((key) => (globalThis as unknown as Record<string, string[] | undefined>)[key] ?? [], SINSY_CALLS)),
    ];
};

test("choosing sinsy for the bass regenerates only the bass, and Sinsy starts only then @both", async ({ page }) => {
    const errors = collectPageErrors(page);
    const sinsyActivity = watchSinsy(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady(150_000);
    const before = Object.fromEntries(await Promise.all(PARTS.map(async (part) => [part, await app.playedAudioSha256(part)])));
    expect(await sinsyActivity(), "no Sinsy before a part chooses it").toEqual([]);

    await app.setVoice("Bass", "sinsy");

    await expect.poll(() => app.voice("Bass")).toBe("sinsy");
    await expect.poll(() => app.playedAudioSha256("Bass"), { timeout: 120_000 }).not.toBe(before.Bass);
    await app.waitReady("Bass");
    expect((await sinsyActivity()).length, "Sinsy was used for the bass").toBeGreaterThan(0);
    for (const part of ["Soprano", "Alto", "Tenor"]) {
        await app.waitReady(part);
        expect(await app.playedAudioSha256(part), `${part} keeps its audio`).toBe(before[part]);
        expect(await app.voice(part), `${part} keeps its voice`).toBe("air");
    }
    expect(errors).toEqual([]);
});
