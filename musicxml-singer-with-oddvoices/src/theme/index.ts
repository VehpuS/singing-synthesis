import { alpha, createTheme, type Theme } from "@mui/material/styles";

import {
    colors,
    focusRingOffset,
    focusRingWidth,
    fontFamily,
    minTarget,
    radii,
    spacingUnit,
    typeScale,
    type ColorScheme,
} from "./tokens";

export * from "./tokens";

/** The MUI theme for one colour scheme, built only from tokens. */
export const createAppTheme = (scheme: ColorScheme): Theme => {
    const c = colors[scheme];
    const focusRing = {
        outline: `${focusRingWidth}px solid ${c.focusRing}`,
        outlineOffset: focusRingOffset,
    };
    return createTheme({
        palette: {
            mode: scheme,
            primary: { main: c.accent, dark: c.accentHover, contrastText: c.onAccent },
            error: { main: c.danger },
            success: { main: c.success },
            background: { default: c.bg, paper: c.surface },
            text: { primary: c.text, secondary: c.textSecondary },
            divider: c.divider,
            action: { selected: c.accentSoft, hover: alpha(c.text, 0.06) },
        },
        typography: { fontFamily, ...typeScale },
        spacing: spacingUnit,
        shape: { borderRadius: radii.sm },
        components: {
            MuiCssBaseline: {
                styleOverrides: {
                    // index.html sets viewport-fit=cover, so the page reaches under the notch and home indicator;
                    // keep content out of those areas.
                    body: {
                        paddingTop: "env(safe-area-inset-top, 0px)",
                        paddingRight: "env(safe-area-inset-right, 0px)",
                        paddingBottom: "env(safe-area-inset-bottom, 0px)",
                        paddingLeft: "env(safe-area-inset-left, 0px)",
                    },
                },
            },
            MuiButtonBase: {
                styleOverrides: { root: { "&.Mui-focusVisible": focusRing } },
            },
            MuiButton: {
                styleOverrides: {
                    root: { minHeight: minTarget, minWidth: minTarget },
                    outlined: { borderColor: c.border },
                },
            },
            MuiToggleButton: {
                styleOverrides: {
                    root: {
                        minHeight: minTarget,
                        minWidth: minTarget,
                        borderColor: c.border,
                        color: c.text,
                        "&.Mui-selected, &.Mui-selected:hover": { backgroundColor: c.accentSoft, color: c.text },
                    },
                },
            },
            MuiIconButton: {
                styleOverrides: { root: { minHeight: minTarget, minWidth: minTarget } },
            },
            MuiSlider: {
                styleOverrides: {
                    thumb: {
                        // The visible thumb stays small; its hit area is a full target.
                        "&::after": { width: minTarget, height: minTarget },
                        "&.Mui-focusVisible": { ...focusRing, boxShadow: "none" },
                    },
                },
            },
            MuiLink: {
                defaultProps: { underline: "always" },
                styleOverrides: { root: { color: c.accent, "&.Mui-focusVisible, &:focus-visible": focusRing } },
            },
            MuiOutlinedInput: {
                styleOverrides: { notchedOutline: { borderColor: c.border } },
            },
            MuiPaper: {
                // MUI lightens dark-mode paper with a white overlay; the surface token is already the intended colour.
                styleOverrides: { root: { backgroundImage: "none" } },
            },
        },
    });
};
