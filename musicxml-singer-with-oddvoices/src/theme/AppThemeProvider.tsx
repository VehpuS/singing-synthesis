import * as React from "react";
import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";

import { createAppTheme, REDUCED_MOTION_QUERY } from ".";
import { useSystemColorScheme } from "./useSystemColorScheme";

/**
 * Applies the app theme for the system's colour scheme and motion setting, with `CssBaseline` setting the page
 * background, text colour and `color-scheme` (so scrollbars and form controls match).
 */
export const AppThemeProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
    const scheme = useSystemColorScheme();
    const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY, { noSsr: true });
    const theme = React.useMemo(() => createAppTheme(scheme, { reducedMotion }), [scheme, reducedMotion]);
    return (
        <ThemeProvider theme={theme}>
            <CssBaseline enableColorScheme />
            {children}
        </ThemeProvider>
    );
};
