// The water features and rivers session's dev server (:5262; a copy of tools/vite.editor.config.ts): the project config with HMR off, so edits made by other sessions in the
// shared tree do not reload pages in the middle of a look-dev run (reload by hand to pick up changes), and its own
// dependency cache, so the other dev servers' re-optimisations do not swap chunks under its pages.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

// (the project config may be a function of the command: it is called with this one's env before merging)
export default defineConfig((env) => mergeConfig(typeof base === "function" ? base(env) : base, {
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-waterfx',
  server: { hmr: false },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut', 'react', 'react-dom/client', 'react/jsx-runtime', 'zustand', 'zustand/react/shallow', 'lucide-react'] },
}));
