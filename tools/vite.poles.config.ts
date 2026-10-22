// The street lights and signals session's dev server (:5193, src/render/kit/poles.ts): the project config with HMR off,
// so edits made by other sessions in the shared tree do not reload pages in the middle of a run (reload by hand to pick
// up changes), and its own dependency cache.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

// (the project config may be a function of the command: it is called with this one's env before merging)
export default defineConfig((env) => mergeConfig(typeof base === "function" ? base(env) : base, {
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-poles',
  server: { hmr: false },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut'] },
}));
