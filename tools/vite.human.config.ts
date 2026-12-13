// Adam's dev pages (apps/sandbox: the street-life playground, the window on its own, the rig, the face and crowd
// benches) on a server of their own: Clay's dev server's config (its writers, the `@clay` alias, Adam's middleware
// in tools/vite.adam.ts) with apps/sandbox as the root, so a page is /street-life.html, as it was while Adam
// was a repo of its own (until 7 Dec 2026); its tools (tools/human/*.mjs) open those URLs. HMR=0 turns hot reload off:
// other sessions' edits would reload a page in the middle of a run.
//   npx vite --config tools/vite.human.config.ts --configLoader native --port 5292 --host 127.0.0.1 --strictPort
import { defineConfig, mergeConfig, type Plugin } from 'vite';
import base from '../vite.config.ts';
// @ts-expect-error: a plain .mjs of Adam's tools, without declarations
import { clayIndex, sandboxMiddleware } from './sandbox-server.mjs';

const root = new URL('..', import.meta.url).pathname;
const ISOLATE = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

const pages: Plugin = {
  name: 'adam-pages',
  // (index.html takes Clay's own head and body markup: tools/sandbox-server.mjs clayIndex)
  transformIndexHtml: { order: 'pre', handler: (html: string) => (html.includes('<!--clay:body-->') ? clayIndex(html) : html) },
  // (a built sandbox, the bench's: Clay's public folder served in place, not copied into the build)
  configurePreviewServer(server) {
    server.middlewares.use(sandboxMiddleware({ headers: ISOLATE }));
  },
};

export default defineConfig((env) => mergeConfig(typeof base === 'function' ? base(env) : base, {
  root: `${root}apps/sandbox`,
  publicDir: `${root}public`,
  cacheDir: `${root}node_modules/.vite-human`,
  plugins: [pages],
  optimizeDeps: {
    entries: [`${root}apps/sandbox/*.html`],
    include: ['three', 'postprocessing', 'n8ao', 'earcut', 'react', 'react-dom', 'react-dom/client', 'zustand'],
  },
  build: {
    outDir: process.env.OUT_DIR ? `${root}${process.env.OUT_DIR}` : `${root}.cache/dist/sandbox`,
    emptyOutDir: true,
    copyPublicDir: false,
  },
  server: { hmr: process.env.HMR === '0' ? false : undefined },
}));
