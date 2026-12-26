import {
  expect,
  type Download,
  type Locator,
  type Page,
} from "@playwright/test";

// Declares window.__playbackDiagnostics, the engine's read-only view the transport methods read.
import type {} from "../../src/playback/diagnostics";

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
    // Upload appears once the app has loaded (WebAssembly and voice); the first page of a run on a cold dev
    // server can take longer than the 5 s default (seen once each in tasks 3.1 and 3.3, phone portrait).
    await expect(this.uploadInput).toBeAttached({ timeout: 20_000 });
  }

  // --- Upload -------------------------------------------------------------------------------

  /** The file input behind the "Upload" button (hidden, so set files directly). */
  private get uploadInput(): Locator {
    return this.page.locator('input[type="file"]').first();
  }

  async upload(filePath: string) {
    await this.uploadInput.setInputFiles(filePath);
  }

  /** Upload a score made in the test, as a file with this name. */
  async uploadScoreText(fileName: string, musicXml: string) {
    await this.uploadInput.setInputFiles({
      name: fileName,
      mimeType: "application/vnd.recordare.musicxml+xml",
      buffer: Buffer.from(musicXml, "utf8"),
    });
  }

  /** Upload a file made in the test from its bytes, such as a compressed .mxl score. */
  async uploadBytes(fileName: string, bytes: Uint8Array) {
    await this.uploadInput.setInputFiles({
      name: fileName,
      mimeType: "application/octet-stream",
      buffer: Buffer.from(bytes),
    });
  }

  /** The skeletons shown while a score is read (a busy region), until its parts are listed. */
  get loadingRegion(): Locator {
    return this.page.getByRole("region", { name: "Loading the score" });
  }

  // --- Parts --------------------------------------------------------------------------------

  /** Every part's region (a `section` named by its full label, id `part-<index>`), in score order. */
  get parts(): Locator {
    return this.page.locator('section[id^="part-"]');
  }

  /**
   * Part names, e.g. "Soprano" or "Piano, chord 1 of 3": each part region's accessible name. A split part's heading
   * is the part name alone, with its voice and chord level as secondary text; the region's name holds both.
   */
  async partNames(): Promise<string[]> {
    await expect(this.parts.first()).toBeVisible();
    const names: string[] = [];
    for (const part of await this.parts.all()) {
      names.push(((await part.getAttribute("aria-label")) ?? "").trim());
    }
    return names;
  }

  async expectPartNames(expected: string[]) {
    await expect.poll(() => this.partNames()).toEqual(expected);
  }

  /** Close the score with "Choose another score" below the parts, back to the empty state (language-demo-samples F.2). */
  async closeScore() {
    await this.page.getByRole("button", { name: "Choose another score", exact: true }).click();
    await expect(
      this.page.getByRole("button", { name: "Try a sample score" }),
    ).toBeVisible();
  }

  /** The region of the page that belongs to one part. */
  part(name: string): Locator {
    return this.page.getByRole("region", { name, exact: true });
  }

  /** Wait until the part's audio is generated and current (its card is ready, not generating or regenerating). */
  async waitReady(name: string, timeout?: number) {
    await expect(this.part(name)).toHaveAttribute("data-part-state", "ready", {
      timeout,
    });
  }

  async waitAllReady(timeout?: number) {
    for (const name of await this.partNames()) {
      await this.waitReady(name, timeout);
    }
  }

  async isGenerating(name: string): Promise<boolean> {
    return (
      (await this.part(name).getAttribute("data-part-state")) === "generating"
    );
  }

  /** Open a part's "More actions" menu; returns the menu. */
  async openPartMenu(name: string): Promise<Locator> {
    await this.part(name)
      .getByRole("button", { name: `More actions for ${name}`, exact: true })
      .click();
    const menu = this.page.getByRole("menu", {
      name: `More actions for ${name}`,
      exact: true,
    });
    await expect(menu).toBeVisible();
    return menu;
  }

  /** Choose an item of a part's "More actions" menu. */
  async choosePartAction(name: string, item: string) {
    await (await this.openPartMenu(name))
      .getByRole("menuitem", { name: item, exact: true })
      .click();
  }

  // --- Transport ----------------------------------------------------------------------------

  /** The one transport bar for the whole score. */
  private get transport(): Locator {
    return this.page.getByRole("group", { name: "Playback" });
  }

  async play() {
    await this.transport
      .getByRole("button", { name: "Play", exact: true })
      .click();
  }

  async pause() {
    await this.transport
      .getByRole("button", { name: "Pause", exact: true })
      .click();
  }

  async stop() {
    await this.transport
      .getByRole("button", { name: "Stop", exact: true })
      .click();
  }

  async skipBack() {
    await this.transport
      .getByRole("button", { name: "Back 5 seconds" })
      .click();
  }

  async skipForward() {
    await this.transport
      .getByRole("button", { name: "Forward 5 seconds" })
      .click();
  }

  /** The position slider; its value text reads e.g. "1:30 of 3:05". */
  get positionSlider(): Locator {
    return this.transport.getByRole("slider", { name: "Position" });
  }

  /** The position slider's thumb: its left edge on the page and its CSS transition. */
  async positionThumb(): Promise<{ x: number; transition: string }> {
    const thumb = this.positionSlider.locator(
      "xpath=ancestor::*[contains(@class, 'MuiSlider-thumb')][1]",
    );
    return thumb.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        x: element.getBoundingClientRect().left,
        transition: `${style.transitionProperty} ${style.transitionDuration}`,
      };
    });
  }

  /**
   * Seek to a whole second by pressing the position slider's rail at that point: one seek, to exactly that time.
   * (Arrow keys step from the moving position, snapped to whole seconds, so while playing a slow run can land a
   * second late; `transport-keyboard.spec.ts` covers the keyboard.)
   */
  async seek(seconds: number) {
    const duration = await this.duration();
    const rail = this.positionSlider.locator(
      "xpath=ancestor::*[contains(@class, 'MuiSlider-root')][1]",
    );
    const box = (await rail.boundingBox())!;
    await this.page.mouse.click(
      box.x + (box.width * seconds) / duration,
      box.y + box.height / 2,
    );
  }

  /** The shared playback position in seconds, from the engine's read-only diagnostics. */
  async position(): Promise<number> {
    return this.page.evaluate(
      () => window.__playbackDiagnostics?.position() ?? Number.NaN,
    );
  }

  /** The score length in seconds (the longest part), from the diagnostics. */
  async duration(): Promise<number> {
    return this.page.evaluate(
      () => window.__playbackDiagnostics?.duration() ?? Number.NaN,
    );
  }

  async isPlaying(): Promise<boolean> {
    return this.page.evaluate(
      () => window.__playbackDiagnostics?.state() === "playing",
    );
  }

  // --- Mix ----------------------------------------------------------------------------------

  /** A part's Mute or Solo toggle, named "Mute <part>" / "Solo <part>". */
  mixToggle(name: string, button: "Solo" | "Mute"): Locator {
    return this.part(name).getByRole("button", {
      name: `${button} ${name}`,
      exact: true,
    });
  }

  /** A part's volume slider, named "<part> volume". */
  volumeSlider(name: string): Locator {
    return this.part(name).getByRole("slider", {
      name: `${name} volume`,
      exact: true,
    });
  }

  async solo(name: string) {
    await this.mixToggle(name, "Solo").click();
  }

  async mute(name: string) {
    await this.mixToggle(name, "Mute").click();
  }

  /** Whether a part's Solo or Mute button is pressed. */
  async isPressed(name: string, button: "Solo" | "Mute"): Promise<boolean> {
    return (
      (await this.mixToggle(name, button).getAttribute("aria-pressed")) ===
      "true"
    );
  }

  /** Set a part's volume (0–100) with the keyboard: Home, then Right in 5 % steps. */
  async setVolume(name: string, percent: number) {
    const slider = this.volumeSlider(name);
    await slider.focus();
    await slider.press("Home");
    for (let i = 0; i < Math.round(percent / 5); i++)
      await slider.press("ArrowRight");
  }

  /** A part's status chip ("Muted", "Solo", "Silenced by solo", "Generating…", …), or "" without one. */
  async partStatus(name: string): Promise<string> {
    const chip = this.part(name).locator("[data-part-status]");
    return (await chip.count()) ? (await chip.innerText()).trim() : "";
  }

  /** The gain a part plays at after mute and solo (diagnostics). */
  async partGain(name: string): Promise<number | undefined> {
    const index = await this.partIndex(name);
    return this.page.evaluate(
      (i) => window.__playbackDiagnostics?.partGain(i),
      index,
    );
  }

  /** Where each playing part started since the last play or seek: context time and score time (diagnostics). */
  async partStarts(): Promise<
    Array<{ part: number; contextTime: number; scoreTime: number }>
  > {
    return this.page.evaluate(
      () => window.__playbackDiagnostics?.partStarts() ?? [],
    );
  }

  /** The lyric a part shows for the current position, or "" when it shows none. */
  async currentLyric(name: string): Promise<string> {
    const lyric = this.part(name).getByTestId("current-lyric");
    if (!(await lyric.isVisible())) return "";
    return ((await lyric.textContent()) ?? "").trim();
  }

  // --- Downloads ----------------------------------------------------------------------------

  /** A part's 0-based index, from its region's id (`part-<index>`). The playback engine uses it as the part id. */
  private async partIndex(name: string): Promise<number> {
    const id = (await this.part(name).getAttribute("id")) ?? "";
    return Number(id.replace(/^part-/, ""));
  }

  /**
   * SHA-256 (hex) of the audio the app plays for a part: the WAV loaded into the playback engine. Waits while the part
   * has none loaded (not generated yet, or regenerating).
   */
  async playedAudioSha256(name: string): Promise<string> {
    const index = await this.partIndex(name);
    const read = () =>
      this.page.evaluate(
        (i) => window.__playbackDiagnostics?.partSha256(i),
        index,
      );
    await expect
      .poll(read, { message: `audio loaded for "${name}"`, timeout: 150_000 })
      .toBeDefined();
    return (await read())!;
  }

  private async download(name: string, item: string): Promise<Download> {
    const downloadEvent = this.page.waitForEvent("download");
    await this.choosePartAction(name, item);
    return downloadEvent;
  }

  downloadAudio(name: string): Promise<Download> {
    return this.download(name, "Download audio (.wav)");
  }

  downloadJson(name: string): Promise<Download> {
    return this.download(name, "Download JSON");
  }

  // --- Edits --------------------------------------------------------------------------------

  /** A part's lyrics dialog ("Edit lyrics: <part>"). */
  lyricsDialog(name: string): Locator {
    return this.page.getByRole("dialog", {
      name: `Edit lyrics: ${name}`,
      exact: true,
    });
  }

  /** Open a part's lyrics dialog (More actions → Edit lyrics) without changing anything; returns its "Lyrics" field. */
  async openLyricsEditor(name: string): Promise<Locator> {
    await this.choosePartAction(name, "Edit lyrics");
    const field = this.lyricsDialog(name).getByRole("textbox", {
      name: "Lyrics",
    });
    await expect(field).toBeVisible();
    return field;
  }

  /** Replace a part's lyrics and save; the part then regenerates. */
  async editLyrics(name: string, lyrics: string) {
    await (await this.openLyricsEditor(name)).fill(lyrics);
    await this.lyricsDialog(name)
      .getByRole("button", { name: "Save", exact: true })
      .click();
    await expect(this.lyricsDialog(name)).toBeHidden();
  }

  /** The note a part shows when the score gives it no words and it is sung on "ah". */
  noLyricsNote(name: string): Locator {
    return this.part(name).getByText(/has no lyrics in the score/);
  }

  /** The note a part shows when its voice cannot read the score's letters and sings the words on "ah". */
  /** The note on a part whose non-English words an oddvoices voice sings with English sounds (oddvoices-other-scripts). */
  nonLatinLyricsNote(name: string): Locator {
    return this.part(name).getByText(/sings this part.s words with English sounds/);
  }

  /** A part's lyrics, read from its lyrics dialog, which is then cancelled. */
  async lyrics(name: string): Promise<string> {
    const value = await (await this.openLyricsEditor(name)).inputValue();
    await this.lyricsDialog(name)
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await expect(this.lyricsDialog(name)).toBeHidden();
    return value;
  }

  /** The "Verses" control above the parts, there only for a score with several verses. */
  get versesControl(): Locator {
    return this.page.getByRole("combobox", { name: "Verses", exact: true });
  }

  /** Choose which verses the score sings, by the option's name. */
  async chooseVerses(option: string) {
    await this.versesControl.click();
    await this.page.getByRole("option", { name: option, exact: true }).click();
  }

  /** The line above the parts that says what the app left out of a song from a singing editor. */
  get importNote(): Locator {
    return this.page
      .getByRole("status")
      .filter({ hasText: "Opened with its notes and words." });
  }

  /** The dialog that asks before edited lyrics are replaced by another choice of verses. */
  get replaceLyricsDialog(): Locator {
    return this.page.getByRole("dialog", { name: "Replace your lyrics?" });
  }

  /** Open a part's conversion details (More actions → Show conversion details); returns the dialog. */
  async openConversionDetails(name: string): Promise<Locator> {
    await this.choosePartAction(name, "Show conversion details");
    const dialog = this.page.getByRole("dialog", {
      name: `Conversion details: ${name}`,
      exact: true,
    });
    await expect(dialog).toBeVisible();
    return dialog;
  }

  /** Change a part's voice; the part then regenerates. */
  async setVoice(name: string, voice: string) {
    await this.part(name)
      .getByRole("combobox", { name: /^Voice for / })
      .click();
    // An option is named by its voice, then any description ("sinsy" is followed by "119 languages …").
    await this.page
      .getByRole("option", { name: new RegExp(`^${voice}(?![a-z])`) })
      .click();
  }

  /** The voice a part's voice control shows (below its "Voice" label). */
  async voice(name: string): Promise<string> {
    return (
      await this.part(name)
        .getByRole("combobox", { name: /^Voice for / })
        .locator("[data-voice-value]")
        .innerText()
    ).trim();
  }

  // --- Page frame ---------------------------------------------------------------------------

  /** What the page shows before and around the app: colours, browser bar colour, title. */
  async frame() {
    return this.page.evaluate(() => {
      const scheme = matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
      const themeColor = document
        .querySelector(
          `meta[name="theme-color"][media="(prefers-color-scheme: ${scheme})"]`,
        )
        ?.getAttribute("content");
      return {
        htmlBackground: getComputedStyle(document.documentElement)
          .backgroundColor,
        bodyBackground: getComputedStyle(document.body).backgroundColor,
        themeColor,
        title: document.title,
      };
    });
  }

  /**
   * Visible controls (buttons, links, sliders, inputs) that reach into the given page edges, e.g. the safe-area
   * insets of a notched phone, as "role name" strings. Only controls wholly inside the viewport count; with `pinnedOnly`,
   * only pinned controls: in a sticky or fixed container, or outside every scrolling region of a page that does not
   * scroll itself (the shell's top and transport bars), so they stay put while content scrolls under them.
   */
  async controlsInEdges(
    edges: { top: number; right: number; bottom: number; left: number },
    { pinnedOnly = false } = {},
  ): Promise<string[]> {
    return this.page.evaluate(
      ({ edges: { top, right, bottom, left }, pinnedOnly }) => {
        const scrolls = (node: HTMLElement) =>
          /(auto|scroll)/.test(getComputedStyle(node).overflowY) &&
          node.scrollHeight > node.clientHeight;
        const pageScrolls = document.documentElement.scrollHeight > innerHeight;
        const isPinned = (element: HTMLElement) => {
          for (
            let node: HTMLElement | null = element;
            node;
            node = node.parentElement
          ) {
            if (["sticky", "fixed"].includes(getComputedStyle(node).position))
              return true;
            if (node !== document.documentElement && scrolls(node))
              return false;
          }
          return !pageScrolls;
        };
        const width = innerWidth;
        const height = innerHeight;
        const controls = document.querySelectorAll<HTMLElement>(
          'button, a[href], input:not([type="file"]), select, textarea, [role="button"], [role="slider"], [role="combobox"]',
        );
        const hits: string[] = [];
        for (const control of controls) {
          const box = control.getBoundingClientRect();
          // Wholly in the viewport: a control cut by the viewport edge is mid-scroll, which may pass under an inset.
          const visible =
            box.width > 0 &&
            box.height > 0 &&
            box.top >= 0 &&
            box.bottom <= height;
          if (!visible || getComputedStyle(control).visibility === "hidden")
            continue;
          if (pinnedOnly && !isPinned(control)) continue;
          if (
            box.top < top ||
            box.left < left ||
            box.right > width - right ||
            box.bottom > height - bottom
          ) {
            const name =
              control.getAttribute("aria-label") ??
              control.textContent?.trim() ??
              "";
            hits.push(
              `${control.getAttribute("role") ?? control.tagName.toLowerCase()} "${name}"`,
            );
          }
        }
        return hits;
      },
      { edges, pinnedOnly },
    );
  }

  /** Scroll the page and its content region to their ends (to bring sticky and docked parts of the layout into play). */
  async scrollToEnd() {
    await this.page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      for (const region of document.querySelectorAll<HTMLElement>("main"))
        region.scrollTop = region.scrollHeight;
    });
  }

  /** Press "Try a sample score" in the empty state. */
  async trySample() {
    await this.page.getByRole("button", { name: "Try a sample score" }).click();
  }

  /** Press the app's title: the user's first press, after which browsers let a page start sound. */
  async pressTitle() {
    await this.page.getByRole("heading", { level: 1 }).click();
  }

  // --- Tools for agents (WebMCP) --------------------------------------------------------------

  /** The tools the page has registered with the stub `document.modelContext` (helpers/model-context.ts). */
  async agentToolNames(): Promise<string[]> {
    return this.page.evaluate(
      () =>
        (
          window as unknown as { __agentTools?: { names(): string[] } }
        ).__agentTools?.names() ?? [],
    );
  }

  /**
   * Call a tool as an agent would, through the stub `document.modelContext`. Returns what the agent reads: the
   * parsed JSON of the text result (or the raw value of a tool with an output schema), and whether it is an error.
   */
  async callAgentTool(
    name: string,
    args: object = {},
  ): Promise<{ isError: boolean; value: unknown; text?: string }> {
    const result = await this.page.evaluate(
      ([tool, input]) =>
        (
          window as unknown as {
            __agentTools: {
              call(name: string, args: unknown): Promise<unknown>;
            };
          }
        ).__agentTools.call(tool, input),
      [name, args] as const,
    );
    const response = result as {
      content?: Array<{ text?: string }>;
      isError?: boolean;
    };
    if (!Array.isArray(response?.content))
      return { isError: false, value: result };
    const text = response.content[0]?.text;
    let value: unknown = text;
    try {
      value = text === undefined ? undefined : JSON.parse(text);
    } catch {
      // Plain text.
    }
    return { isError: !!response.isError, value, text };
  }

  // --- Score --------------------------------------------------------------------------------

  /** Show the score (the top bar's "Score" toggle) and wait until OSMD has drawn it. */
  async openScore() {
    const toggle = this.scoreToggle();
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(this.scoreDrawing.locator("path").first()).toBeAttached({
      timeout: 20_000,
    });
  }

  /** Open About: below the parts on phones, from the top bar's More menu on desktop. */
  async openAbout() {
    const more = this.page
      .getByRole("banner")
      .getByRole("button", { name: "More" });
    if (await more.isVisible()) {
      await more.click();
      await this.page.getByRole("menuitem", { name: "About" }).click();
      await expect(
        this.page.getByRole("dialog", { name: "About MusicXML Singer" }),
      ).toBeVisible();
    } else {
      await this.page
        .getByRole("button", { name: "About MusicXML Singer" })
        .click();
    }
  }

  /** The build About names, e.g. "Version abc1234, built Dec 23, 2026" (multitrack-web-audio-playback F.8). */
  async aboutBuild(): Promise<string> {
    await this.openAbout();
    const line = this.page.getByText(/^(Version \S+, built .+|Development build)$/);
    await expect(line).toBeVisible();
    return (await line.textContent()) ?? "";
  }

  /** The notice that a newer build is out, with its Reload and Close. */
  get newVersionNotice(): Locator {
    return this.page
      .getByRole("alert")
      .filter({ hasText: "A newer version of MusicXML Singer is ready" });
  }

  /** Bring the page back to the front, as reopening an app from the Home Screen does. */
  async comeToFront() {
    await this.page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
  }

  /** The score's pane: a dialog in phone portrait, a region beside the parts elsewhere. */
  scorePane(): Locator {
    return this.page.locator('[aria-labelledby="score-pane-title"]');
  }

  /** Choose the score's appearance in the score pane (the score must be shown). */
  async chooseScoreAppearance(
    name: "Match theme" | "Light page" | "Dark page",
  ) {
    const option = this.scorePane()
      .getByRole("group", { name: "Score appearance" })
      .getByRole("button", { name });
    await option.click();
    await expect(option).toHaveAttribute("aria-pressed", "true");
  }

  /** The top bar's Score toggle. */
  scoreToggle(): Locator {
    return this.page
      .getByRole("banner")
      .getByRole("button", { name: "Score", exact: true });
  }

  /** OSMD's drawing of the score (its first page). */
  private get scoreDrawing(): Locator {
    return this.page.locator('[data-score-appearance] svg[id^="osmdSvgPage"]');
  }

  /**
   * The score page's colour and every distinct colour the drawing paints with (computed fill and stroke of each
   * shape and text element, "currentColor" resolved), as CSS rgb() strings.
   */
  async scoreColors(): Promise<{
    appearance: string;
    page: string;
    paints: string[];
  }> {
    return this.page.evaluate(() => {
      const surface = document.querySelector<HTMLElement>(
        "[data-score-appearance]",
      )!;
      const paints = new Set<string>();
      // Elements that paint; groups only pass colours on.
      const painting =
        "path, rect, line, polyline, polygon, circle, ellipse, text, tspan";
      const drawn = surface.querySelectorAll<SVGElement>(
        `svg[id^="osmdSvgPage"] :is(${painting})`,
      );
      for (const element of drawn) {
        const style = getComputedStyle(element);
        for (const paint of [style.fill, style.stroke]) {
          if (!paint || paint === "none" || /rgba\(.*,\s*0\)$/.test(paint))
            continue;
          paints.add(/^currentcolor$/i.test(paint) ? style.color : paint);
        }
      }
      return {
        appearance: surface.dataset.scoreAppearance ?? "",
        page: getComputedStyle(surface).backgroundColor,
        paints: [...paints],
      };
    });
  }

  /**
   * Marks the score's current drawing, so a later `isSameScoreDrawing()` tells whether OSMD loaded or laid out the
   * score again in between (either replaces the SVG).
   */
  async markScoreDrawing() {
    await this.scoreDrawing.evaluate((svg) =>
      svg.setAttribute("data-e2e-mark", "1"),
    );
  }

  async isSameScoreDrawing(): Promise<boolean> {
    return (await this.scoreDrawing.getAttribute("data-e2e-mark")) === "1";
  }
}
