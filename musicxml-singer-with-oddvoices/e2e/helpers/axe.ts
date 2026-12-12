import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/** The WCAG 2.2 A and AA rule tags (the `ui-accessibility` spec's bar). */
export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/**
 * axe's WCAG violations on the page as "rule (impact): target" lines, so a failing `toEqual([])` says what and where.
 * `include` limits the scan to part of the page (a CSS selector).
 */
export const axeViolations = async (page: Page, { include }: { include?: string } = {}): Promise<string[]> => {
    let builder = new AxeBuilder({ page }).withTags(WCAG_TAGS);
    if (include) builder = builder.include(include);
    const { violations } = await builder.analyze();
    return violations.flatMap((violation) =>
        violation.nodes.map((node) => `${violation.id} (${violation.impact}): ${node.target.join(" ")}`)
    );
};
