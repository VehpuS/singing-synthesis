import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

import { useFileDrop } from "./useFileDrop";

/** A drag event over the window carrying the given files (jsdom has no DataTransfer). */
const drag = (type: string, files: File[] = [new File(["<score/>"], "score.musicxml")]) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: { types: ["Files"], files, dropEffect: "none" } });
    act(() => {
        window.dispatchEvent(event);
    });
    return event;
};

describe("useFileDrop", () => {
    it("shows a drag over the window and hands on a dropped file", () => {
        const onFile = vi.fn();
        const { result } = renderHook(() => useFileDrop(true, onFile));
        expect(result.current).toBe(false);

        drag("dragenter");
        expect(result.current).toBe(true);
        expect(drag("dragover").defaultPrevented, "the drop is allowed").toBe(true);
        const file = new File(["<score-partwise/>"], "choir.musicxml");
        const drop = drag("drop", [file]);
        expect(drop.defaultPrevented, "the browser does not open the file").toBe(true);
        expect(onFile).toHaveBeenCalledWith(file);
        expect(result.current).toBe(false);
    });

    it("ends the drag when it leaves the window, counting nested enters and leaves", () => {
        const { result } = renderHook(() => useFileDrop(true, vi.fn()));
        drag("dragenter");
        drag("dragenter");
        drag("dragleave");
        expect(result.current).toBe(true);
        drag("dragleave");
        expect(result.current).toBe(false);
    });

    it("ignores drags while disabled (phones) and drags that carry no files", () => {
        const onFile = vi.fn();
        const { result, rerender } = renderHook(({ enabled }) => useFileDrop(enabled, onFile), {
            initialProps: { enabled: false },
        });
        drag("dragenter");
        drag("drop");
        expect(result.current).toBe(false);
        expect(onFile).not.toHaveBeenCalled();

        rerender({ enabled: true });
        const text = new Event("dragenter", { bubbles: true });
        Object.defineProperty(text, "dataTransfer", { value: { types: ["text/plain"], files: [] } });
        act(() => {
            window.dispatchEvent(text);
        });
        expect(result.current).toBe(false);
    });
});
