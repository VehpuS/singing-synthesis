import { readScore } from "../components/App/readScore";
import type { VerseChoice } from "../musicXmlParsing/playOrder";
import type {
  ReadScoreResult,
  ScoreReaderRequest,
  ScoreReaderResponse,
} from "./protocol";

export type { ReadScoreResult } from "./protocol";

type Pending = Map<
  number,
  { request: ScoreReaderRequest; resolve: (result: ReadScoreResult) => void }
>;

/**
 * Resolves after the browser has painted the next frame, so a state set just before shows before work that blocks the
 * page. A hidden tab may never paint, so it also resolves after 100 ms.
 */
export const nextPaint = () =>
  new Promise<void>((resolve) => {
    const fallback = setTimeout(resolve, 100);
    if (typeof requestAnimationFrame !== "function") return;
    requestAnimationFrame(() =>
      setTimeout(() => {
        clearTimeout(fallback);
        resolve();
      }, 0),
    );
  });

/** Reads on the page itself, once the loading state has been painted: where no worker can be used. */
const readOnPage = async (
  fileName: string,
  text: string,
  verses?: VerseChoice,
): Promise<ReadScoreResult> => {
  await nextPaint();
  return readScore(fileName, text, verses);
};

export type WorkerFactory = () => Worker;

const defaultWorkerFactory: WorkerFactory = () =>
  new Worker(new URL("./scoreReader.worker.ts", import.meta.url), {
    type: "module",
  });

/**
 * Reads scores in a web worker (openspec/changes/score-loading-skeleton, follow-up F.1), so the page keeps answering
 * while a large score is read. One worker is started on the first score and kept for the next. Where workers are
 * missing, can't start, or fail on a score, the score is read on the page instead, as before.
 */
export class ScoreReader {
  private worker: Worker | null = null;
  private broken = false;
  private nextId = 0;
  private pending: Pending = new Map();

  constructor(
    private readonly createWorker: WorkerFactory | null = typeof Worker ===
    "function"
      ? defaultWorkerFactory
      : null,
  ) {}

  /** Whether scores go to the worker (false once it has failed, or where there is none). */
  get usesWorker() {
    return !!this.createWorker && !this.broken;
  }

  read(
    fileName: string,
    text: string,
    verses?: VerseChoice,
  ): Promise<ReadScoreResult> {
    const worker = this.ensureWorker();
    if (!worker) return readOnPage(fileName, text, verses);
    const request = { id: this.nextId++, fileName, text, verses };
    return new Promise((resolve) => {
      this.pending.set(request.id, { request, resolve });
      worker.postMessage(request);
    });
  }

  private ensureWorker(): Worker | null {
    if (!this.usesWorker) return null;
    if (this.worker) return this.worker;
    try {
      const worker = this.createWorker!();
      worker.onmessage = (event: MessageEvent<ScoreReaderResponse>) =>
        this.answer(event.data);
      worker.onerror = (event) => {
        event.preventDefault?.();
        this.fail(`the score reader stopped: ${event.message}`);
      };
      this.worker = worker;
      return worker;
    } catch (error) {
      console.warn(
        "Couldn't start the score reader; reading scores on the page",
        error,
      );
      this.broken = true;
      return null;
    }
  }

  private answer(response: ScoreReaderResponse) {
    const pending = this.pending.get(response.id);
    if (!pending) return;
    this.pending.delete(response.id);
    if ("result" in response) {
      pending.resolve(response.result);
    } else {
      console.warn(
        `The score reader failed on ${pending.request.fileName}; reading it on the page`,
        response.failed,
      );
      const { fileName, text, verses } = pending.request;
      void readOnPage(fileName, text, verses).then(pending.resolve);
    }
  }

  /** The worker itself failed: stop using it, and read what it held on the page. */
  private fail(reason: string) {
    console.warn(`Reading scores on the page: ${reason}`);
    this.broken = true;
    this.worker?.terminate();
    this.worker = null;
    const held = [...this.pending.values()];
    this.pending.clear();
    for (const { request, resolve } of held)
      void readOnPage(request.fileName, request.text, request.verses).then(
        resolve,
      );
  }
}

let shared: ScoreReader | undefined;

/** Reads a score off the page where it can (one shared worker for the app). */
export const readScoreOffPage = (
  fileName: string,
  text: string,
  verses?: VerseChoice,
) => (shared ??= new ScoreReader()).read(fileName, text, verses);
