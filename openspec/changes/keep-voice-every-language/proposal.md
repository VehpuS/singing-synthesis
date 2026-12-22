# Proposal: a part keeps its voice whatever its lyrics language

## Why

The user asked (Dec 22, 21:34 UTC): "Let's also stop switching voices for languages now that all voices are supported."

Since `oddvoices-other-scripts` (PRs 128 to 132), the oddvoices voices (air, cicada and quake) sing every non-English word with its language's sounds through eSpeak NG, and Sinsy sings 119 languages, so every voice sings every language the app knows. The user listened on his iPhone and found that air sings Hebrew and German well (oddvoices-other-scripts 5.1). The app still moves parts between voices, or tells the user to, because of the lyrics' language:

- Choosing a language demo (or opening `?sample=language-…`, or the `load_sample` tool) puts every part on Sinsy, and the choir sample puts every part on air, whatever voice the user had picked.
- A part card on an oddvoices voice says "The Sinsy voice sings them as the language does", and one whose words aren't in English letters says "The Sinsy voice sings them".
- The Help guide says "For the language's own sounds, set the part's **Voice** to **sinsy**", and the agent docs say "Choose Sinsy to sing lyrics that aren't English as the language does".

## What Changes

- Samples carry no voice: loading any sample keeps each part's voice, as an upload does (`loadScore` loses its `voice` option, and `SampleScore` and the agent docs' sample list lose `voice`).
- The part card's language notes no longer point to Sinsy. The note for an oddvoices part pronouncing non-English words says only that it sings them with English sounds; the note for words not in English letters (the part's language is English) points to the part's lyrics language instead.
- The Help guide, the About section, the agent docs (skill 1.8.0) and the `load_sample` tool's description say every voice sings every language, Sinsy with the language's own sounds and oddvoices with the nearest English ones, and no longer tell anyone to switch voices for a language.
- Tests: `useSinger` keeps the voices for a language demo; the sample and agent-docs tests; the fast-lane empty-state, sample-link and agent-tool scenarios load the Hebrew demo on air.

Out of scope:

- Changing how either engine pronounces (the lyrics-language row and the per-part and per-word language menus stay, since they choose the pronunciation).
- Falling back to the voice still in use when a voice fails to load (that is about a failed download, not language).
- The Product Hunt text, which another thread updates.

Design skills consulted: `laws-of-ux` (Tesler's law and user control: the app no longer overrides a choice the user made; the card notes keep system status visible without nudging), `ui-consistency` (notes keep their place and style).

## Capabilities

### Modified Capabilities

- `synthesis-engines`: a part's voice is the user's choice whatever its lyrics language; samples keep the voices.
