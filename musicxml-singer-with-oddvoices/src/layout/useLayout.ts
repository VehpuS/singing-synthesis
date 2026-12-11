import useMediaQuery from "@mui/material/useMediaQuery";

/**
 * The three arrangements of the app shell (openspec responsive-layout-and-design-tokens, design Decision 1).
 * Chosen by viewport size, never by device: a narrow desktop window gets the phone layout, a tablet in landscape
 * the desktop one.
 */
export type Layout = "portrait" | "landscape" | "desktop";

/** A phone on its side: short and wider than tall. Checked first, so it wins over the desktop query. */
export const LANDSCAPE_QUERY = "(max-height: 499px) and (orientation: landscape)";
/** Room for the score beside the part list. */
export const DESKTOP_QUERY = "(min-width: 900px) and (min-height: 500px)";

/** The layout for a viewport size, by the same rules as the media queries (for tests and non-React code). */
export const layoutForSize = ({ width, height }: { width: number; height: number }): Layout => {
    // CSS orientation is landscape when width > height (a square viewport is portrait).
    if (height <= 499 && width > height) return "landscape";
    if (width >= 900 && height >= 500) return "desktop";
    return "portrait";
};

/** The current layout, right from the first render (no SSR), updated when the viewport changes. */
export const useLayout = (): Layout => {
    const landscape = useMediaQuery(LANDSCAPE_QUERY, { noSsr: true });
    const desktop = useMediaQuery(DESKTOP_QUERY, { noSsr: true });
    return landscape ? "landscape" : desktop ? "desktop" : "portrait";
};
