import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { APP_BUILD, VERSION_FILE_NAME, describeBuild, type ClientBuildInfo } from "./appBuild";
import { VERSION_FILE, readBuildInfo } from "./buildInfo";
import { NewVersionNotice } from "./NewVersionNotice";
import { VERSION_CHECK_MS, fetchDeployedBuild, useNewVersion } from "./useNewVersion";

// multitrack-web-audio-playback F.8: which build is running, and a notice when a newer one is deployed.

const CURRENT: ClientBuildInfo = { commit: "aaaaaaa", builtAt: "2026-12-23T06:00:00.000Z" };
const NEWER: ClientBuildInfo = { commit: "bbbbbbb", builtAt: "2026-12-23T08:00:00.000Z" };
const OLDER: ClientBuildInfo = { commit: "ccccccc", builtAt: "2026-12-22T08:00:00.000Z" };

/** Brings the page back to the front, as reopening an app from the Home Screen does. */
const comeToFront = async () => {
    await act(async () => {
        Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
    });
};

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("build info", () => {
    it("names the build by its commit and day, and a development build as such", () => {
        expect(describeBuild(CURRENT, "en-US")).toBe("Version aaaaaaa, built Dec 23, 2026");
        expect(describeBuild({ commit: "dev", builtAt: CURRENT.builtAt })).toBe("Development build");
    });

    it("is a development build in the unit tests", () => {
        expect(APP_BUILD.commit).toBe("dev");
    });

    it("takes the commit from GitHub Actions, shortened", () => {
        vi.stubEnv("GITHUB_SHA", "0123456789abcdef");
        try {
            expect(readBuildInfo(new Date(CURRENT.builtAt))).toEqual({ commit: "0123456", builtAt: CURRENT.builtAt });
        } finally {
            vi.unstubAllEnvs();
        }
    });

    it("names the same version file on the page and in the build", () => {
        expect(VERSION_FILE_NAME).toBe(VERSION_FILE);
    });
});

describe("fetchDeployedBuild", () => {
    it("reads version.json past the cache", async () => {
        const fetch = vi.fn(async () => new Response(JSON.stringify(NEWER)));
        vi.stubGlobal("fetch", fetch);
        await expect(fetchDeployedBuild()).resolves.toEqual(NEWER);
        const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toMatch(/version\.json\?t=\d+$/);
        expect(init.cache).toBe("no-store");
    });

    it("gives nothing for a missing file, a failed request or a file of another shape", async () => {
        vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
        await expect(fetchDeployedBuild()).resolves.toBeUndefined();
        vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
        await expect(fetchDeployedBuild()).resolves.toBeUndefined();
        vi.stubGlobal("fetch", async () => new Response("<html>"));
        await expect(fetchDeployedBuild()).resolves.toBeUndefined();
        vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ commit: 7 })));
        await expect(fetchDeployedBuild()).resolves.toBeUndefined();
    });
});

describe("useNewVersion", () => {
    it("finds a newer build when the page comes back to the front", async () => {
        const fetchDeployed = vi.fn(async () => NEWER);
        const { result } = renderHook(() => useNewVersion({ current: CURRENT, fetchDeployed }));
        expect(result.current).toBeUndefined();
        await comeToFront();
        await waitFor(() => expect(result.current).toEqual(NEWER));
    });

    it("also checks on a timer while the page stays in front", async () => {
        vi.useFakeTimers();
        const fetchDeployed = vi.fn(async () => NEWER);
        const { result } = renderHook(() => useNewVersion({ current: CURRENT, fetchDeployed }));
        await act(async () => vi.advanceTimersByTime(VERSION_CHECK_MS));
        expect(fetchDeployed).toHaveBeenCalledTimes(1);
        expect(result.current).toEqual(NEWER);
    });

    it("offers nothing for the same build, an older one, or one it can't read", async () => {
        for (const deployed of [CURRENT, OLDER, undefined]) {
            const fetchDeployed = vi.fn(async () => deployed);
            const { result, unmount } = renderHook(() => useNewVersion({ current: CURRENT, fetchDeployed }));
            await comeToFront();
            await waitFor(() => expect(fetchDeployed).toHaveBeenCalled());
            expect(result.current).toBeUndefined();
            unmount();
        }
    });

    it("never asks in a development build", async () => {
        const fetchDeployed = vi.fn(async () => NEWER);
        renderHook(() => useNewVersion({ current: { commit: "dev", builtAt: CURRENT.builtAt }, fetchDeployed }));
        await comeToFront();
        expect(fetchDeployed).not.toHaveBeenCalled();
    });
});

describe("NewVersionNotice", () => {
    it("offers Reload once a newer build is out, and stays closed for it once closed", async () => {
        const onReload = vi.fn();
        render(<NewVersionNotice current={CURRENT} fetchDeployed={async () => NEWER} onReload={onReload} />);
        expect(screen.queryByText(/A newer version/)).toBeNull();

        await comeToFront();
        await screen.findByText(/A newer version of MusicXML Singer is ready/);
        fireEvent.click(screen.getByRole("button", { name: "Reload" }));
        expect(onReload).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "Close" }));
        await waitFor(() => expect(screen.queryByText(/A newer version/)).toBeNull());
        await comeToFront();
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(screen.queryByText(/A newer version/)).toBeNull();
    });
});
