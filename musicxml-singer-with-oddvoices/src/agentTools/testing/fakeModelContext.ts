// A stand-in for the browser's `document.modelContext` (WebMCP), for unit tests: it records registrations and runs a
// tool's `execute` the way Chrome does, with the input object and `{ signal }` (task 3.1).

export interface RegisteredTool {
    name: string;
    description: string;
    inputSchema?: object;
    outputSchema?: object;
    annotations?: Record<string, boolean>;
    execute: (args: unknown, options: { signal: AbortSignal }) => Promise<unknown>;
}

export interface ToolCallResult {
    /** The result as the agent reads it: the JSON in a text result, or the raw value of a tool with an output schema. */
    value: unknown;
    isError: boolean;
    text?: string;
}

export function installFakeModelContext() {
    const tools = new Map<string, RegisteredTool>();
    const registerTool = (tool: RegisteredTool, { signal }: { signal?: AbortSignal } = {}) => {
        tools.set(tool.name, tool);
        signal?.addEventListener("abort", () => {
            if (tools.get(tool.name) === tool) tools.delete(tool.name);
        });
        return Promise.resolve();
    };
    Object.defineProperty(document, "modelContext", { value: { registerTool }, configurable: true });

    const call = async (name: string, args: object = {}, signal = new AbortController().signal) => {
        const tool = tools.get(name);
        if (!tool) throw new Error(`${name} is not registered (registered: ${[...tools.keys()].join(", ")})`);
        const result = await tool.execute(args, { signal });
        if (tool.outputSchema) return { value: result, isError: false } satisfies ToolCallResult;
        const { content, isError } = result as { content: Array<{ text?: string }>; isError?: boolean };
        const text = content[0]?.text;
        let value: unknown = text;
        try {
            value = text === undefined ? undefined : JSON.parse(text);
        } catch {
            // Plain text.
        }
        return { value, isError: !!isError, text } satisfies ToolCallResult;
    };

    return {
        tools,
        names: () => [...tools.keys()].sort(),
        call,
        uninstall: () => {
            delete (document as { modelContext?: unknown }).modelContext;
        },
    };
}
