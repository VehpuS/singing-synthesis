import React from "react";

const hasFiles = (event: DragEvent) => !!event.dataTransfer && Array.from(event.dataTransfer.types).includes("Files");

/**
 * Accepts a file dropped anywhere on the window while `enabled` (desktop: spec "Drop a file on desktop"). Returns
 * whether a file is being dragged over the window, to show where it can go.
 */
export const useFileDrop = (enabled: boolean, onFile: (file: File) => void): boolean => {
    const [dragging, setDragging] = React.useState(false);
    const onFileRef = React.useRef(onFile);
    onFileRef.current = onFile;

    React.useEffect(() => {
        if (!enabled) return;
        // dragenter and dragleave fire for every element crossed; count them to know when the drag leaves the window.
        let depth = 0;
        const enter = (event: DragEvent) => {
            if (!hasFiles(event)) return;
            depth += 1;
            setDragging(true);
        };
        const leave = (event: DragEvent) => {
            if (!hasFiles(event)) return;
            depth = Math.max(0, depth - 1);
            if (depth === 0) setDragging(false);
        };
        const over = (event: DragEvent) => {
            if (!hasFiles(event)) return;
            // Allow the drop (and stop the browser from opening the file instead).
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
        };
        const drop = (event: DragEvent) => {
            if (!hasFiles(event)) return;
            event.preventDefault();
            depth = 0;
            setDragging(false);
            const file = event.dataTransfer?.files?.[0];
            if (file) onFileRef.current(file);
        };
        window.addEventListener("dragenter", enter);
        window.addEventListener("dragleave", leave);
        window.addEventListener("dragover", over);
        window.addEventListener("drop", drop);
        return () => {
            window.removeEventListener("dragenter", enter);
            window.removeEventListener("dragleave", leave);
            window.removeEventListener("dragover", over);
            window.removeEventListener("drop", drop);
            setDragging(false);
        };
    }, [enabled]);

    return dragging;
};
