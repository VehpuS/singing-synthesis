# Design: a part keeps its voice whatever its lyrics language

## Decision 1: samples carry no voice

A sample loads like an upload: each part keeps the voice at its position in `customVoicePerPart`, and a part with none is on air, the default. So a first visit that tries the Hebrew demo hears it on air, and someone who picked Sinsy for the first part keeps Sinsy.

Alternative considered: keep a voice on the choir sample only (air). Rejected: it would still move a user's Sinsy parts to air because the sample is in English, which is the switching the user asked to stop.

## Decision 2: card notes

| When | Before | After |
|---|---|---|
| oddvoices pronounces non-English words | This voice sings this part's words with English sounds, so some come out approximate. The Sinsy voice sings them as the language does. | This voice sings this part's words with English sounds, so some come out approximate. |
| oddvoices, words not in English letters, the part's language is English | This voice reads only English letters, so it sings this part's words on "ah". The Sinsy voice sings them. | This part's words aren't in English letters, so this voice sings them on "ah". Choose their language with Lyrics language in the part's menu. |

The second case is rare now: a score's language is guessed from its letters, so it arises when a part or word was set to English by hand, or a score mixes scripts. Choosing the right language makes any voice sing the words.

## Testing

- Vitest: `useSinger` keeps a part's voice when a language demo loads; `samples.test.ts` no longer expects a voice; `Part.test.tsx` checks both notes; `content.test.ts` and the generated agent files.
- Playwright fast lane: the Hebrew demo, its `?sample=` link and `load_sample` load the melody on air in Hebrew (the fake Sinsy client answers the pronunciation request).
- Manual: listen to the language demos on air on a phone (task 3.1).
