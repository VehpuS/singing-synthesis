import type { readScore } from "../components/App/readScore";

/** What reading a score comes to: its parts and guessed lyrics language, or the message to show. */
export type ReadScoreResult = ReturnType<typeof readScore>;

/** A score for the score reader worker to read. */
export interface ScoreReaderRequest {
  id: number;
  fileName: string;
  text: string;
}

/** The worker's answer: the result, or the message of an unexpected failure (the page then reads it itself). */
export type ScoreReaderResponse =
  | { id: number; result: ReadScoreResult }
  | { id: number; failed: string };
