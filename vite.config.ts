import { defineConfig } from 'vite';

export default defineConfig({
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
