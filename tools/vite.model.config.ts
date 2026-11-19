// The model editor session's dev server (:5291): the project config with HMR off (other sessions' edits in the shared
// tree do not reload a page in the middle of a check; reload by hand to pick up changes), its own dependency cache, and
// the look check's POST /__shot/<folder>/<name>.jpg (a canvas's data URL saved under docs/screens/look, git-ignored).
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, mergeConfig, type Plugin } from 'vite';
import base from '../vite.config.ts';

const shotDir = process.env.SHOT_DIR || new URL('../docs/screens/look', import.meta.url).pathname;
const shots: Plugin = {
  name: 'look-shots',
  configureServer(server) {
    server.middlewares.use('/__shot/', (req, res) => {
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

export default defineConfig((env) => mergeConfig(typeof base === 'function' ? base(env) : base, {
  root: new URL('..', import.meta.url).pathname,
  cacheDir: 'node_modules/.vite-model',
  server: { hmr: false },
  plugins: [shots],
  optimizeDeps: { include: ['three', 'postprocessing', 'n8ao', 'earcut', 'react', 'react-dom/client', 'react/jsx-runtime', 'zustand', 'zustand/react/shallow', 'lucide-react'] },
}));
