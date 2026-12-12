import React from "react";
import { Typography } from "@mui/material";

import { MusicXmlLyricsEvent } from "../../musicXmlParsing/types";
import { lyricAt, timedLyrics } from "../../playback/currentLyric";
import { usePlayback, usePlaybackPosition } from "../../playback/usePlayback";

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
