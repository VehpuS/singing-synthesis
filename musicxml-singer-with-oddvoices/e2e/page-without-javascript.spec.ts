import { expect, test, type Page } from "@playwright/test";

import { axeViolations } from "./helpers/axe";
import { AppPage } from "./pages/app";

// Spec: agent-discovery, "The page describes the app without JavaScript" (openspec/changes/agent-access, task 2.3).
// A reader that runs no JavaScript, a crawler or a fetch tool, gets a plain description of the app inside #root;
// people see it only while the app loads, and the app replaces it.

const description = (page: Page) => page.locator("#root > main.agent-docs");

test.describe("with JavaScript off", () => {
    test.use({ javaScriptEnabled: false });

    test("the page describes the app and says it needs JavaScript", async ({ page }) => {
        await page.goto("./");
        await expect(page.getByRole("heading", { level: 1, name: "MusicXML Singer" })).toBeVisible();
        await expect(page.getByRole("heading", { level: 2, name: "Features" })).toBeVisible();
        await expect(page.getByRole("heading", { level: 2, name: "How to use it" })).toBeVisible();
        for (const name of ["About MusicXML Singer", "Using MusicXML Singer", "For agents"]) {
            await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
        }
    });
});

// Playwright turns scripts off without telling the HTML parser, so <noscript> isn't shown there as it is in a browser
// with JavaScript off; this checks what the page serves for such a browser instead.
test("a browser without JavaScript is told the app needs it, in place of the loading line", async ({ request }) => {
    const html = await (await request.get("./")).text();
    const served = html.match(/<main class="agent-docs">[\s\S]*?<\/main>/)?.[0] ?? "";
    expect(served).toMatch(/<noscript><p[^>]*>The app needs JavaScript\./);
    expect(html).toContain("<noscript><style>#root .agent-docs-loading { display: none; }</style></noscript>");
});

test("each of the description's links to the site's own files loads", async ({ request }) => {
    const html = await (await request.get("./")).text();
    const served = html.match(/<main class="agent-docs">[\s\S]*?<\/main>/)?.[0] ?? "";
    const local = [...served.matchAll(/href="([^"]+)"/g)].map((match) => match[1]).filter((href) => !/^https?:/.test(href));
    expect(local.length, "the served description links the site's own files").toBeGreaterThan(0);
    for (const href of local) expect((await request.get(href)).status(), href).toBe(200);
});

test.describe("while the app hasn't started", () => {
    // Stop the app's module so the description stays, as on a slow phone or when a script fails to load.
    test.beforeEach(async ({ page }) => {
        await page.route("**/src/main.tsx", (route) => route.abort());
    });

    for (const scheme of ["light", "dark"] as const) {
        test(`the description has no axe violations and doesn't scroll sideways (${scheme})`, async ({ page }) => {
            await page.emulateMedia({ colorScheme: scheme });
            await page.goto("./");
            await expect(description(page)).toBeVisible();
            await expect(page.getByText("The app is loading.")).toBeVisible();
            expect(await axeViolations(page)).toEqual([]);
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(overflow).toBeLessThanOrEqual(0);
        });
    }
});

test("the app replaces the description once it starts", async ({ page }) => {
    await new AppPage(page).open();
    await expect(description(page)).toHaveCount(0);
    await expect(page.getByText("The app is loading.")).toHaveCount(0);
});
