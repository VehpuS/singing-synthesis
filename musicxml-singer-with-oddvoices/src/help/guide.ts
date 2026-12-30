// The Help guide for people (openspec/changes/user-guide, design Decisions 2, 3 and 6). One source: the app renders
// it in the Help dialog (HelpContent), and `npm run agent-docs` writes it as use.md, so agents read what people read.
// Text uses the inline markup in markup.ts. A control's name is bold and spelled as the app labels it;
// `guide.test.ts` checks every bold name against the components' source, so a renamed control fails a test.
// Numbers come from where the app keeps them.

import { MARKETPLACE, PLUGIN, SINSY_LANGUAGE_COUNT, SKILL, SKILL_FILE, SOURCE_URL } from "../agentDocs/content";
import { APP_NAME } from "../appName";
import { SKIP_SECONDS } from "../components/TransportBar";

export type GuideBlock =
    | { kind: "paragraph"; text: string }
    | { kind: "steps"; items: readonly string[] }
    | { kind: "list"; items: readonly string[] }
    /** OddVoices' phoneme table (the PhonemeGuide component): drawn in the app, named with a link in use.md. */
    | { kind: "phonemeTable" };

export interface GuideSection {
    /** The section's id: `#help-<id>` opens the guide there (Decision 5). */
    id: string;
    title: string;
    /** Only in the app: left out of use.md, which agents read. */
    peopleOnly?: boolean;
    blocks: readonly GuideBlock[];
}

/** The id of a section's heading, which `#help-<id>` links to (openspec/changes/user-guide, Decision 5). */
export const helpSectionId = (id: string) => `help-${id}`;

const p = (text: string): GuideBlock => ({ kind: "paragraph", text });

export const GUIDE: readonly GuideSection[] = [
    {
        id: "start",
        title: "Get started",
        blocks: [
            p(
                `${APP_NAME} sings every part of a choir score with its own synthetic voice, so you can hear your line before rehearsal. Everything happens in your browser: your score is never uploaded.`
            ),
            {
                kind: "steps",
                items: [
                    "Choose **Upload MusicXML** and pick a score, or, on a computer, drop the file anywhere on the window.",
                    "No score at hand? Choose **Try a sample score** for a short four-part choir piece, or **Try a language demo** for a melody in another language.",
                    "Wait while each part is sung. Every part gets a card that shows how far along it is.",
                    "Press **Play** to hear all the parts together.",
                ],
            },
            p(
                "MusicXML is the format MuseScore, Sibelius, Finale and Dorico export (File → Export → MusicXML). The app reads uncompressed .musicxml and .xml files and compressed .mxl files. It can't read PDFs or pictures of sheet music."
            ),
            p(
                "The app also opens songs from the singing editors UTAU (.ust) and OpenUtau (.ustx). OddVoices or Sinsy sings their notes and words. Pitch bends, vibrato and the editor's other expressions aren't used."
            ),
            p(
                "To hear another sample or start on another score, choose **Choose another score** below the parts. The page goes back to the start, where the samples and Upload are."
            ),
            p(
                "Each sample has a link that opens the app with it already loaded, for example [the choir sample](./?sample=satb-short), which is handy to send to someone."
            ),
        ],
    },
    {
        id: "scores",
        title: "Free scores to try",
        blocks: [
            p(
                "These libraries share MusicXML files of music in the public domain or under a free license. Check each score's page for its license, and keep its credit if you share it."
            ),
            {
                kind: "list",
                items: [
                    "[Choral Public Domain Library (CPDL)](https://www.cpdl.org/wiki/): thousands of choir pieces with lyrics, many with a MusicXML file beside the PDF.",
                    "[Hymnary.org](https://hymnary.org): hymn tunes, many with a four-part MusicXML score.",
                    "[OpenScore](https://musescore.com/openscore): public domain scores free to use for any purpose, among them songs with lyrics in several languages, to download from MuseScore.com as MusicXML.",
                    "[IMSLP](https://imslp.org/wiki/Main_Page): the largest public domain library, mostly PDFs, with some MusicXML files.",
                ],
            },
            p(
                "Download the score's MusicXML file (.musicxml or .mxl), then choose **Upload MusicXML** or drop it on the window."
            ),
        ],
    },
    {
        id: "voices",
        title: "Parts and voices",
        blocks: [
            p(
                "Each part in the score gets a card with its name, what it's doing, and its controls. The part's **Voice** picks who sings it:"
            ),
            {
                kind: "list",
                items: [
                    "OddVoices has three voices, air, cicada and quake. They sound the most natural, and sing other languages with the nearest English sounds.",
                    `Sinsy (the **sinsy** voice) sings in ${SINSY_LANGUAGE_COUNT} languages with their own sounds and sounds more robotic. It downloads a little extra the first time a part uses it.`,
                ],
            },
            p(
                "Every voice sings every language, so pick the one you like: the app never changes a part's voice by itself. You can mix them: one part on Sinsy and the rest on OddVoices still stay in time. When you change a voice, the part is sung again and rejoins playback once it's ready."
            ),
            p("If a part fails, its card says why, and **Retry** sings that part again."),
        ],
    },
    {
        id: "singers",
        title: "Better voices that pay their singers",
        // Products are for people to read about. Agent files naming them would look like marketing (user-guide U.5).
        peopleOnly: true,
        blocks: [
            p(
                "The voices here are free, and I hope they help you learn your part. But there are paid ones that sound much better, and that pay the singers whose voices they use. If you can afford one, please get it: it's how you support the human artists behind these voices."
            ),
            {
                kind: "list",
                items: [
                    "[Cantai](https://cantai.app/) is the one I use. It sings scores in MuseScore Studio, Dorico and Sibelius. [It says](https://cantai.app/faq) its singers agreed to take part, are paid for their work, and get an ongoing share of the revenue whenever their voice is used.",
                    "[ACE Studio](https://acestudio.ai) says the singers behind its voices get royalties based on how much they are used.",
                ],
            },
        ],
    },
    {
        id: "languages",
        title: "Lyrics and languages",
        blocks: [
            p(
                "Lyrics that aren't in English are sung in their language by whichever voice the part has: Sinsy with the language's own sounds, an **OddVoices** voice with the nearest English sounds (see below). The line above the parts says which language that is. It is guessed from the lyrics: Hebrew letters give Hebrew, kana gives Japanese, and Latin letters give English, so a song in Spanish or German often needs you to choose. Open **Lyrics languages** there, or in a part's **More actions** menu (⋮):"
            ),
            {
                kind: "list",
                items: [
                    "For the whole song: choose the language beside **Song sung in**.",
                    "For some bars: press the number of the first bar, then of the last one, or type them in **From bar** and **To bar**. Then choose a language under **Sing in**. **Other…** has all of them.",
                    "For a word, such as a name or a line in another language: press the word, and another one to take in everything between them.",
                    "For one part: choose it in **Lyrics of**, press **Select all**, and choose that part beside **For**. Bars are for every part unless you say so, and a word is for its own part.",
                ],
            },
            p(
                "A word's language counts before its bars', and theirs before the whole song's. A word in other letters, such as Hebrew in an English song, is sung in its own language until you choose one for that word. **Automatic** takes a choice away. The parts are sung again once you press **Done**. Languages chosen in MuseScore, in the panel that comes with [the voices for MuseScore](https://github.com/VehpuS/singing-synthesis/blob/main/musescore-voices/README.md), come with the score."
            ),
            p(
                "Repeats are sung in full, each time with its own verse. When the score has several verses, **Verses** above the parts sings all of them one after another, or just one. Changing it puts the score's own lyrics back, and keeps the languages you chose."
            ),
            p(
                "**Edit lyrics** also changes the words: edit the text and choose **Save**, and the part is sung again. **Restore generated lyrics** brings back the lyrics from the score."
            ),
            p(
                "An **OddVoices** voice (air, cicada or quake) also sings words that aren't English, with English sounds: the app looks up how each syllable sounds in the lyrics' language, as Sinsy would say it, and the part's card says so. Some sounds come out approximate. The first time, this downloads Sinsy's pronouncer and the language's dictionary, as Sinsy does. If that fails, the part is sung as written and its card offers **Retry**."
            ),
        ],
    },
    {
        id: "play",
        title: "Play and mix",
        blocks: [
            p(
                `The bar at the bottom plays all the parts together: **Play** and **Pause**, **Stop**, ${SKIP_SECONDS} seconds back or forward, and the **Position** slider. With a keyboard, Space plays and pauses, and the Left and Right arrows skip, except while you're typing.`
            ),
            p(
                "Each part's card has **Mute**, **Solo** and a volume slider. Solo your own part to hear it alone, or mute it to sing along with the others. The card also shows the syllable the part is singing."
            ),
            p(
                "The **Score** shows the sheet music: beside the parts on a computer, and on a phone when you choose **Score** in the top bar. **Score appearance** sets its page to **Match theme**, **Light page** or **Dark page**."
            ),
        ],
    },
    {
        id: "save",
        title: "Save your parts",
        blocks: [
            p("Each part's **More actions** menu (⋮) has:"),
            {
                kind: "list",
                items: [
                    "**Download audio (.wav)**: the part's audio, named after the part, to practise with anywhere.",
                    "**Download JSON**: what the singing engine was given, for the curious.",
                    "**Copy lyrics**: the part's lyrics, as text.",
                    "**Show conversion details**: what the app sent to the singing engine, with a copy button for each, which helps when reporting a problem.",
                ],
            },
            p(
                "Nothing is kept after you close the tab: download the parts you want, and keep your edited lyrics with **Copy lyrics**."
            ),
        ],
    },
    {
        id: "pronunciation",
        title: "Pronunciation",
        blocks: [
            p(
                'Sinsy pronounces words by the rules of the language it sings in. OddVoices looks words up in the [CMU Pronouncing Dictionary](http://www.speech.cs.cmu.edu/cgi-bin/cmudict) and guesses words it doesn\'t know from their letters. It doesn\'t tell apart words spelled alike, so "lead" and "read" may come out wrong.'
            ),
            p(
                "To fix a word in an OddVoices part, open **Edit lyrics** and spell it in [X-SAMPA](https://en.wikipedia.org/wiki/X-SAMPA) between forward slashes, like `/hEloU/`, with no punctuation right before or after the slashes. The sounds OddVoices knows:"
            ),
            { kind: "phonemeTable" },
            p(
                'A few of them work differently from what you might expect. OddVoices treats the vowels of "cot" and "caught" as one sound (/A/ and /O/ sound the same), except before r: /Or/ as in "horde" and /Ar/ as in "hard" differ. It sings the unstressed "uh" (schwa) like /V/, and has one r-coloured vowel for both "butter" and "bird". Since `/{/` confuses some text editors, `/{}/` and `/&/` mean the same.'
            ),
        ],
    },
    {
        id: "trouble",
        title: "When something goes wrong",
        blocks: [
            {
                kind: "list",
                items: [
                    'No sound on a phone: browsers start sound only after you press something on the page. If the bar says "Tap play to start audio", press **Play** again, and check the phone\'s volume.',
                    "A part failed: choose **Retry** on its card. A language Sinsy hasn't used yet downloads first, so a weak connection can fail it once.",
                    "The file doesn't open: the error message the app shows says why. Download it again, or export it from your notation program as MusicXML (.musicxml or .mxl). For a UTAU or OpenUtau song, save it again in that program.",
                    "A word sounds wrong: change it in **Edit lyrics**, spell it in X-SAMPA for OddVoices, or give it its own language in **Lyrics languages**.",
                    `Still stuck, or a score that doesn't sing right: [open an issue](${SOURCE_URL}/issues) with the score attached, and add what **Show conversion details** shows.`,
                ],
            },
        ],
    },
    {
        id: "agents",
        title: "Use it with an AI agent",
        blocks: [
            p(
                `An AI assistant can use ${APP_NAME} the way you do, in a browser tab, so you can ask it to "load the Hebrew demo", "sing the alto with Sinsy" or "play from bar 12". There's no server or account: whatever it does, you see on the page.`
            ),
            {
                kind: "list",
                items: [
                    "In a browser that offers WebMCP, the page gives the assistant tools to load a score, change parts and their lyrics, play and download. [For agents](agents.md) lists them.",
                    `In Claude Code, add the plugin with \`/plugin marketplace add VehpuS/singing-synthesis\`, then \`/plugin install ${PLUGIN.name}@${MARKETPLACE.name}\`.`,
                    `Other assistants that read Agent Skills can install the [${SKILL.name} skill](${SKILL_FILE}) with \`npx skills add VehpuS/singing-synthesis\`.`,
                ],
            },
            p(
                "For agents: [agents.md](agents.md) explains how to use the app and its tools, and [llms.txt](llms.txt) sums up the site with links to the rest."
            ),
        ],
    },
];

/** Every line of text in the guide, for the tests. */
export const guideTexts = (sections: readonly GuideSection[] = GUIDE): string[] =>
    sections.flatMap((section) =>
        section.blocks.flatMap((block) =>
            block.kind === "paragraph" ? [block.text] : block.kind === "phonemeTable" ? [] : [...block.items]
        )
    );
