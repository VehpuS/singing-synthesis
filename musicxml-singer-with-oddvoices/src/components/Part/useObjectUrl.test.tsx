import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

import { useObjectUrl } from "./useObjectUrl";

// jsdom has no object URLs; track which ones are live.
const live = new Set<string>();
let created = 0;

describe("useObjectUrl", () => {
    beforeEach(() => {
        live.clear();
        created = 0;
        URL.createObjectURL = vi.fn(() => {
            const url = `blob:test/${++created}`;
            live.add(url);
            return url;
        });
        URL.revokeObjectURL = vi.fn((url: string) => void live.delete(url));
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("returns a live URL under StrictMode's double effects", async () => {
        const data = new Uint8Array([1, 2, 3]);
        const { result } = renderHook(() => useObjectUrl(data, "audio/wav"), { wrapper: React.StrictMode });
        await waitFor(() => expect(result.current).toBeDefined());
        expect(live.has(result.current!)).toBe(true);
    });

    it("revokes the old URL when the data changes, and the last one on unmount", async () => {
        const { result, rerender, unmount } = renderHook(({ data }) => useObjectUrl(data, "audio/wav"), {
            initialProps: { data: new Uint8Array([1]) },
        });
        await waitFor(() => expect(result.current).toBeDefined());
        const first = result.current!;

        rerender({ data: new Uint8Array([2]) });
        await waitFor(() => expect(result.current).not.toBe(first));
        expect(live.has(first)).toBe(false);
        expect(live.has(result.current!)).toBe(true);

        unmount();
        expect(live.size).toBe(0);
    });

    it("returns no URL without data", () => {
        const { result } = renderHook(() => useObjectUrl(undefined, "audio/wav"));
        expect(result.current).toBeUndefined();
    });
});
