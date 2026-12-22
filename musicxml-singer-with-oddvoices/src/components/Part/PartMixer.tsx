import React from "react";
import { Box, Slider, ToggleButton, Typography } from "@mui/material";
import HeadphonesIcon from "@mui/icons-material/Headphones";
import HeadphonesOutlinedIcon from "@mui/icons-material/HeadphonesOutlined";
import VolumeOffIcon from "@mui/icons-material/VolumeOff";
import VolumeUpIcon from "@mui/icons-material/VolumeUp";

import { minTarget, radii } from "../../theme";
import { PlaybackContext } from "../../playback/usePlayback";
import { usePartMix } from "../../playback/usePartMix";
import type { PartMix } from "../../playback/mix";

/** The part's mix and a setter; outside a `PlaybackProvider` the setter does nothing. */
const useMixControl = (splitIndex: number) => {
    const engine = React.useContext(PlaybackContext);
    const { mix } = usePartMix(splitIndex);
    const set = (change: Partial<PartMix>) => engine?.setPartMix(splitIndex, change);
    return { mix, set };
};

export interface PartMixerProps {
    /** The part's index, which is its id in the playback engine. */
    splitIndex: number;
    /** The part's full label, the target in each control's name ("Mute <label>"). */
    partLabel: string;
    /** Icon-only toggles (phone landscape and the desktop column); phones in portrait show "Mute" and "Solo". */
    compact?: boolean;
    /** The part has no audio yet (generating or failed): the controls are shown but unavailable. */
    disabled?: boolean;
}

const toggleSx = {
    flex: "none",
    gap: 0.75,
    minHeight: minTarget,
    minWidth: minTarget,
    paddingInline: 1.25,
    borderRadius: `${radii.sm}px`,
    textTransform: "none",
    fontSize: "0.9375rem",
    color: "text.primary",
    "&.Mui-selected": { fontWeight: 600, borderColor: "primary.main" },
} as const;

/** Mute and Solo toggles of a part (design Decision 2): the state is in `aria-pressed`, the icon and the card's chip. */
export const PartToggles: React.FC<PartMixerProps> = ({ splitIndex, partLabel, compact, disabled }) => {
    const {
        mix: { muted, soloed },
        set,
    } = useMixControl(splitIndex);
    return (
        <>
            <ToggleButton
                value="mute"
                selected={muted}
                disabled={disabled}
                aria-label={`Mute ${partLabel}`}
                onChange={() => set({ muted: !muted })}
                sx={toggleSx}
            >
                {muted ? <VolumeOffIcon aria-hidden /> : <VolumeUpIcon aria-hidden />}
                {!compact && "Mute"}
            </ToggleButton>
            <ToggleButton
                value="solo"
                selected={soloed}
                disabled={disabled}
                aria-label={`Solo ${partLabel}`}
                onChange={() => set({ soloed: !soloed })}
                sx={toggleSx}
            >
                {soloed ? <HeadphonesIcon aria-hidden /> : <HeadphonesOutlinedIcon aria-hidden />}
                {!compact && "Solo"}
            </ToggleButton>
        </>
    );
};

/** The container name of a part card's mixer (the one-row layout reads its width with container queries). */
export const PART_MIXER_CONTAINER = "part-mixer";
/** Narrower than this, the one row has no room for the slider, which moves to a row of its own (with its percentage). */
export const ONE_ROW_MIN_WIDTH = 296;
/** From this width the one row also has room for the visible percentage (the 1440 px desktop column). */
export const ONE_ROW_PERCENT_MIN_WIDTH = 340;

const narrowerThan = (width: number) => `@container ${PART_MIXER_CONTAINER} (max-width: ${width - 0.02}px)`;
const atLeast = (width: number) => `@container ${PART_MIXER_CONTAINER} (min-width: ${width}px)`;

/**
 * A part's volume, 0–100 % (design Decision 2), named "<part> volume" with the percentage as its value text.
 *
 * In the one-row layout (`compact`) the slider takes the room that the toggles, Voice and More leave, and the visible
 * percentage shows only where the row has room for it; elsewhere the slider shows it in a label while it is moved or
 * focused. On a card too narrow for one row, the slider gets a row of its own, so More never wraps alone.
 */
export const PartVolume: React.FC<PartMixerProps> = ({ splitIndex, partLabel, compact, disabled }) => {
    const { mix, set } = useMixControl(splitIndex);
    const percent = Math.round(mix.volume * 100);
    return (
        <Box
            data-part-volume
            sx={
                compact
                    ? {
                          flex: "1 1 0",
                          minWidth: 0,
                          display: "flex",
                          alignItems: "center",
                          gap: 1,
                          paddingInline: 0.5,
                          [narrowerThan(ONE_ROW_MIN_WIDTH)]: {
                              order: 1,
                              flexBasis: "100%",
                              gap: 2,
                              paddingInline: 0,
                              paddingInlineStart: 1.25,
                          },
                      }
                    : {
                          flex: "1 1 96px",
                          minWidth: 96,
                          display: "flex",
                          alignItems: "center",
                          gap: 2,
                          paddingInlineStart: 1.25,
                      }
            }
        >
            <Slider
                aria-label={`${partLabel} volume`}
                getAriaValueText={(value) => `${value}%`}
                disabled={disabled}
                min={0}
                max={100}
                step={5}
                value={percent}
                onChange={(_event, value) => set({ volume: (value as number) / 100 })}
                valueLabelDisplay={compact ? "auto" : "off"}
                valueLabelFormat={(value) => `${value}%`}
                sx={{
                    // A 44 px tall hit area instead of MUI's padding around the rail (as in the transport).
                    minHeight: minTarget,
                    paddingBlock: 0,
                    "@media (pointer: coarse)": { paddingBlock: 0 },
                }}
            />
            {/* Screen readers get the same from the slider's value text. */}
            <Typography
                variant="caption"
                color="text.secondary"
                aria-hidden
                data-volume-percent
                sx={{
                    minWidth: "4ch",
                    textAlign: "end",
                    fontVariantNumeric: "tabular-nums",
                    ...(compact && {
                        display: "none",
                        [atLeast(ONE_ROW_PERCENT_MIN_WIDTH)]: { display: "block" },
                        [narrowerThan(ONE_ROW_MIN_WIDTH)]: { display: "block" },
                    }),
                }}
            >
                {percent}%
            </Typography>
        </Box>
    );
};
