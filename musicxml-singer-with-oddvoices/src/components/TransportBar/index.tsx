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

export const SKIP_SECONDS = 5;

/** Every control's hit area is at least 44 × 44 px (spec: Touch-friendly controls). */
const TOUCH_TARGET = 44;
const buttonSx = { minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET } as const;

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
            <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexGrow: 1, minWidth: 200, paddingInline: 1 }}>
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
                        minHeight: TOUCH_TARGET,
                        "& .MuiSlider-thumb::after": { width: TOUCH_TARGET, height: TOUCH_TARGET },
                    }}
                />
                {/* Screen readers get the same from the slider's value text. */}
                <Typography
                    variant="body2"
                    aria-hidden
                    sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}
                >
                    {formatTime(shown)} / {formatTime(duration)}
                </Typography>
            </Box>
            <Typography
                role="status"
                variant="body2"
                color="text.secondary"
                sx={{
                    flexBasis: "100%",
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
