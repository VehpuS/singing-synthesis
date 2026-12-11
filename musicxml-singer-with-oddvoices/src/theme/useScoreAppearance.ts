import * as React from "react";

import {
    readScoreAppearance,
    resolveScoreAppearance,
    storeScoreAppearance,
    type ScoreAppearance,
} from "./scoreAppearance";
import type { ColorScheme } from "./tokens";
import { useSystemColorScheme } from "./useSystemColorScheme";

/** The user's score appearance choice (remembered across visits) and the page colours it resolves to now. */
export const useScoreAppearance = (): {
    appearance: ScoreAppearance;
    setAppearance: (appearance: ScoreAppearance) => void;
    resolved: ColorScheme;
} => {
    const systemScheme = useSystemColorScheme();
    const [appearance, setStoredAppearance] = React.useState<ScoreAppearance>(readScoreAppearance);
    const setAppearance = React.useCallback((next: ScoreAppearance) => {
        storeScoreAppearance(next);
        setStoredAppearance(next);
    }, []);
    return { appearance, setAppearance, resolved: resolveScoreAppearance(appearance, systemScheme) };
};
