import React from "react";
import { Box, Skeleton } from "@mui/material";

import type { Layout } from "../../layout/useLayout";
import { radii } from "../../theme";

/**
 * The loading state while a score is read (openspec/changes/score-loading-skeleton): shapes of what comes next, so the
 * page answers at once and the parts land where the user expects them. The shapes are hidden from screen readers; the
 * status line says which file is being read. Under reduced motion the theme keeps them still.
 */

/** Most uploads are four-part choir scores. */
const SKELETON_PARTS = 4;

/** Rows wrap on the narrowest phones, as in `Part`. */
const rowSx = {
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 1,
} as const;

/** The 44 px controls of a part card: the mute and solo toggles, the voice select. */
const Control = ({ width = 44 }: { width?: number }) => (
  <Skeleton
    variant="rounded"
    width={width}
    height={44}
    sx={{ borderRadius: `${radii.sm}px` }}
  />
);

/** One part card's shape: heading, then the mixer in one row, or two in phone portrait (as `Part` lays it out). */
const PartCardSkeleton: React.FC<{ portrait: boolean }> = ({ portrait }) => {
  const toggles = (
    <>
      <Control />
      <Control />
    </>
  );
  const volume = (
    <Skeleton variant="rounded" height={8} sx={{ flexGrow: 1, minWidth: 96 }} />
  );
  const voice = <Control width={120} />;
  return (
    <Box
      data-skeleton-part
      sx={(theme) => ({
        display: "grid",
        gap: 0.75,
        paddingBlock: 1.25,
        paddingInline: 1.5,
        borderRadius: `${radii.md}px`,
        backgroundColor: "background.paper",
        boxShadow: theme.shadows[1],
      })}
    >
      <Skeleton variant="text" width="40%" sx={{ fontSize: "1.25rem" }} />
      {portrait ? (
        <>
          <Box sx={rowSx}>
            {toggles}
            <Box sx={{ flexGrow: 1 }} />
            {voice}
            <Control />
          </Box>
          <Box sx={rowSx}>{volume}</Box>
        </>
      ) : (
        <Box sx={rowSx}>
          {toggles}
          {volume}
          {voice}
          <Control />
        </Box>
      )}
    </Box>
  );
};

/** Skeleton part cards in place of the part list, in a busy region the browser tests and assistive tech can find. */
export const PartsSkeleton: React.FC<{ layout: Layout }> = ({ layout }) => (
  <Box
    component="section"
    aria-label="Loading the score"
    aria-busy="true"
    sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}
  >
    <Box aria-hidden sx={{ display: "contents" }}>
      {Array.from({ length: SKELETON_PARTS }, (_, i) => (
        <PartCardSkeleton key={i} portrait={layout === "portrait"} />
      ))}
    </Box>
  </Box>
);

/** The score column's shape on desktop: a title, then systems of staff lines. */
export const ScoreColumnSkeleton: React.FC = () => (
  <Box
    data-skeleton-score
    aria-hidden
    sx={{ padding: 3, display: "grid", gap: 3 }}
  >
    <Skeleton
      variant="text"
      width="50%"
      sx={{ fontSize: "2rem", justifySelf: "center" }}
    />
    {Array.from({ length: 4 }, (_, system) => (
      <Box key={system} sx={{ display: "grid", gap: 1 }}>
        {Array.from({ length: 4 }, (_, staff) => (
          <Skeleton key={staff} variant="rounded" height={36} />
        ))}
      </Box>
    ))}
  </Box>
);

/** The transport bar's shape, so the docked bar is in place before the parts arrive. */
export const TransportSkeleton: React.FC<{ layout: Layout }> = ({ layout }) => (
  <Box
    data-skeleton-transport
    aria-hidden
    sx={{
      display: "flex",
      alignItems: "center",
      flexWrap: layout === "portrait" ? "wrap" : "nowrap",
      gap: 1,
      paddingInline: 2,
      paddingBlock:
        layout === "desktop" ? "14px" : layout === "landscape" ? "6px" : "8px",
    }}
  >
    <Skeleton variant="circular" width={44} height={44} />
    <Skeleton variant="circular" width={44} height={44} />
    <Skeleton variant="text" width={80} />
    <Skeleton
      variant="rounded"
      height={8}
      sx={{ flexGrow: 1, minWidth: 160 }}
    />
  </Box>
);
