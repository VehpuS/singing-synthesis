// The WebMCP tools' names, descriptions, schemas and annotations (openspec/changes/agent-access, design Decision 6 as
// revised in webmcp-design.md, task 3.0). Hoisted to module scope so `useWebMCP` never re-registers a tool because a
// schema object was rebuilt. `e2e/webmcp-evals/schema.json` is generated from this file (task 3.8).

import { SAMPLES_BY_ID } from "../samples";
import { Voice } from "../oddvoices/oddvoicesUtils";

/** Sample ids, as the agent docs list them: the file name without `.musicxml`. */
export const SAMPLE_IDS = [...SAMPLES_BY_ID.keys()];

const PART = {
    type: "string",
    description: "The part as get_score names it, or its name in the score when no other part shares it",
} as const;

const DISCARD_EDITS = {
    type: "boolean",
    description: "True only after the user agreed to lose their edits to the open score's lyrics",
} as const;

const LANGUAGE = {
    type: "string",
    description: "A language code (he, es, cmn) or name (Hebrew) as the user said it",
} as const;

/** What get_score and the loading tools return: the parts' names and states, which update_parts takes back. */
export const SCORE_OUTPUT_SCHEMA = {
    type: "object",
    properties: {
        lyrics_language: {
            type: "object",
            description: "The language the score's lyrics are sung in: by Sinsy, and by oddvoices with English sounds",
            properties: {
                code: { type: "string" },
                name: { type: "string" },
                guessed: {
                    type: "boolean",
                    description: "True when the app guessed it from the score",
                },
            },
            required: ["code", "name", "guessed"],
        },
        language_changes: {
            type: "array",
            description: "Where the lyrics are sung in another language; absent when nowhere",
            items: {
                type: "object",
                properties: {
                    language: { type: "string" },
                    where: { type: "string", description: "Bars, words or a whole part" },
                    parts: { type: "string" },
                    verse: { type: "integer", description: "Present when it is for one verse" },
                },
                required: ["language", "where", "parts"],
            },
        },
        import_note: {
            type: "string",
            description: "Present when the open song came from a singing editor and the app left something out of it",
        },
        parts: {
            type: "array",
            items: {
                type: "object",
                properties: {
                    part: {
                        type: "string",
                        description: "Unique name to pass to update_parts and download_part",
                    },
                    voice: { type: "string", enum: Object.values(Voice) },
                    lyrics_language: {
                        type: "string",
                        description: "The part's own language, when it has one",
                    },
                    status: { type: "string", enum: ["generating", "ready", "failed"] },
                    error: { type: "string" },
                    muted: { type: "boolean", description: "Present when true" },
                    solo: { type: "boolean", description: "Present when true" },
                    volume: { type: "number", description: "Present when below 1 (full)" },
                },
                required: ["part", "voice", "status"],
            },
        },
        playback: {
            type: "object",
            properties: {
                state: {
                    type: "string",
                    enum: ["stopped", "playing", "paused", "blocked"],
                },
                position_seconds: { type: "number" },
                duration_seconds: { type: "number" },
            },
            required: ["state", "position_seconds", "duration_seconds"],
        },
    },
    required: ["parts", "playback"],
} as const;

/** What get_lyrics returns, and edit_lyrics as text: a part's lyrics as its "Edit lyrics" dialog shows them. */
export const LYRICS_OUTPUT_SCHEMA = {
    type: "object",
    properties: {
        part: { type: "string" },
        voice: { type: "string", enum: Object.values(Voice) },
        lyrics: { type: "string", description: "The lyrics the part sings, as the user would edit them" },
        edited: { type: "boolean", description: "True when they differ from the score's own" },
        syllables_sung: {
            type: "integer",
            description:
                "For a part sung in a language (Sinsy, or oddvoices on words that aren't English): how many syllables it sings, one per note that starts one",
        },
        words: {
            type: "array",
            description:
                "For a part sung in a language (Sinsy, or oddvoices on words that aren't English): the words it sings, each with its language",
            items: {
                type: "object",
                properties: {
                    word: { type: "integer", description: "The word's number from 1, for edit_lyrics" },
                    text: { type: "string" },
                    language: { type: "string", description: "Absent when its syllables differ" },
                    chosen: { type: "boolean", description: "Present when the user chose its language" },
                },
                required: ["word", "text"],
            },
        },
        status: { type: "string", enum: ["generating", "ready", "failed"] },
        note: { type: "string", description: "What the app tells the user about the lyrics, when anything" },
    },
    required: ["part", "voice", "lyrics", "edited", "status"],
} as const;

export const TOOLS = {
    load_sample: {
        name: "load_sample",
        description:
            "Loads one of the app's own scores, replacing any open score: a four-part choir piece in English, or a short melody in another language, sung by each part's current voice. Use when the user wants to try the app without a score of their own, or to hear a language demo.",
        inputSchema: {
            type: "object",
            properties: {
                sample: {
                    type: "string",
                    enum: SAMPLE_IDS,
                    description: "satb-short is the choir piece; language-<code> is a demo in that language",
                },
                discard_edits: DISCARD_EDITS,
            },
            required: ["sample"],
        },
    },
    load_musicxml: {
        name: "load_musicxml",
        description:
            "Opens a MusicXML score the user gave you, replacing any open score, and starts singing every part. Use when the user shares the text of an uncompressed MusicXML file (.musicxml or .xml). For a compressed .mxl file or a UTAU or OpenUtau song (.ust or .ustx), use its web address with load_score_from_url, or ask the user to upload it in the page.",
        inputSchema: {
            type: "object",
            properties: {
                file_name: {
                    type: "string",
                    description: "The file's name, such as Ave Maria.musicxml",
                },
                musicxml: {
                    type: "string",
                    description: "The score's MusicXML text, unchanged",
                },
                discard_edits: DISCARD_EDITS,
            },
            required: ["file_name", "musicxml"],
        },
        annotations: { untrustedContentHint: true },
    },
    load_score_from_url: {
        name: "load_score_from_url",
        description:
            "Opens a MusicXML score, or a song from the singing editors UTAU or OpenUtau, from a web address, replacing any open score, and starts singing every part. Use when the user gives a link to a MusicXML file (.musicxml, .xml or compressed .mxl), a UTAU song (.ust) or an OpenUtau project (.ustx). Many sites don't let other pages read their files; then ask the user to download it and upload it.",
        inputSchema: {
            type: "object",
            properties: {
                url: {
                    type: "string",
                    description: "The https address of a score or song file (.musicxml, .xml, .mxl, .ust or .ustx)",
                },
                discard_edits: DISCARD_EDITS,
            },
            required: ["url"],
        },
        annotations: { untrustedContentHint: true },
    },
    get_score: {
        name: "get_score",
        description:
            "Reports the open score's parts with their voices, languages, readiness and mixer settings, and where playback is. Use before changing or downloading parts, or to check whether parts have finished singing.",
        inputSchema: { type: "object", properties: {} },
        outputSchema: SCORE_OUTPUT_SCHEMA,
        annotations: { readOnlyHint: true, untrustedContentHint: true },
    },
    update_parts: {
        name: "update_parts",
        description:
            "Changes one or more parts at once: the voice that sings each, the language each sings in, and mute, solo and volume. Waits until re-sung parts are ready. Use for requests like 'sing the alto with Sinsy' or 'mute everyone but the tenor'.",
        inputSchema: {
            type: "object",
            properties: {
                parts: {
                    type: "array",
                    minItems: 1,
                    description: "One entry per part to change, each naming the part and only what changes",
                    items: {
                        type: "object",
                        properties: {
                            part: PART,
                            voice: {
                                type: "string",
                                enum: Object.values(Voice),
                                description:
                                    "air, cicada and quake sing other languages with English sounds; sinsy sings 119 languages as they sound",
                            },
                            lyrics_language: {
                                ...LANGUAGE,
                                description: "The part's own language, or 'score' to follow the score's",
                            },
                            muted: { type: "boolean" },
                            solo: { type: "boolean" },
                            volume: {
                                type: "number",
                                minimum: 0,
                                maximum: 1,
                                description: "0 is silent, 1 is full",
                            },
                        },
                        required: ["part"],
                    },
                },
            },
            required: ["parts"],
        },
        annotations: { untrustedContentHint: true },
    },
    set_score_language: {
        name: "set_score_language",
        description:
            "Sets the language the whole score's lyrics are sung in, for every part without a language of its own (Sinsy sings in it; oddvoices pronounces the words in it with English sounds), and waits until they are sung again. Use when the app guessed the score's language wrong.",
        inputSchema: {
            type: "object",
            properties: { language: LANGUAGE },
            required: ["language"],
        },
        annotations: { untrustedContentHint: true },
    },
    set_bars_language: {
        name: "set_bars_language",
        description:
            "Sets the language some bars are sung in, in every part or in some, and waits until they are sung again. Use for a passage in another language, such as 'bars 9 to 16 are in German'; for single words use edit_lyrics.",
        inputSchema: {
            type: "object",
            properties: {
                from_bar: { type: "integer", minimum: 0, description: "The first bar, by the number printed in the score" },
                to_bar: { type: "integer", minimum: 0, description: "The last bar; without it, only the first" },
                language: {
                    ...LANGUAGE,
                    description: "A language code or name, or 'auto' to sing them as the rest of the song",
                },
                parts: { type: "array", items: PART, description: "The parts to change; every part without it" },
            },
            required: ["from_bar", "language"],
        },
        annotations: { untrustedContentHint: true },
    },
    get_lyrics: {
        name: "get_lyrics",
        description:
            "Reads a part's lyrics as the user would edit them, with how many syllables it sings and the language of each word when it is sung in a language. Use before edit_lyrics, or when the user asks what a part sings.",
        inputSchema: {
            type: "object",
            properties: { part: PART },
            required: ["part"],
        },
        outputSchema: LYRICS_OUTPUT_SCHEMA,
        annotations: { readOnlyHint: true, untrustedContentHint: true },
    },
    edit_lyrics: {
        name: "edit_lyrics",
        description:
            "Changes the words a part sings, puts back the score's own, or sets the language single words are sung in, then waits until the part is sung again. Use for requests like 'make the alto sing la' or 'sing this word in Spanish'.",
        inputSchema: {
            type: "object",
            properties: {
                part: PART,
                lyrics: {
                    type: "string",
                    description: "The new lyrics; separate syllables with spaces or hyphens",
                },
                restore: {
                    type: "boolean",
                    description: "True to put back the score's lyrics",
                },
                word_languages: {
                    type: "array",
                    description: "Languages for single words, numbered as get_lyrics lists them",
                    items: {
                        type: "object",
                        properties: {
                            word: { type: "integer", minimum: 1 },
                            language: {
                                ...LANGUAGE,
                                description: "A language code or name, or 'auto' to sing it as the app would",
                            },
                        },
                        required: ["word", "language"],
                    },
                },
            },
            required: ["part"],
        },
        annotations: { untrustedContentHint: true },
    },
    control_playback: {
        name: "control_playback",
        description:
            "Plays, pauses or stops all parts together, or moves to a time or a bar in the score. Use when the user wants to hear the score or a part, or to start from a later point.",
        inputSchema: {
            type: "object",
            properties: {
                action: { type: "string", enum: ["play", "pause", "stop", "seek"] },
                seconds: {
                    type: "number",
                    minimum: 0,
                    description: "For seek: the time to move to",
                },
                bar: {
                    type: "integer",
                    minimum: 0,
                    description: "For seek, instead of seconds: the bar number printed in the score",
                },
            },
            required: ["action"],
        },
    },
    download_part: {
        name: "download_part",
        description:
            "Saves a part to the user's downloads, as its sung audio or as the input the singer used. Use when the user wants a rehearsal track or the data behind a part.",
        inputSchema: {
            type: "object",
            properties: {
                part: PART,
                format: {
                    type: "string",
                    enum: ["wav", "json"],
                    description: "wav is the audio",
                },
            },
            required: ["part", "format"],
        },
        annotations: { untrustedContentHint: true },
    },
} as const;

export type ToolName = keyof typeof TOOLS;
