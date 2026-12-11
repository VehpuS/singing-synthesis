import React from "react";
import { Box, Typography } from "@mui/material";
import { OpenSheetMusicDisplay as OSMD } from "opensheetmusicdisplay";

import type { ColorScheme } from "../../theme/tokens";
import { scoreSurfaceSx } from "../../theme/scoreSurface";

export interface OpenSheetMusicDisplayProps {
    /** The MusicXML document (text) to show. */
    file: string;
    drawTitle?: boolean;
    /** The page colours: a light or a dark page (already resolved from the user's "Score appearance"). */
    appearance?: ColorScheme;
}

/** How long the container's width must stay still before the score is laid out again. */
export const RESIZE_DEBOUNCE_MS = 150;

/**
 * The score, drawn by OpenSheetMusicDisplay. OSMD is created once per container and loads only when `file`
 * changes. It lays the score out again only when the container's width changes (debounced; height changes never
 * do), instead of OSMD's own window-resize handling. Memoized, so playback updates elsewhere never reach it.
 * Changing `appearance` only restyles the drawn score (see `scoreSurfaceSx`).
 */
const ScoreView: React.FC<OpenSheetMusicDisplayProps> = ({ file, drawTitle = true, appearance = "light" }) => {
    const containerRef = React.useRef<HTMLDivElement>(null);
    const osmdRef = React.useRef<OSMD>();
    /** The container width the score was last laid out for, or undefined while nothing is drawn. */
    const renderedWidth = React.useRef<number>();
    const [error, setError] = React.useState<string>();

    React.useEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        const osmd = new OSMD(container, {
            autoResize: false,
            backend: "svg",
            drawTitle,
            drawFromMeasureNumber: 0,
            drawingParameters: "compacttight",
        });
        osmdRef.current = osmd;
        return () => {
            osmd.clear();
            osmdRef.current = undefined;
            renderedWidth.current = undefined;
        };
    }, [drawTitle]);

    React.useEffect(() => {
        const osmd = osmdRef.current;
        const container = containerRef.current;
        if (!osmd || !container || !file) return;
        let current = true;
        renderedWidth.current = undefined;
        setError(undefined);
        osmd.load(file).then(
            () => {
                if (!current) return;
                osmd.render();
                renderedWidth.current = container.clientWidth;
            },
            (reason: unknown) => {
                if (!current) return;
                console.error("OSMD could not load the score", reason);
                setError("This score can't be displayed.");
            }
        );
        return () => {
            current = false;
        };
    }, [file, drawTitle]);

    React.useEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const observer = new ResizeObserver(() => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                const width = container.clientWidth;
                // Not loaded yet, same width, or hidden (0 px: nothing to lay out; it renders again when shown).
                if (renderedWidth.current === undefined || width === renderedWidth.current || width === 0) return;
                osmdRef.current?.render();
                renderedWidth.current = width;
            }, RESIZE_DEBOUNCE_MS);
        });
        observer.observe(container);
        return () => {
            clearTimeout(timer);
            observer.disconnect();
        };
    }, []);

    return (
        <Box data-score-appearance={appearance} sx={scoreSurfaceSx(appearance)}>
            {error && (
                <Typography role="alert" color="error">
                    {error}
                </Typography>
            )}
            <div ref={containerRef} />
        </Box>
    );
};

export const OpenSheetMusicDisplay = React.memo(ScoreView);

export default OpenSheetMusicDisplay;
