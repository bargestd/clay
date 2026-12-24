// The aerials session's server for its queued look and cost jobs: the project config with HMR off (other sessions'
// edits do not reload a page mid-run) and its own dependency cache.
//   npx vite --config tools/vite.aerials.config.ts --port 5363 --strictPort
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

export default defineConfig((env) => mergeConfig(typeof base === 'function' ? base(env) : base, {
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-aerials',
  server: { hmr: false },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut'] },
}));
