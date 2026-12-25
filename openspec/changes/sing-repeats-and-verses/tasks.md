# Tasks: Sing repeats and verses

Asked for by the user on Dec 25 in PR 143, which holds all of it.

## 1. The order and its verses

- [x] 1.1 `readPlayOrder` (Decision 1): repeats with and without a count, endings, da capo, dal segno, coda, fine, limits. Unit tests in `src/musicXmlParsing/tests/playOrder.test.ts`.
- [x] 1.2 The ways a score can be sung (Decision 3), with unit tests there.
- [x] 1.3 `musicXMLToEvents` reads the measures in that order, `findSungLyrics` picks each time's verse (Decision 2), tempo restored when going back; an agent's "go to bar 12" finds the bar's first time. Unit tests: `src/oddVoiceJSON/tests/repeats.test.ts`, `verses.test.ts`, `src/agentTools/bars.test.ts`. The pinned conversions don't change.

## 2. Choosing the verses

- [x] 2.1 `readScore`, the score reader worker and `useSinger().setScoreVerses` take the choice. Unit tests: `readScore.test.ts`, `useSinger.test.tsx`.
- [x] 2.2 `ScoreVersesControl` above the parts, with the question about edited lyrics. Unit tests beside it.
- [ ] 2.3 Browser scenarios in the fast lane at every reference viewport (`e2e/verses-and-repeats.spec.ts`): length, lyrics, one verse, edited lyrics, axe and 44 px targets. The fixture `two-verses.musicxml` also goes through the full lane's audio check. Verify on CI.

## 3. Numbers

- [x] 3.1 A number alone is sung as its word (Decision 4). Unit tests in `src/oddVoiceJSON/tests/numberLyrics.test.ts`; syllable counts and "2" against "two" checked with the live site's engines.

## 4. Docs

- [x] 4.1 The Help guide, `use.md` and "How a score is read" in the README.

## 5. Manual checks (the user, on the live site)

- [ ] 5.1 Load a hymn or song of your own with verses and a repeat: the verses come in the right order, and Verses is easy to find on a phone.

## Follow-ups

- [ ] F.1 WebMCP: let `get_score` report the verses sung and an agent choose them.
- [ ] F.2 Show which measure is sung in the score view, repeats included.
- [ ] F.3 Scores that write "D.C. al Fine" only as text, with no sound mark, are sung straight through.
