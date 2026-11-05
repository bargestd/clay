// Do the roads lie on the ground, and do wheels and feet stand on the roads? (Kobina, 5 Nov 2026: "a lot of places in
// the city have their roads slightly above ground ... and so you have car, motor bike, bicycle wheels and peoples foots
// sinking below the road onto the ground which is considered the floor".) At each pose, within --r metres:
//   gap   the drawn road surfaces (the road base meshes, roads_*: carriageways, shoulders, aprons; decks and banks more
//         than 0.3 m up left out) against the terrain as drawn there (the terrain mesh's own 7.8 m triangles, their
//         corners from the TerrainSampler, the diagonal top-right to bottom-left): at every vertex and every triangle's
//         centre, metres over (+) or under (-) the ground. A road over the ground shows its edge from low down; one under
//         it has the ground showing through.
//   life  every vehicle and person of the street-life snapshot against the drawn surface under them (the highest road
//         base or street detail triangle within 1.5 m below their height, else the terrain as drawn): + floating, -
//         sunk into it.
//   node tools/roads/flushcheck.mjs --base=http://127.0.0.1:5233/ [--poses=kerb,makola] [--r=120] [--q=high]
//     [--shots=DIR]   (and a picture from each pose's low camera, if it has one, into DIR)
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
/** x, y, agl, heading, pitch (local metres); `low`: a camera at the road's edge, a few centimetres up, for the picture */
const POSES = {
  kerb: { at: [2123.3, -6134.7, 1.8, 22, -4], low: [2123.3, -6134.7, 0.25, 22, -2] },     // Ring Road, Kwame Nkrumah Circle side
  makola: { at: [1452, -6845, 12, 200, -22], low: [1452, -6845, 0.3, 200, -3] },
  junction: { at: [5491, -2573, 24, 20, -30], low: [5478, -2600, 0.3, 25, -2] },
  sigB: { at: [-3244.1, -395.8, 2.2, 54, -6], low: [-3244.1, -395.8, 0.3, 54, -2] },
  sigC: { at: [3523.4, -4334.9, 2.2, 106, -6], low: [3523.4, -4334.9, 0.3, 106, -2] },
  hills: { at: [-2930, 3833, 20, 320, -20], low: [-2930, 3833, 0.4, 320, -3] },             // Tantra Hills: sloping ground
  tabora: { at: [-4728.5, 472.3, 12, 3, -25], low: [-4728.5, 472.3, 0.3, 3, -3] },          // Cash Link, Tabora
};
const want = (args.poses ?? Object.keys(POSES).join(',')).split(',');
const R = Number(args.r ?? 120);
const base = args.base ?? 'http://127.0.0.1:5233/';
if (args.shots) await mkdir(args.shots, { recursive: true });

// (Playwright's own Chromium when it is installed, else the machine's Chrome with the same GPU flags)
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.extra ? '&' + args.extra : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.life?.ready || window.__accra.life?.note, null, { timeout: 120000, polling: 250 });
  for (const id of want) {
    const p = POSES[id];
    if (!p) { console.error('no pose', id); continue; }
    await page.evaluate((q) => window.__accra.look(...q), p.at);
    await page.evaluate(() => window.__accra.idle(120000));
    await page.waitForTimeout(9000);             // (the street life asks for its roads' heights a step or two later)
    const r = await page.evaluate(async ([px, py, rr]) => {
      const { TerrainSampler, MeshGround } = await import('/src/gen/terrainSampler.ts');
      const life = window.__accra.life, t = new TerrainSampler(life.o.terrain);
      // the terrain as drawn: flat on the 7.8 m mesh's triangles (src/render/terrain.ts), as the game's heightfield is
      const drawn = new MeshGround(t, life.o.bed), mesh = (x, y) => drawn.at(x, y);
      let root = life.group;
      while (root.parent) root = root.parent;
      const surf = [], detail = [];
      root.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        if (/^roads_\d/.test(o.name)) surf.push(o);
        else if (/^detail_\d/.test(o.name)) detail.push(o);
      });
      // triangles near the pose, world (east, north, up), binned 2 m for the life queries
      const tris = [], bins = new Map();
      const B = 2, bk = (i, j) => i * 100000 + j;
      const take = (o, kind) => {
        const P = o.geometry.attributes.position.array, I = o.geometry.index.array, m = o.matrixWorld.elements;
        const W = (k) => [P[k * 3] * m[0] + P[k * 3 + 1] * m[4] + P[k * 3 + 2] * m[8] + m[12],
          -(P[k * 3] * m[2] + P[k * 3 + 1] * m[6] + P[k * 3 + 2] * m[10] + m[14]), P[k * 3] * m[1] + P[k * 3 + 1] * m[5] + P[k * 3 + 2] * m[9] + m[13]];
        for (let k = 0; k + 2 < I.length; k += 3) {
          const a = W(I[k]), b = W(I[k + 1]), c = W(I[k + 2]);
          const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3;
          if (Math.hypot(cx - px, cy - py) > rr + 5) continue;
          const tri = { a, b, c, kind };
          tris.push(tri);
          const i0 = Math.floor(Math.min(a[0], b[0], c[0]) / B), i1 = Math.floor(Math.max(a[0], b[0], c[0]) / B);
          const j0 = Math.floor(Math.min(a[1], b[1], c[1]) / B), j1 = Math.floor(Math.max(a[1], b[1], c[1]) / B);
          for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const key = bk(i, j); let l = bins.get(key); if (!l) bins.set(key, l = []); l.push(tri); }
        }
      };
      for (const o of surf) take(o, 0);
      for (const o of detail) take(o, 1);
      // the gap: road base vertices and centres over the ground (decks and banks, more than 0.3 m up, left out)
      const gaps = [];
      for (const tr of tris) {
        if (tr.kind) continue;
        const pts = [tr.a, tr.b, tr.c, [(tr.a[0] + tr.b[0] + tr.c[0]) / 3, (tr.a[1] + tr.b[1] + tr.c[1]) / 3, (tr.a[2] + tr.b[2] + tr.c[2]) / 3]];
        const g = pts.map((q) => q[2] - mesh(q[0], q[1]));
        if (Math.max(...g) > 0.3) continue;
        for (const v of g) gaps.push(v);
      }
      gaps.sort((a, b) => a - b);
      const q = (arr, f) => (arr.length ? arr[Math.min(arr.length - 1, Math.floor(f * arr.length))] : NaN);
      // the surface under a point: the highest triangle within 1.5 m below h
      const under = (x, y, h) => {
        let best = -Infinity;
        for (const tr of bins.get(bk(Math.floor(x / B), Math.floor(y / B))) ?? []) {
          const { a, b, c } = tr;
          const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
          if (Math.abs(d) < 1e-9) continue;
          const wa = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, wb = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, wc = 1 - wa - wb;
          if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
          const z = wa * a[2] + wb * b[2] + wc * c[2];
          if (z <= h + 1.5 && z > best) best = z;
        }
        return best > -Infinity ? best : mesh(x, y);
      };
      const f = life.tex.image.data, ox = f[2], oy = f[3];
      const out = { gap: { n: gaps.length, min: q(gaps, 0), p01: q(gaps, 0.01), p50: q(gaps, 0.5), p99: q(gaps, 0.99), max: q(gaps, 1 - 1e-9),
        under: gaps.filter((v) => v < -0.003).length, over2: gaps.filter((v) => v > 0.02).length } };
      for (const [name, at, texels] of [['vehicles', 10, 3], ['people', 12, 5]]) {
        const start = f[at], n = f[at + 1], d = [], worst = [];
        for (let k = 0; k < n; k++) {
          const o = (start + k * texels + 1) * 4;
          const x = f[o] + ox, y = -f[o + 2] + oy, h = f[o + 1];
          if (Math.hypot(x - px, y - py) > rr) continue;
          const g = h - under(x, y, h);
          if (g < 2.5) { d.push(g); if (Math.abs(g) > 0.02) worst.push([+x.toFixed(1), +y.toFixed(1), +(g * 100).toFixed(1), +((h - mesh(x, y)) * 100).toFixed(1)]); }
        }
        d.sort((a, b) => a - b);
        out[name] = { n: d.length, min: q(d, 0), p05: q(d, 0.05), p50: q(d, 0.5), p95: q(d, 0.95), max: q(d, 1 - 1e-9), sunk2: d.filter((v) => v < -0.02).length,
          worst: worst.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])).slice(0, 6) };
      }
      return out;
    }, [p.at[0], p.at[1], R]);
    const cm = (v) => (Number.isFinite(v) ? (v * 100).toFixed(1).padStart(6) : '     -');
    console.log(`${id.padEnd(9)} road over ground (cm): min ${cm(r.gap.min)} p1 ${cm(r.gap.p01)} p50 ${cm(r.gap.p50)} p99 ${cm(r.gap.p99)} max ${cm(r.gap.max)}`
      + `  (${r.gap.n} pts, ${r.gap.under} under the ground by > 3 mm, ${r.gap.over2} over it by > 2 cm)`);
    for (const k of ['vehicles', 'people']) {
      const v = r[k];
      console.log(`${''.padEnd(9)} ${k.padEnd(8)} on the drawn surface (cm, - sunk): min ${cm(v.min)} p5 ${cm(v.p05)} p50 ${cm(v.p50)} p95 ${cm(v.p95)} max ${cm(v.max)}  (${v.n}, ${v.sunk2} sunk > 2 cm)`);
      if (args.worst && v.worst.length) console.log(`${''.padEnd(18)} off by > 2 cm [x, y, cm off the surface, cm over the ground]: ${JSON.stringify(v.worst)}`);
    }
    if (args.shots && p.low) {
      await page.evaluate((q) => window.__accra.look(...q), p.low);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(1500);
      await page.screenshot({ path: join(args.shots, `${id}-low.png`) });
      await page.evaluate((q) => window.__accra.look(...q), p.at);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(800);
      await page.screenshot({ path: join(args.shots, `${id}.png`) });
    }
  }
} finally {
  await browser.close();
}
