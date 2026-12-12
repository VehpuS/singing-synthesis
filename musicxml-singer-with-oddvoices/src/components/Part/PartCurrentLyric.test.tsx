import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PartCurrentLyric } from "./PartCurrentLyric";
import type { MusicXmlLyricsEvent } from "../../musicXmlParsing/types";
import { createToneWav } from "../../oddvoices/fakeOddvoicesClient";
import { PlaybackEngine } from "../../playback/engine";
import { PlaybackProvider } from "../../playback/PlaybackProvider";
import { fakeContextFactory, manualTimer } from "../../playback/testing/fakeAudioContext";

const START_DELAY = 0.05;

const lyric = (time: number, text: string, duration = 1): MusicXmlLyricsEvent => ({
    time,
    duration,
    lyric: text,
    partIdx: 0,
    partName: "Soprano",
    measureIdx: 0,
    voice: 1,
    chordLevel: 1,
});

function setUp(lyricsEvents: MusicXmlLyricsEvent[] = []) {
    const factory = fakeContextFactory();
    const engine = new PlaybackEngine<number>({
        createContext: factory.create,
        startTimer: manualTimer().start,
        startDelaySeconds: START_DELAY,
    });
    const audio = [createToneWav(440, 30, 1000), createToneWav(330, 30, 1000)];
    render(
        <PlaybackProvider engine={engine} audioOutputs={audio} scoreVersion={0}>
            <PartCurrentLyric lyricsEvents={lyricsEvents} />
        </PlaybackProvider>
    );
    return { engine, factory };
}

describe("PartCurrentLyric", () => {
    it("shows the lyric sung at the current position while playing (spec: Following lyrics)", () => {
        const { engine, factory } = setUp([lyric(12, "glo-"), lyric(13, "ri-")]);
        expect(screen.queryByTestId("current-lyric")).toBeNull(); // nothing while stopped

        act(() => {
            engine.seek(12.5);
            engine.play();
        });
        expect(screen.getByTestId("current-lyric")).toHaveTextContent("glo-");

        act(() => {
            factory.context.advanceTo(START_DELAY + 0.7);
            engine.pause();
        });
        expect(screen.getByTestId("current-lyric")).toHaveTextContent("ri-");
    });
});
