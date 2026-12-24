// The yard-plants session's server for its queued look and cost jobs: the project config with HMR off (other sessions'
// edits do not reload a page mid-run) and its own dependency cache. YP_ROOT serves another folder (a copy of src made
// for an A/B that needs the tree to stay still; the rest linked), else the repo.
//   npx vite --config tools/vite.yardplants.config.ts --port 5347 --strictPort
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

export default defineConfig((env) => mergeConfig(typeof base === 'function' ? base(env) : base, {
  root: process.env.YP_ROOT ?? new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-yardplants',
  server: { hmr: false },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut'] },
}));
