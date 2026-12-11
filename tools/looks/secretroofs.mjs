// Secret roofs and parapets close up (Quality.secretRoofs, Quality.roofParts): finds the houses round a place by their
// parapets' copings (the rparts_ meshes, aWall.z 8), a secret roof by its hidden roof's caps and box gutter inside the
// coping (parts 5 and 7), and shoots each: four obliques from 35 degrees up (the hidden roof over the parapet, as the
// reference pictures are taken), four from the street at a walker's eye (the roof must not show over the parapet), the
// coping's corner from just above, under the coping's drip looking up, an outlet's pipe, and straight down from 25, 60
// and 150 m, into docs/screens/looks/roofs/<tag>/ (git-ignored).
//   node tools/looks/secretroofs.mjs [--base=http://127.0.0.1:5321/] [--q=ultra] [--tag=secret] [--at=7316,2984]
//     [--houses=3] [--flat=1 (houses with a coping and no hidden roof too)] [--size=1600x900] [--qset=] [--off=1 (the
//     same views with secretRoofs 0)] [--views=air,eye,cope,under,pipe,down] [--gable=1 (hidden gables only)]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5321/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const [AX, AY] = opt('at', '7316,2984').split(',').map(Number);
const HOUSES = Number(opt('houses', 3));
const KINDS = opt('views', 'air,eye,cope,under,pipe,down').split(',');
const outDir = join(ROOT, 'docs/screens/looks/roofs', opt('tag', 'secret'));
await mkdir(outDir, { recursive: true });

async function open(browser, extra) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  const qset = ['sounds:0,engineVoices:0,sfxVoices:0', opt('qset', ''), extra].filter(Boolean).join(',');
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=${qset}`);
  await waitForApp(page);
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
    const T = await import(url);
    window.__T = T;
    await Promise.race([new Promise((res) => { const P = T.Object3D.prototype, o = P.updateMatrixWorld; P.updateMatrixWorld = function (f) { if (this.isScene && this.children.length > 20) { window.__sc = this; P.updateMatrixWorld = o; res(); } return o.call(this, f); }; }), new Promise((r) => setTimeout(r, 20000))]);
  });
  await page.evaluate(() => { const sc = window.__sc, f = sc.onBeforeRender; sc.onBeforeRender = function (r, s, cam, ...a) { if (cam?.isPerspectiveCamera && Math.abs(cam.aspect - innerWidth / innerHeight) < 0.01) window.__cam = cam; return f.call(this, r, s, cam, ...a); }; });
  await page.evaluate(([x, y]) => window.__accra.look(x, y, 40, 0, -89), [AX, AY]);
  await page.evaluate(() => window.__accra.idle(90000));
  return page;
}

/** houses with a coping round the middle: the coping's outline box, its top, a secret roof's caps inside it, an outlet */
function findHouses(page) {
  return page.evaluate(([cx, cy, nh, flat]) => {
    const cope = [], caps = [], box = [], pipes = [], gab = [];
    window.__sc.traverse((o) => {
      // (a hidden gable's ends: the shells' gable class, CLS 4)
      if (/^chunk_/.test(o.name) && o.geometry?.attributes?.aStyle) {
        o.updateMatrixWorld();
        const P = o.geometry.attributes.position, S = o.geometry.attributes.aStyle, m = o.matrixWorld.elements;
        for (let i = 0; i < P.count; i++) if (S.getX(i) === 4) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); gab.push([x * m[0] + y * m[4] + z * m[8] + m[12], x * m[1] + y * m[5] + z * m[9] + m[13], x * m[2] + y * m[6] + z * m[10] + m[14]]); }
      }
      if (!o.name?.startsWith('rparts_') || !o.geometry?.attributes?.aWall) return;
      o.updateMatrixWorld();
      const g = o.geometry, P = g.attributes.position, Wa = g.attributes.aWall, m = o.matrixWorld.elements;
      const wp = (i) => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); return [x * m[0] + y * m[4] + z * m[8] + m[12], x * m[1] + y * m[5] + z * m[9] + m[13], x * m[2] + y * m[6] + z * m[10] + m[14]]; };
      for (let i = 0; i < P.count; i++) {
        const part = Wa.getZ(i);
        if (part === 8) cope.push(wp(i));
        else if (part === 5 || part === 6) { if (i % 5 === 0) caps.push(wp(i)); }
        else if (part === 7) { if (i % 5 === 0) box.push(wp(i)); }
        else if (part === 4) pipes.push(wp(i));
      }
    });
    // copings: cluster by nearness (a house's coping is one closed run at one height, its corners within 16 m of the next)
    const used = new Uint8Array(cope.length), houses = [];
    for (let i = 0; i < cope.length; i++) {
      if (used[i]) continue;
      const cl = [i]; used[i] = 1;
      for (let q = 0; q < cl.length; q++) {
        const a = cope[cl[q]];
        for (let j = 0; j < cope.length; j++) if (!used[j] && Math.abs(cope[j][0] - a[0]) < 16 && Math.abs(cope[j][2] - a[2]) < 16 && Math.abs(cope[j][1] - a[1]) < 0.12) { used[j] = 1; cl.push(j); }
      }
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, top = -1e9;
      for (const k of cl) { const p = cope[k]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); top = Math.max(top, p[1]); }
      const inside = (p) => p[0] > x0 && p[0] < x1 && p[2] > z0 && p[2] < z1;
      const hc = caps.filter(inside), hb = box.filter(inside);
      const secret = hc.length > 0 && hb.length > 0;
      if (!secret && !flat) continue;
      const mx = (x0 + x1) / 2, my = -(z0 + z1) / 2;
      const pipe = pipes.filter((p) => p[0] > x0 - 0.5 && p[0] < x1 + 0.5 && p[2] > z0 - 0.5 && p[2] < z1 + 0.5 && p[1] < top - 1.5);
      const capTop = hc.reduce((a, p) => Math.max(a, p[1]), -1e9);
      const gable = secret && gab.some((p) => inside(p) && p[1] < top && p[1] > top - 1.6);
      houses.push({ x: mx, y: my, w: x1 - x0, d: z1 - z0, top, secret, gable, capTop: secret ? capTop : null, pipe: pipe.length ? { x: pipe[0][0], y: -pipe[0][2] } : null, dist: Math.hypot(mx - cx, my - cy) });
    }
    houses.sort((a, b) => a.dist - b.dist);
    if (flat === 'gable') return houses.filter((h) => h.gable).slice(0, nh).map((h) => ({ ...h, lo: window.__accra.groundAt(h.x, h.y) }));
    const g = window.__accra.groundAt;
    return houses.slice(0, nh).map((h) => ({ ...h, lo: g(h.x, h.y) }));
  }, [AX, AY, HOUSES, opt('gable', '') ? 'gable' : !!opt('flat', '')]);
}

/** the views of a house, each from a spot with a clear sight (as roofparts.mjs viewsOf) */
async function viewsOf(page, h) {
  const r = Math.max(h.w, h.d) / 2;
  const want = [];
  if (KINDS.includes('air')) want.push({ id: 'air', n: 4, agl: h.top - h.lo + Math.max(10, r * 1.6), d: [r * 2.2 + 6, r * 2.8 + 8], th: h.top - 0.5, t: [h.x, h.y] });
  if (KINDS.includes('eye')) want.push({ id: 'eye', n: 4, agl: 1.7, d: [r + 8, r + 12, r + 16, r + 22], th: h.top - 1, t: [h.x, h.y] });
  if (KINDS.includes('cope')) want.push({ id: 'cope', n: 2, agl: h.top - h.lo + 1.6, d: [r + 2, r + 3.5], th: h.top, t: [h.x, h.y] });
  if (KINDS.includes('under')) want.push({ id: 'under', n: 1, agl: 1.7, d: [r + 1.5, r + 2.5, r + 3.5], th: h.top, t: [h.x, h.y] });
  if (KINDS.includes('pipe') && h.pipe) want.push({ id: 'pipe', n: 1, agl: 1.7, d: [4, 6, 8], th: (h.lo + h.top) / 2, t: [h.pipe.x, h.pipe.y] });
  const V = await page.evaluate(([want, h]) => {
    const T = window.__T, rc = new T.Raycaster();
    const solid = [];
    window.__sc.traverse((o) => { if (o.isMesh && o.visible && /^(chunk|hero|walls|landmark)_/.test(o.name)) solid.push(o); });
    const sides = new Map();
    for (const o of solid) for (const m of [o.material].flat()) if (!sides.has(m)) { sides.set(m, m.side); m.side = T.DoubleSide; }
    const A = window.__accra;
    const out = [];
    for (const w of want) {
      const cand = [];
      for (let a = -Math.PI; a < Math.PI - 1e-6; a += Math.PI / 12) for (const d of w.d) {
        const x = w.t[0] + Math.cos(a) * d, y = w.t[1] + Math.sin(a) * d;
        const g = A.groundAt(x, y);
        const eye = new T.Vector3(x, g + w.agl, -y), tgt = new T.Vector3(w.t[0], w.th, -w.t[1]);
        const dir = tgt.clone().sub(eye), L = dir.length(); dir.normalize();
        // (the house's own walls stand between the eye and its middle: only the first 70% of the way must be clear)
        rc.set(eye, dir); rc.far = Math.max(1, L * 0.7 - 0.5);
        if (rc.intersectObjects(solid, false).length) continue;
        rc.set(eye, new T.Vector3(0, 1, 0)); rc.far = 60;
        if (rc.intersectObjects(solid, false).length) continue;
        cand.push({ a, d, x, y });
      }
      const byA = new Map();
      for (const c of cand) if (!byA.has(c.a) || byA.get(c.a).d > c.d) byA.set(c.a, c);
      const list = [...byA.values()], pick = [];
      while (pick.length < w.n && list.length) {
        let best = null, bs = -1;
        for (const c of list) { const s = pick.length ? Math.min(...pick.map((p) => Math.abs(Math.atan2(Math.sin(c.a - p.a), Math.cos(c.a - p.a))))) : -c.d; if (best === null || s > bs) { best = c; bs = s; } }
        pick.push(best); list.splice(list.indexOf(best), 1);
      }
      pick.forEach((c, i) => out.push({ id: w.n > 1 ? `${w.id}${i}` : w.id, x: c.x, y: c.y, agl: w.agl, tx: w.t[0], ty: w.t[1], th: w.th }));
    }
    for (const [m, sd] of sides) m.side = sd;
    return out;
  }, [want, h]);
  if (KINDS.includes('down')) for (const z of [25, 60, 150]) V.push({ id: `down${z}`, down: true, x: h.x, y: h.y, agl: h.top - h.lo + z });
  return V;
}

async function shoot(page, h, v, file) {
  await page.evaluate(([v, lo]) => {
    const A = window.__accra;
    if (v.down) { A.look(v.x, v.y, v.agl, 0, -89.5); return; }
    const g = A.groundAt(v.x, v.y);
    const ey = g + v.agl, dist = Math.hypot(v.tx - v.x, v.ty - v.y);
    A.look(v.x, v.y, v.agl, (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI, (Math.atan2(v.th - ey, dist) * 180) / Math.PI);
  }, [v, h.lo]);
  await page.evaluate(() => window.__accra.idle(60000));
  await page.evaluate(() => window.__accra.idle(60000));
  await page.waitForTimeout(1200);
  await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
}

const browser = await launchGpuBrowser();
try {
  const page = await open(browser, '');
  const houses = await findHouses(page);
  if (!houses.length) console.log('no house with a coping round', AX, AY);
  const plan = [];
  for (const [i, h] of houses.entries()) plan.push({ h, i, views: await viewsOf(page, h) });
  for (const { h, i, views } of plan) {
    console.log(`house ${i}: ${h.secret ? (h.gable ? 'secret roof (gable)' : 'secret roof') : 'flat roof'} at ${h.x.toFixed(1)},${h.y.toFixed(1)}, ${h.w.toFixed(1)} x ${h.d.toFixed(1)} m, coping ${(h.top - h.lo).toFixed(2)} m up${h.capTop !== null ? `, ridge ${(h.top - h.capTop).toFixed(2)} m under it` : ''}${h.pipe ? '' : ', no outlet'}`);
    console.log('  views:', views.map((v) => v.id).join(' '));
    for (const v of views) await shoot(page, h, v, join(outDir, `h${i}-${v.id}.jpg`));
  }
  await page.close();
  if (opt('off', '')) {
    const p2 = await open(browser, 'secretRoofs:0');
    for (const { h, i, views } of plan) for (const v of views) await shoot(p2, h, v, join(outDir, `h${i}-${v.id}-off.jpg`));
  }
  console.log('shots in', outDir);
} finally {
  await browser.close();
}
