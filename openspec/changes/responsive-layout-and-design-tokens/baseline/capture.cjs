// Captures the app at the three reference viewports, light and dark, in the empty, generating,
// ready and score-open states (task 1.1). Run from musicxml-singer-with-oddvoices with the
// full-lane build served on port 4199 (real synthesis, so states look as users see them):
//   npx vite preview --outDir dist-e2e --base / --port 4199 --strictPort
//   node ../openspec/changes/responsive-layout-and-design-tokens/baseline/capture.cjs \
//     ../openspec/changes/responsive-layout-and-design-tokens/baseline e2e/fixtures/satb-short.musicxml
// It prints each page's layout width: on a phone viewport a value above the viewport width means
// the browser zoomed out to fit content that is wider than the screen.
const { chromium } = require("playwright");
const path = require("path");
const OUT = process.argv[2];
const BASE = "http://localhost:4199/";
const FIXTURE = path.resolve(process.argv[3]);
const VIEWPORTS = {
  "phone-portrait": { width: 390, height: 844, isMobile: true, hasTouch: true },
  "phone-landscape": { width: 844, height: 390, isMobile: true, hasTouch: true },
  desktop: { width: 1440, height: 900, isMobile: false, hasTouch: false },
};
(async () => {
  const browser = await chromium.launch();
  for (const [vp, v] of Object.entries(VIEWPORTS)) {
    for (const scheme of ["light", "dark"]) {
      const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: v.isMobile, hasTouch: v.hasTouch, colorScheme: scheme, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.addInitScript(() => {
        // Holds the synthesis worker's replies while window.__hold is true, to show the generating state.
        const Native = window.Worker; const queued = [];
        window.__release = () => { window.__hold = false; queued.splice(0).forEach((f) => f()); };
        window.Worker = class extends Native {
          addEventListener(type, fn, opts) { super.addEventListener(type, type === "message" ? (e) => (window.__hold ? queued.push(() => fn(e)) : fn(e)) : fn, opts); }
          set onmessage(fn) { this.addEventListener("message", fn); }
        };
      });
      const shot = async (state) => {
        const file = path.join(OUT, `${vp}-${scheme}-${state}.png`);
        await page.screenshot({ path: file, fullPage: true });
        const layoutWidth = await page.evaluate(() => Math.max(window.innerWidth, document.documentElement.scrollWidth));
        console.log(file, `layout width ${layoutWidth} px for a ${v.width} px viewport`);
      };
      await page.goto(BASE);
      await page.getByText("Upload a MusicXML file to view it here.").waitFor({ timeout: 60000 });
      await shot("empty");
      await page.evaluate(() => (window.__hold = true));
      await page.locator('input[type="file"]').setInputFiles(FIXTURE);
      await page.getByText(/Loading voices|Generating audio/).first().waitFor({ timeout: 60000 });
      await page.waitForTimeout(1500);
      await shot("generating");
      await page.evaluate(() => window.__release());
      await page.getByText("View MusicXML").waitFor({ timeout: 180000 });
      await page.getByRole("button", { name: "Play" }).waitFor();
      await shot("ready");
      await page.getByText("View MusicXML").click();
      await page.waitForTimeout(2500);
      await shot("score-open");
      await ctx.close();
    }
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
