import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ConversionDetailsDialog } from "./ConversionDetailsDialog";

const { copied } = vi.hoisted(() => ({ copied: [] as string[] }));
vi.mock("react-use-clipboard", () => ({ default: (text: string) => [false, () => copied.push(text)] }));

describe("ConversionDetailsDialog", () => {
    it("shows the events and the debug information, each with a Copy button (spec: Arranger reporting a bug)", async () => {
        render(
            <ConversionDetailsDialog
                open
                partLabel="Soprano"
                events={[{ time: 0, pitch: 60 }]}
                debugInfo={{ lyricsEvents: [] }}
                onClose={vi.fn()}
            />
        );
        const dialog = screen.getByRole("dialog", { name: "Conversion details: Soprano" });
        expect(
            within(dialog)
                .getAllByRole("heading", { level: 3 })
                .map((h) => h.textContent)
        ).toEqual(["Events", "Debug information"]);

        expect(within(dialog).getByRole("tree", { name: "Events" })).toBeInTheDocument();
        expect(within(dialog).getByRole("tree", { name: "Debug information" })).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("button", { name: "Copy events" }));
        expect(JSON.parse(copied.at(-1)!)).toEqual([{ time: 0, pitch: 60 }]);
        expect(await screen.findByRole("status")).toHaveTextContent("Events of Soprano copied");

        await userEvent.click(within(dialog).getByRole("button", { name: "Copy debug information" }));
        expect(JSON.parse(copied.at(-1)!)).toEqual({ lyricsEvents: [] });
    });

    it("shows the Sinsy input as text between the events and the debug information, and copies it as it is (sinsy-wasm-engine 3.2)", async () => {
        const uscore = "voice en\nnote 960 la 69 0 0 0 0 0\nrest 480";
        render(
            <ConversionDetailsDialog
                open
                partLabel="Alto"
                events={[]}
                sinsyInput={uscore}
                debugInfo={{ lyricsEvents: [] }}
                onClose={vi.fn()}
            />
        );
        const dialog = screen.getByRole("dialog", { name: "Conversion details: Alto" });
        expect(
            within(dialog)
                .getAllByRole("heading", { level: 3 })
                .map((h) => h.textContent)
        ).toEqual(["Events", "Sinsy input", "Debug information"]);
        expect(within(dialog).getByText(/^voice en/)).toHaveTextContent("note 960 la 69 0 0 0 0 0");

        await userEvent.click(within(dialog).getByRole("button", { name: "Copy Sinsy input" }));
        expect(copied.at(-1)).toBe(uscore);
        expect(await screen.findByRole("status")).toHaveTextContent("Sinsy input of Alto copied");
    });

    it("leaves out the debug section when there is none, and closes", async () => {
        const onClose = vi.fn();
        render(<ConversionDetailsDialog open partLabel="Soprano" events={[]} onClose={onClose} />);
        expect(screen.queryByRole("heading", { name: "Debug information" })).toBeNull();
        expect(screen.queryByRole("heading", { name: "Sinsy input" })).toBeNull();
        await userEvent.click(screen.getByRole("button", { name: "Close" }));
        expect(onClose).toHaveBeenCalled();
    });
});
