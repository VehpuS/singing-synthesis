import useMediaQuery from "@mui/material/useMediaQuery";

import type { ColorScheme } from "./tokens";

/** The query the theme follows; the score's "Match theme" appearance resolves from the same one. */
export const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

/** The system's colour scheme, read on the first render (no SSR) and updated when it changes. */
export const useSystemColorScheme = (): ColorScheme =>
    useMediaQuery(DARK_SCHEME_QUERY, { noSsr: true }) ? "dark" : "light";
