// The editor built for clay-host (wasm/clay-host, docs/research/studio D2): the city's page and the projects' (index.html, project.html),
// with the editor in and its Saves going to the server, into dist-editor/. What is in public/ is not copied (2.7 GB): clay-host gives it
// out where it is. npm run build:host
import { defineConfig, mergeConfig } from 'vite';

process.env.EDITOR = '1';
process.env.VITE_SERVED = '1';
const { default: base } = await import('../vite.config.ts'), root = new URL('..', import.meta.url).pathname;

export default defineConfig(mergeConfig(base as object, {
  root,
  build: { outDir: `${root}dist-editor`, emptyOutDir: true, copyPublicDir: false, sourcemap: false, license: { fileName: 'licences.md' }, rollupOptions: { input: { index: `${root}index.html`, project: `${root}project.html` } } },
}));
