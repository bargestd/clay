// The landmark-streaming session's dev server (:5181): the project config with HMR off, so edits made by other
// sessions in the shared tree do not reload pages in the middle of a measuring run (reload by hand to pick up
// changes), and its own dependency cache, so the other dev servers' re-optimisations do not swap chunks under its pages.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

export default mergeConfig(base, defineConfig({
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-landmarks',
  server: { hmr: false },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut'] },
}));
