import React from "react";

export interface WaitOptions {
    signal?: AbortSignal;
    /** Give up after this long and resolve with the state as it is (`timedOut: true`). */
    timeoutMs: number;
}

export interface WaitResult<T> {
    state: T;
    timedOut: boolean;
}

/**
 * The latest state React has committed to the page, and a way to wait for it to meet a condition. Tools resolve only
 * once the page shows their change (design Decision 6), so they wait on committed state, never on state they set.
 */
export function useCommittedState<T>(value: T) {
    const latest = React.useRef(value);
    const waiters = React.useRef(new Set<() => void>());

    // No dependencies: runs after every commit of the component that holds the state.
    React.useEffect(() => {
        latest.current = value;
        for (const check of [...waiters.current]) check();
    });

    const waitFor = React.useCallback(
        (condition: (state: T) => boolean, { signal, timeoutMs }: WaitOptions) =>
            new Promise<WaitResult<T>>((resolve, reject) => {
                if (signal?.aborted) {
                    reject(signal.reason);
                    return;
                }
                const finish = () => {
                    waiters.current.delete(check);
                    clearTimeout(timer);
                    signal?.removeEventListener("abort", abort);
                };
                const check = () => {
                    if (!condition(latest.current)) return;
                    finish();
                    resolve({ state: latest.current, timedOut: false });
                };
                const abort = () => {
                    finish();
                    reject(signal?.reason);
                };
                const timer = setTimeout(() => {
                    finish();
                    resolve({ state: latest.current, timedOut: true });
                }, timeoutMs);
                signal?.addEventListener("abort", abort);
                waiters.current.add(check);
                check();
            }),
        []
    );

    return { latest, waitFor };
}
