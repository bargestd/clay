// The vegetation session's dev server (:5184): the project config with HMR off, so edits made by other sessions in
// the shared tree do not reload pages in the middle of a measuring run (reload by hand to pick up changes), and its own
// dependency cache, so the other dev servers' re-optimisations do not swap chunks under its pages.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

/** the tree sources on Kobina's drive (Arx 1T/trees: downloaded models and texture scans), for the plant playground
 *  only (tools/veg/plants.ts): GET /arx/<path> a file, GET /arx-list/<dir> its files, recursively, as JSON */
const ARX = '/Volumes/Arx 1T/trees';
const TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.json': 'application/json' };
function arx() {
  return {
    name: 'arx',
    configureServer(server: { middlewares: { use: (f: (req: { url?: string }, res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (s?: string) => void }, next: () => void) => void) => void } }) {
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url ?? '').split('?')[0]);
        const list = url.startsWith('/arx-list/');
        if (!list && !url.startsWith('/arx/')) return next();
        const p = normalize(join(ARX, url.slice(list ? 10 : 5)));
        if (!p.startsWith(ARX) || !existsSync(p)) { res.statusCode = 404; return res.end(); }
        if (list) {
          const out: string[] = [];
          const walk = (d: string) => { for (const f of readdirSync(d)) { if (f.startsWith('.')) continue; const q = join(d, f); if (statSync(q).isDirectory()) walk(q); else out.push(q.slice(ARX.length + 1)); } };
          walk(p);
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify(out));
        }
        res.setHeader('Content-Type', TYPES[extname(p).toLowerCase()] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'max-age=3600');
        createReadStream(p).pipe(res as unknown as NodeJS.WritableStream);
      });
    },
  };
}

export default mergeConfig(base, defineConfig({
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-veg',
  plugins: [arx()],
  // (VEG_ISOLATE: cross-origin isolated, for the main-thread profiler's clock)
  server: { hmr: false, headers: process.env.VEG_ISOLATE ? { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } : {} },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut'] },
}));
