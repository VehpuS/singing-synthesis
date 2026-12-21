# Design: A loading state while a score is read

## Decision 1: Mark the read, yield a frame, then read

`loadScore(fileName, text | Promise<string>, options)` sets `readingScore` (the file name) first, awaits the text, then waits for the next frame to paint (`requestAnimationFrame` then a `setTimeout`, with a 100 ms timer in case a hidden tab never paints) before the synchronous `readScore`. On success the new parts and the end of `readingScore` are set in the same transition, so the skeleton is replaced by the parts in one commit. On failure `readingScore` ends and the error shows, with the current score kept. A newer load makes an older one's result stale; the older result is dropped.

Alternatives: parse in a web worker (more work, and the parsed parts would have to cross the worker boundary; kept as follow-up F.1); `flushSync` before the read (renders, but does not guarantee a paint before the main thread blocks).

## Decision 2: Skeletons shaped like what comes next

- Part list: four skeleton cards (most uploads are SATB), each with the part card's padding, radius and shadow, a heading line and the mixer row. In phone portrait the mixer is two rows (toggles and voice, then volume), as in `Part`; in landscape and desktop it is one row.
- Desktop: the score column shows a skeleton page (a title line and staff-like bars), since desktop opens the score by default (responsive-layout Decision 2). Phones don't open the score by default, so they get none.
- Transport: a skeleton bar with the play button's circle and the position line, so the bottom dock doesn't jump when the parts arrive.
- The previous score's parts are hidden while a new one is read, and come back if the new file can't be read.

Alternatives: a spinner only (says "busy" but not what comes next), a full-page overlay (hides the top bar and its status).

## Decision 3: Accessibility

- The skeleton region is a `section` named "Loading the score" with `aria-busy="true"`; its shapes are `aria-hidden`.
- The announcement goes through the status line's existing polite live region ("Reading “satb.musicxml”…"), so there is still one live region.
- `MuiSkeleton` defaults to `animation: false` under reduced motion, so nothing pulses.
- Upload and drop are disabled while reading; focus stays on the Upload button.

## Viewports

Phone portrait (390 × 844): one column of skeleton cards, two mixer rows each, docked skeleton transport. Phone landscape (844 × 390): one column, one mixer row each. Desktop (1440 × 900): skeleton score column beside the skeleton part column.

## What emulation can't show

- How long a large score takes to read on a real iPhone and Android phone, and whether the skeleton appears at once there (manual check 3.1).
