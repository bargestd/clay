// Dev-server endpoint for the in-app toolbox (src/ui/toolbox.ts): POST /__edits writes the city edits (structure
// placements, named areas) into public/edits/city-edits.json, so they land in the repository. Dev only.
import type { Plugin } from 'vite';
import { writeOnto } from './guard.mjs';

export function cityEdits(root: string): Plugin {
  return {
    name: 'accra-city-edits',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__edits', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const parts: Buffer[] = [];
        let n = 0;
        req.on('data', (c: Buffer) => { parts.push(c); n += c.length; if (n > 16e6) req.destroy(); });
        req.on('end', async () => {
          try {
            const body = Buffer.concat(parts).toString('utf8');
            const j = JSON.parse(body) as { v?: number; structures?: unknown[]; areas?: unknown[] };
            if (j.v !== 1 || !Array.isArray(j.structures) || !Array.isArray(j.areas)) throw new Error('not city edits');
            // (only onto the version the page read: tools/guard.mjs)
            if (!(await writeOnto(`${root}/public/edits/city-edits.json`, req.headers['x-onto'] ?? '?', body))) { res.statusCode = 409; res.end('saved by somebody else since'); return; }
            res.statusCode = 200; res.end('ok');
          } catch (e) {
            res.statusCode = 400; res.end(String(e));
          }
        });
      });
    },
  };
}
