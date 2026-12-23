/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_TITLE: string;
  // more env variables...
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** The running build, from vite.config.ts (multitrack-web-audio-playback F.8). */
declare const __APP_BUILD__: { commit: string; builtAt: string };
