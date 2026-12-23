import React from "react";

import { VERSION_FILE_NAME, type ClientBuildInfo } from "./appBuild";

/** How often an open page also checks for a newer build, besides each time it comes back to the front. */
export const VERSION_CHECK_MS = 30 * 60 * 1000;

export interface NewVersionOptions {
    /** The running build. */
    current: ClientBuildInfo;
    /** Reads the deployed build; resolves to undefined when it can't be read. Fetches `version.json` by default. */
    fetchDeployed?: () => Promise<ClientBuildInfo | undefined>;
}

/** The deployed build, read past every cache; undefined when the file isn't there (the dev server) or can't be read. */
export const fetchDeployedBuild = async (): Promise<ClientBuildInfo | undefined> => {
    try {
        const response = await fetch(`${import.meta.env.BASE_URL}${VERSION_FILE_NAME}?t=${Date.now()}`, {
            cache: "no-store",
        });
        if (!response.ok) return undefined;
        const info = (await response.json()) as Partial<ClientBuildInfo>;
        return typeof info.commit === "string" && typeof info.builtAt === "string"
            ? { commit: info.commit, builtAt: info.builtAt }
            : undefined;
    } catch {
        return undefined;
    }
};

/**
 * Whether a newer build than the running one is deployed (multitrack-web-audio-playback F.8). An app added to an
 * iPhone's Home Screen stays open for days with no reload, so it checks each time the page comes back to the front,
 * and every {@link VERSION_CHECK_MS} while it stays there. A development build ("dev") never asks.
 */
export function useNewVersion({ current, fetchDeployed = fetchDeployedBuild }: NewVersionOptions) {
    const [newer, setNewer] = React.useState<ClientBuildInfo>();

    React.useEffect(() => {
        if (current.commit === "dev") return;
        let cancelled = false;
        const check = async () => {
            const deployed = await fetchDeployed();
            if (cancelled || !deployed || deployed.commit === current.commit) return;
            // Only a build made after this one: a cached older file never offers to go back.
            if (Date.parse(deployed.builtAt) > Date.parse(current.builtAt)) setNewer(deployed);
        };
        const onVisible = () => {
            if (document.visibilityState === "visible") void check();
        };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("pageshow", onVisible);
        const timer = setInterval(() => void check(), VERSION_CHECK_MS);
        return () => {
            cancelled = true;
            document.removeEventListener("visibilitychange", onVisible);
            window.removeEventListener("pageshow", onVisible);
            clearInterval(timer);
        };
    }, [current.commit, current.builtAt, fetchDeployed]);

    return newer;
}
