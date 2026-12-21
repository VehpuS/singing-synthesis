# Design: A user guide in the app

## Context

The app is one screen (top bar, part list, score pane, transport). Help for people is in the repository README and, written for agents, in the generated files under `public/` (`use.md`, `agents.md`, `llms.txt`) and the no-JavaScript description in `index.html`, all from `src/agentDocs/content.ts` and `generate.ts`. About is a dialog on desktop (More → About) and an accordion below the part list on phones. Layout rules: 390 × 844, 844 × 390 and 1440 × 900, WCAG 2.2 AA, tokens from `src/theme/tokens.ts`, the page never scrolls.

## Decisions

### Decision 1: Where the guide lives: a Help button in the top bar, opening a dialog

The top bar gets a Help button on every layout: an icon button named "Help" (`HelpOutline`) on phone portrait and landscape, a text button "Help" with the icon on desktop, placed before Upload. It opens the guide in a dialog: full screen on phone portrait and landscape (`fullScreen`, Close at the top, as the iOS sheet convention has it), a paper-scroll dialog (`maxWidth="md"`) on desktop. The dialog's content scrolls on its own; the page doesn't. The empty state also gets a "How it works" text button that opens it.

Phone portrait: the bar holds the short title, the Score toggle, Upload and Help as 44 px icon buttons once a score is loaded (three icons and the title fit 320 px; the title takes the ellipsis first, as today). Phone landscape: the same icons in a 48 px bar. Desktop: text buttons, and More → About stays.

Alternatives:

- A "Help" item in the desktop More menu and an accordion on phones, like About. Lost: Help is hidden behind a menu on desktop and below every part on phones, where nobody looking for help scrolls; it would also leave phones without a way to it from the empty state.
- A separate page or route (`/help`). Lost: a real page would reload the app and drop the open score, which lives only in memory; a route inside the app would need a router for one page.
- Tooltips or a guided tour. Lost: out of scope, and tours get dismissed unread.

### Decision 2: Structure: task order, short sections, a section list on top

Eight sections in the order a first visit needs them (Get started, Parts and voices, Lyrics and languages, Play and mix, Save your parts, Pronunciation, When something goes wrong, Use it with an AI agent). Each is a level-two heading inside the dialog, with a few short paragraphs or numbered steps; control names are bold and match the app's labels. The top of the dialog lists the sections as links that move focus to the heading. Agent use comes last and stays a few lines, pointing to the agent files rather than repeating them.

Alternatives:

- One page of steps, as `use.md` has today. Lost: it can't cover languages, mixing and troubleshooting without becoming a wall of text.
- Tabs or an accordion per section. Lost: hides the text from in-page search and from a screen reader's heading list, and is more to operate on a phone than scrolling.
- Agent use first, or its own dialog. Lost: the user asked for the human UX first and agent use second.

### Decision 3: One source, rendered twice

`src/help/guide.ts` exports the sections as data: `id`, `title`, and blocks (`paragraph`, `steps`, `list`), whose text uses a small inline markup: `**bold**` for control names and `[text](href)` for links. A tiny renderer turns it into React (bold as `<strong>`, links as `<a>`, relative links resolved against the site's base path) and `generate.ts` writes it as markdown into `use.md`. Values that already have a source come from it (`SAMPLES`, `SINSY_LANGUAGE_COUNT`, `ENGINES`, the skill's path and version, the plugin's install lines), so numbers don't drift.

A unit test checks each bold control name in the guide against a list of the app's labels, taken from the components' constants where they exist and from the rendered components otherwise, so a renamed button fails a test instead of leaving the guide wrong.

Alternatives:

- Markdown files rendered with a markdown library. Lost: a new dependency (and bundle size) for a handful of sections, and the numbers couldn't come from code.
- Writing the guide in JSX. Lost: `generate.ts` couldn't produce `use.md` from it, so the two would drift.
- Keeping `use.md` as is and adding a `guide.md`. Lost: two step-by-step pages saying nearly the same thing; `use.md` is already listed as "how to use" in llms.txt, the sitemap and the catalog.

### Decision 4: Phonetic entry moves from About into the guide

About's "Phonetic entry" section (OddVoices' dictionary, X-SAMPA, the phoneme table and its notes) is how-to, not what the app is. It becomes the guide's Pronunciation section, with the same text and the `PhonemeGuide` table. About keeps its first three paragraphs (what it is, the engines, the source) and gains a line pointing to Help. The guide's Pronunciation section is rendered in the app only; `use.md` gets its prose and a pointer to the X-SAMPA table on Wikipedia, since the table is a component.

Alternative: leave it in About and link to it. Lost: the guide's Edit lyrics section needs it, and About would stay mostly about phonemes.

### Decision 5: Deep links

`#help` opens the guide at the top and `#help-<section id>` at that section (focus moves to its heading). Closing the guide removes the hash with `history.replaceState`, so Back doesn't reopen it. A `?sample=` link and `#help` work together. The no-JavaScript description, `llms.txt`, `agents.md` and the README link to `./#help` for people.

Alternative: a query parameter (`?help`). Lost: a hash doesn't reload the page when the guide is opened from a link inside the app, and it reads as "a place on this page".

### Decision 6: What agents get

The guide's last section names three ways an agent can use the app (in a browser like a person; through the page's WebMCP tools; with the Agent Skill or the Claude Code plugin) and links to `agents.md`, `llms.txt` and the skill's versioned `SKILL.md`. In `index.html`, the no-JavaScript description gets the same few lines with those links, and the `<head>` gets `<link rel="help" type="text/markdown" href="use.md">`. `use.md` carries the same section, so an agent reading the markdown finds the agent instructions too. The skill's text doesn't change, so its version stays (task 2.1 checks whether the skill embeds anything from `use.md`; if it does, that part stays as it is).

## Layouts

- Phone portrait (390 × 844): Help is an icon button in the top bar; the guide is full screen with a sticky header (title, Close); the section list wraps; text at body size, no sideways scrolling. The phoneme table scrolls sideways inside its own box, as it does in About today.
- Phone landscape (844 × 390): the same full-screen dialog; the 48 px bar keeps the icons; the header stays one line.
- Desktop (1440 × 900): a text "Help" button; the guide is a `md` paper dialog with its content scrolling.

All: focus goes to the dialog's title when it opens and back to the button that opened it when it closes; Escape closes; headings are real headings; links have names that make sense out of context; axe passes in both schemes.

## What emulation can't verify

- VoiceOver on an iPhone and TalkBack on Android: the guide's headings appear in the rotor or heading list, and the section links move focus to the heading.
- iOS Safari: the full-screen dialog scrolls with momentum and doesn't scroll the page behind it; the top bar's three icons and the title fit a 320 px screen with the largest Dynamic Type the browser honours.
- That the guide reads well to a first-time user (the user's read-through, task 4.1).

## Risks

- The guide goes stale when the UI changes. The label test (Decision 3) catches renamed controls; new features still need a line in the guide, which the PR checklist in `CLAUDE.md` will mention.
- The phone top bar gets one more icon. The `layout-*` scenarios cover 320 px; if it doesn't fit, Help moves into the score-less empty state and a "More" menu (decision back to the user).
