// The street's cars counted in the game: which are in the picture, which show, and the triangles spent on the rest.
//   node tools/occlusion/cars.mjs <outdir> [--base=http://127.0.0.1:5183] [--q=high] [--views=a1,nh,ring] [--own=x,y,height,heading,pitch,fov]
//        [--set=<qset>] [--url=<more of the query>] [--night]
// It starts its own browser (one page at a time on this machine) against a dev server that is already running, counts and
// takes pictures, and times nothing: no number here is a frame time. What asks the graphics card is tools/occlusion/carcheck.js.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

/** x, y, height over the ground (or `z` and the height itself), heading, pitch, field of view (62 is the game's own) */
export const VIEWS = {
  a1: [9799.678, -5044.618, 'z6.357', 358.0, -5.7, 50],            // a beach bar's fridge at arm's length
  nh: [9733.802, -5067.816, 'z5.900', 4.9, -40.6, 50],             // behind another bar's counter, looking down
  f3: [8827.984, -5299.594, 'z3.059', 332.3, -2.6, 50],
  cw: [9860.442, -5041.657, 'z5.685', 37.0, -5.4, 50],
  ring: [1089.5, -4326.9, 1.7, 77, -3, 62],                        // Ring Road Central (tools/street.mjs)
  oxford: [4215.55, -5435.66, 1.7, 190, -4, 62],                   // Oxford Street, Osu
  knave: [699.61, -5252.52, 1.7, 163, -4, 62],                     // Kwame Nkrumah Avenue
  mway: [8526.7, 2755, 1.7, 68, -3, 62],                            // the motorway, eastwards
  sand: [9716, -5103.5, 1.7, 82, -5, 62],                           // Laboma beach's sand, along the line its quads are ridden
};

export const options = (rest) => Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=')]; }));

/** the longest straight of road that begins within `within` metres of a view (nowhere more than 1.2 m off the line between its ends): where it
 *  begins, its heading (degrees from north), its length (public/data/v1/ways-edit.json: a way's first point, then steps) */
export function straight(v, within = 900) {
  const W = JSON.parse(readFileSync(new URL('../../public/data/v1/ways-edit.json', import.meta.url), 'utf8'));
  let best = { long: 0 };
  for (const r of W.ways) {
    const p = r[9], a = [[p[0] * W.q, p[1] * W.q]];
    for (let i = 2; i < p.length; i += 2) a.push([a.at(-1)[0] + p[i] * W.q, a.at(-1)[1] + p[i + 1] * W.q]);
    a.forEach(([x, y], i) => {
      if (Math.hypot(x - v[0], y - v[1]) > within) return;
      for (let j = i + 1; j < a.length; j++) {
        const dx = a[j][0] - x, dy = a[j][1] - y, l = Math.hypot(dx, dy) || 1e-3;
        if (a.slice(i, j).some(([px, py]) => Math.abs((px - x) * dy - (py - y) * dx) / l > 1.2)) break;
        if (l > best.long) best = { long: l, x, y, hd: (Math.atan2(dx, dy) * 180) / Math.PI };
      }
    });
  }
  return best;
}

/** the game opened on the look check's page, silent, saving nothing, with the cars' checker in it */
export async function openGame(opt) {
  const browser = await launchGpuBrowser(), [width, height] = (opt.size ?? '1280x800').split('x').map(Number);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const bad = [];
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  page.on('pageerror', (e) => { console.error('page error:', e.message); bad.push(e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { console.error('console error:', m.text().slice(0, 600)); bad.push(m.text().slice(0, 200)); } });
  // (a copy of the walls the occlusion worker is given, so that the page can ask them too)
  await page.addInitScript(() => {
    window.__walls = new Map();
    if (!location.pathname.endsWith('run.html')) return;
    import('/src/render/occlusion.ts').then(({ occlusion: o }) => {
      const add = o.addChunk.bind(o), rm = o.removeChunk.bind(o);
      o.addChunk = (k, ox, oy, d) => { if (d?.length) window.__walls.set(k, [ox, oy, d.slice()]); add(k, ox, oy, d); };
      o.removeChunk = (k) => { window.__walls.delete(k); rm(k); };
    }).catch(() => {});
  });
  const set = ['sounds:0', 'engineVoices:0', 'sfxVoices:0', opt.set].filter(Boolean).join(',');
  await page.goto(`${opt.base ?? 'http://127.0.0.1:5183'}/tools/look/run.html?harness=1${'night' in opt ? '&night=1' : ''}&q=${opt.q ?? 'high'}&qset=${set}${opt.url ? `&${opt.url}` : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 300000, polling: 500 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.life?.ready, null, { timeout: 180000, polling: 500 });
  await page.evaluate(() => import('/tools/occlusion/carcheck.js').then(() => 0));
  return { browser, page, bad };
}

/** the camera at a view, everything streamed in, and the traffic round it filled up (no more cars for `still` ms: less will do from one view of a
 *  place to the next) */
export async function goTo(page, v, idle = 30000, still = 1500) {
  const t0 = Date.now();
  await page.evaluate(([x, y, h, hd, p, fov]) => { const A = window.__accra; A.look(x, y, typeof h === 'string' ? Number(h.slice(1)) - A.groundAt(x, y) : h, hd, p); A.setFov(fov); }, v);
  const settled = await page.evaluate((ms) => window.__accra.idle(ms), idle);
  const n = await page.evaluate(async (still) => {
    const A = window.__accra; let best = 0, since = performance.now(); const t0 = since;
    while (performance.now() - since < still && performance.now() - t0 < 20000) {
      await new Promise((r) => setTimeout(r, 100));
      const n = A.life.stats().vehicles;
      if (n > best) { best = n; since = performance.now(); }
    }
    return A.life.stats().vehicles;
  }, still);
  return { settled, vehicles: n, s: (Date.now() - t0) / 1000 };
}
const jpeg = (u) => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64');

if (import.meta.url === `file://${process.argv[1]}`) {
  const [out, ...rest] = process.argv.slice(2), opt = options(rest);
  mkdirSync(out, { recursive: true });
  if (opt.own) VIEWS.own = opt.own.split(',').map(Number);          // (a view of one's own: x, y, height over the ground, heading, pitch, field of view)
  const names = (opt.views ?? (opt.own ? 'own' : 'a1,nh,f3,cw,ring,oxford,knave')).split(',');
  const t0 = Date.now(), { browser, page, bad } = await openGame(opt);
  console.log(`${opt.q ?? 'high'}: the game open after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  try {
    for (const name of names) {
      const t1 = Date.now();
      let at = await goTo(page, VIEWS[name], Number(opt.idle ?? 30000));
      if (!at.settled) at = await goTo(page, VIEWS[name], Number(opt.idle ?? 30000));   // (the first view waits for the whole place to stream in)
      writeFileSync(`${out}/${name}.jpg`, jpeg(await page.evaluate(() => window.__cars.shot())));
      const by = await page.evaluate(() => window.__cars.byName());
      const c = await page.evaluate(() => window.__cars.census());
      const p = await page.evaluate(() => window.__cars.people());
      writeFileSync(`${out}/${name}.json`, JSON.stringify({ at, by, census: c, people: p, stats: await page.evaluate(() => { const s = window.__accra.stats(); return { calls: s.calls, tris: s.tris, life: s.life, occlusion: s.occlusion }; }) }));
      const all = Object.values(by).reduce((s, [t]) => s + t, 0);
      console.log(`${opt.q ?? 'high'} ${name}  ${at.settled ? '' : '(still loading) '}all ${(all / 1e6).toFixed(2)} M  cars ${JSON.stringify(c.count)}${c.bin === undefined ? '' : `  turned bin ${c.bin}`}${c.solid ? `  walls ${JSON.stringify(c.solid)}` : ''}  in the picture and not drawn ${c.gone}${c.shone ? ` (${c.shone} of them shadows that used to shine through a wall)` : ''}, showing and not drawn ${c.lost}`);
      if (c.lost) bad.push(`${name}: ${c.lost} showing, not drawn`);
      const t = { now: 0, view: 0, viewOwn: 0, walls15: 0, walls03: 0, truth: 0 };
      for (const [fam, s] of Object.entries(c.sums)) { for (const k in t) t[k] += s[k]; console.log(`   ${fam.padEnd(16)} n ${String(s.n).padStart(4)}  ${['now', 'view', 'viewOwn', 'walls15', 'walls03', 'truth'].map((k) => `${k} ${(s[k] / 1000).toFixed(1)}k`).join('  ')}`); }
      console.log(`   ${'together'.padEnd(16)}         ${Object.entries(t).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}k`).join('  ')}`);
      // (how many of the vehicles' records the pressed grass and the leaves go through: StreetLife.nearVehicles)
      const near = await page.evaluate(() => {
        const l = window.__accra.life, f = l.kit.snapshot(), c = l.o.camera.position, o = l.group.position;
        if (!l.nearVehicles) return null;
        // (the nearest of those they leave out: past the corner of the pressed grass's map, or it would be missed)
        const n = l.nearVehicles(f, l.o.q.grassPress * Math.SQRT2); let d = Infinity;
        for (let i = n; i < f[11]; i++) { const k = (f[10] + i * 3) * 4; d = Math.min(d, Math.hypot(f[k + 4] + o.x - c.x, f[k + 6] + o.z - c.z)); }
        return `${n} of ${f[11]} records, the nearest left out ${d === Infinity ? 'none' : `${d.toFixed(0)} m off`} (the pressed grass goes ${(l.o.q.grassPress * Math.SQRT2).toFixed(0)} m at most, the leaves ${l.o.q.leafReach})${n && d < l.o.q.grassPress * Math.SQRT2 ? '   <-- WRONG' : ''}`;
      });
      if (near) console.log(`   near by: ${near}`);
      console.log(`   people ${JSON.stringify(p)}   (${((Date.now() - t1) / 1000).toFixed(0)} s, ${at.s.toFixed(0)} of them getting there)`);
    }
  } finally {
    await browser.close();
  }
  process.exit(bad.length ? 1 : 0);
}
