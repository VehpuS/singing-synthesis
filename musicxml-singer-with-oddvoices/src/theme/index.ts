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

/** The query for the system's "reduce motion" setting. */
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * MUI's transition durations, all 0, and no CSS transitions: dialogs, menus and accordions change at once. Ripples
 * are turned off in `components` (`MuiButtonBase`).
 */
const noMotion = {
    create: () => "none",
    // Collapse (accordions) times "auto" heights with this, not with the durations below.
    getAutoHeightDuration: () => 0,
    duration: {
        shortest: 0,
        shorter: 0,
        short: 0,
        standard: 0,
        complex: 0,
        enteringScreen: 0,
        leavingScreen: 0,
    },
};

/**
 * The MUI theme for one colour scheme, built only from tokens. With `reducedMotion`, expanding, sliding and fading
 * transitions are replaced by instant changes.
 */
export const createAppTheme = (scheme: ColorScheme, { reducedMotion = false } = {}): Theme => {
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
        ...(reducedMotion ? { transitions: noMotion } : {}),
        components: {
            MuiTypography: {
                // Subtitles are labels, not headings: MUI renders them as <h6> by default, which puts stray level-6
                // headings in the page outline. A heading says so with `component`.
                defaultProps: { variantMapping: { subtitle1: "p", subtitle2: "p" } },
            },
            MuiCssBaseline: {
                // Plain links (About, licences) take the accent too; the browser's default blue fails on the dark page.
                styleOverrides: { a: { color: c.accent, "&:focus-visible": focusRing } },
            },
            MuiButtonBase: {
                // No ripple (the expanding circle on press) when the system asks for reduced motion.
                defaultProps: { disableRipple: reducedMotion },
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
            MuiMenuItem: {
                // MUI drops menu items to their content's height (about 36 px) from the small breakpoint up.
                styleOverrides: { root: { minHeight: minTarget, "@media (min-width: 0px)": { minHeight: minTarget } } },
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
            MuiCircularProgress: {
                // One steady rotation: MUI's default also grows and shrinks the arc on its own timing, which on a 16 px
                // spinner reads as a second rotation (score-loading-skeleton F.2).
                defaultProps: { disableShrink: true },
            },
            MuiSkeleton: {
                // The loading skeletons stay still when the system asks for reduced motion (score-loading-skeleton).
                defaultProps: { animation: reducedMotion ? false : "pulse" },
            },
            MuiPaper: {
                // MUI lightens dark-mode paper with a white overlay; the surface token is already the intended colour.
                styleOverrides: { root: { backgroundImage: "none" } },
            },
        },
    });
};
