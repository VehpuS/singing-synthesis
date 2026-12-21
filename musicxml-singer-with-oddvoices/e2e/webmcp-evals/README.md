# WebMCP tool evals

Checks that a model picks the right tool, with the right arguments, for requests a singer would make
(openspec/changes/agent-access, task 3.8). They run against the tool definitions alone, not the page.

- `schema.json`: the tools as the page registers them, generated from `src/agentTools/definitions.ts` by
  `npm run agent-docs`. Don't edit it by hand; `src/agentDocs/webmcpSchema.test.ts` fails when it is stale.
- `evals.json`: the cases, one or more per tool. Cases that act on a loaded score start after a `get_score` call,
  whose answer is in the messages.

Running them needs a model provider's API key in `.env` (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY` or `GOOGLE_AI`):

```sh
npx webmcp-evals local -m anthropic:<model> -t e2e/webmcp-evals/schema.json -e e2e/webmcp-evals/evals.json
```

They are not part of CI, since each run calls a paid API.
