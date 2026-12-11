import React from "react";
import { Box, Button, Typography } from "@mui/material";

import { MusicXmlLyricsEvent } from "../../musicXmlParsing/types";
import { lyricAt, timedLyrics } from "../../playback/currentLyric";
import { usePlayback, usePlaybackPosition } from "../../playback/usePlayback";

export interface PartPlaybackProps {
    /** The part's index, which is its id in the playback engine. */
    splitIndex: number;
    lyricsEvents: MusicXmlLyricsEvent[];
}

/**
 * A part's place in the shared playback: a Mute / Solo pair, and the lyric sung at the current position. The full
 * mixer (volume, design) comes with accessible-part-mixer-controls.
 */
export const PartPlayback: React.FC<PartPlaybackProps> = ({ splitIndex, lyricsEvents }) => {
    const { engine, mix } = usePlayback();
    const { muted, soloed } = mix.get(splitIndex) ?? { muted: false, soloed: false };

    return (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            <Button
                variant={muted ? "contained" : "outlined"}
                size="small"
                aria-pressed={muted}
                onClick={() => engine.setPartMix(splitIndex, { muted: !muted })}
                sx={{ minWidth: 44, minHeight: 44 }}
            >
                Mute
            </Button>
            <Button
                variant={soloed ? "contained" : "outlined"}
                size="small"
                aria-pressed={soloed}
                onClick={() => engine.setPartMix(splitIndex, { soloed: !soloed })}
                sx={{ minWidth: 44, minHeight: 44 }}
            >
                Solo
            </Button>
            <PartCurrentLyric lyricsEvents={lyricsEvents} />
        </Box>
    );
};

/** The syllable this part sings at the current position, while the score is playing or paused. */
export const PartCurrentLyric: React.FC<{ lyricsEvents: MusicXmlLyricsEvent[] }> = ({ lyricsEvents }) => {
    const { state } = usePlayback();
    const position = usePlaybackPosition();
    const lyrics = React.useMemo(() => timedLyrics(lyricsEvents), [lyricsEvents]);
    if (!lyrics.length || (state !== "playing" && state !== "paused")) return null;
    const lyric = lyricAt(lyrics, position);
    return (
        <Typography variant="body1" sx={{ minWidth: "4em" }} data-testid="current-lyric">
            {lyric ?? " "}
        </Typography>
    );
};
