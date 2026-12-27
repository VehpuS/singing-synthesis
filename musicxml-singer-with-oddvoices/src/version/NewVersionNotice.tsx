import React from "react";
import { Alert, Button, IconButton, Snackbar } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";

import { APP_NAME } from "../appName";
import { APP_BUILD, type ClientBuildInfo } from "./appBuild";
import { useNewVersion } from "./useNewVersion";

export interface NewVersionNoticeProps {
    /** The running build; the app's own by default. */
    current?: ClientBuildInfo;
    /** Reads the deployed build (tests pass a stand-in). */
    fetchDeployed?: () => Promise<ClientBuildInfo | undefined>;
    /** Loads the newer build; reloads the page by default. */
    onReload?: () => void;
}

/**
 * "A newer version is ready" with Reload, once a newer build is deployed (multitrack-web-audio-playback F.8). Closed,
 * it stays closed for that build. Reloading drops the score, so it is offered, never done on its own.
 */
export const NewVersionNotice: React.FC<NewVersionNoticeProps> = ({
    current = APP_BUILD,
    fetchDeployed,
    onReload = () => window.location.reload(),
}) => {
    const newer = useNewVersion({ current, fetchDeployed });
    const [closed, setClosed] = React.useState<string>();
    const open = !!newer && closed !== newer.commit;

    return (
        <Snackbar open={open} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
            <Alert
                severity="info"
                variant="filled"
                action={
                    <>
                        <Button color="inherit" size="small" onClick={onReload}>
                            Reload
                        </Button>
                        <IconButton
                            color="inherit"
                            size="small"
                            aria-label="Close"
                            onClick={() => setClosed(newer?.commit)}
                        >
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </>
                }
                sx={{ alignItems: "center" }}
            >
                A newer version of {APP_NAME} is ready. Reloading starts it, and closes the score you have open.
            </Alert>
        </Snackbar>
    );
};
