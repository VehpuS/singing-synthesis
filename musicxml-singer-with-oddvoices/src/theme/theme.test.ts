import { describe, expect, it } from "vitest";

import { colors, createAppTheme, minTarget, type ColorScheme } from ".";

describe.each<ColorScheme>(["light", "dark"])("createAppTheme(%s)", (scheme) => {
    const theme = createAppTheme(scheme);

    it("takes its palette from the scheme's tokens", () => {
        expect(theme.palette.mode).toBe(scheme);
        expect(theme.palette.primary.main).toBe(colors[scheme].accent);
        expect(theme.palette.primary.contrastText).toBe(colors[scheme].onAccent);
        expect(theme.palette.primary.dark).toBe(colors[scheme].accentHover);
        expect(theme.palette.background.default).toBe(colors[scheme].bg);
        expect(theme.palette.background.paper).toBe(colors[scheme].surface);
        expect(theme.palette.text.primary).toBe(colors[scheme].text);
        expect(theme.palette.error.main).toBe(colors[scheme].danger);
    });

    it("uses an 8 px spacing unit and rem type", () => {
        expect(theme.spacing(2)).toBe("16px");
        expect(theme.typography.body1.fontSize).toBe("1rem");
        expect(theme.typography.button.textTransform).toBe("none");
    });

    it("gives icon buttons, buttons and menu items a 44 px minimum target", () => {
        const iconButton = theme.components?.MuiIconButton?.styleOverrides?.root as Record<string, unknown>;
        const button = theme.components?.MuiButton?.styleOverrides?.root as Record<string, unknown>;
        expect(iconButton).toMatchObject({ minWidth: minTarget, minHeight: minTarget });
        expect(button).toMatchObject({ minWidth: minTarget, minHeight: minTarget });
        const menuItem = theme.components?.MuiMenuItem?.styleOverrides?.root as Record<string, unknown>;
        expect(menuItem).toMatchObject({ minHeight: minTarget });
    });

    it("draws a focus-visible ring in the focus colour", () => {
        const base = theme.components?.MuiButtonBase?.styleOverrides?.root as Record<string, Record<string, unknown>>;
        expect(base["&.Mui-focusVisible"].outline).toContain(colors[scheme].focusRing);
    });

    it("renders subtitles as paragraphs, not headings", () => {
        const mapping = createAppTheme(scheme).components?.MuiTypography?.defaultProps?.variantMapping;
        expect(mapping).toMatchObject({ subtitle1: "p", subtitle2: "p" });
    });

    it("colours plain links with the accent, not the browser's default blue", () => {
        const baseline = theme.components?.MuiCssBaseline?.styleOverrides as Record<string, Record<string, unknown>>;
        expect(baseline.a.color).toBe(colors[scheme].accent);
    });
});

describe("createAppTheme with reduced motion", () => {
    it("animates as usual by default", () => {
        const theme = createAppTheme("light");
        expect(theme.transitions.create("opacity")).toContain("opacity");
        expect(theme.transitions.duration.enteringScreen).toBeGreaterThan(0);
        expect(theme.components?.MuiButtonBase?.defaultProps?.disableRipple).toBe(false);
        expect(theme.components?.MuiSkeleton?.defaultProps?.animation).toBe("pulse");
        expect(theme.components?.MuiCircularProgress?.defaultProps?.disableShrink).toBe(true);
    });

    it("replaces every transition with an instant change", () => {
        const theme = createAppTheme("dark", { reducedMotion: true });
        expect(theme.transitions.create("opacity")).toBe("none");
        expect(theme.transitions.create(["height", "transform"], { duration: 300 })).toBe("none");
        expect(Object.values(theme.transitions.duration)).toEqual(Array(7).fill(0));
        expect(theme.transitions.getAutoHeightDuration(500)).toBe(0);
        expect(theme.components?.MuiButtonBase?.defaultProps?.disableRipple).toBe(true);
        expect(theme.components?.MuiButtonBase?.styleOverrides?.root).toBeDefined();
        expect(theme.components?.MuiSkeleton?.defaultProps?.animation).toBe(false);
    });
});
