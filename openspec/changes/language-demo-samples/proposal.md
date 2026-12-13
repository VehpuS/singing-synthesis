# Proposal: Language demos in the app

## Why

The user asked (Dec 13): "Are these language samples implemented as automated tests? Could we also add them as samples in the app to demonstrate language support?"

Sinsy now sings in 141 languages (`sinsy-languages`), but a visitor sees only an English choir sample. The seven-language listening set made while fixing L.4 to L.12 was rendered by scripts outside the repo, and the smoke test sings only three-note lines in a few languages, so nothing in CI sings a whole melody in another language.

## What Changes

- Six short one-part melodies, each sung by Sinsy in its own language: German (Ode an die Freude, public domain), Hebrew, Japanese, Mandarin Chinese, Russian and Spanish (lines written for the app). Every lyric carries `xml:lang`, and every note sits between C4 and A4, below the pitches where open issues L.4 and L.11 make Sinsy break up or swallow closed vowels.
- The empty state gets a "Try a language demo" menu beside "Try a sample score". Each item names the language and shows the song's title in its own script (with `lang` and, for Hebrew, `dir="rtl"`). Picking one loads the score with its part already on Sinsy.
- `loadScore` takes an optional voice for every part, so a sample can choose its engine.
- Tests: the demos parse to one Sinsy part in the right language with pitches in range, and their uscore matches a checked-in fixture; the Sinsy smoke test sings each fixture and checks length, level, periodicity and gaps; a component test for the menu; an end-to-end scenario that loads the Hebrew demo.

Out of scope:

- Reaching the demos once a score is loaded (follow-up F.2).
- Higher-pitched or multi-part demos, until L.8 and L.11 are fixed.
- Fixing the engine issues the demos avoid (L.8 to L.11).

Design skills: the existing theme tokens, the 44 px target size and the empty state's layout in three viewports (`responsive-layout-and-design-tokens`).

## Capabilities

### Modified Capabilities

- `app-layout`: the empty state offers language demos.
