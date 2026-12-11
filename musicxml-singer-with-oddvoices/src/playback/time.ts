/** Seconds as m:ss (whole seconds, rounded down), e.g. 90.4 → "1:30". */
export function formatTime(seconds: number): string {
    const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
    const minutes = Math.floor(whole / 60);
    return `${minutes}:${String(whole % 60).padStart(2, "0")}`;
}
