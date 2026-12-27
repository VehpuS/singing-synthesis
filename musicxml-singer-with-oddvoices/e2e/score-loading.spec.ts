import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { axeViolations } from "./helpers/axe";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: app-layout, "A loading state while a score is read" (openspec/changes/score-loading-skeleton, task 1.5).

test("uploading a score shows the loading state before the parts, and the parts replace it", async ({
  page,
}) => {
  const errors = collectPageErrors(page);
  const app = new AppPage(page);
  await app.open();
  // Reading a small score takes a frame or two, so note what the page held when the loading region first appeared.
  await page.evaluate(() => {
    const seen = { skeleton: false, partsWithSkeleton: 0 };
    (window as unknown as { __loading: typeof seen }).__loading = seen;
    new MutationObserver(() => {
      if (seen.skeleton) return;
      if (
        document.querySelector(
          'section[aria-label="Loading the score"][aria-busy="true"]',
        )
      ) {
        seen.skeleton = true;
        seen.partsWithSkeleton = document.querySelectorAll(
          'section[id^="part-"]',
        ).length;
      }
    }).observe(document.body, { childList: true, subtree: true });
  });

  // The score is read in a web worker, so the page keeps answering (score-loading-skeleton F.1).
  const reader = page.waitForEvent("worker", (worker) =>
    /scoreReader\.worker/.test(worker.url()),
  );
  await app.upload(FIXTURES.satbShort);

  await reader;
  await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
  const seen = await page.evaluate(
    () => (window as unknown as { __loading: unknown }).__loading,
  );
  expect(seen).toEqual({ skeleton: true, partsWithSkeleton: 0 });
  await expect(app.loadingRegion).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a slow ?sample= link says which file it reads, shows skeleton parts, and passes axe", async ({
  page,
}) => {
  const errors = collectPageErrors(page);
  const app = new AppPage(page);
  let release: () => void = () => undefined;
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/samples/satb-short.musicxml", async (route) => {
    const response = await route.fetch();
    await released;
    await route.fulfill({ response });
  });

  await page.goto("./?sample=satb-short");

  await expect(app.loadingRegion).toBeVisible();
  await expect(app.loadingRegion).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("banner").getByRole("status")).toHaveText(
    "Reading “satb-short.musicxml”…",
  );
  await expect(app.parts).toHaveCount(0);
  expect(await axeViolations(page)).toEqual([]);

  release();
  await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
  await expect(app.loadingRegion).toHaveCount(0);
  await app.waitAllReady();
  expect(errors).toEqual([]);
});

test("a file that can't be read ends the loading state and keeps the current score", async ({
  page,
}) => {
  const app = new AppPage(page);
  await app.open();
  await app.upload(FIXTURES.twoVoices);
  const names = await app.partNames();

  await app.upload(FIXTURES.notMusicXml);

  await expect(page.getByRole("alert")).toBeVisible();
  await expect(app.loadingRegion).toHaveCount(0);
  await app.expectPartNames(names);
});
