import React from "react";
import { Box, IconButton, Slider, Typography } from "@mui/material";
import PlayIcon from "@mui/icons-material/PlayArrow";
import PauseIcon from "@mui/icons-material/Pause";
import StopIcon from "@mui/icons-material/Stop";
import Replay5Icon from "@mui/icons-material/Replay5";
import Forward5Icon from "@mui/icons-material/Forward5";

import { usePlayback, usePlaybackPosition } from "../../playback/usePlayback";
import { formatTime } from "../../playback/time";
import { useTransportKeys } from "./useTransportKeys";
import { useLayout, type Layout } from "../../layout/useLayout";

export const SKIP_SECONDS = 5;

/** Seconds that the position slider's arrow keys move, from the exact position. */
const ARROW_DELTA: Record<string, number> = {
    ArrowRight: SKIP_SECONDS,
    ArrowUp: SKIP_SECONDS,
    ArrowLeft: -SKIP_SECONDS,
    ArrowDown: -SKIP_SECONDS,
};

/** Every control's hit area is at least 44 × 44 px (spec: Touch-friendly controls). */
const TOUCH_TARGET = 44;
const buttonSx = { minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET } as const;

/**
 * Space above and below the 44 px row, for the bar heights in design Decision 2: 56 px in phone landscape (one row),
 * 72 px on desktop (one row), and two rows in phone portrait (buttons and time, then the slider).
 */
const PADDING_BLOCK: Record<Layout, string> = { portrait: "8px", landscape: "6px", desktop: "14px" };

/** One play/pause/stop/seek control set for the whole score (design.md Decision 5). */
export const TransportBar: React.FC = () => {
    const { engine, state, duration } = usePlayback();
    const position = usePlaybackPosition();
    // While the slider is dragged it shows the drag; the engine seeks once on release.
    const [dragging, setDragging] = React.useState<number | null>(null);

    const ready = duration > 0;
    const playing = state === "playing";
    const shown = dragging ?? position;
    useTransportKeys(engine, ready, SKIP_SECONDS);
    const valueText = (seconds: number) => `${formatTime(seconds)} of ${formatTime(duration)}`;
    const layout = useLayout();
    const twoRows = layout === "portrait";

    // The slider's own arrow steps snap to whole seconds from the moving position (0:00.6 → 0:02), so the arrows
    // seek from the exact position by the skip buttons' 5 s instead (responsive-layout-and-design-tokens F.6).
    // Shift+arrows, Page Up/Down, Home and End keep the slider's own behaviour.
    const onSliderKeyDown = (event: React.KeyboardEvent) => {
        const delta = ARROW_DELTA[event.key];
        if (delta === undefined || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        setDragging(null);
        engine.seek(Math.min(Math.max(engine.getPosition() + delta, 0), duration));
    };

    return (
        <Box
            role="group"
            aria-label="Playback"
            sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                columnGap: 1,
                flexGrow: 1,
                paddingInline: 1,
                paddingBlock: PADDING_BLOCK[layout],
            }}
        >
            <Box sx={{ display: "flex", alignItems: "center" }}>
                <IconButton
                    aria-label={`Back ${SKIP_SECONDS} seconds`}
                    disabled={!ready}
                    onClick={() => engine.seek(engine.getPosition() - SKIP_SECONDS)}
                    sx={buttonSx}
                >
                    <Replay5Icon />
                </IconButton>
                <IconButton
                    aria-label={playing ? "Pause" : "Play"}
                    disabled={!ready}
                    color="primary"
                    // play() must run inside the tap, with nothing awaited first (iOS).
                    onClick={() => (playing ? engine.pause() : engine.play())}
                    sx={buttonSx}
                >
                    {playing ? <PauseIcon /> : <PlayIcon />}
                </IconButton>
                <IconButton
                    aria-label={`Forward ${SKIP_SECONDS} seconds`}
                    disabled={!ready}
                    onClick={() => engine.seek(engine.getPosition() + SKIP_SECONDS)}
                    sx={buttonSx}
                >
                    <Forward5Icon />
                </IconButton>
                <IconButton aria-label="Stop" disabled={!ready} onClick={() => engine.stop()} sx={buttonSx}>
                    <StopIcon />
                </IconButton>
            </Box>
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    flex: twoRows ? "1 1 100%" : "1 1 0",
                    order: twoRows ? 3 : 0,
                    minWidth: 120,
                    // Room for the thumb at either end.
                    paddingInline: 1.5,
                }}
            >
                <Slider
                    aria-label="Position"
                    getAriaValueText={valueText}
                    disabled={!ready}
                    min={0}
                    max={ready ? duration : 1}
                    step={1}
                    value={Math.min(shown, duration)}
                    onKeyDown={onSliderKeyDown}
                    onChange={(_event, value) => setDragging(value as number)}
                    onChangeCommitted={(_event, value) => {
                        engine.seek(value as number);
                        setDragging(null);
                    }}
                    sx={{
                        // A 44 px tall hit area instead of MUI's padding (13 px, or 20 px on touch screens) around
                        // the rail, so the bar is no taller than its buttons.
                        minHeight: TOUCH_TARGET,
                        paddingBlock: 0,
                        "@media (pointer: coarse)": { paddingBlock: 0 },
                        "& .MuiSlider-thumb::after": { width: TOUCH_TARGET, height: TOUCH_TARGET },
                        // While playing the value changes every frame, and each change restarts MUI's short slide
                        // to the new place. Safari on the iPhone never finished it, so the thumb and the filled
                        // track stood still until Pause (multitrack-web-audio-playback F.7), though the time moved.
                        ...(playing && {
                            "& .MuiSlider-thumb, & .MuiSlider-track": { transition: "none" },
                        }),
                    }}
                />
            </Box>
            {/* Screen readers get the same from the slider's value text. */}
            <Typography
                variant="body2"
                aria-hidden
                sx={{
                    whiteSpace: "nowrap",
                    fontVariantNumeric: "tabular-nums",
                    paddingInline: 1,
                    // In two rows the time ends the first row, after the buttons.
                    marginInlineStart: twoRows ? "auto" : 0,
                }}
            >
                {formatTime(shown)} / {formatTime(duration)}
            </Typography>
            <Typography
                role="status"
                variant="body2"
                color="text.secondary"
                sx={{
                    flexBasis: "100%",
                    order: 4,
                    // Takes no room while empty, but stays in the accessibility tree so a new message is announced.
                    "&:empty": {
                        position: "absolute",
                        width: "1px",
                        height: "1px",
                        overflow: "hidden",
                        clipPath: "inset(50%)",
                    },
                }}
            >
                {/* Until a part is ready the status area says how generation is going; the transport does not
                    repeat it (multitrack-web-audio-playback "Nothing ready yet", responsive F.3). */}
                {state === "blocked" ? "Tap play to start audio" : ""}
            </Typography>
        </Box>
    );
};
