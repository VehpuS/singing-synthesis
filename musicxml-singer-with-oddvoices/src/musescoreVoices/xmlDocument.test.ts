import { describe, expect, it } from "vitest";

import { parseXml } from "./xmlDocument";

describe("parseXml", () => {
    it("reads elements, attributes and text", () => {
        const { documentElement: root } = parseXml(
            `<?xml version="1.0"?><!-- a > b --><a one="1 &amp; 2" two='"'><b/>x &lt; y<c><![CDATA[<raw>]]></c></a>`
        );
        expect(root?.tagName).toBe("a");
        expect(root?.getAttribute("one")).toBe("1 & 2");
        expect(root?.getAttribute("two")).toBe('"');
        expect(root?.getAttribute("three")).toBe(null);
        expect(root?.firstElementChild?.tagName).toBe("b");
        expect(root?.firstElementChild?.nextElementSibling?.textContent).toBe("<raw>");
        expect(root?.textContent).toBe("x < y<raw>");
    });

    it("reads characters written as numbers", () => {
        expect(parseXml("<a>&#x5E9;&#65;</a>").documentElement?.textContent).toBe("שA");
    });

    it("finds a child of a parent", () => {
        const root = parseXml("<a><b><c>1</c></b><d><c>2</c></d></a>").documentElement;
        expect(root?.querySelector("d > c")?.textContent).toBe("2");
        expect(root?.querySelector("a > c")).toBe(null);
        expect(root?.getElementsByTagName("c")).toHaveLength(2);
    });

    it("has no root when the text isn't well-formed", () => {
        for (const text of ["<a><b></a>", "<a>", "<a/><b/>", "<a", ""]) {
            expect(parseXml(text).documentElement).toBe(null);
        }
    });
});
