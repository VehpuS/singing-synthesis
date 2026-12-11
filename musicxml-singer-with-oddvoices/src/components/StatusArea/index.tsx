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
 */
export const StatusArea: React.FC<StatusAreaProps> = ({ status, onRetry }) => (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
        <Box role="status" sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
            {status.busy && <CircularProgress size={16} aria-hidden="true" />}
            <Typography variant="body2" color="text.secondary" noWrap>
                {status.message}
            </Typography>
        </Box>
        {status.error && (
            <Alert
                severity="error"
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
