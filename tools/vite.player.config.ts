// The page every exported game opens with (play.html, src/player), into dist-player/. Its addresses are all beside itself, so that a
// game may be put in any folder of any web server. What an export adds to it: wasm/clay-host/src/export.rs. npm run build:player
import { defineConfig, mergeConfig } from 'vite';

process.env.EDITOR = '0';
const { default: base } = await import('../vite.config.ts'), root = new URL('..', import.meta.url).pathname;

export default defineConfig(mergeConfig(base as object, {
  root, base: './',
  build: { outDir: `${root}dist-player`, emptyOutDir: true, copyPublicDir: false, sourcemap: false, license: { fileName: 'licences.md' }, rollupOptions: { input: { play: `${root}play.html` } } },
}));
