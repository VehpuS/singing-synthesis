# Proposal: A local MCP server and command line for MusicXML Singer

## Why

The agent access plan (`openspec/changes/agent-access`) left this as follow-up A.1, and the user asked to start it (Dec 21, 16:36 UTC: "Start the plan").

Today an agent can sing a score only by driving the web page: in a browser with WebMCP it gets the page's tools, and elsewhere it has to operate the page like a person. A coding assistant, a terminal agent or a desktop agent host (Claude Desktop, Claude Code, Cursor, VS Code) that has no browser can't use the app at all. The ora audit of Dec 21 ranks an MCP server as its top fix (about +8.9 of 100 points), with a CLI further down the same list.

The app has no backend, and this change keeps it that way: the server runs on the user's own computer, started by their agent host with `npx`, and sings with the same engines the page uses, compiled for Node. The Sinsy engine already has a Node build (`npm run test:sinsy-smoke`), and the score pipeline (MusicXML to parts, lyrics, Sinsy input) is plain TypeScript with no browser APIs.

## What Changes

**An npm package, `musicxml-singer`, with two ways in**

- A command line: `npx musicxml-singer parts score.musicxml` lists the score's parts and lyrics; `npx musicxml-singer sing score.musicxml --out parts/` writes one WAV per part, with options for the voice, the score's language, per-part voices, languages and lyrics, and an optional mixdown. `--json` prints what was written, for scripts and agents.
- A local MCP server: `npx musicxml-singer mcp` speaks MCP over stdio. Two tools, named and shaped like the page's WebMCP tools so the skill can describe both: `read_score` (a score file's parts, voices it can use, languages and lyrics, as `get_score` and `get_lyrics` report them) and `sing_score` (sings the parts to WAV files in a folder, with the same per-part choices as `update_parts` and `edit_lyrics`).
- Both are stateless and work on files: they read only the score the caller names and write only new files in the folder the caller names. No network access except downloading an OddVoices voice from the live site the first time it is used (design, Decision 4).

**The same pipeline and engines as the page**

- The package is built from the app's own sources (`readScore`, `oddVoiceJSON`, `sinsyInput`, the Sinsy engine), bundled for Node, so a score sings the same in the terminal as on the page.
- Sinsy and its 117 eSpeak NG dictionaries ship in the package (about 13 MB). OddVoices' three voices (59 to 94 MB each) are downloaded from `https://vehpus.github.io/singing-synthesis/voices/` on first use, checked against a pinned SHA-256 and cached. OddVoices in Node needs its Makefile's existing `ENVIRONMENT=node` option, which task 1.2 checks first.

**Published and listed**

- Published to npm from a GitHub Actions workflow with provenance, and listed in the official MCP Registry as `io.github.vehpus/musicxml-singer` (`server.json`, `mcpName` in `package.json`, published with `mcp-publisher` from the same workflow).
- The discovery files list the server: the catalog entries (`ai-catalog.json`, `ard.json`), `agents.md` and `llms.txt` gain a "Without a browser" section, the Agent Skill gains the same section (a new skill version), and the Claude Code plugin gains an `.mcp.json` that starts the server with `npx`.

Out of scope:

- A remote (hosted) MCP server, OpenAPI or any other server of ours; the app stays a static site.
- Playback: the package writes files and doesn't play sound.
- MusicXML compressed as `.mxl`, PDF or image scores (the page can't read them either).
- Listing in agent stores that need a hosted endpoint (Meta Muse, A.8).
- New singing features: the tools offer what the page offers.

Choices for the user before building (design, Open questions): the package name, the default voice, and the npm account and token setup that publishing needs.

Skills and references consulted:

- The MCP Registry quickstart (modelcontextprotocol.io, read Dec 21): npm packages are verified by `mcpName` in `package.json`, which must start with `io.github.<user>/` under GitHub sign-in and match `name` in `server.json` (schema `2025-12-11`); the registry holds metadata only.
- The MCP TypeScript SDK site (ts.sdk.modelcontextprotocol.io, read Dec 21): v2 is the stable line for the 2026-07-28 spec, split into `@modelcontextprotocol/server` and adapters, with `serveStdio` and `registerTool` taking zod schemas.
- `anthropic-skills:skill-creator` for the skill's new section, as for its earlier versions.
