import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material";
import userEvent from "@testing-library/user-event";

import { Voice } from "../../oddvoices/oddvoicesUtils";
import { StatusArea } from ".";
import { appStatus, type AppStatusInput } from "./appStatus";
import { createAppTheme } from "../../theme";

const IDLE: AppStatusInput = {
    isLoadingApp: false,
    isLoadingVoice: false,
    failedVoices: [],
    partsTotal: 0,
    partsReady: 0,
};

describe("appStatus", () => {
    it.each<[string, Partial<AppStatusInput>, string, boolean]>([
        ["app loading", { isLoadingApp: true }, "Loading the singer…", true],
        ["voice loading, no score", { isLoadingVoice: true }, "Loading the voice…", true],
        ["nothing loaded yet", {}, "Ready to sing", false],
        ["generating (spec)", { partsTotal: 4, partsReady: 1 }, "Generating audio · 1 of 4 parts ready", true],
        ["generating, none ready", { partsTotal: 4, partsReady: 0 }, "Generating audio · 0 of 4 parts ready", true],
        ["one part", { partsTotal: 1, partsReady: 0 }, "Generating audio · 0 of 1 part ready", true],
        ["all ready", { partsTotal: 4, partsReady: 4 }, "4 parts ready", false],
        ["one part ready", { partsTotal: 1, partsReady: 1 }, "1 part ready", false],
        ["reading a score", { readingScore: "satb.musicxml" }, "Reading “satb.musicxml”…", true],
        ["reading while the singer loads", { readingScore: "a.xml", isLoadingApp: true }, "Reading “a.xml”…", true],
        [
            "reading a new score outranks the old one's progress",
            { readingScore: "b.xml", partsTotal: 4, partsReady: 1 },
            "Reading “b.xml”…",
            true,
        ],
        [
            "generation outranks voice loading",
            { partsTotal: 2, partsReady: 1, isLoadingVoice: true },
            "Generating audio · 1 of 2 parts ready",
            true,
        ],
    ])("%s: %s", (_, input, message, busy) => {
        expect(appStatus({ ...IDLE, ...input })).toEqual({ message, busy, error: undefined });
    });

    it("names the voices that failed", () => {
        expect(appStatus({ ...IDLE, failedVoices: [Voice.air] }).error).toBe("Couldn't load the “air” voice.");
        expect(appStatus({ ...IDLE, failedVoices: [Voice.air, Voice.cicada, Voice.quake] }).error).toBe(
            "Couldn't load the “air”, “cicada” and “quake” voices."
        );
    });

    it("reports a singer that failed to load as an error, not as loading forever (responsive F.3)", () => {
        const status = appStatus({ ...IDLE, isLoadingApp: true, appLoadFailed: true });
        expect(status).toEqual({
            message: "The singer didn't load",
            busy: false,
            error: "Couldn't load the singer. Check your connection and try again.",
        });
    });

    it("keeps showing progress next to an error", () => {
        const status = appStatus({ ...IDLE, failedVoices: [Voice.cicada], partsTotal: 4, partsReady: 3 });
        expect(status.message).toBe("Generating audio · 3 of 4 parts ready");
        expect(status.error).toBe("Couldn't load the “cicada” voice.");
    });
});

describe("StatusArea", () => {
    it("spins its busy indicator one way only, with no growing and shrinking arc (score-loading-skeleton F.2)", () => {
        const { container } = render(
            <ThemeProvider theme={createAppTheme("light")}>
                <StatusArea status={appStatus({ ...IDLE, isLoadingApp: true })} onRetry={vi.fn()} />
            </ThemeProvider>
        );
        const circle = container.querySelector(".MuiCircularProgress-circle");
        expect(circle).toHaveClass("MuiCircularProgress-circleDisableShrink");
    });

    it("shows progress in a polite status region, with no alert", () => {
        render(<StatusArea status={appStatus({ ...IDLE, partsTotal: 4, partsReady: 1 })} onRetry={vi.fn()} />);
        expect(screen.getByRole("status")).toHaveTextContent("Generating audio · 1 of 4 parts ready");
        expect(screen.queryByRole("alert")).toBeNull();
        expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    });

    it("keeps the same status region when the message changes, so the change is announced", () => {
        const { rerender } = render(
            <StatusArea status={appStatus({ ...IDLE, isLoadingApp: true })} onRetry={vi.fn()} />
        );
        const region = screen.getByRole("status");
        rerender(<StatusArea status={appStatus({ ...IDLE, partsTotal: 2, partsReady: 2 })} onRetry={vi.fn()} />);
        expect(screen.getByRole("status")).toBe(region);
        expect(region).toHaveTextContent("2 parts ready");
    });

    it("announces a voice error as an alert with Retry, without moving focus", async () => {
        const onRetry = vi.fn();
        const before = document.activeElement;
        render(<StatusArea status={appStatus({ ...IDLE, failedVoices: [Voice.air] })} onRetry={onRetry} />);
        expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load the “air” voice.");
        expect(document.activeElement).toBe(before);

        await userEvent.click(screen.getByRole("button", { name: "Retry" }));
        expect(onRetry).toHaveBeenCalledTimes(1);
    });
});
