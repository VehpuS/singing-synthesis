import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useTheme } from "@mui/material/styles";

import { AppThemeProvider } from "./AppThemeProvider";
import { DARK_SCHEME_QUERY } from "./useSystemColorScheme";
import { colors } from "./tokens";

/** A controllable `prefers-color-scheme` media query. */
const mockSystemScheme = (initiallyDark: boolean) => {
    let dark = initiallyDark;
    const listeners = new Set<(event: { matches: boolean }) => void>();
    vi.stubGlobal(
        "matchMedia",
        vi.fn((query: string) => ({
            get matches() {
                return query === DARK_SCHEME_QUERY && dark;
            },
            media: query,
            addEventListener: (_: string, listener: (event: { matches: boolean }) => void) => listeners.add(listener),
            removeEventListener: (_: string, listener: (event: { matches: boolean }) => void) =>
                listeners.delete(listener),
            addListener: (listener: (event: { matches: boolean }) => void) => listeners.add(listener),
            removeListener: (listener: (event: { matches: boolean }) => void) => listeners.delete(listener),
        }))
    );
    return {
        setDark(value: boolean) {
            dark = value;
            listeners.forEach((listener) => listener({ matches: value }));
        },
    };
};

const SchemeProbe = () => {
    const theme = useTheme();
    return <p data-testid="probe">{`${theme.palette.mode} ${theme.palette.background.default}`}</p>;
};

describe("AppThemeProvider", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("uses the dark theme from the first render when the system is dark", () => {
        mockSystemScheme(true);
        render(
            <AppThemeProvider>
                <SchemeProbe />
            </AppThemeProvider>
        );
        expect(screen.getByTestId("probe")).toHaveTextContent(`dark ${colors.dark.bg}`);
    });

    it("uses the light theme when the system is light", () => {
        mockSystemScheme(false);
        render(
            <AppThemeProvider>
                <SchemeProbe />
            </AppThemeProvider>
        );
        expect(screen.getByTestId("probe")).toHaveTextContent(`light ${colors.light.bg}`);
    });

    it("follows the system when its scheme changes", () => {
        const system = mockSystemScheme(false);
        render(
            <AppThemeProvider>
                <SchemeProbe />
            </AppThemeProvider>
        );
        act(() => system.setDark(true));
        expect(screen.getByTestId("probe")).toHaveTextContent(`dark ${colors.dark.bg}`);
    });

    it("sets the page background and color-scheme from the theme", () => {
        mockSystemScheme(true);
        render(
            <AppThemeProvider>
                <SchemeProbe />
            </AppThemeProvider>
        );
        expect(getComputedStyle(document.body).backgroundColor).toBe("rgb(22, 24, 38)");
        expect(getComputedStyle(document.documentElement).colorScheme).toBe("dark");
    });
});
