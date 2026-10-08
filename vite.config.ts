import { defineConfig } from 'vite';
import { cityEdits } from './tools/vite.edits.ts';

export default defineConfig({
  // the toolbox saves city edits into public/edits/city-edits.json (dev server only)
  plugins: [cityEdits(new URL('.', import.meta.url).pathname)],
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 1500,
  },
  server: {
    // packs and rasters are served raw; we decompress them ourselves in workers
    headers: { 'Cache-Control': 'no-store' },
  },
});
