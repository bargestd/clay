// The fuel stations on the pumps and workshops page (playground/services.html), headless: each company alone, the pumps close up, all twelve, by day and by night.
//   node tools/fuel/page.mjs <out folder> [--base=http://127.0.0.1:5421] [--companies=boilmax,snail] [--views=whole,pump,...] [--set='{"wear":0.9}'] [--night] [--twelve] [--q=high] [--size=1400x800]
// Nothing is ever written to the project: any request but GET is stopped here.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
const args = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const out = process.argv[2], base = args.base ?? 'http://127.0.0.1:5421', [W, H] = (args.size ?? '1400x800').split('x').map(Number); fs.mkdirSync(out, { recursive: true });
/** from, to (m about the canopy's middle on its ground: along it, up, across it towards the road), field of view */
const VIEWS = {
  whole: [[24, 7, 24], [0, 2.4, 0], 50], other: [[-26, 6, -22], [0, 2.4, 0], 50], front: [[0, 1.7, 30], [0, 3, 0], 50], top: [[2, 46, 26], [0, 0, 0], 50], under: [[-5.5, 1.65, 4.2], [3, 2.6, -1], 62],
  pump: ['pump', 3.1, 0.5], pumpside: ['pump', 2.2, 2.2], nozzle: ['pump', 1.15, 0.55], sign: ['sign', 11], shop: ['shop', 12], shopclose: ['shop', 5], shopback: ['shop', -7], shopend: ['shop', -6, 1.4],
  // (inside: from and to in the shop's own frame, metres from its middle: right as one looks at its front, out of its front, up)
  doorway: ['in', [0, 0.52, 1.65], [0, -0.5, 1.1], 75], aisle: ['in', [-0.36, -0.16, 1.65], [0.3, -0.2, 1.0], 75], till: ['in', [-0.1, 0.22, 1.65], [0.42, 0.25, 1.1], 70], outward: ['in', [0.2, -0.2, 1.65], [-0.05, 1, 1.3], 75], rack: ['in', [-0.2, -0.05, 1.5], [-0.25, -0.5, 1.25], 50],
};
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] }), page = await b.newPage({ viewport: { width: W, height: H } }), faults = [];
page.on('pageerror', (e) => faults.push(String(e).slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error' || /warn/.test(m.type())) faults.push(m.text().slice(0, 300)); });
await page.route('**/*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
await page.goto(`${base}/playground/services.html?ui=0&hold=1&q=${args.q ?? 'high'}${args.qset ? `&qset=${args.qset}` : ''}`, { waitUntil: 'domcontentloaded' });
await page.evaluate(() => window.__sv.ready); await page.waitForTimeout(2500);
// (the card that offers to fill the car stands in front of what is looked at)
await page.evaluate(() => { const hide = () => { for (const e of document.querySelectorAll('body *')) if (!e.children.length && /Hold to fill/.test(e.textContent)) { let q = e; while (q.parentElement && q.parentElement !== document.body && !/fixed|absolute/.test(getComputedStyle(q).position)) q = q.parentElement; q.style.opacity = 0; } }; window.__hide = hide; hide(); });
const shoot = async (name) => { await page.evaluate(() => window.__hide()); const at = path.join(out, `${name}.jpg`); await page.screenshot({ path: at, type: 'jpeg', quality: 90 }); return at; };
const list = (args.companies ?? 'boilmax,subtotal,snail,onestar,bushcat,allegedly,skimps,petrosorry,gulp,zzzen,topup,goodluck').split(','), views = (args.views ?? 'whole,pump').split(',');
if (args.twelve) {
  await page.evaluate((s) => window.__sv.set({ twelve: true, ...s }), JSON.parse(args.set ?? '{}')); if (args.night) await page.evaluate(() => window.__sv.night(true));
  for (const [n, f, t, v] of [['row1', [430, 14, 560], [430, 2, 400], 62], ['row2', [350, 20, 560], [450, 2, 430], 55], ['above', [430, 120, 560], [430, 0, 440], 55]]) { await page.evaluate(async ([a, b2, c]) => { window.__sv.look(a, b2, c, true); for (let i = 0; i < 40; i++) { window.__sv.draw(1, 0.03); await new Promise(requestAnimationFrame); } }, [f, t, v]); await shoot(`twelve-${n}${args.night ? '-night' : ''}`); }
} else for (const c of list) {
  await page.evaluate((s) => window.__sv.set(s), { station: c, ...JSON.parse(args.set ?? '{}') }); if (args.night) await page.evaluate(() => window.__sv.night(true));
  for (const v of views) {
    const said = await page.evaluate(async ([view]) => {
      const S = window.__sv, { row } = S.station, up = S.up(row.x, row.y), a = (row.h * Math.PI) / 180, side = row.t && ((row.t[0] - row.x) * Math.cos(a) - (row.t[1] - row.y) * Math.sin(a)) < 0 ? -1 : 1;
      const at = (u, y, w, o = [row.x, row.y], h = a, s = side) => { const e = o[0] + Math.sin(h) * u + Math.cos(h) * w * s, n = o[1] + Math.cos(h) * u - Math.sin(h) * w * s; return [e, up + y, -n]; };
      let from, to, fov;
      if (Array.isArray(view[0])) { from = at(...view[0]); to = at(...view[1]); fov = view[2]; }
      else if (view[0] === 'pump') { const i = S.places.pumpNear(row.x, row.y, 90), p = S.places.pump(i), s0 = p.stands[0], f = Math.atan2(s0.x - p.x, s0.y - p.y); from = [p.x + Math.sin(f) * view[1] + Math.cos(f) * view[2], up + (view[1] < 2 ? 1.5 : 1.65), -(p.y + Math.cos(f) * view[1] - Math.sin(f) * view[2])]; to = [p.x, up + (view[1] < 2 ? 1.25 : 1.15), -p.y]; fov = 48; }
      else if (view[0] === 'in') { const o = row.s?.slice(1); if (!o) return 'none'; const f = (o[2] * Math.PI) / 180, [w, d] = [o[3], o[4]], p = ([x, y, z]) => [o[0] - Math.cos(f) * x * w + Math.sin(f) * y * d, up + 0.1 + z, -(o[1] + Math.sin(f) * x * w + Math.cos(f) * y * d)]; from = p(view[1]); to = p(view[2]); fov = view[3]; }
      else { const o = view[0] === 'sign' ? row.t : row.s?.slice(1); if (!o) return 'none'; const f = (o[2] * Math.PI) / 180, d = view[1] + (view[0] === 'shop' ? Math.sign(view[1]) * (o[4] / 2) : 0), k = view[2] ?? 0.35; from = [o[0] + Math.sin(f) * d + Math.cos(f) * d * k, up + 1.7, -(o[1] + Math.cos(f) * d - Math.sin(f) * d * k)]; to = [o[0], up + (view[0] === 'sign' ? 3.6 : 1.7), -o[1]]; fov = 50; }
      S.look(from, to, fov, true); for (let i = 0; i < 40; i++) { S.draw(1, 0.03); await new Promise(requestAnimationFrame); }
      return JSON.stringify({ tris: S.station.counted, info: S.info });
    }, [VIEWS[v]]);
    console.log(c, v, said); if (said !== 'none') await shoot(`${c}-${v}${args.night ? '-night' : ''}`);
  }
}
console.log([...new Set(faults)].slice(0, 12).join('\n') || 'no faults'); await b.close();
