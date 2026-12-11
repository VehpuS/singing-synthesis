/** A part's mixer settings, as the user sets them. */
export interface PartMix {
    /** 0 (silent) to 1 (full); values outside are clamped. */
    volume: number;
    muted: boolean;
    soloed: boolean;
}

export const DEFAULT_PART_MIX: PartMix = { volume: 1, muted: false, soloed: false };

const clampVolume = (volume: number) => (Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0);

/**
 * The gain each part plays at. A muted part is silent. While any part is soloed, only soloed parts that are not muted
 * are audible; otherwise every unmuted part is. An audible part plays at its volume.
 */
export function effectiveGains<Id>(parts: ReadonlyMap<Id, PartMix>): Map<Id, number> {
    const anySoloed = [...parts.values()].some((part) => part.soloed);
    const gains = new Map<Id, number>();
    for (const [id, part] of parts) {
        const audible = !part.muted && (!anySoloed || part.soloed);
        gains.set(id, audible ? clampVolume(part.volume) : 0);
    }
    return gains;
}
