import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

import {
    SCORE_APPEARANCE_KEY,
    readScoreAppearance,
    resolveScoreAppearance,
    storeScoreAppearance,
    type ScoreAppearance,
} from "./scoreAppearance";
import type { ColorScheme } from "./tokens";
import { useScoreAppearance } from "./useScoreAppearance";
import { DARK_SCHEME_QUERY } from "./useSystemColorScheme";

describe("resolveScoreAppearance", () => {
    it.each<[ScoreAppearance, ColorScheme, ColorScheme]>([
        ["match", "light", "light"],
        ["match", "dark", "dark"],
        ["light", "dark", "light"],
        ["light", "light", "light"],
        ["dark", "light", "dark"],
        ["dark", "dark", "dark"],
    ])("%s with a %s system is a %s page", (appearance, system, page) => {
        expect(resolveScoreAppearance(appearance, system)).toBe(page);
    });
});

describe("stored score appearance", () => {
    afterEach(() => {
        window.localStorage.clear();
        vi.restoreAllMocks();
    });

    it("defaults to matching the theme", () => {
        expect(readScoreAppearance()).toBe("match");
    });

    it("reads back what was stored", () => {
        storeScoreAppearance("dark");
        expect(window.localStorage.getItem(SCORE_APPEARANCE_KEY)).toBe("dark");
        expect(readScoreAppearance()).toBe("dark");
    });

    it("ignores a value it does not know", () => {
        window.localStorage.setItem(SCORE_APPEARANCE_KEY, "sepia");
        expect(readScoreAppearance()).toBe("match");
    });

    it("works without storage", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new DOMException("blocked", "SecurityError");
        });
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new DOMException("blocked", "SecurityError");
        });
        expect(readScoreAppearance()).toBe("match");
        expect(() => storeScoreAppearance("light")).not.toThrow();
    });
});

describe("useScoreAppearance", () => {
    const listeners = new Set<() => void>();
    let systemDark = false;

    const mockSystem = (dark: boolean) => {
        systemDark = dark;
        vi.stubGlobal(
            "matchMedia",
            vi.fn((query: string) => ({
                get matches() {
                    return query === DARK_SCHEME_QUERY && systemDark;
                },
                media: query,
                addEventListener: (_: string, listener: () => void) => listeners.add(listener),
                removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
                addListener: (listener: () => void) => listeners.add(listener),
                removeListener: (listener: () => void) => listeners.delete(listener),
            }))
        );
    };

    afterEach(() => {
        window.localStorage.clear();
        listeners.clear();
        vi.unstubAllGlobals();
    });

    it("matches the system scheme by default, and follows it when it changes", () => {
        mockSystem(true);
        const { result } = renderHook(() => useScoreAppearance());
        expect(result.current.appearance).toBe("match");
        expect(result.current.resolved).toBe("dark");
        act(() => {
            systemDark = false;
            listeners.forEach((listener) => listener());
        });
        expect(result.current.resolved).toBe("light");
    });

    it("keeps a chosen page whatever the system does, and remembers it", () => {
        mockSystem(true);
        const { result, unmount } = renderHook(() => useScoreAppearance());
        act(() => result.current.setAppearance("light"));
        expect(result.current.resolved).toBe("light");
        unmount();

        const { result: next } = renderHook(() => useScoreAppearance());
        expect(next.current.appearance).toBe("light");
        expect(next.current.resolved).toBe("light");
    });
});
