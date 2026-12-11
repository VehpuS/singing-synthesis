/** WCAG 2.x contrast ratio between two opaque `#rrggbb` colours. */
export const contrastRatio = (foreground: string, background: string): number => {
    const [lighter, darker] = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
    return (lighter + 0.05) / (darker + 0.05);
};

export const relativeLuminance = (hex: string): number => {
    const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!match) {
        throw new Error(`Expected an opaque #rrggbb colour, got "${hex}".`);
    }
    const [r, g, b] = match.slice(1).map((channel) => {
        const value = parseInt(channel, 16) / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
