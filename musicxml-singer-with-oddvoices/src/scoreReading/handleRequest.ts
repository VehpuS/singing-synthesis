import { readScore } from "../components/App/readScore";
import type { ScoreReaderRequest, ScoreReaderResponse } from "./protocol";

/** The score reader worker's work, kept apart from `self` so it can be tested without a worker. */
export const handleScoreReaderRequest = ({
  id,
  fileName,
  text,
  verses,
}: ScoreReaderRequest): ScoreReaderResponse => {
  try {
    return { id, result: readScore(fileName, text, verses) };
  } catch (error) {
    return {
      id,
      failed: error instanceof Error ? error.message : String(error),
    };
  }
};
