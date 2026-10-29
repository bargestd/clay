// Dev-server endpoint for the editor's Graphs window (src/editor/ui/GraphEditor.tsx): GET /__graphs lists the game's
// graphs (src/game/graphs/*.graph.json) with their contents; POST /__graphs { file, graph } checks one with the game's
// compiler, writes it and compiles every graph into src/game/graphs/generated (the game picks them up on its next
// load), and answers with the issues. A graph with errors is still written (work in progress), and the generated code
// is left as it was. Dev only.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { compileAll, graphsDir, writeAll } from './graph/lib.mjs';

export function gameGraphs(root: string): Plugin {
  return {
    name: 'accra-game-graphs',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__graphs', (req, res) => {
        const dir = graphsDir(root) as string;
        const send = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
        if (req.method === 'GET') {
          const files = readdirSync(dir).filter((f) => f.endsWith('.graph.json')).sort();
          send(200, files.map((f) => { try { return { file: f, graph: JSON.parse(readFileSync(join(dir, f), 'utf8')) }; } catch (e) { return { file: f, error: String(e) }; } }));
          return;
        }
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        let body = '';
        req.on('data', (c: Buffer) => { body += c.toString('utf8'); if (body.length > 4e6) req.destroy(); });
        req.on('end', async () => {
          try {
            const j = JSON.parse(body) as { file?: string; graph?: { graph?: string } };
            const file = String(j.file ?? '');
            if (!/^[a-z0-9.-]+\.graph\.json$/.test(file) || !j.graph || typeof j.graph !== 'object') throw new Error('expects { file: "<id>.graph.json", graph: {...} }');
            writeFileSync(join(dir, file), JSON.stringify(j.graph, null, 2) + '\n');
            const { compile, report } = await server.ssrLoadModule('/src/game/graph/compile.ts');
            const r = compileAll(root, compile, report);
            if (!r.errors) writeAll(root, r.out);
            send(200, { ok: !r.errors, issues: r.issues[file] ?? [], lines: r.lines });
          } catch (e) {
            send(400, { ok: false, error: String(e) });
          }
        });
      });
    },
  };
}
