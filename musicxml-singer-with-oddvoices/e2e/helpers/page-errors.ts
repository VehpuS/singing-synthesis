import type { Page } from "@playwright/test";

/**
 * Collects, from now on, uncaught page errors, console errors, requests that fail and responses with an HTTP error
 * status. Assert the returned array is empty at the end of a scenario: `expect(errors).toEqual([])`.
 */
export function collectPageErrors(page: Page): string[] {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(`page error: ${error.message}`));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(`console error: ${message.text()}`);
    });
    page.on("requestfailed", (request) => {
        const reason = request.failure()?.errorText ?? "unknown";
        // A media element cancels the rest of a load once it has the metadata it needs (preload); Chromium reports
        // that as ERR_ABORTED. Not a failure.
        if (request.resourceType() === "media" && reason === "net::ERR_ABORTED") return;
        errors.push(`request failed: ${request.url()} (${reason})`);
    });
    page.on("response", (response) => {
        if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`);
    });
    return errors;
}
