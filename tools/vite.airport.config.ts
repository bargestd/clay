// The plane's and the airport's dev server (:5431): the project config with HMR off, so edits made by other sessions in the
// shared tree do not reload pages in the middle of a look-dev run (reload by hand to pick up changes), and its own
// dependency cache, so the other dev servers' re-optimisations do not swap chunks under its pages. It also takes
// look-dev shots from the page (the Browser pane reaches only this origin): POST /__shot/<name>.jpg with the canvas's
// data URL as the body saves it in $SHOT_DIR (no SHOT_DIR, no endpoint).
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, mergeConfig, type Plugin } from 'vite';
import base from '../vite.config.ts';

const shotDir = process.env.SHOT_DIR;
const shots: Plugin = {
  name: 'plane-shots',
  configureServer(server) {
    // (this server is for the small page alone: its front page would be the whole game)
    server.middlewares.use((req, res, next) => {
      if ((req.url ?? '').split('?')[0] !== '/') { next(); return; }
      res.statusCode = 302; res.setHeader('Location', '/playground/plane.html'); res.end();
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

// (the project config may be a function of the command: it is called with this one's env before merging)
export default defineConfig((env) => mergeConfig(typeof base === "function" ? base(env) : base, {
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-plane',
  server: { hmr: false },
  plugins: [shots],
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut', 'react', 'react-dom/client', 'react/jsx-runtime', 'zustand', 'zustand/react/shallow', 'lucide-react'] },
}));
