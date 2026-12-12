import React from "react";

import { DEFAULT_PART_MIX, type PartMix } from "./mix";
import { PlaybackContext } from "./usePlayback";

const NO_MIX: ReadonlyMap<number, PartMix> = new Map();
const noSubscription = () => () => undefined;

/**
 * A part's mixer settings and whether any part is soloed. Outside a `PlaybackProvider` (a part card on its own, in a
 * test) every part is at its defaults.
 */
export function usePartMix(splitIndex: number): { mix: PartMix; anySoloed: boolean } {
    const engine = React.useContext(PlaybackContext);
    const mixes = React.useSyncExternalStore(engine?.subscribe ?? noSubscription, () =>
        engine ? engine.getSnapshot().mix : NO_MIX
    );
    return {
        mix: mixes.get(splitIndex) ?? DEFAULT_PART_MIX,
        anySoloed: [...mixes.values()].some((part) => part.soloed),
    };
}
