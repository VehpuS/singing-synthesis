/// <reference types="vite/client" />
// Every eSpeak NG dictionary that is not packed into the module, as an asset URL, and the app's one loader for them.
// A dictionary is downloaded only when a part is first sung in its language. Used by the Sinsy worker and by the fast
// lane's fake Sinsy client, so both download the same files.

import { createDictionaryLoader } from "./sinsyDictionaries";

export { voiceOfUscore, voicesOfUscore } from "./sinsyDictionaries";

const dictionaryUrls = import.meta.glob<string>("./espeak-ng-dicts/*_dict.gz", { query: "?url", import: "default" });

export const loadDictionary = createDictionaryLoader({
    urlFor: (dictionary) => dictionaryUrls[`./espeak-ng-dicts/${dictionary}_dict.gz`]?.(),
});
