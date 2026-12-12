import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { UploadButton } from ".";

const fileInput = () => document.querySelector<HTMLInputElement>("input[type=file]");

describe("UploadButton", () => {
    it("is a named button that opens the file chooser and hands on the chosen file", () => {
        const onFile = vi.fn();
        render(<UploadButton onFile={onFile} />);
        const click = vi.spyOn(fileInput()!, "click");
        fireEvent.click(screen.getByRole("button", { name: "Upload" }));
        expect(click).toHaveBeenCalledOnce();

        const file = new File(["<score-partwise/>"], "score.musicxml", { type: "text/xml" });
        fireEvent.change(fileInput()!, { target: { files: [file] } });
        expect(onFile).toHaveBeenCalledWith(file);
    });

    it.each([false, true])(
        "is reached with Tab and opens the chooser with Enter or Space (compact: %s)",
        async (compact) => {
            const user = userEvent.setup();
            render(
                <>
                    <button type="button">Before</button>
                    <UploadButton onFile={vi.fn()} compact={compact} />
                </>
            );
            const click = vi.spyOn(fileInput()!, "click");
            await user.tab();
            await user.tab();
            expect(screen.getByRole("button", { name: compact ? "Upload MusicXML" : "Upload" })).toHaveFocus();
            await user.keyboard("{Enter}");
            expect(click).toHaveBeenCalledTimes(1);
            await user.keyboard(" ");
            expect(click).toHaveBeenCalledTimes(2);
            // The hidden input itself is never a Tab stop.
            await user.tab();
            expect(document.body).toHaveFocus();
        }
    );

    it("can show its own text, or only an icon named Upload MusicXML", () => {
        const { rerender } = render(<UploadButton onFile={vi.fn()} label="Upload MusicXML" />);
        expect(screen.getByRole("button", { name: "Upload MusicXML" })).toHaveTextContent("Upload MusicXML");
        rerender(<UploadButton onFile={vi.fn()} compact />);
        expect(screen.getByRole("button", { name: "Upload MusicXML" })).toHaveTextContent("");
    });

    it("is disabled with no file input while the app is not ready", () => {
        render(<UploadButton onFile={vi.fn()} disabled />);
        expect(screen.getByRole("button", { name: "Upload" })).toBeDisabled();
        expect(fileInput()).toBeNull();
    });
});
