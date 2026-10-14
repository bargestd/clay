// Dev-server endpoint for the world editor (src/editor): POST /__world writes the world edits (sky, ground, water and
// street-life settings, per-block building and plant edits, landmark placements) into public/edits/world.json, so they
// land in the repository. Dev only. The city edits (structures, named areas, road surfaces) keep their own file and
// endpoint (tools/vite.edits.ts).
import { rename, writeFile } from 'node:fs/promises';
import type { Plugin } from 'vite';

export function worldEdits(root: string): Plugin {
  return {
    name: 'accra-world-edits',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__world', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        let body = '';
        req.on('data', (c: Buffer) => { body += c.toString('utf8'); if (body.length > 8e6) req.destroy(); });
        req.on('end', async () => {
          try {
            const j = JSON.parse(body) as { v?: number; settings?: unknown; blocks?: unknown; landmarks?: unknown };
            const obj = (o: unknown) => typeof o === 'object' && o !== null && !Array.isArray(o);
            if (j.v !== 1 || !obj(j.settings) || !obj(j.blocks) || !obj(j.landmarks)) throw new Error('not world edits');
            // written whole and renamed, so a reader never sees half a file
            await writeFile(`${root}/public/edits/world.json.tmp`, JSON.stringify(j, null, 1) + '\n');
            await rename(`${root}/public/edits/world.json.tmp`, `${root}/public/edits/world.json`);
            res.statusCode = 200; res.end('ok');
          } catch (e) {
            res.statusCode = 400; res.end(String(e));
          }
        });
      });
    },
  };
}
