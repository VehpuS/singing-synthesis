// A small XML reader with the few parts of the browser's DOM that the app's MuseScore reader (scoreFiles/museScore)
// uses, for QuickJS, which has none.

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const unescape = (text: string): string =>
    text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) => {
        if (name) return ENTITIES[name] ?? whole;
        const code = hex ? parseInt(hex, 16) : Number(decimal);
        return code <= 0x10ffff ? String.fromCodePoint(code) : "";
    });

class TextNode {
    constructor(
        readonly nodeValue: string,
        readonly parentElement: XmlElement
    ) {}
}

class XmlElement {
    readonly nodes: Array<XmlElement | TextNode> = [];
    nextElementSibling: XmlElement | null = null;
    private lastElement: XmlElement | null = null;
    firstElementChild: XmlElement | null = null;

    constructor(
        readonly tagName: string,
        private readonly attributes: Record<string, string>,
        readonly ownerDocument: XmlDocument
    ) {}

    append(element: XmlElement) {
        this.nodes.push(element);
        if (this.lastElement) this.lastElement.nextElementSibling = element;
        else this.firstElementChild = element;
        this.lastElement = element;
    }

    getAttribute(name: string): string | null {
        return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
    }

    get texts(): TextNode[] {
        return this.nodes.flatMap((node) => (node instanceof TextNode ? [node] : node.texts));
    }

    get textContent(): string {
        return this.texts.map(({ nodeValue }) => nodeValue).join("");
    }

    /** The first element inside this one for "parent > child", or for any of several such pairs. */
    querySelector(selectors: string): XmlElement | null {
        const pairs = selectors.split(",").map((selector) => selector.split(">").map((tag) => tag.trim()));
        const find = (parent: XmlElement): XmlElement | null => {
            for (let at = parent.firstElementChild; at; at = at.nextElementSibling) {
                const { tagName } = at;
                if (pairs.some(([outer, inner]) => outer === parent.tagName && inner === tagName)) return at;
                const found = find(at);
                if (found) return found;
            }
            return null;
        };
        return find(this);
    }

    getElementsByTagName(tag: string): XmlElement[] {
        return this.nodes.flatMap((node) =>
            node instanceof TextNode ? [] : [...(node.tagName === tag ? [node] : []), ...node.getElementsByTagName(tag)]
        );
    }
}

class XmlDocument {
    documentElement: XmlElement | null = null;

    getElementsByTagName(tag: string): XmlElement[] {
        const root = this.documentElement;
        return root ? [...(root.tagName === tag ? [root] : []), ...root.getElementsByTagName(tag)] : [];
    }

    /** Walks an element's text, the only thing the reader walks. */
    createTreeWalker(element: XmlElement) {
        const { texts } = element;
        let at = -1;
        return {
            nextNode: () => texts[++at] ?? null,
            get currentNode() {
                return texts[at];
            },
        };
    }
}

const TOKENS =
    /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/)?>|([^<]+)/y;

/** The document in an XML text, without a root when the text isn't well-formed. */
export const parseXml = (text: string): XmlDocument => {
    const document = new XmlDocument();
    const open: XmlElement[] = [];
    TOKENS.lastIndex = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    let root: XmlElement | null = null;
    while (TOKENS.lastIndex < text.length) {
        const token = TOKENS.exec(text);
        if (!token) return document;
        const [, data, closes, opens, attributeText, isEmpty, content] = token;
        const parent = open[open.length - 1];
        if (data !== undefined || content !== undefined) {
            if (parent) parent.nodes.push(new TextNode(data ?? unescape(content), parent));
        } else if (closes) {
            if (open.pop()?.tagName !== closes) return document;
        } else if (opens) {
            const attributes: Record<string, string> = {};
            for (const [, name, double, single] of attributeText.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
                attributes[name] = unescape(double ?? single);
            }
            const element = new XmlElement(opens, attributes, document);
            if (parent) parent.append(element);
            else if (root) return document;
            else root = element;
            if (!isEmpty) open.push(element);
        }
    }
    if (!open.length) document.documentElement = root;
    return document;
};

/** Gives the script the browser's names for these, where it has none. */
export const provideDom = () => {
    const global = globalThis as unknown as Record<string, unknown>;
    global.DOMParser ??= class {
        parseFromString = parseXml;
    };
    global.NodeFilter ??= { SHOW_TEXT: 4 };
};
