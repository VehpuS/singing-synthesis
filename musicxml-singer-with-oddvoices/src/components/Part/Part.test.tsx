import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Part } from ".";
import { Voice } from "../../oddvoices/oddvoicesUtils";

describe("Part", () => {
    it("renders the Part component", () => {
        render(
            <Part
                splitIndex={0}
                output={{
                    lyrics: "",
                    events: [],
                }}
                splitParams={{
                    partIdx: 0,
                    partName: "Soprano",
                    voice: 1,
                    chordLevel: 1,
                    largestChordLvl: 1,
                    numVoices: 1,
                }}
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );

        // screen.debug();
        expect(screen.queryByText(/no lyrics/)).toBeNull();
    });

    it("says when the score gives the part no lyrics", () => {
        render(
            <Part
                splitIndex={0}
                output={{ lyrics: "ah ah", events: [] }}
                splitParams={{
                    partIdx: 0,
                    partName: "Piano",
                    voice: 1,
                    chordLevel: 1,
                    largestChordLvl: 1,
                    numVoices: 1,
                }}
                hasNoLyrics
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );
        expect(screen.getByText("This part has no lyrics in the score, so it is sung on “ah”.")).toBeTruthy();
    });

    it("shows why the part's audio could not be generated", () => {
        render(
            <Part
                splitIndex={0}
                output={{ lyrics: "la", events: [] }}
                splitParams={{
                    partIdx: 0,
                    partName: "Soprano",
                    voice: 1,
                    chordLevel: 1,
                    largestChordLvl: 1,
                    numVoices: 1,
                }}
                generationError={{ voice: Voice.cicada, voiceInUse: Voice.air, message: "Invalid magic word" }}
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );
        expect(screen.getByRole("alert").textContent).toBe(
            "Couldn't sing this part with the “cicada” voice (Invalid magic word). It still uses “air”."
        );
        // No audio and an error: not "generating".
        expect(screen.queryByText("Generating audio output...")).toBeNull();
    });
});
