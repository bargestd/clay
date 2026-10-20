import { defineConfig, type Plugin } from 'vite';
import { cityEdits } from './tools/vite.edits.ts';
import { worldEdits } from './tools/vite.world.ts';

const root = new URL('.', import.meta.url).pathname;

// the world editor (src/editor/boot and what only it reaches) is in the dev server and in `npm run build:editor`, not
// in the game that ships: __EDITOR__ is a constant, so the import it guards drops out of the bundle
// (src/buildFlags.d.ts). A plugin and not a config callback, so tools/vite.*.config.ts can still mergeConfig this.
const editorFlag = (): Plugin => ({
  name: 'accra-editor-flag',
  config: (_, { command }) => ({ define: { __EDITOR__: JSON.stringify(command === 'serve' || process.env.EDITOR === '1') } }),
});

export default defineConfig({
  // the editor saves city edits into public/edits/city-edits.json and world edits into public/edits/world.json
  // (dev server only)
  plugins: [cityEdits(root), worldEdits(root), editorFlag()],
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
