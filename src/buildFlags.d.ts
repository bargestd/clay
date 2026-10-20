// Build-time flags (vite.config.ts `define`): constants in the bundle, so the code they guard drops out of it.

/** the world editor is in this build: the dev server, or `npm run build:editor` (not the game that ships) */
declare const __EDITOR__: boolean;
