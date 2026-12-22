# Tasks: Language demos in the app

## 1. Demo scores

- [x] 1.1 Six one-part scores in `public/samples/language-*.musicxml` (de, he, ja, cmn, ru, es), `xml:lang` on every lyric, notes C4 to A4
- [x] 1.2 Listen through the analysis (note level, periodicity, gaps) and rewrite syllables that come out weak (Decision 3)

## 2. App and tests

- [x] 2.1 `src/samples/index.ts`: the choir sample and the language demos, each with its voice
- [x] 2.2 `loadScore` takes a voice for every part; unit test that a demo asks only Sinsy to sing
- [x] 2.3 "Try a language demo" menu in `EmptyState`; component test (items, `lang`, `dir`, choice, disabled while loading)
- [x] 2.4 `samples.test.ts` and the uscore fixtures in `scripts/sinsy-demos/`
- [x] 2.5 The smoke test sings every demo fixture and checks length, peak, note level, periodicity and gaps
- [x] 2.6 Fast-lane scenario in `e2e/empty-state.spec.ts`: the Hebrew demo loads on Sinsy in Hebrew
- [x] 2.7 README and e2e README

## 3. Manual checks (the user)

- [ ] 3.1 Play each demo in the app on a phone and on desktop

## Follow-ups

- [ ] F.1 Closed vowels fade on A4 in Japanese ("い", "ひ") and Mandarin ("一") too, about 9 dB under the other notes, like Hebrew at soprano pitch (sinsy-languages L.11). Seen while writing 1.2.
- [x ] F.2 The demos can be reached only from the empty state. Offer them once a score is loaded, for instance in the top bar's menu. Moshe hit this on Dec 22 with the app added to his iPhone's Home Screen, where there is no reload: "I can't clear the state to load new tutorials, which could be nice." A way back to the start (close the score) would also do.
  - Done Dec 22 (Moshe: "Start now"): **Choose another score** below the parts goes back to the start, on every layout. It stops playback, drops the score (and one still being read), and takes `?sample=` out of the address so a reload doesn't bring the sample back. Help's Get started says so. Unit tests in `useSinger.test.tsx`, browser test `e2e/close-score.spec.ts`. Not "Close score": the score pane's own close button already has that name.
- [ ] F.3 A demo's language shows as "(guessed from the lyrics)" though the score tags it with `xml:lang`; say "from the score" when the tag decided it.
