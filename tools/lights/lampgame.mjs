// Every kind of lamp put into the city and shot there, by day and by night, from all sides (the dev server on :5411): one row standing on the ground, and
// others put on what a click hits in the first view, as the Light tool does it. Nothing is written.
//   node tools/lights/lampgame.mjs <outdir> [--q=high] [--at=x,y,agl,heading,pitch] [--px='x,y;x,y'] [--night-only] [--kinds=a,b]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const [out, ...rest] = process.argv.slice(2), a = Object.fromEntries(rest.map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || '1']; }));
const q = a.q ?? 'high', at = (a.at ?? '4797,2040,2,10,-3').split(',').map(Number), px = (a.px ?? '').split(';').filter(Boolean).map((s) => s.split(',').map(Number));
mkdirSync(out, { recursive: true });
const t0 = Date.now(), b = await launchGpuBrowser(), p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 }), errs = [];
p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load|WebSocket/.test(m.text())) errs.push(m.text().slice(0, 900)); });
p.on('pageerror', (e) => errs.push(String(e.stack ?? e).slice(0, 700)));
await p.routeWebSocket(/.*/, () => {});
await p.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
try {
  await p.goto(`http://localhost:5411/index.html?q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await p.waitForFunction(() => window.__accra?.editor, null, { timeout: 120000, polling: 250 });
  const shot = async (n) => { await p.waitForTimeout(450); await p.screenshot({ path: `${out}/${q}-${n}.jpg`, type: 'jpeg', quality: 90 }); };
  await p.evaluate(async (v) => { __accra.look(...v); __accra.setNight(false); await __accra.idle(60000); }, at);
  await shot('start');
  const got = await p.evaluate(async ([at, px, kinds]) => {
    const A = __accra, L = A.lights, all = L.kinds().filter((k) => k.sets.lamp && (!kinds || kinds.includes(k.kind))), h = (at[3] * Math.PI) / 180, f = [Math.sin(h), Math.cos(h)], r = [f[1], -f[0]], o = { ground: [], on: [] };
    if (!px.length) all.forEach((k, i) => {
      const s = (i % 8) * 1.6 - 5.6, d = 7 + ((i / 8) | 0) * 3.2, x = at[0] + r[0] * s + f[0] * d, y = at[1] + r[1] * s + f[1] * d, z = A.groundAt(x, y) + (k.sets.mount === 'pole' ? 3 : 1.7);
      const w = L.place([{ id: `g-${k.kind}`, kind: k.kind, at_m: [x, y, z], mount: /torch/.test(k.kind) ? 'fixed' : 'pole', bearing_deg: (at[3] + 180) % 360 }]);
      o.ground.push(...w.refused);
    });
    if (px.length) {
      const { pickPoint } = await import('/src/editor/pick.ts'), { newLight } = await import('/src/editor/modules/lights.tsx');
      px.forEach(([x, y], i) => { const k = all[i % all.length], c = pickPoint(x, y); if (!c) { o.on.push([k.kind, 'nothing there']); return; } const l = newLight(k.kind, [c.x, c.y, c.z]); l.id = `w-${i}`; A.editor.host.lights.quiet(() => A.editor.host.lights.book.put(l)); o.on.push([k.kind, l.mount, l.at_m.map((v) => +v.toFixed(2)), Math.round(l.bearing_deg), Math.round(l.down_deg)]); });
    }
    return o;
  }, [at, px, a.kinds?.split(',') ?? null]);
  console.log(JSON.stringify(got));
  await p.waitForTimeout(1500);
  // the middle of them, and a ring round it
  const mid = await p.evaluate(() => { const l = __accra.lights.list().map((x) => x.at_m); return [0, 1, 2].map((i) => l.reduce((s, x) => s + x[i], 0) / l.length); });
  const ring = a.views ? a.views.split(';').map((s) => { const [n, v] = s.split(':'); return [n, v.split(',').map(Number)]; }) : [['front', at], ...[0, 60, 120, 180, 240, 300].map((h) => { const t = (h * Math.PI) / 180, d = 13; return [`ring${h}`, [mid[0] - Math.sin(t) * d, mid[1] - Math.cos(t) * d, 1.9, h, 0]]; }), ['near', [mid[0], mid[1] - 5, 1.9, 0, 4]], ['up', [mid[0] - 1, mid[1] - 2, 1.7, 20, 38]], ['above', [mid[0], mid[1] - 14, 16, 0, -48]], ['far', [mid[0], mid[1] - 70, 12, 0, -8]]];
  for (const night of a['night-only'] ? [true] : [false, true]) {
    await p.evaluate((n) => __accra.setNight(n), night);
    await p.waitForTimeout(1500);
    for (const [n, v] of ring) { await p.evaluate((v) => __accra.look(...v), v); await shot(`${night ? 'night' : 'day'}-${n}`); }
  }
  console.log(JSON.stringify(await p.evaluate(() => { const L = __accra.editor.host.localLights; return { kept: L.kept, lamps: L.lamps?.drawn, layers: L.lampRoot.layers.mask, hour: __accra.editor.host.hour() }; })), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
} catch (e) { console.log('FAILED', e.message); }
console.log(errs.length ? [...new Set(errs)].slice(0, 6).join('\n---\n') : 'no errors');
await b.close();
