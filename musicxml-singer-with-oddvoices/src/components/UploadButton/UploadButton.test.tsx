import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { UploadButton } from ".";

import SATB_SHORT from "../../../e2e/fixtures/satb-short.musicxml?raw";
import NOT_MUSICXML from "../../../e2e/fixtures/not-musicxml.xml?raw";

const renderButton = () => {
    const props = {
        isLoadingVoice: false,
        setOddVoiceOutputs: vi.fn(),
        setRawFile: vi.fn(),
        resetAudioOutputs: vi.fn(),
        onUploadError: vi.fn(),
    };
    const { container } = render(<UploadButton {...props} />);
    const upload = (name: string, text: string) =>
        fireEvent.change(container.querySelector("input[type=file]")!, {
            target: { files: [new File([text], name, { type: "text/xml" })] },
        });
    return { props, upload };
};

describe("UploadButton", () => {
    it("loads a MusicXML score and clears any upload error", async () => {
        const { props, upload } = renderButton();
        upload("satb-short.musicxml", SATB_SHORT);
        await waitFor(() => expect(props.setRawFile).toHaveBeenLastCalledWith(SATB_SHORT));
        expect(props.onUploadError).toHaveBeenCalledWith(null);
        expect(props.setOddVoiceOutputs.mock.lastCall?.[0]).toHaveLength(4);
    });

    it("reports a file that is not MusicXML and keeps the current score", async () => {
        const { props, upload } = renderButton();
        upload("notes.xml", NOT_MUSICXML);
        await waitFor(() =>
            expect(props.onUploadError).toHaveBeenCalledWith("“notes.xml” is not a MusicXML score this app can read.")
        );
        expect(props.setOddVoiceOutputs).not.toHaveBeenCalled();
        expect(props.setRawFile).not.toHaveBeenCalled();
        expect(props.resetAudioOutputs).not.toHaveBeenCalled();
    });
});
