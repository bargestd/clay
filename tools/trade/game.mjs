// Selling points looked at in the game: placed through the editor's own code (src/editor/modules/assets.tsx) on a page of
// its own, shot from all round, the game's collision and Properties read back. Nothing is saved: every request but a read
// is refused on this page.
//   node tools/trade/game.mjs <outdir> '<asset>@x,y[;<asset>@x,y...][|<another place>...]' [--q=high] [--set=<qset>] [--night] [--base=http://127.0.0.1:5391]
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const [out, what, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map((a) => a.replace(/^--/, '').split('=')));
const base = opt.base ?? 'http://127.0.0.1:5391';
const places = what.split('|').map((g) => g.split(';').map((s) => { const [a, p] = s.split('@'); return { asset: a, at: p.split(',').map(Number) }; }));
mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser();
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : (console.log('refused', r.request().method(), r.request().url()), r.abort())));
  page.on('pageerror', (e) => { console.error('page error:', e.message); bad++; });
  page.on('console', (m) => { if (m.type() === 'error') { console.error('error:', m.text().slice(0, 900)); bad++; } });
  const set = ['sounds:0', 'engineVoices:0', 'sfxVoices:0', opt.set].filter(Boolean).join(',');
  await page.goto(`${base}/tools/look/run.html?q=${opt.q ?? 'high'}&qset=${set}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 240000, polling: 500 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => !!window.__accra.editor, null, { timeout: 120000 });
  let placed = 0;
  const look = async (v) => {
    await page.evaluate(([x, y, agl, hd, p]) => window.__accra.look(x, y, agl, hd, p), v);
    await page.evaluate(() => window.__accra.idle(60000));
  };
  const shoot = async (name) => {
    const u = await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res(document.getElementById('c').toDataURL('image/jpeg', 0.9))))));
    writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
  };
  for (const [k, list] of places.entries()) {
    const [x0, y0] = list[0].at;
    await look([x0, y0 - 8, 1.7, 0, -4]);
    await page.evaluate(async (items) => {
      const a = window.__accra;
      await a.editor.setOpen(true);
      const m = await import('/src/editor/modules/assets.tsx');
      for (const { asset, at } of items) m.placeAsset('asset:' + asset, [at[0], 0, -at[1]]);
      await a.editor.setOpen(false);
    }, list);
    await page.waitForFunction((n) => window.__accra.trade.total >= n, placed += list.length, { timeout: 60000 });
    console.log(JSON.stringify(await page.evaluate(() => { const t = window.__accra.trade; return { total: t.total, shown: [...t.shown], draws: t.draws, solids: [...t.solid()].map((v) => +v.toFixed(2)) }; })));
    const ring = (d, agl, pitch) => [0, 90, 180, 270].map((h) => [x0 - Math.sin(h * Math.PI / 180) * d, y0 - Math.cos(h * Math.PI / 180) * d, agl, h, pitch]);
    const views = { ...Object.fromEntries(ring(5, 1.7, 0).map((v, i) => [`eye-${'nesw'[i]}`, v])), ...Object.fromEntries(ring(16, 6, -18).map((v, i) => [`mid-${'nesw'[i]}`, v])),
      down: [x0, y0, 14, 0, -89.9], far: [x0, y0 - 70, 2.5, 0, -1], below: [x0, y0 - 1.6, 0.5, 0, 50] };
    for (const [n, v] of Object.entries(views)) { await look(v); await shoot(`${k}-${n}`); }
    console.log(Object.keys(views).length, 'views in', out);
  }
} finally {
  await browser.close();
}
process.exit(bad ? 1 : 0);
