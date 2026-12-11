import React from "react";

/**
 * Returns a blob: URL for the given bytes, revoked when the data changes or the component unmounts.
 * Much cheaper than a base64 data: URL for large WAV files.
 *
 * The URL is created in the effect that revokes it, so every mount owns its own URL. Creating it in
 * useMemo instead broke under React StrictMode: the simulated unmount revoked the memoized URL and
 * the remount reused it, leaving players and download links pointing at a dead URL.
 */
export const useObjectUrl = (data: Uint8Array | undefined, type: string): string | undefined => {
    const [url, setUrl] = React.useState<string | undefined>(undefined);
    React.useEffect(() => {
        if (!data) {
            setUrl(undefined);
            return;
        }
        const objectUrl = URL.createObjectURL(new Blob([data], { type }));
        setUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [data, type]);
    return url;
};
