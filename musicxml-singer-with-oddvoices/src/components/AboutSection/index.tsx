import React from "react";
import { Button, Grid, Typography } from "@mui/material";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";

import { APP_NAME, FORMER_APP_NAME } from "../../appName";
import { APP_BUILD, describeBuild } from "../../version/appBuild";

export interface AboutSectionProps {
    /** Opens the Help guide, which now holds the phonetic entry notes (openspec/changes/user-guide, Decision 4). */
    onOpenHelp: () => void;
    /** Called when a link to a section of the guide is followed, so a dialog that holds this can close. */
    onFollowHelpLink?: () => void;
}

/** What the app is, its engines and its source. How to use it, pronunciation included, is in Help. */
export const AboutSection: React.FC<AboutSectionProps> = ({ onOpenHelp, onFollowHelpLink }) => {
    return (
        <Grid item container direction="column" gap={3} width="100%" alignItems="flex-start">
            <Grid item container gap={3}>
                <Typography textAlign="start" variant="body1">
                    {APP_NAME}, formerly {FORMER_APP_NAME}, sings every part of a choir score with its own synthetic
                    voice, so you can hear your line before rehearsal. Everything runs in your browser: the singing engines are compiled
                    to WebAssembly, and your score is never sent to a server.
                </Typography>
                <Typography textAlign="start" variant="body1">
                    Each part can use one of two open source engines. <a href="https://gitlab.com/oddvoices/oddvoices">OddVoices</a> has
                    three sampled voices (air, cicada and quake) and sings other languages with the nearest English sounds. Sinsy, built
                    from{" "}
                    <a href="https://github.com/740291272/Sinsy-NG">Sinsy-NG</a> and{" "}
                    <a href="https://github.com/espeak-ng/espeak-ng">eSpeak NG</a>, sings in 119 languages with their
                    own sounds and is more robotic. Every voice sings every language. The voices are meant for learning notes and words, not for a finished recording.
                </Typography>
                <Typography textAlign="start" variant="body1">
                    If you can pay for a singing voice, please do. Some paid ones sound better and{" "}
                    <a href="#help-singers" onClick={onFollowHelpLink}>
                        pay the singers
                    </a>{" "}
                    whose voices they use. I use <a href="https://cantai.app/">Cantai</a>.
                </Typography>
                <Typography textAlign="start" variant="body1">
                    The app&apos;s source code is{" "}
                    <a href="https://github.com/VehpuS/singing-synthesis">VehpuS/singing-synthesis</a> on GitHub, where
                    you can report a score that doesn&apos;t sing right. OddVoices&apos; own code is{" "}
                    <a href="https://gitlab.com/oddvoices/oddvoices">oddvoices/oddvoices</a> on GitLab.
                </Typography>
            </Grid>

            <Grid item>
                <Button variant="outlined" startIcon={<HelpOutlineIcon />} onClick={onOpenHelp}>
                    How to use it
                </Button>
            </Grid>

            {/* Which build is running (multitrack-web-audio-playback F.8), e.g. in an app on a Home Screen. */}
            <Typography variant="body2" color="text.secondary">
                {describeBuild(APP_BUILD)}
            </Typography>
        </Grid>
    );
};
