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
                {state === "blocked" ? "Tap play to start audio" : ready ? "" : "Audio is being generated…"}
            </Typography>
        </Box>
    );
};
