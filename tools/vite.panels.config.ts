// The panels playground's dev server (:5433): the project config with HMR off, so edits made by other sessions in the shared tree do not reload the page in the
// middle of a check, and a dependency cache of its own. Used by tools/panelcheck.mjs.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

export default defineConfig((env) => mergeConfig(typeof base === 'function' ? base(env) : base, {
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-panels',
  server: { hmr: false },
  optimizeDeps: { include: ['three', 'earcut', '@xyflow/react'] },
}));
