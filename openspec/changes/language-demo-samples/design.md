# Design: Language demos in the app

## Decision 1: A menu in the empty state, not more buttons

Six more buttons would bury "Upload MusicXML", which the empty state keeps as the only filled action. One text button, "Try a language demo", opens an MUI `Menu` (`aria-haspopup="menu"`, `aria-expanded`, `aria-controls`, list label "Language demos"). Menu items get the theme's 44 px minimum height. On phones the menu opens below the button within the viewport, like the other MUI menus; on tablet and desktop it sits under the button.

Alternatives: a second row of chips (crowds phones), a gallery page (more than the ask needs).

## Decision 2: The sample picks its voice

Each sample says which voice its parts get (`src/samples/index.ts`). `loadScore(fileName, text, { voice })` sets every part to that voice before the first synthesis, so a demo never asks oddvoices to sing first and then switches. The choir sample keeps "air". A demo's language comes from its `xml:lang`, through the existing guess.

## Decision 3: Material that sounds right today

Notes stay between C4 and A4. Measured with the smoke test's analysis: closed vowels (/i/) on A4 are about 9 dB quieter in Japanese and Mandarin (the same family as L.11), so those syllables sit on G4 or lower. Words whose notes came out under -20 dB were rewritten (Russian "вдвоём", Mandarin "我们"). Every note of the six demos is now at -18 dB or louder, periodicity 0.95 or more, and the longest silence inside a note is 69 ms (stop closures, L.10).

## Decision 4: Tests at three levels

- Vitest (`src/samples/samples.test.ts`): each demo reads as one Sinsy part in its language, pitches 60 to 69, and its uscore equals `scripts/sinsy-demos/<file>.uscore` (`UPDATE_DEMO_USCORES=1` rewrites the fixtures).
- The Sinsy smoke test sings every fixture through the real WebAssembly module and checks length, peak, note level, periodicity and gaps, so a regression in any demo language fails CI.
- Playwright fast lane: the Hebrew demo loads on "sinsy" in Hebrew. Emulation can't judge how a demo sounds on a phone speaker; that is manual check 3.1.
