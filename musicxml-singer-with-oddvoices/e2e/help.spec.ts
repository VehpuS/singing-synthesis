import { expect, test, type Page } from "@playwright/test";

import { axeViolations } from "./helpers/axe";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: user-guide, "The app has a Help guide for people" and "Deep links open the guide" (task 1.2). Runs in every
// viewport project: full screen with Close at the top on phones, a paper dialog on desktop.

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 900 || (page.viewportSize()?.height ?? 0) < 500;

/** Whether anything scrolls sideways: the page, or the guide outside the phoneme table's own box. */
const scrollsSideways = (page: Page) =>
    page.evaluate(() => {
        const root = document.scrollingElement!;
        if (root.scrollWidth > root.clientWidth + 1) return "page";
        const content = document.querySelector<HTMLElement>('[role="dialog"] .MuiDialogContent-root');
        if (content && content.scrollWidth > content.clientWidth + 1) return "guide";
        return "";
    });

test("Help in the top bar opens the guide, and Close gives focus back", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    const button = page.getByRole("button", { name: "Help", exact: true });
    await button.click();
    // Named exactly "Help": on phones Close once sat inside the title, and the dialog was named "Help Close".
    const dialog = page.getByRole("dialog", { name: "Help", exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { level: 2, name: "Help", exact: true })).toBeFocused();
    await expect(dialog.getByRole("navigation", { name: "Help sections" }).getByRole("link")).toHaveCount(10);
    // The section list sits in columns where there is room: on desktop its ten links take at most four rows.
    const links = dialog.getByRole("navigation", { name: "Help sections" }).getByRole("link");
    const tops = new Set(
        await links.evaluateAll((elements) =>
            elements.map((element) => Math.round(element.getBoundingClientRect().top))
        )
    );
    if (!isPhone(page)) expect(tops.size).toBeLessThanOrEqual(4);
    if (isPhone(page)) {
        const box = await dialog.boundingBox();
        expect(box?.width).toBe(page.viewportSize()?.width);
    }
    expect(await scrollsSideways(page)).toBe("");
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
    expect(errors).toEqual([]);
});

test("a section link moves focus to its heading", async ({ page }) => {
    const app = new AppPage(page);
    await app.open();
    await page.getByRole("button", { name: "Help", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Help", exact: true });
    await dialog
        .getByRole("navigation", { name: "Help sections" })
        .getByRole("link", { name: "Save your parts" })
        .click();
    const heading = dialog.getByRole("heading", { name: "Save your parts" });
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport();
});

test("How it works in the empty state opens the guide", async ({ page }) => {
    const app = new AppPage(page);
    await app.open();
    await page.getByRole("button", { name: "How it works" }).click();
    await expect(page.getByRole("dialog", { name: "Help", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Help", exact: true })).toBeHidden();
    await expect(page.getByRole("button", { name: "How it works" })).toBeFocused();
});

test("Support human artists in the empty state opens the guide at that section", async ({ page }) => {
    const app = new AppPage(page);
    await app.open();
    await page.getByRole("link", { name: "Support human artists" }).click();
    const dialog = page.getByRole("dialog", { name: "Help", exact: true });
    await expect(dialog.getByRole("heading", { name: "Better voices that pay their singers" })).toBeFocused();
    expect(await scrollsSideways(page)).toBe("");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(new URL(page.url()).hash).toBe("");
});

test("#help-languages opens the guide at that section, and closing takes the hash off", async ({ page }) => {
    await page.goto("./#help-languages");
    const dialog = page.getByRole("dialog", { name: "Help", exact: true });
    await expect(dialog.getByRole("heading", { name: "Lyrics and languages" })).toBeFocused({ timeout: 20_000 });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(new URL(page.url()).hash).toBe("");
});

test("?sample= and #help work together", async ({ page }) => {
    const app = new AppPage(page);
    await page.goto("./?sample=satb-short#help");
    await expect(page.getByRole("dialog", { name: "Help", exact: true })).toBeVisible({ timeout: 20_000 });
    await page.keyboard.press("Escape");
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    expect(new URL(page.url()).search).toBe("?sample=satb-short");
});

// Here rather than in a11y-axe.spec.ts, whose one long test per scheme was already close to its 30 s limit on WebKit.
for (const scheme of ["light", "dark"] as const) {
    test(`the open guide has no axe violations (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        const app = new AppPage(page);
        await app.open();
        await page.getByRole("button", { name: "Help", exact: true }).click();
        const dialog = page.getByRole("dialog", { name: "Help", exact: true });
        await expect(dialog.getByRole("heading", { level: 2, name: "Help", exact: true })).toBeFocused();
        // Mid-fade text is partly transparent, and axe would report its contrast.
        await page.waitForFunction(() =>
            document.getAnimations().every((animation) => {
                const target = (animation.effect as KeyframeEffect | null)?.target;
                return animation.playState !== "running" || !target?.closest(".MuiModal-root");
            })
        );
        expect(await axeViolations(page)).toEqual([]);
    });
}
