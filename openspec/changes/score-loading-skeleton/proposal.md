# Proposal: A loading state while a score is read

## Why

The user asked (Dec 21): "after uploading, the app seems unchanged until parsing has completed. A clear loading state with skeletons for the next UI would provide a better experience."

Today `useSinger().loadScore` reads the score (`readScore`: MusicXML parsing, part splitting and the Sinsy input for every part) in one synchronous step on the main thread, right after the file's text arrives. Nothing changes on screen before that step ends: the empty state (or the previous score) stays as it was, and the status line still says "Ready to sing". A large score, or a slow phone, leaves the user wondering whether the upload took. A sample (the empty state's buttons, `?sample=` links and the `load_sample` agent tool) also waits on a network fetch with no sign of progress.

## What Changes

- `loadScore` becomes asynchronous and takes the score's text or a promise of it. It marks the score as being read at once, lets the browser paint, then reads it. The upload button, a dropped file, the samples, `?sample=` links and the agent tools all go through it, so all of them show the loading state.
- While a score is read, the part list shows skeleton part cards shaped like the parts that follow (heading, mixer row, voice select), desktop also shows a skeleton score column, and a skeleton transport bar is docked at the bottom. The region is named "Loading the score" and marked `aria-busy`.
- The status line says "Reading “file name”…" with its spinner, so screen readers hear it through the existing polite live region.
- Skeletons don't pulse when the system asks for reduced motion (theme default for `MuiSkeleton`).
- Upload and file drop are disabled while a score is read, so two reads can't race.
- A file that can't be read ends the loading state and keeps the current score, as today.
- Tests: unit tests for the status line, the theme default, the skeleton and `useSinger`; a browser scenario for an upload and for a slow sample link (with an axe check of the loading state).

Out of scope:

- Moving parsing into a web worker (follow-up F.1): it would keep the page responsive during a very long read, but the skeleton already shows before the read starts.
- Progress for synthesis, which each part card and the status line already show.

Design skills consulted: `laws-of-ux` (Doherty threshold: show a response within 400 ms; skeletons set expectations of what comes next), `ui-consistency` (reuse the part card's shape, radii and spacing tokens), `modern-web-guidance` (`aria-busy`, polite live region, `prefers-reduced-motion`).

## Capabilities

### Modified Capabilities

- `app-layout`: a loading state while a score is read.
