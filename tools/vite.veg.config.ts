// The vegetation session's dev server (:5184): the project config with HMR off, so edits made by other sessions in
// the shared tree do not reload pages in the middle of a measuring run (reload by hand to pick up changes), and its own
// dependency cache, so the other dev servers' re-optimisations do not swap chunks under its pages.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config.ts';
import { createReadStream, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { palmServe } from './veg/palmserve.ts';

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

/** the plant playground's Save (Kobina, 11 Dec 2026: "when a preset is edited, it can be saved. and the config on file
 *  updated accordingly from the playground"): POST /plants-save/<preset> writes the body, a preset's JSON, to
 *  tools/veg/plants/presets/<preset>.json, an existing preset only; POST /plants-sizes/<species> runs
 *  tools/veg/plantsizes.py for it (its medium and small made from its large) and answers the presets it wrote */
const PRESETS_DIR = new URL('./veg/plants/presets/', import.meta.url).pathname;
type Req = { url?: string; method?: string; on: (e: string, f: (c?: Buffer) => void) => void };
type Res = { statusCode: number; statusMessage?: string; setHeader: (k: string, v: string) => void; end: (s?: string) => void };
function plantsSave() {
  return {
    name: 'plants-save',
    configureServer(server: { middlewares: { use: (f: (req: Req, res: Res, next: () => void) => void) => void } }) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0];
        const save = /^\/plants-save\/([a-z0-9_]+)$/.exec(url), sizes = /^\/plants-sizes\/([a-z0-9_]+)$/.exec(url);
        if ((!save && !sizes) || req.method !== 'POST') return next();
        const fail = (code: number, why: string) => { res.statusCode = code; res.statusMessage = why; res.end(); };
        if (sizes) {
          try {
            const out = execFileSync('python3', [join(PRESETS_DIR, '../../plantsizes.py'), sizes[1]], { encoding: 'utf8' });
            const made: Record<string, unknown> = {};
            for (const m of out.matchAll(/^(\S+) (medium|small): written$/gm)) {
              const name = `accra_${m[1]}_${m[2]}`;
              made[name] = JSON.parse(readFileSync(join(PRESETS_DIR, `${name}.json`), 'utf8'));
            }
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify(made));
          } catch (e) { return fail(500, String(e).slice(0, 120)); }
        }
        const file = join(PRESETS_DIR, `${save![1]}.json`);
        if (!existsSync(file)) return fail(404, 'no such preset');
        const parts: Buffer[] = [];
        req.on('data', (c) => { if (c) parts.push(c); });
        req.on('end', () => {
          const body = Buffer.concat(parts).toString('utf8');
          try {
            const o = JSON.parse(body) as { branch?: unknown; leaves?: unknown };
            if (!o.branch || !o.leaves) return fail(400, 'not a preset');
          } catch { return fail(400, 'not JSON'); }
          writeFileSync(file, body.endsWith('\n') ? body : body + '\n');
          res.setHeader('Content-Type', 'application/json');
          res.end('{"ok":true}');
        });
      });
    },
  };
}

export default mergeConfig(base, defineConfig({
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-veg',
  plugins: [arx(), plantsSave(), palmServe()],
  // (VEG_ISOLATE: cross-origin isolated, for the main-thread profiler's clock)
  server: { hmr: false, headers: process.env.VEG_ISOLATE ? { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } : {} },
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut'] },
}));
