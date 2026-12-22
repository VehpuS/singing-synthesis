import { expect, test, type Page } from "@playwright/test";

import { collectPageErrors } from "./helpers/page-errors";
import { stubModelContext } from "./helpers/model-context";
import { AppPage } from "./pages/app";

// Spec: agent-tools (openspec/changes/agent-access, task 3.7). With a stand-in for WebMCP's `document.modelContext`,
// an agent's calls change the page through the same controls a person uses, and each call answers once the page shows
// the result. Fast lane: fake synthesis, every browser and viewport.

interface Summary {
    parts: Array<{ part: string; voice: string; status: string; muted: boolean }>;
}

const start = async (page: Page) => {
    await stubModelContext(page);
    const app = new AppPage(page);
    await app.open();
    await expect.poll(() => app.agentToolNames()).toEqual(["load_musicxml", "load_sample", "load_score_from_url"]);
    return app;
};

test("an agent loads the Hebrew demo, and the page shows it sung by the default voice", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = await start(page);

    const result = await app.callAgentTool("load_sample", { sample: "language-he" });

    expect(result.isError, result.text).toBe(false);
    expect((result.value as Summary).parts).toMatchObject([{ part: "Melody", voice: "air", status: "ready" }]);
    await app.expectPartNames(["Melody"]);
    expect(await app.voice("Melody")).toBe("air");
    await app.waitReady("Melody", 1_000);
    await expect.poll(() => app.agentToolNames()).toContain("update_parts");
    expect(errors).toEqual([]);
});

test("an agent switches a choir part to Sinsy, and the call answers once the part is sung", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = await start(page);
    await app.callAgentTool("load_sample", { sample: "satb-short" });

    const result = await app.callAgentTool("update_parts", { parts: [{ part: "Bass", voice: "sinsy" }] });

    expect(result.isError, result.text).toBe(false);
    expect((result.value as Summary).parts[3]).toMatchObject({ part: "Bass", voice: "sinsy", status: "ready" });
    // Answered after the page caught up: the Voice control and the card already agree.
    expect(await app.voice("Bass")).toBe("sinsy");
    await app.waitReady("Bass", 1_000);
    for (const part of ["Soprano", "Alto", "Tenor"]) expect(await app.voice(part)).toBe("air");
    expect(errors).toEqual([]);
});

test("an agent mutes the alto: the Mute button is pressed and the page stays where it was", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = await start(page);
    await app.callAgentTool("load_sample", { sample: "satb-short" });
    await app.waitAllReady();
    const scoreShown = await app.scorePane().isVisible();
    const scroll = await page.evaluate(() => window.scrollY);

    const result = await app.callAgentTool("update_parts", { parts: [{ part: "alto", muted: true }] });

    expect(result.isError, result.text).toBe(false);
    expect(await app.isPressed("Alto", "Mute")).toBe(true);
    expect(await app.partStatus("Alto")).toBe("Muted");
    expect(await app.scorePane().isVisible()).toBe(scoreShown);
    expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
    expect(errors).toEqual([]);
});

test("an agent plays and pauses the score once the user has used the page", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = await start(page);
    await app.callAgentTool("load_sample", { sample: "satb-short" });
    await app.waitAllReady();
    // Browsers start sound only after the user has pressed something on the page.
    await app.pressTitle();

    const played = await app.callAgentTool("control_playback", { action: "play" });
    expect(played.isError, played.text).toBe(false);
    expect(played.value).toMatchObject({ state: "playing" });
    expect(await app.isPlaying()).toBe(true);

    const paused = await app.callAgentTool("control_playback", { action: "pause" });
    expect(paused.value).toMatchObject({ state: "paused" });
    expect(await app.isPlaying()).toBe(false);
    expect(errors).toEqual([]);
});

test("without WebMCP the page registers nothing and works as before", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    expect(await page.evaluate(() => "modelContext" in document)).toBe(false);
    await app.trySample();
    await app.waitAllReady();
    expect(errors).toEqual([]);
});
