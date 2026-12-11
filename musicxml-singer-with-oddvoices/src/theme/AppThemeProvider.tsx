import * as React from "react";
import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";

import { createAppTheme } from ".";
import { useSystemColorScheme } from "./useSystemColorScheme";

/**
 * Applies the app theme for the system's colour scheme, with `CssBaseline` setting the page
 * background, text colour and `color-scheme` (so scrollbars and form controls match).
 */
export const AppThemeProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
    const scheme = useSystemColorScheme();
    const theme = React.useMemo(() => createAppTheme(scheme), [scheme]);
    return (
        <ThemeProvider theme={theme}>
            <CssBaseline enableColorScheme />
            {children}
        </ThemeProvider>
    );
};
