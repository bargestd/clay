// The low-poly cars session's dev servers (docs/worklog/lowpoly-cars-session.md): the project config with HMR off and
// its own dependency cache, serving `public` or, with LOWPOLY_PUBLIC set, a folder of links to it whose vehicles are the
// staged ones (tools/models/lowpoly/stage.py, farm.sh), so the same build runs with the old cars and the new.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config';

export default mergeConfig(base, defineConfig({
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-lowpoly',
  publicDir: process.env.LOWPOLY_PUBLIC || 'public',
  server: { hmr: false },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut'] },
}));
