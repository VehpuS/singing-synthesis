import React from "react";
import { Box, Typography } from "@mui/material";

import { PhonemeGuide } from "../components/PhonemeGuide";
import { GUIDE, helpSectionId, type GuideBlock, type GuideSection } from "./guide";
import { renderInline } from "./renderInline";

const Block: React.FC<{ block: GuideBlock }> = ({ block }) => {
    switch (block.kind) {
        case "paragraph":
            return <Typography variant="body1">{renderInline(block.text)}</Typography>;
        case "steps":
        case "list":
            return (
                <Typography
                    variant="body1"
                    component={block.kind === "steps" ? "ol" : "ul"}
                    sx={{ margin: 0, paddingInlineStart: 3, display: "flex", flexDirection: "column", gap: 1 }}
                >
                    {block.items.map((item, i) => (
                        <li key={i}>{renderInline(item)}</li>
                    ))}
                </Typography>
            );
        case "phonemeTable":
            return <PhonemeGuide />;
    }
};

export interface HelpContentProps {
    sections?: readonly GuideSection[];
    /** Called with a section's id when its link in the list is chosen, so the dialog can move focus there. */
    onGoToSection?: (id: string) => void;
}

/**
 * The guide (openspec/changes/user-guide, Decisions 2 and 3): a list of its sections, then each section as a
 * heading under the dialog's title, with its paragraphs, steps and lists. Headings take focus from the list.
 */
export const HelpContent: React.FC<HelpContentProps> = ({ sections = GUIDE, onGoToSection }) => {
    const goTo = (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
        event.preventDefault();
        const heading = document.getElementById(helpSectionId(id));
        heading?.scrollIntoView({ block: "start" });
        heading?.focus();
        onGoToSection?.(id);
    };
    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 3, textAlign: "start" }}>
            <Box component="nav" aria-label="Help sections">
                <Typography
                    component="ul"
                    variant="body1"
                    // Columns where there is room, so the links take three rows in the desktop dialog, not one each;
                    // one column on a phone. Each row keeps its 44 px target.
                    sx={{
                        margin: 0,
                        padding: 0,
                        listStyle: "none",
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(14rem, 1fr))",
                        columnGap: 3,
                    }}
                >
                    {sections.map((section) => (
                        <li key={section.id}>
                            <Box
                                component="a"
                                href={`#${helpSectionId(section.id)}`}
                                onClick={(event: React.MouseEvent<HTMLAnchorElement>) => goTo(event, section.id)}
                                sx={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}
                            >
                                {section.title}
                            </Box>
                        </li>
                    ))}
                </Typography>
            </Box>
            {sections.map((section) => (
                <Box
                    key={section.id}
                    component="section"
                    aria-labelledby={helpSectionId(section.id)}
                    sx={{ display: "flex", flexDirection: "column", gap: 2 }}
                >
                    <Typography
                        id={helpSectionId(section.id)}
                        tabIndex={-1}
                        variant="h6"
                        component="h3"
                        sx={{ scrollMarginBlockStart: 8, "&:focus": { outline: "none" } }}
                    >
                        {section.title}
                    </Typography>
                    {section.blocks.map((block, i) => (
                        <Block key={i} block={block} />
                    ))}
                </Box>
            ))}
        </Box>
    );
};
