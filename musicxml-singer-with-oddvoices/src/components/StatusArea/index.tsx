import React from "react";
import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";

import type { AppStatus } from "./appStatus";

export interface StatusAreaProps {
    status: AppStatus;
    /** Called by the error's "Retry" action. */
    onRetry: () => void;
}

/**
 * The app's one status area. Progress is in a polite live region that stays mounted, so screen readers announce
 * each change without focus moving; an error is an alert (announced at once) with a Retry action.
 *
 * The two parts are placed by the parent's grid: the line in the area named "status", the error in "alert" (the
 * wrapper itself is `display: contents`). Outside a grid they stack.
 */
export const StatusArea: React.FC<StatusAreaProps> = ({ status, onRetry }) => (
    <Box sx={{ display: "contents" }}>
        <Box role="status" sx={{ gridArea: "status", display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
            {status.busy && <CircularProgress size={16} aria-hidden="true" />}
            <Typography variant="body2" color="text.secondary" noWrap>
                {status.message}
            </Typography>
        </Box>
        {status.error && (
            <Alert
                severity="error"
                sx={{ gridArea: "alert" }}
                action={
                    <Button color="inherit" onClick={onRetry}>
                        Retry
                    </Button>
                }
            >
                {status.error}
            </Alert>
        )}
    </Box>
);
