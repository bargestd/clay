// The drinks session's dev server (:5395): the project config with HMR off, so what other sessions save in the shared tree does
// not reload its page in the middle of a look, and its own dependency cache (as tools/vite.grass.config.ts).
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

export default defineConfig((env) => mergeConfig(typeof base === 'function' ? base(env) : base, {
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-drinks',
  server: { hmr: false },
}));
