import { describe, expect, it } from "vitest";

import { renderPublicFiles, renderRootFragments } from "./generate";
import { SERVED_AGENT_FILES } from "./servedFiles";

describe("the list of served agent files", () => {
    it("names exactly the files generate.ts writes into public/", async () => {
        const written = [...Object.keys(renderPublicFiles()), ...Object.keys(await renderRootFragments())];
        expect([...SERVED_AGENT_FILES].sort()).toEqual(written.sort());
    });
});
