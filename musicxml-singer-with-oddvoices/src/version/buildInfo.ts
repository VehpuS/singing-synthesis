import { execSync } from "node:child_process";

/** Which build of the app this is: the commit it was built from and when (multitrack-web-audio-playback F.8). */
export interface BuildInfo {
    /** The commit's short hash, or "dev" where there is no git. */
    commit: string;
    /** When it was built, as an ISO 8601 time. */
    builtAt: string;
}

/** The file the build writes next to index.html, which an open page fetches to learn whether a newer build is out. */
export const VERSION_FILE = "version.json";

/** This build's info, for vite.config.ts. GitHub Actions gives the commit as GITHUB_SHA; elsewhere git is asked. */
export const readBuildInfo = (now = new Date()): BuildInfo => {
    let commit = process.env.GITHUB_SHA ?? "";
    if (!commit) {
        try {
            commit = execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
        } catch {
            commit = "";
        }
    }
    return { commit: commit ? commit.slice(0, 7) : "dev", builtAt: now.toISOString() };
};
