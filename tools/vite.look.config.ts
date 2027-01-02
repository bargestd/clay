// The look check's server (.claude/skills/look-check): the game with no hot reload (a page that reloads while other
// sessions edit the tree cuts a ring of shots short) and POST /__shot/<name>.jpg, the canvas's data URL as the body,
// saved in $SHOT_DIR (default docs/screens/look, git-ignored). tools/look/ring.ts drives the camera and posts here.
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, mergeConfig, type Plugin } from 'vite';
import base from '../vite.config.ts';
import { carNumbers } from './vite.cars';

const shotDir = process.env.SHOT_DIR || new URL('../docs/screens/look', import.meta.url).pathname;
const shots: Plugin = {
  name: 'look-shots',
  configureServer(server) {
    server.middlewares.use('/__shot/', (req, res) => {
      // (<name>.jpg, or <folder>/<name>.jpg: one folder a site)
      const name = decodeURIComponent((req.url ?? '').split('?')[0]).replace(/^\/+/, '');
      if (req.method !== 'POST' || !/^([\w-]+\/)?[\w.-]+\.(jpg|png)$/.test(name) || name.includes('..')) { res.statusCode = 400; res.end(); return; }
      const parts: Buffer[] = [];
      req.on('data', (c: Buffer) => parts.push(c));
      req.on('end', () => {
        const body = Buffer.concat(parts).toString();
        fs.mkdirSync(path.dirname(path.join(shotDir, name)), { recursive: true });
        fs.writeFileSync(path.join(shotDir, name), Buffer.from(body.slice(body.indexOf(',') + 1), 'base64'));
        res.end('ok');
      });
    });
  },
};

// (the project config may be a function of the command: it is called with this one's env before merging)
export default defineConfig((env) => mergeConfig(typeof base === "function" ? base(env) : base, {
  root: new URL('..', import.meta.url).pathname,
  cacheDir: `node_modules/.vite-look${process.env.LOOK_CACHE ?? ''}`, // (two of these servers at once each need their own: one rebuilding it leaves the other's page with dead links)
  server: { hmr: false },
  plugins: [shots, carNumbers(new URL('..', import.meta.url).pathname.replace(/\/$/, ''))],
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut', 'react', 'react-dom/client', 'react/jsx-runtime', 'zustand', 'zustand/react/shallow', 'lucide-react'] },
}));
