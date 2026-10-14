// Dev-server endpoint for the world editor (src/editor): POST /__world writes the world edits (sky, ground, water and
// street-life settings, per-block building and plant edits, landmark placements) into public/edits/world.json, so they
// land in the repository. POST /__asset?name=<file> keeps a model imported in the editor's asset library in
// public/edits/assets (a .glb, or a .gltf with its buffers inside), under a name made safe, and answers with it. Dev
// only. The city edits (structures, named areas, road surfaces) keep their own file and endpoint (tools/vite.edits.ts).
import { mkdir, rename, writeFile } from 'node:fs/promises';
import type { Plugin } from 'vite';

export function worldEdits(root: string): Plugin {
  return {
    name: 'accra-world-edits',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__asset', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
        const m = /^(.+)\.(glb|gltf)$/i.exec(name);
        if (!m) { res.statusCode = 400; res.end('a .glb or .gltf'); return; }
        const file = `${m[1].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'model'}.${m[2].toLowerCase()}`;
        const parts: Buffer[] = [];
        let n = 0;
        req.on('data', (c: Buffer) => { parts.push(c); n += c.length; if (n > 64e6) req.destroy(); });
        req.on('end', async () => {
          try {
            await mkdir(`${root}/public/edits/assets`, { recursive: true });
            await writeFile(`${root}/public/edits/assets/${file}.tmp`, Buffer.concat(parts));
            await rename(`${root}/public/edits/assets/${file}.tmp`, `${root}/public/edits/assets/${file}`);
            res.setHeader('content-type', 'application/json');
            res.statusCode = 200; res.end(JSON.stringify({ file, bytes: n }));
          } catch (e) {
            res.statusCode = 500; res.end(String(e));
          }
        });
      });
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
