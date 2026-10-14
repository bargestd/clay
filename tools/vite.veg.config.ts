// The vegetation session's dev server (:5184): the project config with HMR off, so edits made by other sessions in
// the shared tree do not reload pages in the middle of a measuring run (reload by hand to pick up changes), and its own
// dependency cache, so the other dev servers' re-optimisations do not swap chunks under its pages.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

export default mergeConfig(base, defineConfig({
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-veg',
  // (VEG_ISOLATE: cross-origin isolated, for the main-thread profiler's clock)
  server: { hmr: false, headers: process.env.VEG_ISOLATE ? { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } : {} },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut'] },
}));
