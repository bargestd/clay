// The live road preview session's dev server (:5252): the project config (which has the live road preview's endpoint,
// tools/vite.roadlive.ts, as every dev server does) with HMR off (other sessions' edits in the shared tree do not
// reload its pages in the middle of a check) and its own dependency cache.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config';

const root = new URL('..', import.meta.url).pathname;

export default mergeConfig(base, defineConfig({
  root,
  cacheDir: 'node_modules/.vite-roadlive',
  server: { hmr: false },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut'] },
}));
