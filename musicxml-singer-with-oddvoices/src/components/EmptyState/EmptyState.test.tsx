import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { EmptyState } from ".";

const upload = <button type="button">Upload MusicXML</button>;

describe("EmptyState", () => {
    it("explains the app and MusicXML, offers Upload and a sample", () => {
        const onTrySample = vi.fn();
        render(<EmptyState layout="portrait" upload={upload} onTrySample={onTrySample} />);
        expect(screen.getByRole("region", { name: "Hear every part of your choir score" })).toBeInTheDocument();
        expect(screen.getByText(/MusicXML is the score format/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Upload MusicXML" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Try a sample score" }));
        expect(onTrySample).toHaveBeenCalledOnce();
        expect(screen.queryByText(/drop a .musicxml file/)).toBeNull();
    });

    it("says a file can be dropped on desktop", () => {
        render(<EmptyState layout="desktop" upload={upload} onTrySample={vi.fn()} />);
        expect(screen.getByText("or drop a .musicxml file anywhere on this window")).toBeInTheDocument();
    });

    it("waits with the sample while the app loads", () => {
        render(<EmptyState layout="landscape" upload={upload} onTrySample={vi.fn()} disabled />);
        expect(screen.getByRole("button", { name: "Try a sample score" })).toBeDisabled();
    });
});
