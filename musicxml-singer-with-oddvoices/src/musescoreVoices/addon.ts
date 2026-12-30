// What the MuseScore add-on (musescore-voices/addon/score-singer) uses of the app: the rules for the lyrics' languages,
// and their panel. It is bundled into one file for the add-on's QML (musescore-voices/scripts/bundle.mjs), whose
// JavaScript is older than a browser's: scripts/oldJavaScript.js has what it lacks.

export { BarMoves } from "./barMoves";
export { LanguagesPanel, searchLanguages } from "./panel";
export { SAVED_LANGUAGES } from "../lyricsLanguages/saved";
