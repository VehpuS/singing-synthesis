import type { SxProps, Theme } from "@mui/material/styles";

import { scoreColors, type ColorScheme } from "./tokens";

/** The colour OpenSheetMusicDisplay draws every default element with (notes, stems, staff lines, text). */
const OSMD_DEFAULT_INK = "#000000";

/**
 * Styles for the element around OSMD's SVG: the page colour of the given appearance, and the ink colour in place
 * of OSMD's default black. Only elements drawn in that default black change, so anything coloured on purpose (a
 * coloured note, a future playback cursor) keeps its colour. Switching appearance is a style change only: OSMD
 * neither loads nor lays out the score again, and the scroll position stays.
 */
export const scoreSurfaceSx = (appearance: ColorScheme): SxProps<Theme> => {
    const { scorePage, scoreInk } = scoreColors[appearance];
    return {
        backgroundColor: scorePage,
        color: scoreInk,
        // SVG's own default fill is black too: elements with no fill of their own inherit the ink instead.
        "& svg": { fill: "currentColor" },
        [`& svg [fill="${OSMD_DEFAULT_INK}"]`]: { fill: "currentColor" },
        [`& svg [stroke="${OSMD_DEFAULT_INK}"]`]: { stroke: "currentColor" },
    };
};
