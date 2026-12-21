# Proposal: A user guide in the app, with a way in for agents

## Why

The user asked (Dec 21): "Let's also create a task add docs to the singing-synthesis app to explain how to use it and how it can be used with an agent too (with pointers to relevant agent instructions - to help their discoverability for agents visiting the site). The docs should still be focused on the human UX (AX is secondary)."

Today the app explains itself in three places, none of them a guide for the person using it:

- The empty state says what the app does and what MusicXML is, then stops. Once a score is loaded it is gone.
- About (desktop: More → About; phones: an accordion below the part list) says what the app is, its engines and its source, and then holds a long section on OddVoices' phonetic entry. Nothing there says how to pick a voice, change a language, mix, or save a part.
- The step-by-step help lives in the repository README and in the agent-facing files (`use.md`, `agents.md`, `llms.txt`, the no-JavaScript description), written for agents. A person in the app never sees it.

Features people miss for that reason: Sinsy and its 119 languages (per score, per part and per word), Edit lyrics and X-SAMPA spellings, Solo for hearing your own part, the keyboard keys, sample links, and that an AI assistant can drive the app.

## What Changes

**A Help guide for people, in the app**

- A **Help** button in the top bar on every layout (icon with the name "Help" on phones, a text button on desktop), and a "How it works" link in the empty state. Both open the guide.
- The guide is a dialog (full screen on phones): a short list of its sections at the top, then the sections, each a heading with a few short paragraphs or steps that name the controls as the app labels them:
  1. Get started: open a score (Upload, drop a file, samples, language demos, sample links), what files it reads.
  2. Parts and voices: the part cards, the Voice picker, OddVoices or Sinsy, waiting and Retry.
  3. Lyrics and languages: the score's language, a part's language, a word's language, Edit lyrics.
  4. Play and mix: the transport, the keyboard keys, Mute, Solo and volume, the score view.
  5. Save your parts: Download audio (.wav), Download JSON, Copy lyrics, Show conversion details.
  6. Pronunciation: OddVoices' dictionary, X-SAMPA spellings and the phoneme table, moved here from About.
  7. When something goes wrong: a part that fails, no sound on a phone, .mxl and PDF files, robotic voices, reporting a score.
  8. Use it with an AI agent (last, and short): an assistant can use the page like a person; browsers with WebMCP give it tools; coding assistants can install the skill or the Claude Code plugin. Links to `agents.md`, `llms.txt` and the skill's `SKILL.md`.
- A link to `#help` (or `#help-<section>`) opens the guide at that section, so other pages, the README and agents can point people to it.
- About keeps what the app is, its engines and its source; its phonetic entry section moves into the guide (design, Decision 4).

**One source for the guide, also read by agents**

- The guide's text lives in one module, `src/help/guide.ts`. The app renders it, and `npm run agent-docs` renders the same text as `use.md`, which becomes the guide in markdown (it keeps its Steps and Samples). Agents that fetch `use.md` read what people read in the app.
- `llms.txt`, `agents.md` and the no-JavaScript description in `index.html` link to the in-app guide for people, and the description gets a short "Using it with an AI agent" list pointing to `agents.md`, `llms.txt` and the skill, so an agent that reaches the page without running scripts finds the agent instructions from there. The page's `<head>` gets `<link rel="help">` to `use.md`.

Out of scope:

- New features or changes to how any control behaves; the guide describes the app as it is.
- Translating the guide; the app's UI is English only.
- Video or animated walkthroughs, guided tours and tooltips on controls.
- Changing the Agent Skill's text (no new skill version), the WebMCP tools or the discovery files beyond the links above.
- A separate documentation site or static HTML pages per section.

Design skills consulted:

- `laws-of-ux`: Jakob's law (people look for help as a "?" in the top bar, not in a menu or below the content; today it is More → About on desktop and below every part on phones), Hick's law (a short section list rather than one long page), the serial position effect (put getting started first, troubleshooting and agents last). Decisions 1 and 2.
- `apple-hig-ios`: on phones a long read is a full-screen sheet with a Close button at the top, not a dialog over the content; headings so VoiceOver's rotor can jump between sections. Decision 1.
- `ui-consistency`: name controls in the guide exactly as the app labels them ("More actions", "Change lyrics language", "Download audio (.wav)"), and keep the dialog's title, close and focus behaviour the same as About's and the language picker's. Decision 3 and task 1.1's label test.
- `design-audit` (empty states dimension): the empty state should lead to the next step; a "How it works" link there serves people who want to read before uploading.
