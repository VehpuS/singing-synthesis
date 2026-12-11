import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

import { DESKTOP_QUERY, LANDSCAPE_QUERY, layoutForSize, useLayout, type Layout } from "./useLayout";

/** Viewport sizes in CSS px and the layout each must get. */
const SIZES: Array<[string, number, number, Layout]> = [
    ["iPhone 15 portrait", 390, 844, "portrait"],
    ["iPhone 15 landscape", 844, 390, "landscape"],
    ["iPhone SE landscape", 667, 375, "landscape"],
    ["small phone portrait", 320, 568, "portrait"],
    ["iPad Air portrait", 820, 1180, "portrait"],
    ["iPad Air landscape", 1180, 820, "desktop"],
    ["desktop", 1440, 900, "desktop"],
    ["small laptop", 1024, 768, "desktop"],
    ["narrow desktop window", 600, 900, "portrait"],
    ["short wide window, at the landscape limit", 1200, 499, "landscape"],
    ["just tall enough for desktop", 900, 500, "desktop"],
    ["just too narrow for desktop", 899, 600, "portrait"],
];

/** Evaluates the min/max width/height and orientation features the layout queries use. */
const matches = (query: string, width: number, height: number) =>
    query.split(" and ").every((feature) => {
        const [name, value] = feature
            .replace(/[()]/g, "")
            .split(":")
            .map((part) => part.trim());
        const px = parseFloat(value);
        switch (name) {
            case "min-width":
                return width >= px;
            case "max-width":
                return width <= px;
            case "min-height":
                return height >= px;
            case "max-height":
                return height <= px;
            case "orientation":
                return value === (width > height ? "landscape" : "portrait");
            default:
                throw new Error(`Unexpected media feature ${name}`);
        }
    });

/** A matchMedia over a viewport that can be resized. */
const mockViewport = (width: number, height: number) => {
    const size = { width, height };
    const listeners = new Map<string, Set<() => void>>();
    vi.stubGlobal(
        "matchMedia",
        vi.fn((query: string) => ({
            get matches() {
                return matches(query, size.width, size.height);
            },
            media: query,
            addEventListener: (_: string, listener: () => void) =>
                listeners.set(query, (listeners.get(query) ?? new Set()).add(listener)),
            removeEventListener: (_: string, listener: () => void) => listeners.get(query)?.delete(listener),
            addListener: (listener: () => void) =>
                listeners.set(query, (listeners.get(query) ?? new Set()).add(listener)),
            removeListener: (listener: () => void) => listeners.get(query)?.delete(listener),
        }))
    );
    return {
        resize(newWidth: number, newHeight: number) {
            size.width = newWidth;
            size.height = newHeight;
            listeners.forEach((set) => set.forEach((listener) => listener()));
        },
    };
};

describe("layoutForSize", () => {
    it.each(SIZES)("%s (%i × %i) is %s", (_, width, height, layout) => {
        expect(layoutForSize({ width, height })).toBe(layout);
    });
});

describe("useLayout", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it.each(SIZES)("%s (%i × %i) is %s from the first render", (_, width, height, layout) => {
        mockViewport(width, height);
        const { result } = renderHook(() => useLayout());
        expect(result.current).toBe(layout);
    });

    it("its media queries give the layouts in the table", () => {
        for (const [, width, height, layout] of SIZES) {
            const landscape = matches(LANDSCAPE_QUERY, width, height);
            const desktop = matches(DESKTOP_QUERY, width, height);
            expect(landscape ? "landscape" : desktop ? "desktop" : "portrait").toBe(layout);
        }
    });

    it("switches when the phone rotates", () => {
        const viewport = mockViewport(390, 844);
        const { result } = renderHook(() => useLayout());
        expect(result.current).toBe("portrait");
        act(() => viewport.resize(844, 390));
        expect(result.current).toBe("landscape");
        act(() => viewport.resize(390, 844));
        expect(result.current).toBe("portrait");
    });
});
