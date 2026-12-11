import { expect, type Download, type Locator, type Page } from "@playwright/test";

/**
 * The one place browser scenarios learn how to drive the app. Scenarios call these methods and
 * never use selectors directly, so when a UI change renames or moves a control only this file
 * changes, and its diff shows which user-facing names changed.
 *
 * Locate by role and accessible name. Where today's UI gives a control no usable name, the
 * workaround is kept here and listed in e2e/README.md ("Naming gaps in today's UI").
 */
export class AppPage {
    constructor(readonly page: Page) {}

    async open() {
        // Relative to the project's baseURL, which may include a base path (/singing-synthesis/ in base-path.spec.ts).
        await this.page.goto("./");
        await expect(this.uploadInput).toBeAttached();
    }

    // --- Upload -------------------------------------------------------------------------------

    /** The file input behind the "Upload file" button (visually hidden, so set files directly). */
    private get uploadInput(): Locator {
        return this.page.locator('input[type="file"]');
    }

    async upload(filePath: string) {
        await this.uploadInput.setInputFiles(filePath);
    }

    // --- Parts --------------------------------------------------------------------------------

    /**
     * Part names as shown, e.g. "Soprano" or "Piano - chord level 1/3". Today each part shows a
     * "Part N" heading followed by its name heading; there is no part container landmark.
     */
    async partNames(): Promise<string[]> {
        const partNumberHeadings = this.page.getByRole("heading", { name: /^Part \d+$/ });
        await expect(partNumberHeadings.first()).toBeVisible();
        const names: string[] = [];
        for (const heading of await partNumberHeadings.all()) {
            // The name heading is the next heading after "Part N".
            const nameHeading = heading.locator(
                "xpath=following::*[self::h1 or self::h2 or self::h3 or self::h4 or self::h5 or self::h6][1]"
            );
            names.push((await nameHeading.innerText()).trim());
        }
        return names;
    }

    async expectPartNames(expected: string[]) {
        await expect.poll(() => this.partNames()).toEqual(expected);
    }

    /** The region of the page that belongs to one part. */
    part(name: string): Locator {
        const nameHeading = this.page.getByRole("heading", { name, exact: true });
        // Today: the smallest ancestor that also holds that part's "Lyrics" accordion.
        return nameHeading.locator('xpath=ancestor::div[.//h6[normalize-space()="Lyrics"]][1]');
    }

    /** Wait until the part's audio is generated (its audio download becomes available). */
    async waitReady(name: string, timeout?: number) {
        await expect(this.part(name).getByRole("link", { name: "Download Audio (.wav)" })).toBeVisible({ timeout });
    }

    async waitAllReady(timeout?: number) {
        for (const name of await this.partNames()) {
            await this.waitReady(name, timeout);
        }
    }

    async isGenerating(name: string): Promise<boolean> {
        return this.part(name).getByText("Generating audio output...").isVisible();
    }

    // --- Transport ----------------------------------------------------------------------------

    /** Today's transport is a toggle group whose buttons are named "italic", "underlined", "color". */
    private get transport(): Locator {
        return this.page.getByRole("group", { name: "text formatting" });
    }

    async play() {
        await this.transport.getByRole("button", { name: "italic", exact: true }).click();
    }

    async pause() {
        await this.transport.getByRole("button", { name: "underlined", exact: true }).click();
    }

    async stop() {
        // Both Stop and "Jump to" are named "color"; Stop comes first.
        await this.transport.getByRole("button", { name: "color", exact: true }).first().click();
    }

    async seek(seconds: number) {
        await this.transport.getByRole("spinbutton", { name: "Enter time in seconds" }).fill(String(seconds));
        await this.transport.getByRole("button", { name: "color", exact: true }).nth(1).click();
    }

    /**
     * The playback position of every part, in seconds. Today each part has its own <audio>
     * element; the multitrack change replaces this with the engine's single position.
     */
    async partPositions(): Promise<number[]> {
        return this.page
            .locator("audio")
            .evaluateAll((elements) => elements.map((element) => (element as HTMLAudioElement).currentTime));
    }

    async isPlaying(): Promise<boolean> {
        return this.page
            .locator("audio")
            .evaluateAll((elements) => elements.some((element) => !(element as HTMLAudioElement).paused));
    }

    // --- Mix (not in today's UI) --------------------------------------------------------------

    async solo(name: string): Promise<never> {
        throw new Error(`Solo is not in this UI yet (part "${name}"); added by multitrack-web-audio-playback.`);
    }

    async mute(name: string): Promise<never> {
        throw new Error(`Mute is not in this UI yet (part "${name}"); added by multitrack-web-audio-playback.`);
    }

    // --- Downloads ----------------------------------------------------------------------------

    /**
     * SHA-256 (hex) of the audio the app plays for a part. Today that is the part's <audio> source; the multitrack
     * change replaces this with the engine's loaded bytes.
     */
    async playedAudioSha256(name: string): Promise<string> {
        return this.part(name)
            .locator("audio")
            .evaluate(async (element) => {
                const bytes = await (await fetch((element as HTMLAudioElement).src)).arrayBuffer();
                const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
                return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
            });
    }

    private async download(name: string, linkName: string): Promise<Download> {
        const downloadEvent = this.page.waitForEvent("download");
        await this.part(name).getByRole("link", { name: linkName }).click();
        return downloadEvent;
    }

    downloadAudio(name: string): Promise<Download> {
        return this.download(name, "Download Audio (.wav)");
    }

    downloadJson(name: string): Promise<Download> {
        return this.download(name, "Download JSON");
    }

    // --- Edits --------------------------------------------------------------------------------

    /** Replace a part's lyrics and save; the part then regenerates. */
    async editLyrics(name: string, lyrics: string) {
        const part = this.part(name);
        // Open the "Lyrics" accordion by its heading: its summary button also holds a nested Copy button.
        await part.getByRole("heading", { name: "Lyrics", exact: true }).click();
        await part.getByRole("button", { name: "Edit", exact: true }).click();
        // The lyrics text area has no label; TextareaAutosize's hidden twin is not a textbox.
        await part.getByRole("textbox").fill(lyrics);
        await part.getByRole("button", { name: "Save", exact: true }).click();
    }

    /** The note a part shows when the score gives it no words and it is sung on "ah". */
    noLyricsNote(name: string): Locator {
        return this.part(name).getByText(/has no lyrics in the score/);
    }

    async lyrics(name: string): Promise<string> {
        const part = this.part(name);
        const editButton = part.getByRole("button", { name: "Edit", exact: true });
        if (!(await editButton.isVisible())) {
            await part.getByRole("heading", { name: "Lyrics", exact: true }).click();
        }
        // In view mode the lyrics are the paragraph after the Edit / Restore buttons. textContent, not innerText: in
        // CI WebKit gave an empty innerText for the visible paragraph of a just-opened accordion.
        const lyrics = part.locator(".MuiAccordionDetails-root p").first();
        await expect(lyrics).toBeVisible();
        return ((await lyrics.textContent()) ?? "").trim();
    }

    /** Change a part's voice; the part then regenerates. */
    async setVoice(name: string, voice: string) {
        // The voice select has no accessible name; it is the part's only combobox.
        await this.part(name).getByRole("combobox").click();
        await this.page.getByRole("option", { name: voice, exact: true }).click();
    }

    async voice(name: string): Promise<string> {
        return (await this.part(name).getByRole("combobox").innerText()).trim();
    }
}
