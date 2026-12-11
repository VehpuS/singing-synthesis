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

    it("gives icon buttons and buttons a 44 px minimum target", () => {
        const iconButton = theme.components?.MuiIconButton?.styleOverrides?.root as Record<string, unknown>;
        const button = theme.components?.MuiButton?.styleOverrides?.root as Record<string, unknown>;
        expect(iconButton).toMatchObject({ minWidth: minTarget, minHeight: minTarget });
        expect(button).toMatchObject({ minWidth: minTarget, minHeight: minTarget });
    });

    it("draws a focus-visible ring in the focus colour", () => {
        const base = theme.components?.MuiButtonBase?.styleOverrides?.root as Record<string, Record<string, unknown>>;
        expect(base["&.Mui-focusVisible"].outline).toContain(colors[scheme].focusRing);
    });

    it("colours plain links with the accent, not the browser's default blue", () => {
        const baseline = theme.components?.MuiCssBaseline?.styleOverrides as Record<string, Record<string, unknown>>;
        expect(baseline.a.color).toBe(colors[scheme].accent);
    });
});
