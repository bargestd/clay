import { defineConfig } from 'vite';
import { cityEdits } from './tools/vite.edits.ts';
import { worldEdits } from './tools/vite.world.ts';

const root = new URL('.', import.meta.url).pathname;

export default defineConfig({
  // the editor saves city edits into public/edits/city-edits.json and world edits into public/edits/world.json
  // (dev server only)
  plugins: [cityEdits(root), worldEdits(root)],
  resolve: {
    preserveSymlinks: true,
    // the world editor's vendored UI (src/editor/vendor/sculptor, copied from flight-sim's src/sculptor) imports itself
    // through `@sculptor/*`, as it does there
    alias: [{ find: '@sculptor', replacement: `${root}src/editor/vendor/sculptor` }],
  },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 1500,
  },
  server: {
    fs: { strict: false },
    // packs and rasters are served raw; we decompress them ourselves in workers
    headers: { 'Cache-Control': 'no-store' },
  },
});
