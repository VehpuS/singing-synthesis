import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { readHelpHash, useHelpLink } from "./useHelpLink";

const goTo = (url: string) => window.history.replaceState(null, "", url);

afterEach(() => goTo("/"));

describe("readHelpHash", () => {
    it("reads #help and #help-<section>, and nothing else", () => {
        expect(readHelpHash("#help")).toEqual({ open: true });
        expect(readHelpHash("#help-languages")).toEqual({ open: true, section: "languages" });
        expect(readHelpHash("#help-nowhere")).toBeUndefined();
        expect(readHelpHash("#parts")).toBeUndefined();
        expect(readHelpHash("")).toBeUndefined();
    });
});

describe("useHelpLink", () => {
    it("is closed without a help link", () => {
        const { result } = renderHook(() => useHelpLink());
        expect(result.current.help).toEqual({ open: false });
    });

    it("opens from the address, and closing takes the hash off but keeps the sample", () => {
        goTo("/?sample=satb-short#help-play");
        const { result } = renderHook(() => useHelpLink());
        expect(result.current.help).toEqual({ open: true, section: "play" });
        act(() => result.current.closeHelp());
        expect(result.current.help.open).toBe(false);
        expect(window.location.hash).toBe("");
        expect(window.location.search).toBe("?sample=satb-short");
    });

    it("opens when the hash changes to a help link", () => {
        const { result } = renderHook(() => useHelpLink());
        act(() => {
            goTo("/#help");
            window.dispatchEvent(new HashChangeEvent("hashchange"));
        });
        expect(result.current.help).toEqual({ open: true });
    });

    it("opens at the top from a button", () => {
        const { result } = renderHook(() => useHelpLink());
        act(() => result.current.openHelp());
        expect(result.current.help).toEqual({ open: true });
    });
});
