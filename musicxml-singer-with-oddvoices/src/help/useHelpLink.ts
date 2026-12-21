import React from "react";

import { GUIDE } from "./guide";

export interface HelpState {
    open: boolean;
    /** The section a deep link named. */
    section?: string;
}

/** Reads `#help` or `#help-<section id>` (openspec/changes/user-guide, Decision 5); anything else is not a help link. */
export const readHelpHash = (hash: string): HelpState | undefined => {
    if (hash === "#help") return { open: true };
    const match = /^#help-([a-z]+)$/.exec(hash);
    if (match && GUIDE.some((section) => section.id === match[1])) return { open: true, section: match[1] };
    return undefined;
};

/**
 * Whether the Help guide is open, and where. A `#help` address opens it, when the page loads and when the hash
 * changes; closing it takes the hash off with `replaceState`, so Back doesn't reopen it and a `?sample=` stays.
 */
export const useHelpLink = () => {
    const [help, setHelp] = React.useState<HelpState>(() => readHelpHash(window.location.hash) ?? { open: false });
    React.useEffect(() => {
        const onHashChange = () => {
            const linked = readHelpHash(window.location.hash);
            if (linked) setHelp(linked);
        };
        window.addEventListener("hashchange", onHashChange);
        return () => window.removeEventListener("hashchange", onHashChange);
    }, []);
    const openHelp = React.useCallback(() => setHelp({ open: true }), []);
    const closeHelp = React.useCallback(() => {
        setHelp({ open: false });
        if (readHelpHash(window.location.hash)) {
            const { pathname, search } = window.location;
            window.history.replaceState(window.history.state, "", `${pathname}${search}`);
        }
    }, []);
    return { help, openHelp, closeHelp };
};
