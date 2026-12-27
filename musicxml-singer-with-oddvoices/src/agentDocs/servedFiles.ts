// The agent-facing files the site serves, by their path under its base path. The deploy check
// (e2e/agent-docs-deploy.spec.ts) reads this list because Playwright can't load generate.ts (its JSON and lodash
// imports need Vite); `servedFiles.test.ts` keeps it equal to what generate.ts writes.
export const SERVED_AGENT_FILES = [
    "skills/singing-synthesis/1.10.0/SKILL.md",
    "ai-catalog.json",
    "ard.json",
    "llms.txt",
    "about.md",
    "use.md",
    "agents.md",
    "privacy.md",
    "sitemap.xml",
    "agent-root/robots.txt",
    "agent-root/ai-catalog-entry.json",
    "agent-root/agent-skills-entry.json",
] as const;
