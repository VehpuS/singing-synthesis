/**
 * Design tokens: the only source of colours, type, spacing, radii and target sizes in the app.
 * Components read them through the MUI theme built in ./index.ts; nothing outside src/theme/
 * should write a colour literal.
 *
 * The dark scheme reuses the Nocturne ramps from choir-lms (neutral and accent, light 100 to dark
 * 900). The light scheme uses their counterparts on a near-white ground. Every text role meets
 * 4.5:1 and every border or focus role 3:1 against each ground of its scheme (tokens.test.ts).
 */

export const neutralRamp = {
    100: "#e9e9ed",
    200: "#cfd3e5",
    300: "#b2b6ca",
    400: "#9397ab",
    500: "#75798c",
    600: "#3f424d",
    700: "#292b31",
    800: "#232532",
    900: "#161826",
} as const;

export const accentRamp = {
    100: "#f5f4ff",
    200: "#d2cefd",
    300: "#b5abfc",
    400: "#a396ea",
    500: "#9184d9",
    600: "#796cbf",
    700: "#423a6a",
    800: "#2b2741",
    900: "#1d1f30",
} as const;

/** Light-scheme accent: a step between accent 600 and 700, dark enough for text on white (6.7:1). */
const lightAccent = "#5b4fa8";

export type ColorScheme = "light" | "dark";

/** Semantic colour roles, one set per scheme. */
export interface ColorRoles {
    /** Page background, behind everything. */
    bg: string;
    /** Cards and panes. */
    surface: string;
    /** Bars docked to the edges: the top bar and the transport. */
    surfaceRaised: string;
    text: string;
    textSecondary: string;
    /** Accent for text, icons, the slider and primary buttons. */
    accent: string;
    /** Text and icons on an `accent` fill. */
    onAccent: string;
    /** An `accent` fill while hovered or pressed; `onAccent` stays readable on it. */
    accentHover: string;
    /** A pressed toggle's or selected option's fill; `text` stays readable on it. */
    accentSoft: string;
    /** Borders of controls (outlined buttons, inputs). */
    border: string;
    /** Decorative separators only; never the sole edge of a control. */
    divider: string;
    danger: string;
    success: string;
    focusRing: string;
}

export const colors: Record<ColorScheme, ColorRoles> = {
    light: {
        bg: "#f4f4f8",
        surface: "#ffffff",
        surfaceRaised: "#ffffff",
        text: neutralRamp[900],
        textSecondary: "#4a4d5c",
        accent: lightAccent,
        onAccent: "#ffffff",
        accentHover: accentRamp[700],
        accentSoft: "#ebe8fb",
        border: neutralRamp[500],
        divider: neutralRamp[200],
        danger: "#b3261e",
        success: "#1e7b3a",
        focusRing: lightAccent,
    },
    dark: {
        bg: neutralRamp[900],
        surface: neutralRamp[800],
        surfaceRaised: "#1b1e2c",
        text: neutralRamp[100],
        textSecondary: neutralRamp[300],
        accent: accentRamp[300],
        onAccent: neutralRamp[900],
        accentHover: accentRamp[200],
        accentSoft: accentRamp[800],
        border: neutralRamp[500],
        divider: neutralRamp[600],
        danger: "#f28b82",
        success: "#81c995",
        focusRing: accentRamp[300],
    },
};

/** The score's page and ink per score appearance (light page or dark page), independent of the app scheme. */
export const scoreColors: Record<ColorScheme, { scorePage: string; scoreInk: string }> = {
    // Printed-score look: black notation on white.
    light: { scorePage: "#ffffff", scoreInk: "#000000" },
    dark: { scorePage: neutralRamp[900], scoreInk: neutralRamp[100] },
};

export const fontFamily = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/** Type scale in rem, so text follows the browser's text size. Nothing below 0.8125rem (13 px). */
export const typeScale = {
    h4: { fontSize: "1.75rem", lineHeight: 1.2, fontWeight: 600 },
    h5: { fontSize: "1.5rem", lineHeight: 1.25, fontWeight: 600 },
    h6: { fontSize: "1.25rem", lineHeight: 1.3, fontWeight: 600 },
    subtitle1: { fontSize: "1.0625rem", lineHeight: 1.4, fontWeight: 600 },
    subtitle2: { fontSize: "0.9375rem", lineHeight: 1.4, fontWeight: 600 },
    body1: { fontSize: "1rem", lineHeight: 1.5 },
    body2: { fontSize: "0.875rem", lineHeight: 1.45 },
    button: { fontSize: "0.9375rem", lineHeight: 1.5, fontWeight: 600, textTransform: "none" },
    caption: { fontSize: "0.8125rem", lineHeight: 1.4 },
} as const;

/** Spacing unit in px: theme.spacing(n) is n × 8 px. */
export const spacingUnit = 8;

export const radii = { sm: 8, md: 12, lg: 16 } as const;

/** Shown to screen readers only. */
export const visuallyHidden = {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
} as const;

/** Minimum size of any touch or pointer target, in px (WCAG 2.5.5 / Apple HIG). */
export const minTarget = 44;

/** Width of the keyboard focus ring and its gap from the control, in px. */
export const focusRingWidth = 3;
export const focusRingOffset = 2;
