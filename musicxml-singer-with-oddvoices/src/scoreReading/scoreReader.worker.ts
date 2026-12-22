// Reads MusicXML scores off the main thread (openspec/changes/score-loading-skeleton, follow-up F.1): parsing a large
// score and making every part's Sinsy input can take long enough to freeze the page.

import { handleScoreReaderRequest } from "./handleRequest";
import type { ScoreReaderRequest } from "./protocol";

self.onmessage = (event: MessageEvent<ScoreReaderRequest>) => {
  self.postMessage(handleScoreReaderRequest(event.data));
};
