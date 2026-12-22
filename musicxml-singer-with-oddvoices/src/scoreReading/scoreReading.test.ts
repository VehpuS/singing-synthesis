import fs from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { readScore } from "../components/App/readScore";
import { handleScoreReaderRequest } from "./handleRequest";
import { ScoreReader } from ".";
import type { ScoreReaderRequest, ScoreReaderResponse } from "./protocol";

const sample = (file: string) =>
  fs.readFileSync(resolve(__dirname, "../../public/samples", file), "utf8");

/** A stand-in for the worker that answers through the real handler, as the worker script does. */
class FakeWorker {
  onmessage: ((event: MessageEvent<ScoreReaderResponse>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  received: ScoreReaderRequest[] = [];
  terminated = false;
  constructor(private readonly answer = true) {}
  postMessage(request: ScoreReaderRequest) {
    this.received.push(request);
    if (!this.answer) return;
    // Through structured cloning, as across a real worker boundary.
    const response = structuredClone(
      handleScoreReaderRequest(structuredClone(request)),
    );
    queueMicrotask(() =>
      this.onmessage?.({ data: response } as MessageEvent<ScoreReaderResponse>),
    );
  }
  crash(message: string) {
    this.onerror?.({
      message,
      preventDefault: () => undefined,
    } as unknown as ErrorEvent);
  }
  terminate() {
    this.terminated = true;
  }
}

describe("score reader (score-loading-skeleton F.1)", () => {
  it("gives the same parts across a worker boundary as reading on the page", async () => {
    const text = sample("satb-short.musicxml");
    const worker = new FakeWorker();
    const reader = new ScoreReader(() => worker as unknown as Worker);
    const result = await reader.read("satb-short.musicxml", text);
    expect(result).toEqual(readScore("satb-short.musicxml", text));
    expect("parts" in result && result.parts).toHaveLength(4);
    expect(worker.received).toHaveLength(1);
  });

  it("passes on the message for a file that is not a score", async () => {
    const reader = new ScoreReader(() => new FakeWorker() as unknown as Worker);
    await expect(reader.read("notes.txt", "not a score")).resolves.toEqual({
      error: "“notes.txt” is not a MusicXML score this app can read.",
    });
  });

  it("starts one worker and keeps it for the next score", async () => {
    const create = vi.fn(() => new FakeWorker() as unknown as Worker);
    const reader = new ScoreReader(create);
    await reader.read("a.musicxml", sample("satb-short.musicxml"));
    await reader.read("b.musicxml", sample("language-he.musicxml"));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("reads on the page where there are no workers", async () => {
    const reader = new ScoreReader(null);
    expect(reader.usesWorker).toBe(false);
    const result = await reader.read(
      "satb-short.musicxml",
      sample("satb-short.musicxml"),
    );
    expect("parts" in result && result.parts).toHaveLength(4);
  });

  it("reads on the page when the worker can't start", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const reader = new ScoreReader(() => {
      throw new Error("blocked");
    });
    const result = await reader.read(
      "satb-short.musicxml",
      sample("satb-short.musicxml"),
    );
    expect("parts" in result && result.parts).toHaveLength(4);
    expect(reader.usesWorker).toBe(false);
    warn.mockRestore();
  });

  it("reads what the worker held on the page when it stops, and stops using it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const worker = new FakeWorker(false);
    const reader = new ScoreReader(() => worker as unknown as Worker);
    const reading = reader.read(
      "satb-short.musicxml",
      sample("satb-short.musicxml"),
    );
    worker.crash("out of memory");
    const result = await reading;
    expect("parts" in result && result.parts).toHaveLength(4);
    expect(worker.terminated).toBe(true);
    expect(reader.usesWorker).toBe(false);
    warn.mockRestore();
  });

  it("the worker's handler answers a broken request with the page's message instead of throwing", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const response = handleScoreReaderRequest({
      id: 7,
      fileName: "x",
      text: undefined as unknown as string,
    });
    expect(response).toEqual({
      id: 7,
      result: { error: "“x” is not a MusicXML score this app can read." },
    });
    vi.mocked(console.warn).mockRestore();
  });
});
