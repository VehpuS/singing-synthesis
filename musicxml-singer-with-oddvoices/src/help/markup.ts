// The guide's inline markup (openspec/changes/user-guide, design Decision 3): `**bold**` for a control's name,
// `` `code` `` for something to type, and `[text](href)` for a link. The app renders it with `renderInline` in
// HelpContent; `npm run agent-docs` writes it into use.md as it is, since it is already markdown.

export type InlinePart =
    | { kind: "text"; text: string }
    | { kind: "bold"; text: string }
    | { kind: "code"; text: string }
    | { kind: "link"; text: string; href: string };

const TOKEN = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Splits a line of guide text into plain text, bold names, code and links. Anything else stays plain text. */
export const parseInline = (source: string): InlinePart[] => {
    const parts: InlinePart[] = [];
    let last = 0;
    for (const match of source.matchAll(TOKEN)) {
        const index = match.index ?? 0;
        if (index > last) parts.push({ kind: "text", text: source.slice(last, index) });
        if (match[1] !== undefined) parts.push({ kind: "bold", text: match[1] });
        else if (match[2] !== undefined) parts.push({ kind: "code", text: match[2] });
        else parts.push({ kind: "link", text: match[3], href: match[4] });
        last = index + match[0].length;
    }
    if (last < source.length) parts.push({ kind: "text", text: source.slice(last) });
    return parts;
};

/** The bold names in a line of guide text: the controls it names. */
export const boldNames = (source: string): string[] =>
    parseInline(source).flatMap((part) => (part.kind === "bold" ? [part.text] : []));

/** The links in a line of guide text. */
export const links = (source: string): string[] =>
    parseInline(source).flatMap((part) => (part.kind === "link" ? [part.href] : []));

/** Whether a link leaves the site (it opens in the same tab either way). */
export const isExternal = (href: string) => /^https?:\/\//.test(href);

/**
 * Where a link points from the app's page: external and in-page (`#…`) links as they are; a relative link (`use.md`,
 * `./?sample=…`) against the path the site is served under, so it works under any base.
 */
export const resolveHref = (href: string, basePath: string) => {
    if (isExternal(href) || href.startsWith("#")) return href;
    const base = basePath.endsWith("/") ? basePath : `${basePath}/`;
    return `${base}${href.replace(/^\.\//, "")}`;
};
