import React from "react";

import { SAMPLES_BY_ID, type SampleScore } from "../../samples";
import type { LoadOutcome } from "./useSinger";

/**
 * A link such as `?sample=satb-short` opens the app with that sample loaded (openspec/changes/agent-access, A.15): a
 * page a person or an agent can share that's ready to play. Runs once, when the page opens.
 */
export const useSampleLink = (
    trySample: (sample: SampleScore) => Promise<LoadOutcome>,
    setUploadError: (message: string) => void
) => {
    const done = React.useRef(false);
    React.useEffect(() => {
        if (done.current) return;
        done.current = true;
        const id = new URLSearchParams(window.location.search).get("sample");
        if (!id) return;
        const sample = SAMPLES_BY_ID.get(id.trim());
        if (sample) {
            void trySample(sample);
        } else {
            setUploadError(
                `This link asks for a sample called "${id}", which this app doesn't have. Its samples are ${[
                    ...SAMPLES_BY_ID.keys(),
                ].join(", ")}.`
            );
        }
    }, [trySample, setUploadError]);
};
