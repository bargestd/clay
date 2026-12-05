// Dev-server endpoint for the editor's live road preview (Kobina, 4 Dec 2026: "why can't I preview the road edit
// before saving"): the real roads stage run on the roads round each edit, as the bake will lay them, before Save.
// The work is tools/roads/live/serve.py, a Python process started on the first request and kept (it holds the city's
// inputs, ~0.4 GB), one per dev server; this passes the page's edit documents to it and its answers back.
//
// POST /__roadlive  {"id": n, "city": <city-edits doc>, "bridges": [<world.json bridges>]}
//   answers in JSON lines as they come: {"partial": true, "chunks": {...}} for each area laid out while more are to
//   come, then one of {"ok": true, "chunks": {"ci,cj": "<run>/packs/r_pi_pj.bin"}, "s": ...}, {"superseded": true}
//   (a newer document came) or {"ok": false, "error": "..."}. A chunk the answer leaves out is as the live packs have it.
// GET /__roadlive          the server's state: {"state": "off" | "starting" | "pairs" | "ready" | "failed", "note"}
// GET /__roadlive/pack/<run>/packs/r_<pi>_<pj>.bin   a preview's road pack (pipeline/cache/live/out)
import { spawn, type ChildProcess } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdir, open, stat } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

type Msg = { id?: number; event?: string; state?: string; note?: string; partial?: boolean; ok?: boolean; superseded?: boolean; [k: string]: unknown };

export function roadLive(root: string): Plugin {
  const live = `${root}/pipeline/cache/live`;
  let proc: ChildProcess | null = null;
  let state: { state: string; note: string } = { state: 'off', note: '' };
  /** the answers each request's response waits for, by id */
  const waiting = new Map<number, ServerResponse>();
  let nextId = 1;
  /** where this dev server listens, for the lock's note (tools/roads/live/serve.py: one preview server a machine) */
  let who = '';

  const start = async () => {
    if (proc) return proc;
    await mkdir(live, { recursive: true });
    const log = await open(`${live}/serve.log`, 'a');
    const p = spawn(`${root}/pipeline/.venv/bin/python`, [`${root}/tools/roads/live/serve.py`], {
      cwd: `${root}/pipeline`, env: { ...process.env, PYTHONUNBUFFERED: '1', ROADLIVE_WHO: who }, stdio: ['pipe', 'pipe', log.fd],
    });
    proc = p;
    state = { state: 'starting', note: 'the live road preview is starting' };
    let buf = '';
    p.stdout!.on('data', (b: Buffer) => {
      buf += b.toString('utf8');
      let i: number;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        let m: Msg;
        try { m = JSON.parse(line) as Msg; } catch { continue; }
        if (m.event === 'state') { state = { state: m.state ?? '', note: m.note ?? '' }; continue; }
        const res = typeof m.id === 'number' ? waiting.get(m.id) : undefined;
        if (!res) continue;
        const { id: _id, ...rest } = m;
        res.write(JSON.stringify(rest) + '\n');
        if (!m.partial) { waiting.delete(m.id!); res.end(); }
      }
    });
    p.on('close', (code) => {
      void log.close();
      if (proc === p) proc = null;
      // (75: the pipeline changed under it, or no edit came for 20 minutes; it starts again with the next edit. 76:
      // another dev server's preview server is running, and its note says whose; asked again with the next edit)
      state = code === 75 ? { state: 'off', note: '' }
        : code === 76 ? { state: 'busy', note: state.note || 'the live road preview is in use by another dev server' }
        : { state: 'failed', note: `the live road preview stopped (${code}): pipeline/cache/live/serve.log` };
      for (const [, res] of waiting) { res.write(JSON.stringify({ ok: false, error: state.note || 'the live road preview restarted' }) + '\n'); res.end(); }
      waiting.clear();
    });
    return p;
  };

  return {
    name: 'accra-road-live',
    apply: 'serve',
    configureServer(server) {
      server.httpServer?.on('close', () => { proc?.kill(); proc = null; });
      server.httpServer?.on('listening', () => {
        const a = server.httpServer?.address();
        who = a && typeof a === 'object' ? `:${a.port}` : '';
      });
      server.middlewares.use('/__roadlive', (req, res) => {
        const path = (req.url ?? '/').split('?')[0];
        if (req.method === 'GET' && path.startsWith('/pack/')) {
          const rel = decodeURIComponent(path.slice('/pack/'.length));
          if (!/^[0-9a-f]+\/packs\/r_\d+_\d+\.bin$/.test(rel)) { res.statusCode = 400; res.end(); return; }
          const file = `${live}/out/${rel}`;
          stat(file).then((s) => {
            res.setHeader('Content-Type', 'application/octet-stream');
            res.setHeader('Content-Length', String(s.size));
            res.setHeader('Cache-Control', 'no-store');
            createReadStream(file).pipe(res);
          }).catch(() => { res.statusCode = 404; res.end(); });
          return;
        }
        if (req.method === 'GET') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(state));
          return;
        }
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        let body = '';
        req.on('data', (c: Buffer) => { body += c.toString('utf8'); if (body.length > 4e6) req.destroy(); });
        req.on('end', async () => {
          let doc: { city?: unknown; bridges?: unknown };
          try { doc = JSON.parse(body) as typeof doc; } catch { res.statusCode = 400; res.end('not JSON'); return; }
          try {
            const p = await start();
            const id = nextId++;
            res.setHeader('Content-Type', 'application/x-ndjson');
            res.setHeader('Cache-Control', 'no-store');
            waiting.set(id, res);
            res.on('close', () => { if (waiting.get(id) === res) waiting.delete(id); });   // (the page went)
            // (while a bake's roads stage runs, ways-baked.json as the live packs have it: tools/vite.world.ts holds it)
            const held = ((globalThis as Record<string, unknown>).__accraBake as { held?: Buffer | null } | undefined)?.held;
            p.stdin!.write(JSON.stringify({ id, city: doc.city ?? {}, bridges: doc.bridges ?? null, baked: held ? JSON.parse(held.toString('utf8')) as unknown : null }) + '\n');
          } catch (e) {
            res.statusCode = 500; res.end(String(e));
          }
        });
      });
    },
  };
}
