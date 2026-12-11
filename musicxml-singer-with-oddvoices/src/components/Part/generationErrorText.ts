import type { PartGenerationError } from "../App/useGenerateAudio";

/** What the user is told when a part's audio could not be generated. */
export const generationErrorText = ({ voice, voiceInUse, message }: PartGenerationError): string =>
    voiceInUse
        ? `Couldn't sing this part with the “${voice}” voice (${message}). It still uses “${voiceInUse}”.`
        : `Couldn't sing this part with the “${voice}” voice (${message}).`;
