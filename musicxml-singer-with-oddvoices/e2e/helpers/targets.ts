import type { Page } from "@playwright/test";

/** The `ui-accessibility` spec's minimum hit area, in CSS px. */
export const MIN_TARGET = 44;

/**
 * Problems with the visible controls' hit areas, as readable lines: any smaller than `min` × `min` px, and any two
 * that overlap. A visually hidden native input (MUI's slider and switch inputs) is measured by the control that
 * draws it; a slider by its whole root, which takes presses anywhere along it. Links inside running text are left out (WCAG 2.5.8's inline exception).
 */
export const targetProblems = (page: Page, { min = MIN_TARGET, within }: { min?: number; within?: string } = {}) =>
    page.evaluate(
        ({ min, within }) => {
            const root = within ? document.querySelector(within) : document.body;
            if (!root) return [`nothing matches ${within}`];
            const selector = [
                "button",
                "a[href]",
                "input:not([type=hidden])",
                "select",
                "textarea",
                "[role=button]",
                "[role=slider]",
                "[role=combobox]",
                "[role=menuitem]",
                "[role=tab]",
                "[role=checkbox]",
                "[role=switch]",
                "[role=radio]",
            ].join(",");
            const name = (element: Element) =>
                (
                    element.getAttribute("aria-label") ??
                    element.textContent?.trim().slice(0, 40) ??
                    element.tagName.toLowerCase()
                ).trim() || element.tagName.toLowerCase();
            const shown = (element: Element) => {
                if (element.closest("[aria-hidden=true], [inert]")) return false;
                const style = getComputedStyle(element);
                return style.visibility !== "hidden" && style.display !== "none";
            };
            const inlineLink = (element: Element) =>
                element.tagName === "A" &&
                getComputedStyle(element).display === "inline" &&
                [...(element.parentElement?.childNodes ?? [])].some(
                    (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim()
                );
            const drawn = (element: Element) => {
                // A slider is pressed anywhere along its root (rail and padding), not only on its thumb, which is
                // what its visually hidden range input is sized to.
                const slider = element.closest(".MuiSlider-root");
                if (slider) return slider;
                const box = element.getBoundingClientRect();
                if (box.width > 1 && box.height > 1) return element;
                return element.closest(".MuiSlider-root, .MuiSwitch-root, .MuiButtonBase-root, label") ?? element;
            };
            const seen = new Set<Element>();
            const targets: { name: string; box: DOMRect }[] = [];
            for (const control of root.querySelectorAll(selector)) {
                if (!shown(control) || inlineLink(control)) continue;
                const target = drawn(control);
                // A control drawn inside another control (MUI's input inside its button base) counts once.
                if (seen.has(target) || [...seen].some((other) => other.contains(target))) continue;
                const box = target.getBoundingClientRect();
                if (box.width === 0 && box.height === 0) continue;
                seen.add(target);
                targets.push({ name: name(control), box });
            }
            const problems: string[] = [];
            for (const { name, box } of targets) {
                if (box.width < min - 0.5 || box.height < min - 0.5) {
                    problems.push(`${name}: ${Math.round(box.width)} × ${Math.round(box.height)} px`);
                }
            }
            for (let i = 0; i < targets.length; i++) {
                for (let j = i + 1; j < targets.length; j++) {
                    const [a, b] = [targets[i].box, targets[j].box];
                    const overlap =
                        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
                    if (overlap) problems.push(`${targets[i].name} overlaps ${targets[j].name}`);
                }
            }
            return problems;
        },
        { min, within }
    );
