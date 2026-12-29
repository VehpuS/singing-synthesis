# Proposal: Sing repeats and verses

## Why

Scores with several verses print them under the same notes, usually inside a repeat. The app sang every verse at once; since `e2e-browser-tests` F.15 it sings the first and goes once through, so a song with a repeat sounds shorter than it is and its other verses are never heard. The user asked for repeats sung in full with the right verse each time, and for the two follow-ups of that fix: choosing the verse (F.17) and singing a number as its word (F.18).

## What Changes

- A score is sung in the order its marks give: repeats, first and second endings, da capo, dal segno, coda and fine.
- Each time through a passage takes its own verse. A refrain written once is sung every time.
- A score with several verses gets a **Verses** control above the parts: all of them one after another, or once through with one. It shows only for such a score.
- A lyric that is a number is sung as its word: Sinsy in the lyrics' language, oddvoices in English up to twelve.
- The Help guide says how repeats and verses are sung.

Out of scope: unfolding the score view (it stays as written), a different verse for each part, and a WebMCP tool for the choice (follow-up F.1).

Design skills consulted: `ui-consistency` (the control copies the parts' Voice select), `laws-of-ux` (Hick's law: the control is there only when there is a choice, with the usual way first), `apple-hig-ios` (44 px targets; ask before losing the user's work).

## Capabilities

### New Capabilities

- `score-verses`: the order a score is sung in, the verse for each time through, and the choice between verses.
