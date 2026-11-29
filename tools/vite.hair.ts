// Dev-server side of the street's hair (src/hair; Kobina, 19 Nov 2026: "replacing the tooling with the new one"):
//
// GET /__hair/editor?head=m|f&style=<id> is his hair editor: his project's viewer (src/hair/vendor/viewer, copied as it
// is from ~/WebstormProjects/web-3D-hair-PoC) on the street people's own heads (tools/hair/heads/<m|f>, the heads the
// street's hair is baked on), from his page (tools/hair/vendor/index.html) with its two paths pointed at the copy.
// Served from the editor's own origin, so the editor and his viewer share what the viewer keeps (localStorage
// 'hair-groom-v1': src/editor/ui/hairTab.tsx hands a slot to it and takes the grooming back). What his page fetches by
// its own paths (assets/, textures/, thumbs/) is answered from the hair tool's files when the page asking is his.
//
// GET /__hair/thumbs/<tab>/<id>.png is one of his thumbnails (the editor's cards of the styles).
//
// GET /__hair tells, and POST /__hair (the hair record as the editor holds it: settings.hair's s0..s15 and c0..c3, JSON)
// starts, the bake of the street's hair (tools/hair/bake.ts, about 10 s for the sixteen), which writes
// public/data/v1/npc/hair.bin and hair.json; the editor then swaps them into the street (src/npc/life.ts reloadHair).
// A POST while one runs bakes again after it with the newest record. Dev only.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname } from 'node:path';
import type { Plugin } from 'vite';

interface HairBake { running: boolean; seq: number; ok: boolean | null; error: string; startedAt: number; finishedAt: number; tail: string[] }

const TYPES: Record<string, string> = { '.bin': 'application/octet-stream', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json' };
const ISOLATE = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin' };

export function hairTool(root: string): Plugin {
  const state: HairBake = { running: false, seq: 0, ok: null, error: '', startedAt: 0, finishedAt: 0, tail: [] };
  let next: string | null = null;
  const bun = existsSync(`${process.env.HOME}/.bun/bin/bun`) ? `${process.env.HOME}/.bun/bin/bun` : 'bun';

  const bake = async (record: string): Promise<void> => {
    state.running = true; state.ok = null; state.error = ''; state.tail = []; state.startedAt = Date.now();
    const dir = `${tmpdir()}/accra-hair`, file = `${dir}/slots.json`;
    await mkdir(dir, { recursive: true });
    await writeFile(file, record);
    const child = spawn('nice', ['-n', '10', bun, 'tools/hair/bake.ts', `--slots=${file}`], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    const take = (b: Buffer) => { for (const l of b.toString('utf8').split('\n')) if (l.trim()) state.tail = [...state.tail.slice(-11), l]; };
    child.on('error', (e) => take(Buffer.from(`could not start the bake: ${e.message}`)));
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('close', (code) => {
      state.running = false; state.finishedAt = Date.now(); state.seq++;
      state.ok = code === 0;
      if (code !== 0) state.error = state.tail.slice(-3).join(' ') || `the bake stopped (${code})`;
      if (next !== null) { const r = next; next = null; void bake(r); }
    });
  };

  const send = async (res: import('node:http').ServerResponse, file: string): Promise<void> => {
    try {
      const s = await stat(file);
      res.statusCode = 200;
      res.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
      res.setHeader('content-length', String(s.size));
      res.setHeader('Cache-Control', 'no-store');
      for (const [k, v] of Object.entries(ISOLATE)) res.setHeader(k, v);
      createReadStream(file).pipe(res);
    } catch { res.statusCode = 404; res.end(); }
  };

  return {
    name: 'accra-hair',
    configureServer(server) {
      // his page, its two paths pointed at the copy (his file stays as he wrote it)
      server.middlewares.use('/__hair/editor', async (req, res) => {
        try {
          let html = await readFile(`${root}tools/hair/vendor/index.html`, 'utf8');
          html = html.replaceAll('/src/viewer/', '/src/hair/vendor/viewer/');
          html = await server.transformIndexHtml(req.originalUrl ?? '/__hair/editor', html);
          res.statusCode = 200;
          res.setHeader('content-type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          for (const [k, v] of Object.entries(ISOLATE)) res.setHeader(k, v);
          res.end(html);
        } catch (e) { res.statusCode = 500; res.end(String(e)); }
      });
      // his thumbnails for the editor's own cards (src/editor/ui/hairTab.tsx): /__hair/thumbs/<tab>/<id>.png
      server.middlewares.use('/__hair/thumbs', (req, res) => {
        const m = /^\/(\w+)\/([\w-]+\.png)$/.exec((req.url ?? '').split('?')[0]);
        if (!m) { res.statusCode = 404; res.end(); return; }
        void send(res, `${root}tools/hair/vendor/public/thumbs/${m[1]}/${m[2]}`);
      });
      // what his page fetches by its own paths: the head it shows (the street's man or woman), his textures and thumbnails
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        const m = /^\/(assets|textures|thumbs)\/([\w./-]+)$/.exec(path);
        const ref = req.headers.referer;
        if (!m || !ref || m[2].includes('..')) { next(); return; }
        let from: URL;
        try { from = new URL(ref); } catch { next(); return; }
        if (from.pathname !== '/__hair/editor') { next(); return; }
        const head = from.searchParams.get('head') === 'f' ? 'f' : 'm';
        void send(res, m[1] === 'assets' ? `${root}tools/hair/heads/${head}/${m[2]}` : `${root}tools/hair/vendor/public/${m[1]}/${m[2]}`);
      });
      server.middlewares.use('/__hair', (req, res) => {
        if (req.method === 'POST') {
          const parts: Buffer[] = [];
          let n = 0;
          req.on('data', (c: Buffer) => { parts.push(c); n += c.length; if (n > 8e6) req.destroy(); });
          req.on('end', () => {
            const body = Buffer.concat(parts).toString('utf8');
            try { JSON.parse(body); } catch { res.statusCode = 400; res.end('not JSON'); return; }
            if (state.running) next = body; else void bake(body);
            res.setHeader('content-type', 'application/json');
            res.statusCode = 200; res.end(JSON.stringify({ ...state, running: true, queued: next !== null }));
          });
          return;
        }
        if (req.method !== 'GET') { res.statusCode = 405; res.end(); return; }
        res.setHeader('content-type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.statusCode = 200; res.end(JSON.stringify({ ...state, queued: next !== null }));
      });
    },
  };
}
