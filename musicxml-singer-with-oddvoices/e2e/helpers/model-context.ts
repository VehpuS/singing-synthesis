import type { Page } from "@playwright/test";

/**
 * A stand-in for WebMCP (`document.modelContext`), added before the app's scripts run (openspec/changes/agent-access,
 * task 3.7). It keeps what the page registers and calls a tool's `execute` the way Chrome does: with the input object
 * and `{ signal }`. A registration ends when its signal aborts, as in Chrome. Drive it through `AppPage.callAgentTool`.
 */
export async function stubModelContext(page: Page) {
    await page.addInitScript(() => {
        type Tool = { name: string; execute: (args: unknown, options: { signal: AbortSignal }) => Promise<unknown> };
        const tools = new Map<string, Tool>();
        const registerTool = (tool: Tool, { signal }: { signal?: AbortSignal } = {}) => {
            tools.set(tool.name, tool);
            signal?.addEventListener("abort", () => {
                if (tools.get(tool.name) === tool) tools.delete(tool.name);
            });
            return Promise.resolve();
        };
        Object.defineProperty(document, "modelContext", { value: { registerTool }, configurable: true });
        Object.assign(window, {
            __agentTools: {
                names: () => [...tools.keys()].sort(),
                call: async (name: string, args: unknown) => {
                    const tool = tools.get(name);
                    if (!tool) throw new Error(`${name} is not registered`);
                    return tool.execute(args, { signal: new AbortController().signal });
                },
            },
        });
    });
}
