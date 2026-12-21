import React from "react";
import { Box } from "@mui/material";

import { parseInline, resolveHref } from "./markup";

/** A line of guide text as React nodes: bold control names, code, and links resolved against the site's path. */
export const renderInline = (source: string, basePath: string = import.meta.env.BASE_URL): React.ReactNode[] =>
    parseInline(source).map((part, i) => {
        switch (part.kind) {
            case "bold":
                return <strong key={i}>{part.text}</strong>;
            case "code":
                return (
                    <Box key={i} component="code" sx={{ fontFamily: "monospace", overflowWrap: "anywhere" }}>
                        {part.text}
                    </Box>
                );
            case "link":
                return (
                    <a key={i} href={resolveHref(part.href, basePath)}>
                        {part.text}
                    </a>
                );
            default:
                return <React.Fragment key={i}>{part.text}</React.Fragment>;
        }
    });
