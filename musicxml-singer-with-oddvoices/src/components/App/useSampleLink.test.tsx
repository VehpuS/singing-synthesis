import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

import { CHOIR_SAMPLE, LANGUAGE_DEMOS } from "../../samples";
import { useSampleLink } from "./useSampleLink";

// Spec: openspec/changes/agent-access, follow-up A.15: a link such as ?sample=satb-short opens the app with that
// sample loaded, for a person or an agent sharing a page that's ready to play, and so the CI WebMCP audit sees every tool.

const open = (search: string) => window.history.replaceState(null, "", `/${search}`);

afterEach(() => open(""));

describe("useSampleLink", () => {
    it("loads the sample a link names, once", () => {
        open("?sample=satb-short");
        const trySample = vi.fn(async () => ({ loaded: true as const }));
        const { rerender } = renderHook(() => useSampleLink(trySample, vi.fn()));
        rerender();
        expect(trySample).toHaveBeenCalledTimes(1);
        expect(trySample).toHaveBeenCalledWith(CHOIR_SAMPLE);
    });

    it("finds a language demo by its file name", () => {
        const hebrew = LANGUAGE_DEMOS.find((demo) => demo.file === "language-he.musicxml")!;
        open("?sample=language-he");
        const trySample = vi.fn(async () => ({ loaded: true as const }));
        renderHook(() => useSampleLink(trySample, vi.fn()));
        expect(trySample).toHaveBeenCalledWith(hebrew);
    });

    it("says so when the link names a sample the app doesn't have, and loads nothing", () => {
        open("?sample=martian");
        const trySample = vi.fn();
        const setUploadError = vi.fn();
        renderHook(() => useSampleLink(trySample, setUploadError));
        expect(trySample).not.toHaveBeenCalled();
        expect(setUploadError).toHaveBeenCalledWith(
            expect.stringContaining('This link asks for a sample called "martian"')
        );
    });

    it("does nothing without a sample in the link", () => {
        const trySample = vi.fn();
        const setUploadError = vi.fn();
        renderHook(() => useSampleLink(trySample, setUploadError));
        expect(trySample).not.toHaveBeenCalled();
        expect(setUploadError).not.toHaveBeenCalled();
    });
});
