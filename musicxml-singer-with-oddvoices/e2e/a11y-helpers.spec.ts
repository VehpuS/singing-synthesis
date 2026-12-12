import { expect, test } from "@playwright/test";

import { axeViolations } from "./helpers/axe";
import { targetProblems } from "./helpers/targets";

// Self-test of the accessibility helpers (accessible-part-mixer-controls 2.1) on fixed pages, so a scenario that
// finds nothing can be trusted to find something when it is there.

const page = (body: string) =>
    `<!DOCTYPE html><html lang="en"><head><title>Helpers</title><style>
    button{min-width:44px;min-height:44px;margin:4px}.small{min-width:0;min-height:0;width:24px;height:24px}
    .over{position:absolute;left:8px;top:8px}</style></head><body><main>${body}</main></body></html>`;

test("the axe helper names an unlabeled icon button, and passes a labeled one", async ({ page: browser }, testInfo) => {
    test.skip(!testInfo.project.name.endsWith("desktop"), "the page is the same everywhere");
    await browser.setContent(
        page(`<button type="button"><svg width="20" height="20" aria-hidden="true"></svg></button>`)
    );
    expect(await axeViolations(browser)).toEqual(["button-name (critical): button"]);
    await browser.setContent(
        page(`<button type="button" aria-label="Mute Alto"><svg width="20" height="20"></svg></button>`)
    );
    expect(await axeViolations(browser)).toEqual([]);
});

test("the target helper reports small and overlapping controls, and skips links in running text", async ({
    page: browser,
}, testInfo) => {
    test.skip(!testInfo.project.name.endsWith("desktop"), "the page is the same everywhere");
    await browser.setContent(
        page(`<button type="button">Play</button><button type="button" class="small" aria-label="Tiny">x</button>
        <p>Read the <a href="#licence">licence</a> first.</p>`)
    );
    expect(await targetProblems(browser)).toEqual(["Tiny: 24 × 24 px"]);
    await browser.setContent(
        page(`<button type="button">Play</button><button type="button" class="over" aria-label="On top">x</button>`)
    );
    expect(await targetProblems(browser)).toEqual(["Play overlaps On top"]);
    await browser.setContent(page(`<button type="button">Play</button><button type="button">Stop</button>`));
    expect(await targetProblems(browser)).toEqual([]);
});
