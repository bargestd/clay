// The east session's dev server (:5196), run from its own worktree (../accra-east) so the city with the east (its own
// public/data) is served beside the other sessions' servers on the first city: the project config with HMR off, its
// own dependency cache.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

export default mergeConfig(base, defineConfig({
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-east',
  server: { hmr: false },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut'] },
}));
