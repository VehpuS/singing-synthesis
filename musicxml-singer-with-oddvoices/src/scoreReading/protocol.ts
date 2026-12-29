import type { readScore } from "../components/App/readScore";
import type { VerseChoice } from "../musicXmlParsing/playOrder";

/** What reading a score comes to: its parts and guessed lyrics language, or the message to show. */
export type ReadScoreResult = ReturnType<typeof readScore>;

/** A score for the score reader worker to read. */
export interface ScoreReaderRequest {
  id: number;
  fileName: string;
  text: string;
  /** How to sing a score with several verses, when the user chose. */
  verses?: VerseChoice;
}

/** The worker's answer: the result, or the message of an unexpected failure (the page then reads it itself). */
export type ScoreReaderResponse =
  | { id: number; result: ReadScoreResult }
  | { id: number; failed: string };
