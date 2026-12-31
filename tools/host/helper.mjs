// What clay-host (wasm/clay-host) has not taken over yet: the addresses that start the city's own tools (the roads' bake, the cars, the
// hair, Blender, the live road preview, Adam's Wardrobe) and the graphs' compiler, which is the game's own TypeScript. clay-host starts
// this the first time one is asked for, passes those requests on with a key only it has, and holds this program's standard input: when
// clay-host ends, however it ends, so does this.
import { readFile } from 'node:fs/promises';
import { serveAlone } from './shim.mjs';

// (the folder clay-host was given, not the one this file is in: they may differ)
const root = process.cwd(), key = process.env.CLAY_HELPER_KEY;
delete process.env.CLAY_HELPER_KEY;
if (!key) { console.error('clay-host starts this, not a person'); process.exit(2); }
const said = console.log;
console.log = (...a) => console.error(...a);
const [{ worldEdits }, { gameGraphs }, { hairTool }, { roadLive }, { adam }] = await Promise.all(['world', 'graphs', 'hair', 'roadlive', 'adam'].map((f) => import(`../vite.${f}.ts`)));
// (the list of the roads that are baked: worldEdits answers while a bake holds it, the file does the rest of the time)
const live = { configureServer: (s) => void s.middlewares.use('/data/v1/ways-baked.json', (_q, res, next) => readFile(`${root}/public/data/v1/ways-baked.json`).then((t) => { res.setHeader('content-type', 'application/json'); res.setHeader('Cache-Control', 'no-cache'); res.end(t); }, next)) };
const http = await serveAlone(root, [worldEdits(root), gameGraphs(root), hairTool(`${root}/`), roadLive(root), adam(), live], {
  admit: (req) => req.headers['x-clay-helper'] === key,
  heads: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin' },
});
process.stdin.resume();
process.stdin.on('end', () => { http.close(); http.closeAllConnections(); setTimeout(() => process.exit(0), 200); });
said(`clay-helper ${http.address().port}`);
