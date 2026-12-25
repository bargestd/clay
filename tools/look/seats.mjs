// Whoever sits in a craft, looked at close to in every seat she has, in the FULL game at Labadi, silent, in a browser without a window.
//   tools/look/turn.sh run craft node tools/look/seats.mjs --q=high [--kind=0,6,7] [--helm] [--wasm=<folder>]
// --helm: her helm only, and six views close round the hand that steers (from ahead and from above: from the side a hand beside a tiller looks as if on it).
// --wasm: the physics' and the sea's builds from <folder>/phys and <folder>/sea in place of src/wasm's (a change looked at before it is everybody's).
// The seats are read out of wasm/accra-sea/src/craft_table.rs. Pictures: docs/screens/look/craft-seats/<preset>_<kind>_<seat>_<view>.jpg (git-ignored).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { ROOT } from '../lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), arg = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
if (process.env.ACCRA_TURN !== '1') { console.error('no page opened: run it in a turn, tools/look/turn.sh run craft <command...>'); process.exit(75); }
const Q = arg('q', 'high'), KINDS = arg('kind', '0').split(',').map(Number), WASM = arg('wasm', '');
/** what the steering hand holds, about: the tiller's grip, the wheel (craft_table.rs) */
const HELM = args.includes('--helm'), HANDS = { 0: [-4.96, 1.11, 0.85], 4: [0.33, 1.01, 0], 5: null, 6: [-5.36, 1.43, 1.02], 7: [-6.86, 1.78, 1.2], 8: [1.19, 1.98, -0.41] };
const table = readFileSync(join(ROOT, 'wasm/accra-sea/src/craft_table.rs'), 'utf8').split(/^\s*seats: &\[/m).slice(1).map((s) => s.slice(0, s.indexOf('climbs:')));
const N = '(-?[\\d.]+)', SEATS = KINDS.map((k) => [...table[{ 0: 0, 4: 1, 5: 2, 6: 3, 7: 4, 8: 5 }[k]].matchAll(new RegExp(`at: \\[${N}, ${N}, ${N}\\]|thwart\\(Does::\\w+, ${N}, ${N}, ${N},|bench\\(${N}, ${N}, ${N},|helm\\(\\[${N}, ${N}, ${N}\\]`, 'g'))].map((m) => m.slice(1).filter((v) => v !== undefined).map(Number)));
const stop = setTimeout(() => { console.log('out of time'); process.exit(1); }, 285000);
const WORKER = "} else if (m.type === 'craft') {";
/** other builds of two crates, served where src/wasm's are asked for */
const built = { name: 'look-built', enforce: 'pre',
  load(id) { const m = WASM && /\/src\/wasm\/((?:phys|sea)\/\w+\.js)/.exec(id); return m ? readFileSync(join(WASM, m[1]), 'utf8') : null; },
  configureServer(s) { s.middlewares.use((q, a, next) => {
    const m = WASM && /\/src\/wasm\/((?:phys|sea)\/\w+\.wasm)/.exec(q.url);
    if (!m) return next();
    a.setHeader('Content-Type', 'application/wasm'); a.end(readFileSync(join(WASM, m[1])));
  }); } };
/** the game's worker with one message more: the player into any seat of the craft the page put there, and how they sit */
const seat = { name: 'look-seat', enforce: 'pre', transform(code, id) {
  if (!/game\.worker\.ts/.test(id)) return null;
  if (!code.includes(WORKER) || !code.includes('game?.craft_put(')) throw new Error('game.worker.ts has changed: tools/look/seats.mjs no longer finds its place in it');
  return code.replace('game?.craft_put(', '(globalThis as any).lookSlot = game?.craft_put(').replace(WORKER, `} else if ((m as any).type === 'look-seat') {
    const n = (m as any).seat as number;
    if (game && n >= 0) game.craft_board(game.player(), (globalThis as any).lookSlot, n, false);
    const sat = game?.pg_craft_gap() ?? false;
    ((globalThis as any).lookLine ??= new BroadcastChannel('look-seat')).postMessage({ doing: game?.craft_doing() ?? -1, gap: sat ? [0, 1, 2, 3].map((i) => game!.scratch(i)) : [] });
  ${WORKER}`);
} };
const vite = await createServer({ root: ROOT, configFile: join(ROOT, 'tools/vite.look.config.ts'), cacheDir: 'node_modules/.vite-craft-seats', logLevel: 'error', optimizeDeps: { entries: ['index.html'] }, plugins: [built, seat], server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null } });
await vite.listen();
const open = () => chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--mute-audio'] });
let bad = 0, browser = await open();
try {
  const t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(0);
  // (a browser for each: the game keeps a craft that was put there. Again if the Mac's network changed as it loaded: the browser drops what it was fetching)
  for (let i = 0, tries = 0; i < KINDS.length; i++) {
    const kind = KINDS[i];
    let cut = false;
    if (i || tries) { await browser.close(); browser = await open(); }
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', (e) => { bad++; console.log('page error', e.message.slice(0, 400)); });
    page.on('console', (m) => { if (m.text().includes('ERR_NETWORK_CHANGED')) cut = true; if (m.type() === 'error' && !cut && ++bad < 8) console.log('page:', m.text().slice(0, 500)); });
    await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/?q=${Q}&game=1&ui=0&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5570,-0.1410,40,165,-20`, { timeout: 60000 });
    await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 150000, polling: 250 });
    await page.evaluate(async () => { window.G = await import('/tools/look/seats.ts'); await G.ready(); });
    if (cut && tries++ < 3) { console.log('the network changed: again'); i--; continue; }
    console.log(`${Q}, kind ${kind}: ready in ${secs()} s; seats`, JSON.stringify(SEATS[i]));
    for (const r of await page.evaluate(([p, k, s, h]) => G.sit(p, k, s, h), [`${Q}_${kind}_`, kind, HELM ? SEATS[i].slice(0, 1) : SEATS[i], HELM ? HANDS[kind] : null])) console.log(JSON.stringify(r));
  }
  console.log(`${secs()} s`);
} catch (e) { bad++; console.log('failed', String(e.message ?? e).slice(0, 900)); } finally {
  clearTimeout(stop);
  for (const p of browser.contexts().flatMap((c) => c.pages())) await p.evaluate(() => location.replace('about:blank')).catch(() => {});
  await browser.close(); await vite.close();
}
process.exit(bad ? 1 : 0);
