/** Which build of the app this is (multitrack-web-audio-playback F.8); the same shape as `version.json`. */
export interface ClientBuildInfo {
    /** The commit's short hash, or "dev" in a development build. */
    commit: string;
    /** When it was built, as an ISO 8601 time. */
    builtAt: string;
}

/** The file next to index.html that says which build is deployed. Keep in step with `VERSION_FILE` in buildInfo.ts. */
export const VERSION_FILE_NAME = "version.json";

/** The running build, set by vite.config.ts. */
export const APP_BUILD: ClientBuildInfo = __APP_BUILD__;

/** "abc1234, built Dec 23, 2026" for About; "development build" in development. */
export const describeBuild = ({ commit, builtAt }: ClientBuildInfo, locale?: string) => {
    if (commit === "dev") return "Development build";
    const date = new Date(builtAt);
    const day = Number.isNaN(date.getTime())
        ? ""
        : `, built ${date.toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" })}`;
    return `Version ${commit}${day}`;
};
