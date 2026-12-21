# Tasks: A user guide in the app

The user approved this plan on Dec 21 ("Build it", 15:43 UTC): built in small PRs, each merged on green CI.

## 1. The guide in the app

- [x] 1.1 The guide's source and renderer (Decision 3): `src/help/guide.ts` (the eight sections as data, numbers from `SAMPLES`, `SINSY_LANGUAGE_COUNT`, `ENGINES`, `SKILL` and `PLUGIN`), `src/help/markup.ts` (`**bold**` and `[text](href)` to React nodes and to markdown, relative links against the base path) and `HelpContent` (the section list and the sections, each a level-three heading under the dialog's level-two title). Unit tests: the markup renderer (bold, links, plain text with asterisks left alone), every section has a unique id and a heading, every bold control name in the guide is a label or accessible name the app uses (a list built from component constants, checked against rendered components where there is no constant), every link resolves (relative ones to a file in `public/`).
  - `src/help/guide.ts` (sections, `helpSectionId`, `SKILL_FILE`), `markup.ts` (parse, bold names, links, `resolveHref`), `renderInline.tsx` and `HelpContent.tsx` (a "Help sections" nav whose links move focus to the heading; `phonemeTable` draws `PhonemeGuide`). The label test reads the components' source (tests left out) and `oddvoicesUtils.tsx`, and accepts a bold name written as a string or JSX text; all 28 names match. `MARKETPLACE` moved from `generate.ts` to `content.ts` (re-exported) so the guide doesn't load the generator. Not wired into the app yet (1.2).
- [ ] 1.2 The Help dialog and its buttons (Decisions 1 and 5): `HelpDialog` (full screen on phones, `md` paper dialog on desktop, title "Help", Close, focus to the title on open and back to the opener on close), a Help button in `TopBar` on every layout (icon on phones, text on desktop, before Upload), "How it works" in `EmptyState`, and `#help` / `#help-<id>` deep links (`useHelpLink`, hash removed on close). Unit tests for the dialog, the buttons and the hash. Fast-lane Playwright: open and close from the top bar and the empty state at the three viewports, a section link moves focus, `?sample=satb-short#help`; add the open guide to `a11y-axe.spec.ts` (both schemes) and check the `layout-*` scenarios at 320 px still pass with the extra icon.
- [ ] 1.3 Pronunciation moves into the guide (Decision 4): the Phonetic entry text and `PhonemeGuide` become the Pronunciation section; About keeps its first three paragraphs and gains "For how to use the app, see Help" (a button that opens the guide). Update `AboutSection.test.tsx`; the guide's Pronunciation section renders the table.

## 2. Agents and the markdown twin

- [ ] 2.1 `use.md` from the guide (Decisions 3 and 6): `renderUseMd` writes the guide as markdown (every section, Pronunciation without the table, the samples list with links kept), `llms.txt` and `agents.md` link to the in-app guide for people, the no-JavaScript description gets "Using it with an AI agent" (links to `agents.md`, `llms.txt`, the skill's `SKILL.md` and `./#help`), and `<head>` gets `<link rel="help" type="text/markdown" href="use.md">`. Check first whether the skill or the plugin copy embeds anything from `use.md` or `STEPS`; if it does, keep that text as it is so the skill's version doesn't change. Run `npm run agent-docs`. Unit tests: every section title and step is in `use.md`; the description and head have the links; the existing generated-files, discovery and served-files tests still pass. Update `e2e/agent-docs-deploy.spec.ts` if the served page's links change.

## 3. Docs

- [ ] 3.1 README ("How to use the App?" points to the in-app Help and `#help`, and keeps its steps for people reading the repository), `CLAUDE.md` (the guide's source in `src/help/guide.ts`; a UI change that adds or renames a control updates the guide, and the label test enforces renames).

## 4. Manual checks (the user)

- [ ] 4.1 Read the guide once as a first-time user would, on a phone and on a computer, and say what's unclear or missing.
- [ ] 4.2 iPhone (Safari, VoiceOver) and Android (Chrome, TalkBack): open Help from the top bar and from the empty state; the rotor or heading list shows the sections; a section link moves to its heading; the full-screen guide scrolls without moving the page behind it; Close returns to the Help button.
- [ ] 4.3 iPhone at 320 px wide (or the largest text size Safari honours) with a score loaded: the top bar's title, Score, Upload and Help fit without overlapping.

## Follow-ups
