import { defineConfig, type Plugin } from 'vite';
import { cityEdits } from './tools/vite.edits.ts';
import { worldEdits } from './tools/vite.world.ts';
import { gameGraphs } from './tools/vite.graphs.ts';
import { engineFiles } from './tools/vite.engine.ts';
import { hairTool } from './tools/vite.hair.ts';
import { projects } from './tools/vite.projects.ts';
import { roadLive } from './tools/vite.roadlive.ts';
import { adam } from './tools/vite.adam.ts';

const root = new URL('.', import.meta.url).pathname;

// the world editor (src/editor/boot and what only it reaches) is in the dev server and in `npm run build:editor`, not
// in the game that ships: __EDITOR__ is a constant, so the import it guards drops out of the bundle
// (src/buildFlags.d.ts). A plugin and not a config callback, so tools/vite.*.config.ts can still mergeConfig this.
const editorFlag = (): Plugin => ({
  name: 'accra-editor-flag',
  config: (_, { command }) => ({ define: { __EDITOR__: JSON.stringify(command === 'serve' || process.env.EDITOR === '1') } }),
});

// cross-origin isolation: the game worker and the page share memory (src/game/shared.ts), and timers are precise to
// 5 us instead of 100 for the perf tools. Nothing the game loads comes from another origin. The site sends the same
// (public/_headers)
const ISOLATE = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

export default defineConfig({
  // the editor saves city edits into public/edits/city-edits.json and world edits into public/edits/world.json
  // (dev server only)
  // (and the projects that are not the city, in projects/: tools/vite.projects.ts)
  // (and the game's graphs, saved and compiled from the editor's Graphs window: tools/vite.graphs.ts)
  // (and its tables and on-screen panels, from the Tables and Panels windows: tools/vite.engine.ts)
  // (and the street's hair: his hair editor on the street's heads, and the bake: tools/vite.hair.ts)
  // (and the live road preview: a road edit laid out by the bake's own roads stage before Save, tools/vite.roadlive.ts;
  // its Python server starts with the first edit, one a machine)
  // (and Adam's Wardrobe saves, its packs and libraries in public/data/v1/npc: tools/vite.adam.ts)
  plugins: [cityEdits(root), worldEdits(root), projects(root), gameGraphs(root), engineFiles(root), hairTool(root), roadLive(root), adam(), editorFlag()],
  resolve: {
    preserveSymlinks: true,
    // the world editor's vendored UI (src/vendor/sculptor, copied from flight-sim's src/sculptor) imports itself
    // through `@sculptor/*`, as it does there
    alias: [{ find: '@sculptor', replacement: `${root}src/vendor/sculptor` }],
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
    headers: { 'Cache-Control': 'no-store', ...ISOLATE },
    // Adam's caches, sources, docs and packing tools are large (gigabytes) and never imported by a page; the old
    // Adam/ folder keeps only its git history and its sessions' worktrees
    watch: {
      ignored: ['**/projects/**', '**/clay-human/**', '**/.cache/**', '**/docs/adam/**', '**/tools/human/**', '**/wasm/**/target/**'],
    },
  },
  preview: { headers: ISOLATE },
});
