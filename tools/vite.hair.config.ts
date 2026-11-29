// The hair session's dev server (:5296): the project config (so the editor, its endpoints and his hair editor at
// /__hair/editor: tools/vite.hair.ts) with HMR off, so other sessions' edits in the shared tree do not reload its pages
// mid-check, and its own dependency cache.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';

export default defineConfig((env) => mergeConfig(typeof base === 'function' ? base(env) : base, {
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-hair',
  server: { hmr: false },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut', 'react', 'react-dom/client', 'react/jsx-runtime', 'zustand', 'zustand/react/shallow', 'lucide-react'] },
}));
