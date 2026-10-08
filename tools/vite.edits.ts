// Dev-server endpoint for the in-app toolbox (src/ui/toolbox.ts): POST /__edits writes the city edits (structure
// placements, named areas) into public/edits/city-edits.json, so they land in the repository. Dev only.
import { writeFile } from 'node:fs/promises';
import type { Plugin } from 'vite';

export function cityEdits(root: string): Plugin {
  return {
    name: 'accra-city-edits',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__edits', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        let body = '';
        req.on('data', (c: Buffer) => { body += c.toString('utf8'); if (body.length > 8e6) req.destroy(); });
        req.on('end', async () => {
          try {
            const j = JSON.parse(body) as { v?: number; structures?: unknown[]; areas?: unknown[] };
            if (j.v !== 1 || !Array.isArray(j.structures) || !Array.isArray(j.areas)) throw new Error('not city edits');
            await writeFile(`${root}/public/edits/city-edits.json`, JSON.stringify(j, null, 1) + '\n');
            res.statusCode = 200; res.end('ok');
          } catch (e) {
            res.statusCode = 400; res.end(String(e));
          }
        });
      });
    },
  };
}
