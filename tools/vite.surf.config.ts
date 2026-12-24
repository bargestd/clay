// The sea session's dev server (:5401, docs/research/sea-shore/CONTRACT.md) for playground/surf.html: the project config
// with HMR off, so edits other sessions make in the shared tree do not reload the page in the middle of a run, and its
// own dependency cache. It also takes shots from the page: POST /__shot/<name>.jpg|png with the canvas's data URL as the
// body saves it in $SHOT_DIR (no SHOT_DIR, no endpoint).
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, mergeConfig, type Plugin } from 'vite';
import base from '../vite.config.ts';

const shotDir = process.env.SHOT_DIR;
const shots: Plugin = {
  name: 'surf-shots',
  configureServer(server) {
    // (the preview tool opens a server's root, which is the whole game: here the root is the surf page, so the game is
    // never loaded by a server meant for one page)
    server.middlewares.use((req, res, next) => {
      if ((req.url ?? '').split('?')[0] !== '/') { next(); return; }
      res.statusCode = 302;
      res.setHeader('Location', '/playground/surf.html?hold=1&ui=1');
      res.end();
    });
    if (!shotDir) return;
    server.middlewares.use('/__shot/', (req, res) => {
      const name = path.basename((req.url ?? '').split('?')[0]);
      if (req.method !== 'POST' || !/^[\w.-]+\.(jpg|png)$/.test(name)) { res.statusCode = 400; res.end(); return; }
      const parts: Buffer[] = [];
      req.on('data', (c: Buffer) => parts.push(c));
      req.on('end', () => {
        const body = Buffer.concat(parts).toString();
        fs.mkdirSync(shotDir, { recursive: true });
        fs.writeFileSync(path.join(shotDir, name), Buffer.from(body.slice(body.indexOf(',') + 1), 'base64'));
        res.end('ok');
      });
    });
  },
};

export default defineConfig((env) => mergeConfig(typeof base === 'function' ? base(env) : base, {
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-surf',
  server: { hmr: false },
  plugins: [shots],
  // (only this page is read for its imports, not every page of the tree)
  optimizeDeps: { entries: ['playground/surf.html'], include: ['three', 'postprocessing', 'n8ao', 'earcut', 'react', 'react-dom/client', 'react/jsx-runtime', 'zustand', 'zustand/react/shallow', 'lucide-react'] },
}));
