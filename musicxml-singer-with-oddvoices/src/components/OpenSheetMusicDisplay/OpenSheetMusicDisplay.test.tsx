import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

import { OpenSheetMusicDisplay, RESIZE_DEBOUNCE_MS } from ".";

const osmd = vi.hoisted(() => ({
    instances: [] as Array<{ options: Record<string, unknown> }>,
    load: vi.fn(),
    render: vi.fn(),
    clear: vi.fn(),
}));

vi.mock("opensheetmusicdisplay", () => ({
    OpenSheetMusicDisplay: class {
        options: Record<string, unknown>;
        constructor(_container: HTMLElement, options: Record<string, unknown>) {
            this.options = options;
            osmd.instances.push(this);
        }
        load = osmd.load;
        render = osmd.render;
        clear = osmd.clear;
    },
}));

/** A ResizeObserver the test triggers, over a container whose width the test sets. */
const resizeObservers: Array<() => void> = [];
let containerWidth = 800;

beforeEach(() => {
    osmd.instances.length = 0;
    osmd.load.mockReset().mockResolvedValue(undefined);
    osmd.render.mockReset();
    osmd.clear.mockReset();
    resizeObservers.length = 0;
    containerWidth = 800;
    vi.stubGlobal(
        "ResizeObserver",
        class {
            constructor(private callback: () => void) {}
            observe() {
                resizeObservers.push(() => this.callback());
            }
            disconnect() {}
        }
    );
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => containerWidth);
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const loaded = () => act(async () => {});

const resizeTo = (width: number) => {
    containerWidth = width;
    act(() => resizeObservers.forEach((notify) => notify()));
};

describe("OpenSheetMusicDisplay", () => {
    it("creates OSMD once without its own resize handling, loads the file and renders it once", async () => {
        render(<OpenSheetMusicDisplay file="<score-a/>" />);
        await loaded();
        expect(osmd.instances).toHaveLength(1);
        expect(osmd.instances[0].options).toMatchObject({ autoResize: false, drawTitle: true });
        expect(osmd.load).toHaveBeenCalledTimes(1);
        expect(osmd.load).toHaveBeenCalledWith("<score-a/>");
        expect(osmd.render).toHaveBeenCalledTimes(1);
    });

    it("does not load or render again when its parent re-renders for something else", async () => {
        const Parent = ({ tick }: { tick: number }) => (
            <div data-tick={tick}>
                <OpenSheetMusicDisplay file="<score-a/>" />
            </div>
        );
        const { rerender } = render(<Parent tick={0} />);
        await loaded();
        for (let tick = 1; tick <= 5; tick++) {
            rerender(<Parent tick={tick} />);
        }
        await loaded();
        expect(osmd.instances).toHaveLength(1);
        expect(osmd.load).toHaveBeenCalledTimes(1);
        expect(osmd.render).toHaveBeenCalledTimes(1);
    });

    it("loads and renders again, with the same OSMD, when the file changes", async () => {
        const { rerender } = render(<OpenSheetMusicDisplay file="<score-a/>" />);
        await loaded();
        rerender(<OpenSheetMusicDisplay file="<score-b/>" />);
        await loaded();
        expect(osmd.instances).toHaveLength(1);
        expect(osmd.load).toHaveBeenLastCalledWith("<score-b/>");
        expect(osmd.render).toHaveBeenCalledTimes(2);
    });

    it("renders once after the width settles, and never for a height-only change", async () => {
        render(<OpenSheetMusicDisplay file="<score-a/>" />);
        await loaded();
        vi.useFakeTimers();

        resizeTo(800); // height changed, width did not
        act(() => vi.advanceTimersByTime(RESIZE_DEBOUNCE_MS));
        expect(osmd.render).toHaveBeenCalledTimes(1);

        resizeTo(700);
        act(() => vi.advanceTimersByTime(RESIZE_DEBOUNCE_MS / 2));
        resizeTo(600);
        act(() => vi.advanceTimersByTime(RESIZE_DEBOUNCE_MS / 2));
        resizeTo(500);
        expect(osmd.render).toHaveBeenCalledTimes(1);
        act(() => vi.advanceTimersByTime(RESIZE_DEBOUNCE_MS));
        expect(osmd.render).toHaveBeenCalledTimes(2);
    });

    it("does not lay the score out while hidden (0 px wide), and does once it is shown again", async () => {
        render(<OpenSheetMusicDisplay file="<score-a/>" />);
        await loaded();
        vi.useFakeTimers();
        resizeTo(0);
        act(() => vi.advanceTimersByTime(RESIZE_DEBOUNCE_MS));
        expect(osmd.render).toHaveBeenCalledTimes(1);
        resizeTo(500);
        act(() => vi.advanceTimersByTime(RESIZE_DEBOUNCE_MS));
        expect(osmd.render).toHaveBeenCalledTimes(2);
    });

    it("does not render on resize before the score has loaded", async () => {
        let finishLoading: () => void = () => {};
        osmd.load.mockReturnValue(new Promise<void>((resolve) => (finishLoading = resolve)));
        render(<OpenSheetMusicDisplay file="<score-a/>" />);
        vi.useFakeTimers();
        resizeTo(500);
        act(() => vi.advanceTimersByTime(RESIZE_DEBOUNCE_MS));
        expect(osmd.render).not.toHaveBeenCalled();
        vi.useRealTimers();
        finishLoading();
        await loaded();
        expect(osmd.render).toHaveBeenCalledTimes(1);
    });

    it("ignores a load that finishes after the file changed", async () => {
        const finish: Array<() => void> = [];
        osmd.load.mockImplementation(() => new Promise<void>((resolve) => finish.push(resolve)));
        const { rerender } = render(<OpenSheetMusicDisplay file="<score-a/>" />);
        rerender(<OpenSheetMusicDisplay file="<score-b/>" />);
        finish[1]();
        await loaded();
        finish[0]();
        await loaded();
        expect(osmd.render).toHaveBeenCalledTimes(1);
    });

    it("says so when the score cannot be loaded", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        osmd.load.mockRejectedValue(new Error("not MusicXML"));
        render(<OpenSheetMusicDisplay file="<nonsense/>" />);
        await loaded();
        expect(screen.getByRole("alert")).toHaveTextContent("This score can't be displayed.");
        expect(osmd.render).not.toHaveBeenCalled();
    });

    it("changes appearance by restyling only: no load, no render, same OSMD", async () => {
        const { container, rerender } = render(<OpenSheetMusicDisplay file="<score-a/>" appearance="light" />);
        await loaded();
        const surface = container.querySelector<HTMLElement>("[data-score-appearance]")!;
        expect(getComputedStyle(surface).backgroundColor).toBe("rgb(255, 255, 255)");

        rerender(<OpenSheetMusicDisplay file="<score-a/>" appearance="dark" />);
        await loaded();
        expect(surface.dataset.scoreAppearance).toBe("dark");
        expect(getComputedStyle(surface).backgroundColor).toBe("rgb(22, 24, 38)");
        expect(getComputedStyle(surface).color).toBe("rgb(233, 233, 237)");
        expect(osmd.instances).toHaveLength(1);
        expect(osmd.load).toHaveBeenCalledTimes(1);
        expect(osmd.render).toHaveBeenCalledTimes(1);
    });

    it("draws OSMD's default black in the ink colour and leaves other colours alone", async () => {
        const { container } = render(<OpenSheetMusicDisplay file="<score-a/>" appearance="dark" />);
        await loaded();
        const drawing = container.querySelector("[data-score-appearance] > div:last-child")!;
        drawing.innerHTML =
            '<svg><path data-testid="ink" fill="#000000" stroke="#000000"/><path data-testid="red" fill="#ff0000"/></svg>';
        expect(getComputedStyle(screen.getByTestId("ink")).fill).toBe("currentColor");
        expect(getComputedStyle(screen.getByTestId("ink")).stroke).toBe("currentColor");
        expect(getComputedStyle(screen.getByTestId("red")).fill).not.toBe("currentColor");
    });

    it("clears OSMD when it unmounts", async () => {
        const { unmount } = render(<OpenSheetMusicDisplay file="<score-a/>" />);
        await loaded();
        unmount();
        expect(osmd.clear).toHaveBeenCalledTimes(1);
    });
});
