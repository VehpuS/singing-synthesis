import type { ColorScheme } from "./tokens";

/** How the score's page looks: following the app's scheme, or always light or dark. */
export type ScoreAppearance = "match" | "light" | "dark";

export const SCORE_APPEARANCES: readonly ScoreAppearance[] = ["match", "light", "dark"];

/** localStorage key of the user's choice. */
export const SCORE_APPEARANCE_KEY = "scoreAppearance";

export const DEFAULT_SCORE_APPEARANCE: ScoreAppearance = "match";

/** The page colours to draw with: "match" takes the system scheme the app theme follows. */
export const resolveScoreAppearance = (appearance: ScoreAppearance, systemScheme: ColorScheme): ColorScheme =>
    appearance === "match" ? systemScheme : appearance;

const isScoreAppearance = (value: unknown): value is ScoreAppearance =>
    SCORE_APPEARANCES.includes(value as ScoreAppearance);

/** The stored choice, or the default when there is none, it is not valid, or storage is unavailable. */
export const readScoreAppearance = (): ScoreAppearance => {
    try {
        const stored = window.localStorage.getItem(SCORE_APPEARANCE_KEY);
        return isScoreAppearance(stored) ? stored : DEFAULT_SCORE_APPEARANCE;
    } catch {
        return DEFAULT_SCORE_APPEARANCE;
    }
};

/** Remembers the choice; without storage (private mode, blocked) the choice lasts for this visit only. */
export const storeScoreAppearance = (appearance: ScoreAppearance) => {
    try {
        window.localStorage.setItem(SCORE_APPEARANCE_KEY, appearance);
    } catch {
        // Nothing to do: the in-memory choice still applies.
    }
};
