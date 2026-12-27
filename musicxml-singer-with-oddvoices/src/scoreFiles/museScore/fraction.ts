/** A time in the music, in whole notes, kept exact: triplets and quintuplets never add up in decimals. */
export type Fraction = readonly [numerator: number, denominator: number];

export const ZERO: Fraction = [0, 1];

const divisor = (a: number, b: number): number => {
    while (b) [a, b] = [b, a % b];
    return Math.abs(a);
};

/** A number in the score that makes no musical sense, such as a bar of 4/0. */
export class FractionError extends Error {}

export const fraction = (numerator: number, denominator = 1): Fraction => {
    if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator === 0) {
        throw new FractionError(`${numerator}/${denominator}`);
    }
    const by = (divisor(numerator, denominator) || 1) * Math.sign(denominator);
    return [numerator / by, denominator / by];
};

export const add = (a: Fraction, b: Fraction) => fraction(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
export const subtract = (a: Fraction, b: Fraction) => add(a, [-b[0], b[1]]);
export const multiply = (a: Fraction, b: Fraction) => fraction(a[0] * b[0], a[1] * b[1]);
export const divide = (a: Fraction, b: Fraction) => fraction(a[0] * b[1], a[1] * b[0]);
/** Below zero when `a` is earlier or shorter than `b`, zero when they are the same. */
export const compare = (a: Fraction, b: Fraction) => a[0] * b[1] - b[0] * a[1];

/** "3/8", or a whole number. */
export const parseFraction = (text: string): Fraction => {
    const [numerator, denominator = 1] = text.trim().split("/").map(Number);
    return fraction(numerator, denominator);
};

export const leastCommonMultiple = (a: number, b: number) => (a / divisor(a, b)) * b;
