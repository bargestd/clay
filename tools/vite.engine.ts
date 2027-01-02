// Dev-server endpoints for the editor's Tables and Panels windows: the game's tables (src/game/tables/*.table.json), its
// on-screen panels (src/game/screens/*.screen.json), the pieces they are made of (*.piece.json) and their look (theme.json). GET /__engine/tables or /__engine/screens
// lists them; POST /__engine/<which> { file, data } writes one, { file, drop: true } throws it away. What the editor writes
// does not load the open pages again: they are told of it by the window that wrote it. Dev only.
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

const WHICH = { tables: /^[a-z0-9.-]+\.table\.json$/, screens: /^([a-z0-9.-]+\.(screen|piece)|theme)\.json$/, samples: /^([a-z0-9.-]+\.(screen|piece)|theme)\.json$/ } as const;
/** (samples: the panels of playground/panels.html, written by the same window) */
const AT = { tables: 'src/game/tables', screens: 'src/game/screens', samples: 'src/playground/panels' } as const;

export function engineFiles(root: string): Plugin {
  const wrote = new Map<string, number>();
  return {
    name: 'accra-engine-files',
    apply: 'serve',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use('/__engine', (req, res) => {
        const send = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
        const which = (req.url ?? '').replace(/^\//, '').split('?')[0] as keyof typeof WHICH, ok = WHICH[which];
        if (!ok) { send(404, { error: 'tables or screens' }); return; }
        const dir = join(root, AT[which]);
        if (req.method === 'GET') {
          send(200, !existsSync(dir) ? [] : readdirSync(dir).filter((f) => ok.test(f)).sort().map((f) => { try { return { file: f, data: JSON.parse(readFileSync(join(dir, f), 'utf8')) }; } catch (e) { return { file: f, error: String(e) }; } }));
          return;
        }
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        let body = '';
        req.on('data', (c: Buffer) => { body += c.toString('utf8'); if (body.length > 8e6) req.destroy(); });
        req.on('end', () => {
          try {
            const j = JSON.parse(body) as { file?: string; data?: unknown; drop?: boolean }, file = String(j.file ?? '');
            if (!ok.test(file) || (!j.drop && (!j.data || typeof j.data !== 'object'))) throw new Error(`expects { file, data } with a file like ${which === 'tables' ? 'name.table.json' : 'name.screen.json'}`);
            const at = join(dir, file);
            wrote.set(resolve(at), Date.now());
            if (j.drop) { if (existsSync(at)) unlinkSync(at); } else { mkdirSync(dir, { recursive: true }); writeFileSync(at, JSON.stringify(j.data, null, 2) + '\n'); }
            send(200, { ok: true });
          } catch (e) { send(400, { error: e instanceof Error ? e.message : String(e) }); }
        });
      });
    },
    hotUpdate(ctx) {
      if (Date.now() - (wrote.get(resolve(ctx.file)) ?? 0) > 5000) return;
      // (read anew at the next load, but nobody is loaded again now)
      for (const m of ctx.modules) this.environment.moduleGraph.invalidateModule(m);
      return [];
    },
  };
}
