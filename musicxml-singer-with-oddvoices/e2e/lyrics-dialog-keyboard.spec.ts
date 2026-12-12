import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: part-cards, "Lyrics are edited in a dialog", and ui-accessibility, "Dialogs manage focus"
// (accessible-part-mixer-controls 4.2): Save closes the dialog, returns focus to the part's menu button and regenerates
// the part; Escape closes it the same way; and on a phone with the on-screen keyboard up the field and Save stay in
// view. The keyboard is simulated by shrinking the viewport to its upper half, as the page does with
// `interactive-widget=resizes-content`.

test("Save regenerates the part and returns focus to its menu button; Escape closes without saving", async ({
    page,
}) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    const menuButton = app.part("Tenor").getByRole("button", { name: "More actions for Tenor" });

    // Escape: nothing kept, focus back on the menu button.
    const field = await app.openLyricsEditor("Tenor");
    await expect(field).toBeFocused();
    const original = await field.inputValue();
    await field.fill("not kept");
    await page.keyboard.press("Escape");
    await expect(app.lyricsDialog("Tenor")).toBeHidden();
    await expect(menuButton).toBeFocused();
    expect(await app.lyrics("Tenor")).toBe(original);

    // Save: the part regenerates with the new lyrics, focus back on the menu button.
    await (await app.openLyricsEditor("Tenor")).fill("la la la la");
    await app.lyricsDialog("Tenor").getByRole("button", { name: "Save" }).click();
    await expect(app.lyricsDialog("Tenor")).toBeHidden();
    await expect(menuButton).toBeFocused();
    await app.waitReady("Tenor");
    expect(await app.lyrics("Tenor")).toBe("la la la la");
    expect(errors).toEqual([]);
});

test("with the on-screen keyboard up on a phone, the field's caret line and Save stay in view", async ({
    page,
}, testInfo) => {
    test.skip(!testInfo.project.name.endsWith("phone-portrait"), "an on-screen keyboard in portrait");
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    const field = await app.openLyricsEditor("Bass");
    await field.fill(Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join("\n"));
    await page.keyboard.press("Control+End");
    const viewport = page.viewportSize()!;
    // The keyboard covers the lower half: the page resizes to the upper half.
    await page.setViewportSize({ width: viewport.width, height: Math.round(viewport.height / 2) });
    const visibleHeight = Math.round(viewport.height / 2);

    const save = app.lyricsDialog("Bass").getByRole("button", { name: "Save" });
    const saveBox = (await save.boundingBox())!;
    expect(saveBox.y, "Save starts in view").toBeGreaterThanOrEqual(0);
    expect(saveBox.y + saveBox.height, "Save ends in view").toBeLessThanOrEqual(visibleHeight);

    // The caret is on the last line; that line is inside the field's visible part, above the actions.
    const caret = await field.evaluate((textarea: HTMLTextAreaElement) => {
        const style = getComputedStyle(textarea);
        const lineHeight = parseFloat(style.lineHeight);
        const box = textarea.getBoundingClientRect();
        const scroller = textarea.closest(".MuiDialogContent-root")!.getBoundingClientRect();
        // The caret line's bottom edge on screen: the textarea grows with its text, so the dialog content scrolls.
        const lineBottom = box.bottom - parseFloat(style.paddingBottom);
        return { top: lineBottom - lineHeight, bottom: lineBottom, viewTop: scroller.top, viewBottom: scroller.bottom };
    });
    expect(caret.top, "caret line below the top of the dialog's content").toBeGreaterThanOrEqual(caret.viewTop - 1);
    expect(caret.bottom, "caret line above the actions").toBeLessThanOrEqual(caret.viewBottom + 1);
    expect(caret.bottom).toBeLessThanOrEqual(saveBox.y);
});
