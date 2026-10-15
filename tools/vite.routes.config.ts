// The route-streets session's dev server (:5191): the project config with HMR off, so the many spec files being
// written at once (and other sessions' edits) do not reload pages in the middle of a screenshot run; each run loads a
// fresh page and so sees the latest files. Its own dependency cache, as the roads server has.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

export default mergeConfig(base, defineConfig({
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-routes',
  server: { hmr: false },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut'] },
}));
