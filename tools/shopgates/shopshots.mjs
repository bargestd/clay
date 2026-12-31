// Look-dev of the shop gates (src/render/shopGates.ts, src/render/kit/shopGates.ts): the shopfronts of a street of
// mixed and market buildings, photographed from the pavement in front of them (each kind, shut and open, where the
// street has them), by day and with --night. Runs against a dev server; nothing is saved but the pictures.
//   node tools/shopgates/shopshots.mjs [--base=http://127.0.0.1:5193/] [--out=<dir>] [--q=high] [--x= --y=] [--n=8] [--night] [--hero]
import { mkdir } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = args.out ? (isAbsolute(args.out) ? args.out : join(ROOT, args.out)) : join(ROOT, 'docs/screens/shopgates');
await mkdir(out, { recursive: true });
/** a street of shops (Kaneshie by default) */
const C = [Number(args.x ?? 1452), Number(args.y ?? -6845)];
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.night ? '&night=1' : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.evaluate(([x, y]) => window.__accra.look(x, y, 2, 0, 0), C);
  await page.evaluate(() => window.__accra.idle(120000));
  await page.waitForTimeout(3000);
  // the gates loaded round here: one of each archetype at the near level (kind x shut/open), nearest first
  const picks = await page.evaluate(([cx, cy, hero]) => {
    const seen = new Map();
    // (the gates as the street's props carry them: type 31, its place, its heading, its variant's bits as src/render/shopGates.ts reads them)
    for (const r of window.__accra.poles.props.chunks.values()) for (let i = 0; i < r.length; i += 6) {
      if (r[i] !== 31) continue;
      const v = r[i + 5] | 0, kind = v & 7, hc = (v >> 11) & 31, hs = (hc ? 2 + hc * 0.1 : 2.41) / 2.41;
      // (--hero: the route streets' authored shops only, their openings taller than the city's)
      if (hero && hs < 1.05) continue;
      const d = Math.hypot(r[i + 1] - cx, r[i + 2] - cy), a = kind * 2 + (v & 8 ? 1 : 0);
      if (!seen.has(a) || seen.get(a).d > d) seen.set(a, { x: r[i + 1], y: r[i + 2], h: r[i + 4], w: ((v >> 4) & 127) / 20, a, d, hs });
    }
    return [...seen.values()].sort((p, q) => p.a - q.a);
  }, [...C, !!args.hero]);
  console.log('archetypes near:', picks.map((p) => `${p.a}@${p.d.toFixed(0)}m`).join(' '));
  for (const p of picks.slice(0, Number(args.n ?? 10))) {
    const fx = Math.sin(p.h), fy = Math.cos(p.h);
    // on the pavement 5 m out from the shopfront, a little to its side, eye height
    const x = p.x + fx * 5 + fy * 1.2, y = p.y + fy * 5 - fx * 1.2;
    const hd = (Math.atan2(p.x - x, p.y - y) * 180) / Math.PI;
    await page.evaluate(([x, y, hd]) => window.__accra.look(x, y, 1.6, hd, -2), [x, y, hd]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1500);
    const kind = ['perforated', 'shutter', 'glass', 'grille', 'ribbed'][Math.floor(p.a / 4)], open = (p.a >> 1) % 2 ? 'open' : 'shut';
    await page.screenshot({ path: join(out, `${args.hero ? 'hero-' : ''}${kind}-${open}${args.night ? '-night' : ''}.jpg`), type: 'jpeg', quality: 88 });
    console.log(kind, open, `${p.w.toFixed(2)} m wide, ${(p.hs * 2.41).toFixed(2)} m high`, 'near/far', await page.evaluate(() => window.__accra.shopGates.shown.join('/')));
  }
} finally {
  await browser.close();
}
