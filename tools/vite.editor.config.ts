// The editor session's dev server (:5186): the project config with HMR off, so edits made by other sessions in the
// shared tree do not reload pages in the middle of a look-dev run (reload by hand to pick up changes), and its own
// dependency cache, so the other dev servers' re-optimisations do not swap chunks under its pages.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

export default mergeConfig(base, defineConfig({
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-editor',
  server: { hmr: false },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut', 'react', 'react-dom/client', 'react/jsx-runtime', 'zustand', 'zustand/react/shallow', 'lucide-react'] },
}));
