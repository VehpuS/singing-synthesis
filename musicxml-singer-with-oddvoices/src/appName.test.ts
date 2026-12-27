import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { APP_NAME, FORMER_APP_NAME } from "./appName";

// The app has one name (openspec/changes/open-musescore-files, spec app-name, task 5.1).

const appDir = resolve(__dirname, "..");
const read = (file: string) => readFileSync(resolve(appDir, file), "utf8");

/** Files that may spell a name out: where the names are written, and tests that check what a visitor sees. */
const SPELLS_IT_OUT = /^src\/appName\.ts$|\.test\.tsx?$/;

describe("the app's name", () => {
    it("is the page title in every mode", () => {
        expect(read(".env.production").trim()).toBe(`VITE_APP_TITLE=${APP_NAME}`);
        for (const mode of ["development", "e2e"]) expect(read(`.env.${mode}`)).toContain(`VITE_APP_TITLE=${APP_NAME} (`);
    });

    it("is in the link preview, its picture and the picture's description", () => {
        const html = new DOMParser().parseFromString(read("index.html"), "text/html");
        const content = (property: string) =>
            html.querySelector(`meta[property="${property}"]`)?.getAttribute("content");
        expect(content("og:site_name")).toBe(APP_NAME);
        expect(content("og:title")).toBe(APP_NAME);
        expect(content("og:image:alt")).toContain(APP_NAME);
        expect(read("scripts/og-image.svg")).toContain(`>${APP_NAME}</text>`);
        expect(read("index.html") + read("scripts/og-image.svg")).not.toContain(FORMER_APP_NAME);
    });

    it("is spelled out nowhere else in the source, and neither is the old one", () => {
        const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "src"], {
            cwd: appDir,
            encoding: "utf8",
        })
            .split("\n")
            .filter((file) => /\.tsx?$/.test(file) && !SPELLS_IT_OUT.test(file));
        expect(files).toContain("src/components/App/index.tsx");
        const spelled = files.filter((file) => new RegExp(`${APP_NAME}|${FORMER_APP_NAME}`).test(read(file)));
        expect(spelled).toEqual([]);
    });
});
