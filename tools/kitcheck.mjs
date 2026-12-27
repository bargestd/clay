// The engine's kit (src/game/kit, src/workers/kit.ts) in a running game: saved and loaded, started at a place, the
// physics' shapes, areas, tables, panels, a graph watched and stopped, on a playground page (seconds to load), against a
// dev server. About half a minute.
//   node tools/kitcheck.mjs [--base=http://localhost:5173] [--page=foot] [--shots=dir]
import { launchGpuBrowser } from './lib.mjs';

const args = process.argv.slice(2), opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://localhost:5173'), shots = opt('shots', ''), browser = await launchGpuBrowser();
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const step = async (name, f) => { try { await f(); } catch (e) { check(false, `${name}: ${String(e.message ?? e).split('\n').slice(0, 3).join(' ')}`); } };
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => check(false, `page error: ${(e.stack ?? e.message).slice(0, 500)}`));
  page.on('console', (m) => { if (m.type() === 'error') check(false, `console: ${m.text().slice(0, 300)}`); });
  await page.goto(`${base}/playground/${opt('page', 'foot')}.html?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await page.waitForFunction(() => window.__pg?.game?.pg?.last, null, { timeout: 60000, polling: 200 });
  await page.waitForTimeout(1500);
  const shot = (n) => (shots ? page.screenshot({ path: `${shots}/kit-${n}.png` }) : null);
  const where = () => page.evaluate(() => { const w = new Float32Array(3); return window.__pg.game.where(w) ? [...w] : null; });
  const near = (a, b, d) => !!a && Math.hypot(a[0] - b[0], a[2] - b[2]) < d;
  const run = (f, ...a) => page.evaluate(f, a);
  let from;

  await step('place', async () => {
    const w = await run(() => { const w = new Float32Array(3); window.__pg.game.where(w); return [...w]; });
    from = w;
    await run(([w]) => window.__pg.game.kit.place({ x: w[0] + 6, y: null, z: w[1] + 4, heading: 1 }), w); await page.waitForTimeout(1500);
    const n = await where(); check(Math.hypot(n[0] - w[0] - 6, n[1] - w[1] - 4) < 1, `started at a place (${n.map((x) => x.toFixed(1))})`);
  });
  await step('areas', async () => {
    const said = await run(async () => {
      const g = window.__pg.game, w = new Float32Array(3), said = []; g.where(w);
      const off = g.kit.onArea((n, i, p) => said.push(`${n} ${i ? 'in' : 'out'}${p ? ' player' : ''}`)), x = w[0] + 8, y = -w[1];
      g.kit.setAreas([{ id: 'a', name: 'Yard', ring: [[x - 3, y - 3], [x + 3, y - 3], [x + 3, y + 3], [x - 3, y + 3]], who: { player: true, people: false, vehicles: false }, low: -50, high: 50 }], () => 0);
      await new Promise((r) => setTimeout(r, 500)); const before = said.length;
      g.kit.place({ x, y: null, z: w[1], heading: 0 }); await new Promise((r) => setTimeout(r, 1500));
      g.kit.place({ x: w[0], y: null, z: w[1], heading: 0 }); await new Promise((r) => setTimeout(r, 1500));
      off(); g.kit.setAreas([], () => 0); return { said, before };
    });
    check(said.before === 0 && said.said.join() === 'Yard in player,Yard out player', `an area notices the player (${said.said.join(', ')})`);
  });
  await step('save', async () => {
    const w = await where(), why = await run(() => window.__pg.game.kit.save('kitcheck', true));
    await run(([w]) => window.__pg.game.kit.place({ x: w[0] + 9, y: null, z: w[1], heading: 0 }), w); await page.waitForTimeout(1200);
    const away = await where(); await run(() => window.__pg.game.kit.load('kitcheck')); await page.waitForTimeout(1500);
    const back = await where(); check(why === null && Math.abs(away[0] - w[0]) > 5 && Math.hypot(back[0] - w[0], back[1] - w[1]) < 0.6, `saved, moved off, loaded back (${why ?? ''} ${away.map((x) => x.toFixed(1))} -> ${back.map((x) => x.toFixed(1))})`);
  });
  await step('shapes', async () => {
    await run(() => window.__pg.game.kit.showShapes(true)); await page.waitForTimeout(700);
    const s = await run(() => window.__pg.game.kit.shapes); check(s.lines > 20, `the physics' shapes: ${s.lines} lines in ${s.ms.toFixed(2)} ms`); await shot('shapes');
    await run(() => window.__pg.game.kit.showShapes(false));
  });
  await step('panel', async () => {
    await run(() => window.__pg.game.kit.show('pause')); await page.waitForSelector('.gs-root .gs-button');
    const t0 = await run(() => window.__pg.game.pg.status?.time ?? 0); await page.waitForTimeout(500); const t1 = await run(() => window.__pg.game.pg.status?.time ?? 0);
    check(t1 - t0 < 0.1, `the game stands still behind a menu (${(t1 - t0).toFixed(2)} s passed)`); await shot('pause');
    await run(() => { window.__pg.game.kit.show('settings'); }); await page.waitForTimeout(300); await shot('settings');
    await run(() => window.__pg.game.kit.closeMenus()); await page.waitForTimeout(500);
    const t2 = await run(() => window.__pg.game.pg.status?.time ?? 0); check(await page.locator('.gs-root').count() === 0 && t2 > t1, 'closed, and the game goes on');
  });
  const tap = async () => { await page.keyboard.down('r'); await page.waitForTimeout(120); await page.keyboard.up('r'); };
  await step('watch', async () => {
    const vars = await run(() => window.__pg.game.kit.vars()), graphs = Object.keys(vars); console.log(`     graphs: ${graphs.join(', ')}`);
    const w = await run(async () => {
      const k = window.__pg.game.kit, words = []; k.watch('vehicle.reset', [], (x) => words.push(x));
      return new Promise((r) => { window.__words = words; r(0); });
    }); void w;
    await tap(); await page.waitForTimeout(800);
    const seen = await run(() => window.__words.flatMap((x) => Object.keys(x.hits))); check(seen.length > 0, `a graph watched: ${[...new Set(seen)].join(', ')}`);
    if (seen.length) {
      await run(([n]) => { window.__words.length = 0; window.__pg.game.kit.watch('vehicle.reset', [n], (x) => window.__words.push(x)); }, seen[0]);
      await tap(); await page.waitForFunction(() => window.__words.some((x) => x.stopped), null, { timeout: 4000 }).catch(() => {});
      check(await run(() => window.__words.some((x) => x.stopped)), `it stops at ${seen[0]}`);
      await run(() => window.__pg.game.kit.go(true)); await page.waitForTimeout(300); console.log(`     one on: ${await run(() => window.__words.at(-1).stopped)}`);
      await run(() => window.__pg.game.kit.watch(null)); await page.waitForTimeout(500);
      const a = await run(() => window.__pg.game.pg.status?.time ?? 0); await page.waitForTimeout(400); check(await run(() => window.__pg.game.pg.status?.time ?? 0) > a, 'and goes on when it is let go');
    }
  });
} finally { await browser.close(); }
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
