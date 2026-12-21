# Design: A local MCP server and command line

## Context

The app is a static site (Vite, React, GitHub Pages) that sings MusicXML in the browser with two engines compiled to WebAssembly: OddVoices (English, three voices of 59 to 94 MB each) and Sinsy with eSpeak NG (119 languages, about 0.65 MB gzipped plus one dictionary per language, 11.8 MB for all of them). Reading a score is plain TypeScript: `readScore` (`src/components/App/readScore.ts`) parses with `fast-xml-parser` and splits the score into parts (one per voice and chord line), each with OddVoices input, a Sinsy `uscore` and its lyrics. The Sinsy module already builds for Node (`npm run test:sinsy-smoke`). OddVoices' Makefile takes `ENVIRONMENT=node` (its comment mentions benchmarks and tests), but the app has never sung with it outside the browser.

Agents reach the app today through the page (ten WebMCP tools as of skill 1.5.0), the markdown docs, the Agent Skill and the Claude Code plugin. None of these works for an agent without a browser.

## Decisions

### Decision 1: One npm package with a CLI and a stdio MCP server

A new folder `cli/` at the repository root holds the package `musicxml-singer` (unscoped; free on npm when checked Dec 21). Its `bin` is `musicxml-singer`, with subcommands `parts`, `sing` and `mcp`. `mcp` starts an MCP server over stdio, which is how agent hosts start local servers (`npx -y musicxml-singer mcp` in their config). The package's licence is GPL-3.0, as the repository's, which also covers shipping eSpeak NG.

Alternatives:

- Two packages (a CLI and an MCP server). Lost: two names and versions for the same code, and the registry entry would still need one of them.
- An HTTP MCP server on localhost. Lost: agent hosts start local servers over stdio; HTTP adds a port, and nothing gains from it.
- A scoped name (`@vehpus/musicxml-singer`). Lost only if the user prefers it; it needs an npm scope under their account (Open question 1).

### Decision 2: Built from the app's sources, not copied

The package's code imports the app's modules (`readScore`, `oddVoiceJSON`, `sinsyInput`, `sinsy/sinsyEngine`, `agentTools/resolve` for part and language names, `agentTools/lyrics` for lyrics edits) and is bundled with esbuild into one Node ESM file. A unit test fails the build if the bundle pulls in React, MUI or anything under `src/components/` other than `App/readScore.ts`, so app UI changes can't leak in. The few browser-only seams get Node versions: loading the Sinsy module and its dictionaries from files instead of `fetch`, and `import.meta.glob` (the dictionaries' URLs) replaced by a directory listing.

A part is named as the page's tools name it (`partNames`), and a language is accepted by code or name (`resolveLanguage`), so an agent that learned the WebMCP tools or read the skill uses the same words.

Alternatives:

- A separate implementation for Node. Lost: the two would drift, and the page is the reference for how a score sings.
- Moving the shared modules into a workspace package first. Lost for now: a large move in the app for no gain to users; esbuild can bundle across folders. Worth doing if a third consumer appears.

### Decision 3: Two tools, stateless, on files

The page's tools act on the page's open score; a local server has no page, so each call names the score file.

- `read_score` (`path`): the parts with their names, the score's guessed language, and for each part its lyrics, whether OddVoices can read them, and how many syllables Sinsy sings. Read-only. Its output schema reuses the shapes of `get_score` and `get_lyrics`.
- `sing_score` (`path`, `out_dir`, optional `voice`, `language`, `parts` with per-part `voice`, `lyrics_language`, `lyrics`, `word_languages`, `skip`; optional `mix` for one mixed WAV, `overwrite`): sings every part that isn't skipped and returns the files written, each part's duration, and any part that failed with the reason. Parts are sung one after another in one process; Sinsy's module instance is reused across parts.

The CLI's `parts` and `sing` call the same functions and print text, or the tools' JSON with `--json`.

Alternatives:

- Mirroring the page's eight tools with a session (`load_score`, then `update_parts`, ...). Lost: state in a stdio server that a host may restart at any time, for no gain; one call with all choices is what a script or an agent wants.
- Returning audio in the tool result (base64). Lost: a 3-minute part is about 8 MB of WAV, more than any host wants in a message; files are what people use.
- Playback tools. Out of scope.

### Decision 4: What it may read, write and download

- Reads: only the file at `path`, which must end in `.musicxml` or `.xml` and be under 5 MB (the page's limit). Compressed `.mxl` gets the page's message.
- Writes: only new files inside `out_dir` (created if missing), named as the part menu names them (`partFileName`), plus `mix.wav`. An existing file is an error unless `overwrite` is true. Paths are resolved and checked to stay inside `out_dir`.
- Downloads: only OddVoices voices, only from `https://vehpus.github.io/singing-synthesis/voices/<voice>.voice`, only when a part asks for that voice and it isn't cached. Each file is checked against a SHA-256 pinned in the package and kept in the user's cache folder (`$XDG_CACHE_HOME`, `~/Library/Caches` or `%LOCALAPPDATA%`, under `musicxml-singer/`). The first `sing_score` that needs a voice says in its result how much it downloaded; `read_score` says which voices are cached. `--offline` (and an environment variable for MCP hosts) refuses downloads.
- No telemetry, no other network access.

Alternatives:

- Shipping the voices in the package. Lost: 227 MB; npm and `npx` users would download all three for every install.
- Downloading from the GitHub repository (raw files). Lost: the live site already serves them, with the app's own caching headers, and is the one place the app trusts.

### Decision 5: The default voice

The page starts every part on OddVoices' `air`. For the package the default is `sinsy`, because it ships in the package (no 74 MB download on first use), sings every language the score may be in, and is what most agents asking for "sing this" want to hear quickly. `--voice air` (or `voice: "air"`) gives the page's sound. Open question 2 asks the user.

### Decision 6: Publishing and listing

- Versions: the package has its own version, starting at 1.0.0, released by a tag `cli-v<version>` from a GitHub Actions workflow that runs the tests, builds, publishes to npm with provenance, then publishes `server.json` to the MCP Registry with `mcp-publisher login github-oidc`. Publishing needs the user's npm account: either a granular automation token stored as a repository secret, or npm's trusted publishing for this repository and workflow (no token). The first publish may have to be by hand if trusted publishing needs the package to exist (to be checked in task 4.1).
- Registry name: `io.github.vehpus/musicxml-singer`, in both `server.json` and `package.json`'s `mcpName`. Whether the registry wants the GitHub login's case (`VehpuS`) is checked in task 4.1 before the first publish.
- Discovery: the catalog entries list the server (its registry name, the npm package and the command), `agents.md` and `llms.txt` get a short "Without a browser" section, the Agent Skill gets the same (skill 1.6.0, `skill-creator`), and the Claude Code plugin gets `.mcp.json` (`npx -y musicxml-singer mcp`). The live ora audit is rerun after the listing; whether it credits a local server listed in the registry, rather than a remote one, is recorded, not assumed.

## Testing

- Unit tests (vitest, in the app's test run): argument parsing, the read and write rules of Decision 4 (paths outside `out_dir`, existing files, wrong extensions, oversized files), voice cache and checksum handling with a fake fetch, and both tools with a fake engine.
- An MCP test that starts the built server over stdio with the SDK's client, lists the tools, checks their schemas, and calls both on the choir sample with the fake engine.
- A real-engine test in CI's full lane: `sing` on `satb-short.musicxml` with Sinsy writes four WAVs whose lengths match the page's (within 20 ms), and the same score sung twice gives identical files. OddVoices in Node joins it if task 1.2 succeeds; its voice is cached between runs by the workflow.
- `npm pack --dry-run` in CI: the package's file list and size stay within an expected list and limit.

## Risks

- OddVoices may not build or run under Node without changes (it uses a worker and `fetch` in the page). If task 1.2 fails, version 1.0.0 ships with Sinsy only and the tools say so; OddVoices becomes a follow-up.
- Emscripten 3.1.6's ES module output calls `require` under Node (seen in the Sinsy smoke test), so the Node builds are CommonJS (`.cjs`) loaded from the ESM bundle with `createRequire`.
- Large scores: singing every part of a long score with Sinsy takes seconds per part; `sing_score` reports progress through MCP progress notifications where the host asks for them, and the CLI prints a line per part.
- The MCP Registry is in preview and may reset; the npm package and the catalog entries don't depend on it.

## Open questions (for the user)

1. The package name: `musicxml-singer` (free on npm) or a scoped name under your npm account?
2. The default voice: `sinsy` (no download, every language) or `air` (the page's default, a 74 MB download on first use)?
3. Publishing: a repository secret with an npm automation token, or npm trusted publishing for this repository? Either way it's your npm account, and the first publish and the registry listing wait for your yes.
