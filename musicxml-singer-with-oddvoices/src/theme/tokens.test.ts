import { describe, expect, it } from "vitest";

import { contrastRatio } from "./contrast";
import { colors, scoreColors, type ColorRoles, type ColorScheme } from "./tokens";

const SCHEMES: ColorScheme[] = ["light", "dark"];
const GROUNDS: (keyof ColorRoles)[] = ["bg", "surface", "surfaceRaised"];
const TEXT_ROLES: (keyof ColorRoles)[] = ["text", "textSecondary", "accent", "danger", "success"];
const NON_TEXT_ROLES: (keyof ColorRoles)[] = ["border", "focusRing", "accent"];

describe("contrastRatio", () => {
    it("matches known WCAG values", () => {
        expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
        expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
        expect(contrastRatio("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
    });

    it("rejects colours that are not opaque hex", () => {
        expect(() => contrastRatio("rgba(0,0,0,0.5)", "#ffffff")).toThrow(/#rrggbb/);
    });
});

describe.each(SCHEMES)("%s colour tokens", (scheme) => {
    const roles = colors[scheme];

    it.each(TEXT_ROLES.flatMap((text) => GROUNDS.map((ground) => [text, ground] as const)))(
        "%s text on %s is at least 4.5:1",
        (text, ground) => {
            expect(contrastRatio(roles[text], roles[ground])).toBeGreaterThanOrEqual(4.5);
        }
    );

    it.each(NON_TEXT_ROLES.flatMap((role) => GROUNDS.map((ground) => [role, ground] as const)))(
        "%s against %s is at least 3:1",
        (role, ground) => {
            expect(contrastRatio(roles[role], roles[ground])).toBeGreaterThanOrEqual(3);
        }
    );

    it("text on accent fills is at least 4.5:1, also while hovered", () => {
        expect(contrastRatio(roles.onAccent, roles.accent)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(roles.onAccent, roles.accentHover)).toBeGreaterThanOrEqual(4.5);
    });

    it("text on a selected (accentSoft) fill is at least 4.5:1", () => {
        expect(contrastRatio(roles.text, roles.accentSoft)).toBeGreaterThanOrEqual(4.5);
    });
});

describe.each(SCHEMES)("%s score page", (appearance) => {
    it("ink on page is at least 4.5:1", () => {
        const { scorePage, scoreInk } = scoreColors[appearance];
        expect(contrastRatio(scoreInk, scorePage)).toBeGreaterThanOrEqual(4.5);
    });
});
