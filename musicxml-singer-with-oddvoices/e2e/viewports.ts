/** The three reference viewports every UI change is checked at (see CLAUDE.md). */
export const VIEWPORTS = {
    "phone-portrait": { width: 390, height: 844, isMobile: true, hasTouch: true },
    "phone-landscape": { width: 844, height: 390, isMobile: true, hasTouch: true },
    desktop: { width: 1440, height: 900, isMobile: false, hasTouch: false },
} as const;

export type ViewportName = keyof typeof VIEWPORTS;
