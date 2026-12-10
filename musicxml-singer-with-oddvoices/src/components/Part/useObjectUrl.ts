import React from "react";

/**
 * Returns a blob: URL for the given bytes, revoked when the data changes or the component unmounts.
 * Much cheaper than a base64 data: URL for large WAV files.
 */
export const useObjectUrl = (data: Uint8Array | undefined, type: string): string | undefined => {
    const url = React.useMemo(
        () => (data ? URL.createObjectURL(new Blob([data], { type })) : undefined),
        [data, type]
    );
    React.useEffect(
        () => () => {
            if (url) URL.revokeObjectURL(url);
        },
        [url]
    );
    return url;
};
