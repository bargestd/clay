// The roofs' eight kinds close up (Quality.roofKit): finds one roof slope of each kind in the loaded city round a
// district (from the drawn meshes: aWall.x is the kind) and shoots it from a few metres, looking down the slope's
// fall line and across it, into docs/screens/looks/roofs/<tag>/ (git-ignored).
//   node tools/looks/roofkinds.mjs [--base=http://127.0.0.1:5321/] [--q=ultra] [--tag=kinds] [--at=3020,-1600]
//     [--d=7] [--size=1600x900] [--qset=] [--debug=1|2|3]   (materials.ts uRoofKit.w: u, v, or age/noise/kind)
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5321/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const [AX, AY] = opt('at', '3020,-1600').split(',').map(Number);
const D = Number(opt('d', 7));
const KINDS = (opt('kinds', '') || '1,2,3,4,5,6,7,8').split(',').map(Number);
const NAMES = ['', 'zinc', 'ibr', 'step', 'seam', 'stone', 'clay', 'shingle', 'asbestos'];
const outDir = join(ROOT, 'docs/screens/looks/roofs', opt('tag', 'kinds'));
await mkdir(outDir, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  const qset = ['sounds:0,engineVoices:0,sfxVoices:0', opt('qset', '')].filter(Boolean).join(',');
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=${qset}`);
  await waitForApp(page);
  // (the scene: three's own module as the page loaded it, caught on its next matrix update)
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
    const T = await import(url);
    await Promise.race([new Promise((res) => { const P = T.Object3D.prototype, o = P.updateMatrixWorld; P.updateMatrixWorld = function (f) { if (this.isScene && this.children.length > 20) { window.__sc = this; P.updateMatrixWorld = o; res(); } return o.call(this, f); }; }), new Promise((r) => setTimeout(r, 20000))]);
  });
  if (opt('debug', '')) await page.evaluate(async (w) => { const m = await import('/src/render/materials.ts'); m.ROOF_KIT_U.uRoofKit.value.w = w; }, Number(opt('debug', '0')));
  await page.evaluate(([x, y]) => window.__accra.look(x, y, 120, 0, -89), [AX, AY]);
  await page.evaluate(() => window.__accra.idle(90000));
  // one big slope of each kind nearest the middle: its centre, the fall line's heading, its height
  const found = await page.evaluate(([cx, cy]) => {
    const best = {};
    window.__sc.traverse((o) => {
      const g = o.geometry; if (!g?.attributes?.aWall || !g.attributes.aStyle || !g.index || !o.visible) return;
      o.updateMatrixWorld();
      const P = g.attributes.position, Wa = g.attributes.aWall, S = g.attributes.aStyle, I = g.index.array, m = o.matrixWorld.elements;
      const wp = (i) => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); return [x * m[0] + y * m[4] + z * m[8] + m[12], x * m[1] + y * m[5] + z * m[9] + m[13], x * m[2] + y * m[6] + z * m[10] + m[14]]; };
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t], k = Wa.getX(a), cls = S.getX(a);
        if (!(k >= 1 && k <= 8) || !(cls === 6 || cls === 7)) continue;
        const p0 = wp(a), p1 = wp(I[t + 1]), p2 = wp(I[t + 2]);
        const e1 = p1.map((v, i) => v - p0[i]), e2 = p2.map((v, i) => v - p0[i]);
        const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const A = Math.hypot(...n) / 2; if (A < 12) continue;
        const nl = Math.hypot(...n), ny = n[1] / nl; if (ny < 0.5 || ny > 0.97) continue;
        const c = [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3, (p0[2] + p1[2] + p2[2]) / 3];
        const d = Math.hypot(c[0] - cx, -c[2] - cy);
        if (!best[k] || d < best[k].d) best[k] = { d, x: c[0], y: -c[2], h: c[1], nx: n[0] / nl, ny: -n[2] / nl, age: Wa.getY(a) };
      }
    });
    return best;
  }, [AX, AY]);
  for (const k of Object.keys(found).map(Number).sort().filter((k) => KINDS.includes(k))) {
    const f = found[k];
    // the slope's outward horizontal direction (downhill); stand downhill of it, a few metres up, looking back at it
    const hl = Math.hypot(f.nx, f.ny) || 1, ox = f.nx / hl, oy = f.ny / hl;
    const views = [['fall', f.x + ox * D, f.y + oy * D], ['side', f.x + (ox * 0.5 - oy) * D, f.y + (oy * 0.5 + ox) * D]];
    for (const [vid, x, y] of views) {
      const hd = (Math.atan2(f.x - x, f.y - y) * 180) / Math.PI;
      await page.evaluate(([x, y, h, hd, cx, cy]) => {
        const A = window.__accra;
        const dist = Math.hypot(cx - x, cy - y), up = 3.5;
        const g = Math.max(A.groundAt ? A.groundAt(x, y) : 0, 0);
        A.look(x, y, h + up - g, hd, (-Math.atan2(up, dist) * 180) / Math.PI);
      }, [x, y, f.h, hd, f.x, f.y]);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(1500);
      const file = join(outDir, `${k}-${NAMES[k]}-${vid}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
      console.log(`${NAMES[k].padEnd(9)} age ${(f.age / 255).toFixed(2)} at ${f.x.toFixed(0)},${f.y.toFixed(0)} (${f.d.toFixed(0)} m from the middle)  ${file}`);
    }
  }
} finally {
  await browser.close();
}
