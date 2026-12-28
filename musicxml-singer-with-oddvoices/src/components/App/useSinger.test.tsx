import fs from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

import type { LyricsLanguages } from "../../lyricsLanguages";
import { Voice } from "../../oddvoices/oddvoicesUtils";
import { SCORE_FILE_MESSAGES } from "../../scoreFiles/errors";
import { containerXml, makeZip } from "../../scoreFiles/testZip";
import { useSinger } from "./useSinger";

// Synthesis is replaced: these tests check which voice each part asks for.
const generateAudioForPart = vi.fn(async () => ({ ok: true }) as const);
// The singer's loading state, changed by the tests that need it (and put back after them).
const singer = { isLoadingApp: false, appLoadFailed: false };
const retryApp = vi.fn();
vi.mock("./useGenerateAudio", () => ({
  useGenerateAudio: () => ({
    audioOutputs: [],
    regeneratingParts: [],
    partErrors: [],
    isLoadingApp: singer.isLoadingApp,
    appLoadFailed: singer.appLoadFailed,
    retryApp,
    isLoadingVoice: false,
    voiceLoadingFailed: false,
    failedVoices: [],
    retryFailedVoices: vi.fn(),
    resetAudioOutputs: vi.fn(),
    generateAudioForPart,
    retryPart: vi.fn(),
  }),
}));

const sample = (file: string) =>
  fs.readFileSync(resolve(__dirname, "../../../public/samples", file), "utf8");
const voicesAskedFor = () =>
  generateAudioForPart.mock.calls.map((call) => (call as unknown[])[2]);

describe("useSinger loadScore", () => {
  it("sings a language demo on the default voice, in the score's language (keep-voice-every-language)", async () => {
    generateAudioForPart.mockClear();
    const { result } = renderHook(() => useSinger());
    act(() => {
      result.current.loadScore(
        "language-he.musicxml",
        sample("language-he.musicxml"),
      );
    });
    await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(1));
    expect(result.current.lyricsLanguages?.song.language).toBe("he");
    await waitFor(() => expect(generateAudioForPart).toHaveBeenCalled());
    // The language doesn't move the part to Sinsy: air, the default, is the only voice asked for.
    expect(voicesAskedFor()).toEqual([Voice.air]);
  });

  it("keeps a part's chosen voice when a score in another language loads", async () => {
    const { result } = renderHook(() => useSinger());
    await act(async () => {
      await result.current.loadScore(
        "satb-short.musicxml",
        sample("satb-short.musicxml"),
      );
    });
    act(() => result.current.setCustomVoicePerPart([Voice.sinsy]));
    generateAudioForPart.mockClear();
    await act(async () => {
      await result.current.loadScore(
        "language-he.musicxml",
        sample("language-he.musicxml"),
      );
    });
    await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(1));
    expect(result.current.customVoicePerPart).toEqual([Voice.sinsy]);
    await waitFor(() => expect(generateAudioForPart).toHaveBeenCalled());
    expect(voicesAskedFor()).toEqual([Voice.sinsy]);
  });

  it("keeps the default voice for a score loaded without one", async () => {
    generateAudioForPart.mockClear();
    const { result } = renderHook(() => useSinger());
    act(() => {
      result.current.loadScore(
        "satb-short.musicxml",
        sample("satb-short.musicxml"),
      );
    });
    await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(4));
    await waitFor(() => expect(generateAudioForPart).toHaveBeenCalledTimes(4));
    expect(voicesAskedFor()).toEqual([
      Voice.air,
      Voice.air,
      Voice.air,
      Voice.air,
    ]);
  });
});

describe("useSinger verses (sing-repeats-and-verses)", () => {
  const twoVerses = () =>
    fs.readFileSync(
      resolve(__dirname, "../../../e2e/fixtures/two-verses.musicxml"),
      "utf8",
    );
  const lyrics = (singer: ReturnType<typeof useSinger>) =>
    singer.oddVoiceOutputs[0].output.lyrics;

  it("sings another verse, keeping the voice and the chosen language", async () => {
    const { result } = renderHook(() => useSinger());
    await act(async () => {
      await result.current.loadScore("two-verses.musicxml", twoVerses());
    });
    expect(result.current.scoreVerses?.choice).toBe("every");
    expect(lyrics(result.current)).toBe("love comes home hope stays on now");
    act(() => {
      result.current.setCustomVoicePerPart([Voice.sinsy]);
      result.current.setLyricsLanguages({
        song: { language: "es", guessed: false },
        changes: [],
      });
    });
    const version = result.current.scoreVersion;
    await act(() => result.current.setScoreVerses(2));
    expect(result.current.scoreVerses?.choice).toBe(2);
    expect(lyrics(result.current)).toBe("hope stays on now");
    expect(result.current.lyricsLanguages?.song.language).toBe("es");
    expect(result.current.oddVoiceOutputs[0].uscore).toMatch(/^voice es\n/);
    expect(result.current.customVoicePerPart).toEqual([Voice.sinsy]);
    // Not a new score: playback keeps the mix.
    expect(result.current.scoreVersion).toBe(version);
  });

  it("keeps the languages chosen for a part, its bars and its words", async () => {
    const { result } = renderHook(() => useSinger());
    await act(async () => {
      await result.current.loadScore("two-verses.musicxml", twoVerses());
    });
    const languages: LyricsLanguages = {
      song: { language: "en", guessed: true },
      changes: [
        { language: "de", place: { kind: "part" }, parts: [{ part: 0 }] },
        { language: "es", place: { kind: "bars", from: 0, to: 0 } },
      ],
    };
    act(() => result.current.setLyricsLanguages(languages));
    await act(() => result.current.setScoreVerses(1));
    expect(result.current.lyricsLanguages).toEqual(languages);
    const [part] = result.current.oddVoiceOutputs;
    expect(part.uscore.split("\n")[0]).toBe("voice es");
    expect(part.uscore).toMatch(/^voice de$/m);
  });

  it("has no verses to choose for a score with one, or once the score is closed", async () => {
    const { result } = renderHook(() => useSinger());
    await act(async () => {
      await result.current.loadScore("two-verses.musicxml", twoVerses());
    });
    act(() => result.current.closeScore());
    expect(result.current.scoreVerses).toBeUndefined();
    await act(async () => {
      await result.current.loadScore(
        "satb-short.musicxml",
        sample("satb-short.musicxml"),
      );
    });
    expect(result.current.scoreVerses).toBeUndefined();
  });
});

describe("useSinger loading state (score-loading-skeleton)", () => {
  it("names the score being read from the moment it is chosen until its parts are listed", async () => {
    const { result } = renderHook(() => useSinger());
    let resolveText: (text: string) => void = () => undefined;
    const text = new Promise<string>((resolve) => (resolveText = resolve));
    let outcome: Promise<unknown> | undefined;
    act(() => {
      outcome = result.current.loadScore("satb-short.musicxml", text);
    });
    // Still fetching: the loading state shows already.
    expect(result.current.readingScore).toBe("satb-short.musicxml");
    expect(result.current.status.message).toBe(
      "Reading “satb-short.musicxml”…",
    );
    await act(async () => {
      resolveText(sample("satb-short.musicxml"));
      await expect(outcome).resolves.toEqual({ loaded: true });
    });
    await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(4));
    expect(result.current.readingScore).toBeNull();
  });

  it("ends the loading state and keeps the current score when the file can't be read", async () => {
    const { result } = renderHook(() => useSinger());
    await act(async () => {
      await result.current.loadScore(
        "satb-short.musicxml",
        sample("satb-short.musicxml"),
      );
    });
    await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(4));
    await act(async () => {
      await expect(
        result.current.loadScore("notes.txt", "not a score"),
      ).resolves.toMatchObject({
        loaded: false,
      });
    });
    expect(result.current.readingScore).toBeNull();
    expect(result.current.uploadError).toBe(
      "“notes.txt” is not a MusicXML score this app can read.",
    );
    expect(result.current.oddVoiceOutputs).toHaveLength(4);
  });

  it("ends the loading state when the file never arrives", async () => {
    const { result } = renderHook(() => useSinger());
    await act(async () => {
      await expect(
        result.current.loadScore(
          "satb-short.musicxml",
          Promise.reject(new Error("offline")),
        ),
      ).rejects.toThrow("offline");
    });
    expect(result.current.readingScore).toBeNull();
  });

  it("keeps only the newest of two overlapping loads", async () => {
    const { result } = renderHook(() => useSinger());
    let resolveFirst: (text: string) => void = () => undefined;
    let first: Promise<unknown> | undefined;
    act(() => {
      first = result.current.loadScore(
        "satb-short.musicxml",
        new Promise<string>((resolve) => (resolveFirst = resolve)),
      );
    });
    await act(async () => {
      await result.current.loadScore(
        "language-he.musicxml",
        sample("language-he.musicxml"),
      );
    });
    await act(async () => {
      resolveFirst(sample("satb-short.musicxml"));
      await expect(first).resolves.toMatchObject({ loaded: false });
    });
    await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(1));
    expect(result.current.readingScore).toBeNull();
  });
});

describe("useSinger loadFile (open-compressed-mxl)", () => {
  const satbMxl = () =>
    makeZip([
      { name: "satb-short.musicxml", data: sample("satb-short.musicxml") },
      {
        name: "META-INF/container.xml",
        data: containerXml({ path: "satb-short.musicxml" }),
      },
    ]);

  it.each(["satb-short.mxl", "satb-short.xml"])(
    "opens a compressed score named %s, with the same parts as its .musicxml",
    async (name) => {
      const { result } = renderHook(() => useSinger());
      const file = new File([await satbMxl()], name);
      await act(async () => {
        await expect(result.current.loadFile(file)).resolves.toEqual({
          loaded: true,
        });
      });
      await waitFor(() =>
        expect(result.current.oddVoiceOutputs).toHaveLength(4),
      );
      expect(result.current.rawFile).toBe(sample("satb-short.musicxml"));
      expect(result.current.uploadError).toBeNull();
    },
  );

  it("still reads an uncompressed file as text", async () => {
    const { result } = renderHook(() => useSinger());
    const file = new File(
      [sample("satb-short.musicxml")],
      "satb-short.musicxml",
    );
    await act(async () => {
      await result.current.loadFile(file);
    });
    await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(4));
  });

  it("shows a damaged .mxl's message, ends the loading state and keeps the score", async () => {
    const { result } = renderHook(() => useSinger());
    await act(async () => {
      await result.current.loadScore(
        "satb-short.musicxml",
        sample("satb-short.musicxml"),
      );
    });
    await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(4));
    const zip = await satbMxl();
    const damaged = new File([zip.subarray(0, zip.length / 2)], "Ave.mxl");
    await act(async () => {
      await expect(result.current.loadFile(damaged)).resolves.toEqual({
        loaded: false,
        error: SCORE_FILE_MESSAGES.damaged("Ave.mxl"),
      });
    });
    expect(result.current.readingScore).toBeNull();
    expect(result.current.uploadError).toBe(
      SCORE_FILE_MESSAGES.damaged("Ave.mxl"),
    );
    expect(result.current.oddVoiceOutputs).toHaveLength(4);
  });
});

// language-demo-samples F.2: in an app added to an iPhone's Home Screen there was no way back to the samples.
describe("useSinger closeScore", () => {
  it("goes back to the start, dropping the score, its voices and its language", async () => {
    const { result } = renderHook(() => useSinger());
    act(() => {
      result.current.loadScore(
        "language-he.musicxml",
        sample("language-he.musicxml"),
      );
    });
    await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(1));
    act(() => result.current.setCustomVoicePerPart([Voice.sinsy]));
    const version = result.current.scoreVersion;

    act(() => result.current.closeScore());
    expect(result.current.rawFile).toBe("");
    expect(result.current.oddVoiceOutputs).toEqual([]);
    expect(result.current.customVoicePerPart).toEqual([]);
    expect(result.current.lyricsLanguages).toBeUndefined();
    // A new score version stops playback and releases the parts' audio.
    expect(result.current.scoreVersion).toBe(version + 1);
  });

  it("drops a score still being read", async () => {
    const { result } = renderHook(() => useSinger());
    let resolveText: (text: string) => void = () => undefined;
    const text = new Promise<string>((resolve) => (resolveText = resolve));
    let outcome: Promise<unknown> | undefined;
    act(() => {
      outcome = result.current.loadScore("satb-short.musicxml", text);
    });
    act(() => result.current.closeScore());
    expect(result.current.readingScore).toBeNull();
    await act(async () => {
      resolveText(sample("satb-short.musicxml"));
      await expect(outcome).resolves.toMatchObject({ loaded: false });
    });
    expect(result.current.oddVoiceOutputs).toEqual([]);
    expect(result.current.rawFile).toBe("");
  });
});

// import-utau-projects 3.1
describe("useSinger with a song from a singing editor", () => {
  const project = fs.readFileSync(
    resolve(__dirname, "../../../e2e/fixtures/night-train.ustx"),
    "utf8",
  );

  it("lists its tracks as parts, and says what was left out until another score opens", async () => {
    const { result } = renderHook(() => useSinger());
    await act(async () => {
      await result.current.loadFile(new File([project], "Night train.ustx"));
    });
    await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(2));
    expect(result.current.importNote).toBe(
      "Opened with its notes and words. Not used here: pitch bends, vibrato, expressions and audio tracks.",
    );

    await act(async () => {
      await result.current.loadScore(
        "satb-short.musicxml",
        sample("satb-short.musicxml"),
      );
    });
    await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(4));
    expect(result.current.importNote).toBeUndefined();
  });

  it("drops the line when the song is closed", async () => {
    const { result } = renderHook(() => useSinger());
    await act(async () => {
      await result.current.loadFile(new File([project], "Night train.ustx"));
    });
    await waitFor(() => expect(result.current.importNote).toBeDefined());
    act(() => result.current.closeScore());
    expect(result.current.importNote).toBeUndefined();
  });

  it("keeps the open song and its line when a damaged one is chosen", async () => {
    const { result } = renderHook(() => useSinger());
    await act(async () => {
      await result.current.loadFile(new File([project], "Night train.ustx"));
    });
    await waitFor(() => expect(result.current.importNote).toBeDefined());
    const damaged = new File([project.replace("tracks:", "tracks: [")], "b.ustx");
    await act(async () => {
      await expect(result.current.loadFile(damaged)).resolves.toEqual({
        loaded: false,
        error: SCORE_FILE_MESSAGES.damagedSong("b.ustx", "OpenUtau"),
      });
    });
    expect(result.current.uploadError).toBe(
      SCORE_FILE_MESSAGES.damagedSong("b.ustx", "OpenUtau"),
    );
    expect(result.current.readingScore).toBeNull();
    expect(result.current.oddVoiceOutputs).toHaveLength(2);
    expect(result.current.importNote).toBeDefined();
  });
});

// score-loading-skeleton F.3: a sample loaded before the singer was ready ended in an error Retry couldn't clear.
describe("useSinger before the singer has loaded", () => {
  it("asks for the parts of a score loaded early only once the singer is ready", async () => {
    generateAudioForPart.mockClear();
    singer.isLoadingApp = true;
    try {
      const { result, rerender } = renderHook(() => useSinger());
      act(() => {
        result.current.loadScore(
          "satb-short.musicxml",
          sample("satb-short.musicxml"),
        );
      });
      await waitFor(() =>
        expect(result.current.oddVoiceOutputs).toHaveLength(4),
      );
      expect(result.current.status.message).toBe("Loading the singer…");
      expect(generateAudioForPart).not.toHaveBeenCalled();

      singer.isLoadingApp = false;
      rerender();
      await waitFor(() =>
        expect(generateAudioForPart).toHaveBeenCalledTimes(4),
      );
    } finally {
      singer.isLoadingApp = false;
    }
  });

  it("asks for the parts again once the singer loads after a Retry", async () => {
    generateAudioForPart.mockClear();
    retryApp.mockClear();
    singer.isLoadingApp = true;
    singer.appLoadFailed = true;
    try {
      const { result, rerender } = renderHook(() => useSinger());
      act(() => {
        result.current.loadScore(
          "satb-short.musicxml",
          sample("satb-short.musicxml"),
        );
      });
      await waitFor(() =>
        expect(result.current.oddVoiceOutputs).toHaveLength(4),
      );
      expect(generateAudioForPart).not.toHaveBeenCalled();

      act(() => result.current.retry());
      expect(retryApp).toHaveBeenCalledTimes(1);
      singer.appLoadFailed = false;
      rerender();
      expect(generateAudioForPart).not.toHaveBeenCalled();

      singer.isLoadingApp = false;
      rerender();
      await waitFor(() =>
        expect(generateAudioForPart).toHaveBeenCalledTimes(4),
      );
    } finally {
      singer.isLoadingApp = false;
      singer.appLoadFailed = false;
    }
  });
});

// open-musescore-files 2.1
describe("useSinger with a MuseScore score", () => {
  const score = fs.readFileSync(
    resolve(__dirname, "../../../e2e/fixtures/evening-song.mscx"),
    "utf8",
  );

  it("lists its parts, and keeps them when an old or a damaged one is chosen", async () => {
    const { result } = renderHook(() => useSinger());
    const mscz = await makeZip([{ name: "Evening song.mscx", data: score }]);
    await act(async () => {
      await result.current.loadFile(new File([mscz], "Evening song.mscz"));
    });
    await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(4));
    expect(result.current.importNote).toBeUndefined();

    const refused = [
      [
        new File([score.replace("4.60", "2.06")], "Old.mscx"),
        SCORE_FILE_MESSAGES.oldMuseScore("Old.mscx"),
      ],
      [
        new File([mscz.subarray(0, mscz.length / 2)], "Cut.mscz"),
        SCORE_FILE_MESSAGES.damagedMuseScore("Cut.mscz"),
      ],
    ] as const;
    for (const [file, message] of refused) {
      await act(async () => {
        await expect(result.current.loadFile(file)).resolves.toEqual({
          loaded: false,
          error: message,
        });
      });
      expect(result.current.uploadError).toBe(message);
      expect(result.current.readingScore).toBeNull();
      expect(result.current.oddVoiceOutputs).toHaveLength(4);
    }
  });
});
