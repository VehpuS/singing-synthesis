// What every agent-facing file says about the app, kept in one place (openspec/changes/agent-access, design
// Decision 3). The HTML description, JSON-LD, llms.txt, the markdown pages, the sitemap, the catalog files and the
// Agent Skill are generated from these facts, so they can't drift apart. `content.test.ts` checks the facts that
// come from elsewhere (the title, the description, the language count, the samples) against their sources.

//
// This file imports nothing from the app but its JSON data, because vite.config.ts loads it (through indexHtml.ts)
// in Node, where the app's modules don't load. The samples, which need the app's modules, are in `samples.ts`.

import SINSY_VOICES from "../sinsy/languages.json";

/** The deployed site, ending in a slash. The one place the address is written (Decision 3). */
export const SITE_URL = "https://vehpus.github.io/singing-synthesis/";
/** The path the site is served under, as in `vite build --base` (`build-github-pages`). */
export const BASE_PATH = new URL(SITE_URL).pathname;
export const SOURCE_URL = "https://github.com/VehpuS/singing-synthesis";
export const LICENSE = { name: "GNU GPL v3.0", url: `${SOURCE_URL}/blob/main/LICENSE` };

/** The app's name: the page title (`VITE_APP_TITLE` in `.env.production`). */
export const APP_NAME = "MusicXML Singer";
/** One line, as the page's meta description. */
export const SHORT_DESCRIPTION =
    "Turn a MusicXML choir score into one synthesized voice per part, right in your browser.";

/** What the app does and who it is for, in a few short paragraphs. */
export const LONG_DESCRIPTION: readonly string[] = [
    `${APP_NAME} sings every part of a MusicXML choir score with its own synthetic voice, so a singer can hear their line before rehearsal. It also opens songs from the singing editors UTAU (.ust) and OpenUtau (.ustx).`,
    "Everything runs in the browser: the singing engines are compiled to WebAssembly and run in web workers, and the score is never sent to a server.",
    "The voices are meant for learning notes and words, not for a finished recording.",
];

/**
 * How many languages Sinsy sings, counted as the Voice menu counts them (`SINSY_LANGUAGE_COUNT`): the eSpeak NG
 * voices that are a language of their own, not an accent or a writing (`en-US`, `cmn-Latn-pinyin`).
 */
export const SINSY_LANGUAGE_COUNT = Object.keys(SINSY_VOICES).filter((voice) => !voice.includes("-")).length;

export interface Engine {
    name: string;
    /** The values of the part's Voice control that use this engine (the `Voice` enum; `content.test.ts` checks). */
    voices: readonly string[];
    languages: string;
    sound: string;
    url: string;
}

export const ENGINES: readonly Engine[] = [
    {
        name: "OddVoices",
        voices: ["air", "cicada", "quake"],
        languages: "every language Sinsy knows, with the nearest American English sounds",
        sound: "three sampled voices",
        url: "https://oddvoices.org/",
    },
    {
        name: "Sinsy",
        voices: ["sinsy"],
        languages: `${SINSY_LANGUAGE_COUNT} languages with their own sounds`,
        sound: "more robotic, and a small download fetched only when a part uses it",
        url: "https://github.com/740291272/Sinsy-NG",
    },
];

export const FEATURES: readonly string[] = [
    "Reads a MusicXML score (.musicxml, .xml or compressed .mxl) chosen from the device or dropped on the page.",
    "Opens songs from the singing editors UTAU (.ust) and OpenUtau (.ustx) the same way: its own voices sing their notes and words, without pitch bends, vibrato or other expressions.",
    "Sings each part with its own voice: OddVoices (air, cicada or quake) or Sinsy. Every voice sings every language, and the app never changes a part's voice because of its lyrics.",
    `Sings lyrics in ${SINSY_LANGUAGE_COUNT} languages, guessed from the score and changeable for the score, a part or a word.`,
    "Plays all parts together in sync with the score, with mute, solo and volume for each part.",
    "Downloads each part's audio as a WAV file, and its synthesis input as JSON.",
    "Works on phones, tablets and computers, in portrait and landscape, with a keyboard and a screen reader.",
];

/** How a person uses the app, in order. The quoted words are the controls' own labels. */
export const STEPS: readonly string[] = [
    `Open ${SITE_URL}.`,
    'Choose "Upload MusicXML", drop a score on the page, or choose "Try a sample score" or "Try a language demo".',
    "Wait while each part is sung; each part's card shows its progress.",
    "Pick a part's voice with its Voice control; any voice sings any language.",
    'For lyrics that aren\'t English, use "Change lyrics language" for the whole score, or "Lyrics language" in a part\'s menu.',
    "Press Play to hear the parts together; mute, solo or turn down a part with its controls.",
    'Save a part with "Download audio (.wav)" in its menu.',
];

export interface PaidService {
    name: string;
    url: string;
    /** What it does and what it says about paying its singers, worded as its own claim. */
    summary: string;
}

/**
 * Paid singing services that say they pay the singers whose voices they use, checked on their own sites on Dec 27,
 * 2026 (cantai.app/faq and acestudio.ai). The user asked for the site and the docs to send people who can pay to them.
 * Add one only if its own site says that it pays its singers.
 */
export const PAID_SERVICES: readonly PaidService[] = [
    {
        name: "Cantai",
        url: "https://cantai.app/",
        summary:
            "sings scores in MuseScore Studio, Dorico and Sibelius. It says its singers agreed to take part, are paid for their work, and get an ongoing share of the revenue whenever their voice is used. The app's author uses it.",
    },
    {
        name: "ACE Studio",
        url: "https://acestudio.ai",
        summary: "says the singers behind its voices get royalties based on how much they are used.",
    },
];

/** Why to pay for one of them, in the words every page uses. */
export const PAID_SERVICES_REASON =
    "These voices are free and made for learning. Some paid ones sound better and pay the singers whose voices they use. Anyone who can afford one is encouraged to get it, to support human artists.";

/** What the app can't do, so an agent doesn't promise it. */
export const LIMITS: readonly string[] = [
    "There is no server, account or API: everything happens in the browser tab.",
    "It reads MusicXML (.musicxml, .xml or .mxl) and songs from UTAU (.ust) and OpenUtau (.ustx); PDFs or images of sheet music aren't read.",
    "The voices are synthetic and sound robotic; they are for learning, not for a recording.",
    "OddVoices sings other languages with the nearest American English sounds, so some words come out approximate.",
];

export const PRIVACY =
    "Scores, audio and settings stay in the browser and are never uploaded. The site is static and served by GitHub Pages, which keeps its own server logs.";

/** The privacy page (`privacy.md`), which ChatGPT's plugin directory requires (design Decision 13). */
export const PRIVACY_DETAILS: readonly string[] = [
    "What is collected: nothing. The app has no accounts, no analytics, no cookies and no server of its own.",
    "Your scores: a score or song file you open is read in the browser tab and never sent anywhere. Lyrics you edit and the audio the app sings stay in the tab, and are gone when you close it, unless you download them.",
    "What the browser fetches: the app's files, its voices and its language data, all from this site.",
    "Who else sees anything: GitHub Pages serves the site and keeps its own server logs, such as visitors' IP addresses, under GitHub's privacy statement.",
    `Questions: open an issue at ${"https://github.com/VehpuS/singing-synthesis"}/issues.`,
];

export const BROWSER_REQUIREMENTS = "A recent browser with JavaScript, WebAssembly, Web Workers and Web Audio.";

/** The markdown pages and what each holds; llms.txt and the sitemap list them (task 1.2). */
export const PAGES = [
    { file: "about.md", title: `About ${APP_NAME}`, summary: "What the app does, its engines and its limits." },
    {
        file: "use.md",
        title: `Using ${APP_NAME}`,
        summary: "The app's Help guide for people: getting started, voices and languages, playing, saving, troubleshooting and agents.",
    },
    { file: "agents.md", title: "For agents", summary: "How an AI agent can use the app, and the tools the page offers." },
    { file: "privacy.md", title: "Privacy", summary: "What the app collects (nothing) and what stays in the browser." },
] as const;

/** The plugin that packages the skill for Anthropic's and ChatGPT's directories (design Decision 13). */
export const PLUGIN = {
    name: "musicxml-singer",
    displayName: APP_NAME,
    author: { name: "VehpuS", url: "https://github.com/VehpuS" },
} as const;

/** The marketplace that lists the plugin (`.claude-plugin/marketplace.json` at the repository root, follow-up A.9). */
export const MARKETPLACE = { name: "vehpus", file: ".claude-plugin/marketplace.json" } as const;

/**
 * The Agent Skill's id and version (openspec/changes/agent-access, design Decision 11). Raise the version whenever the
 * skill's text changes: `skill.test.ts` fails otherwise, since every released version stays served unchanged.
 */
export const SKILL = { name: "singing-synthesis", version: "1.10.0" } as const;

/** The skill's file on the site, at its current version (released versions stay served unchanged). */
export const SKILL_FILE = `skills/${SKILL.name}/${SKILL.version}/SKILL.md`;

/** Where people read how to use the app: the Help guide, which `#help` opens (openspec/changes/user-guide). */
export const HELP_URL = `${SITE_URL}#help`;

/** What the no-JavaScript description and the guide tell agents (user-guide, Decision 6). */
export const AGENT_POINTERS: readonly { href: string; text: string; summary: string }[] = [
    { href: "agents.md", text: "agents.md", summary: "how an AI agent can use the app, and the tools the page offers" },
    { href: "llms.txt", text: "llms.txt", summary: "a summary of the site for AI agents, with links to the rest" },
    { href: SKILL_FILE, text: "SKILL.md", summary: `the ${SKILL.name} Agent Skill, instructions an assistant can install` },
];
