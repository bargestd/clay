// The roofs' parts close up (Quality.roofParts): finds houses with parts round a place (the rparts_ meshes: aWall.z is
// the part) and shoots each from all round: from the street at a walker's eye toward the downpipe's corner, under the
// eave looking up, the corner from 30 degrees above, the ridge's caps from a few metres over the roof, and straight
// down from 25, 60 and 150 m, into docs/screens/looks/roofs/<tag>/ (git-ignored).
//   node tools/looks/roofparts.mjs [--base=http://127.0.0.1:5321/] [--q=ultra] [--tag=parts] [--at=7316,2984]
//     [--houses=3] [--size=1600x900] [--qset=] [--off=1 (the same views with roofParts 0)] [--noshadow=1 (the parts cast none)]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5321/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const [AX, AY] = opt('at', '7316,2984').split(',').map(Number);
const HOUSES = Number(opt('houses', 3));
const outDir = join(ROOT, 'docs/screens/looks/roofs', opt('tag', 'parts'));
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
  // (the camera, as the scene is drawn with it)
  await page.evaluate(() => { const sc = window.__sc, f = sc.onBeforeRender; sc.onBeforeRender = function (r, s, cam, ...a) { if (cam?.isPerspectiveCamera && Math.abs(cam.aspect - innerWidth / innerHeight) < 0.01) window.__cam = cam; return f.call(this, r, s, cam, ...a); }; });
  await page.evaluate(([x, y]) => window.__accra.look(x, y, 40, 0, -89), [AX, AY]);
  await page.evaluate(() => window.__accra.idle(90000));
  return page;
}

/** houses with downpipes round the middle: each its pipe's corner, the way out from the wall, the eave's height, and
 *  the nearest cap's point */
function findHouses(page) {
  return page.evaluate(([cx, cy, nh]) => {
    const pipes = [], caps = [], fas = [];
    window.__sc.traverse((o) => {
      if (!o.name?.startsWith('rparts_') || !o.geometry?.attributes?.aWall) return;
      o.updateMatrixWorld();
      const g = o.geometry, P = g.attributes.position, Wa = g.attributes.aWall, m = o.matrixWorld.elements;
      const wp = (i) => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); return [x * m[0] + y * m[4] + z * m[8] + m[12], x * m[1] + y * m[5] + z * m[9] + m[13], x * m[2] + y * m[6] + z * m[10] + m[14]]; };
      // a pipe is a run of part-4 vertices: cluster them by where they stand
      const pv = [];
      for (let i = 0; i < P.count; i++) {
        const part = Wa.getZ(i);
        if (part === 4) pv.push(wp(i));
        else if ((part === 5 || part === 6) && i % 7 === 0) caps.push(wp(i));
        else if (part === 1 && i % 5 === 0) fas.push(wp(i));
      }
      const used = new Array(pv.length).fill(false);
      for (let i = 0; i < pv.length; i++) {
        if (used[i]) continue;
        const cl = [];
        for (let j = i; j < pv.length; j++) if (!used[j] && Math.hypot(pv[j][0] - pv[i][0], pv[j][2] - pv[i][2]) < 1.5) { used[j] = true; cl.push(pv[j]); }
        const ys = cl.map((p) => p[1]), lo = Math.min(...ys), hi = Math.max(...ys);
        const mid = cl.filter((p) => p[1] > lo + 0.6 && p[1] < hi - 0.9);
        const foot = cl.filter((p) => p[1] < lo + 0.12);
        if (!mid.length || !foot.length) continue;
        const ax = mid.reduce((a, p) => [a[0] + p[0] / mid.length, a[1] + p[2] / mid.length], [0, 0]);
        const ft = foot.reduce((a, p) => [a[0] + p[0] / foot.length, a[1] + p[2] / foot.length], [0, 0]);
        let ox = ft[0] - ax[0], oz = ft[1] - ax[1];
        const l = Math.hypot(ox, oz) || 1;
        pipes.push({ x: ax[0], y: -ax[1], ox: ox / l, oy: -oz / l, lo, hi, d: Math.hypot(ax[0] - cx, -ax[1] - cy) });
      }
    });
    pipes.sort((a, b) => a.d - b.d);
    // one pipe a house (pipes closer than 25 m to one taken count as the same house's)
    const out = [];
    for (const p of pipes) {
      if (out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 25)) continue;
      let cap = null, cd = 1e9;
      for (const c of caps) { const d = Math.hypot(c[0] - p.x, -c[2] - p.y); if (d < cd && d < 25) { cd = d; cap = { x: c[0], y: -c[2], h: c[1] }; } }
      out.push({ ...p, cap });
      if (out.length >= nh) break;
    }
    // (where few houses have downpipes, as in the informal rows: houses by their caps, the eave's corner from the
    // nearest fascia, the ground under it)
    caps.sort((a, b) => Math.hypot(a[0] - cx, -a[2] - cy) - Math.hypot(b[0] - cx, -b[2] - cy));
    for (const c of caps) {
      if (out.length >= nh) break;
      if (out.some((q) => Math.hypot(q.x - c[0], q.y + c[2]) < 25)) continue;
      let f = null, fd = 15;
      for (const v of fas) { const d = Math.hypot(v[0] - c[0], v[2] - c[2]); if (d < fd) { fd = d; f = v; } }
      if (!f) continue;
      const l = fd || 1, g = window.__accra.groundAt(f[0], -f[2]);
      out.push({ x: f[0], y: -f[2], ox: (f[0] - c[0]) / l, oy: -(f[2] - c[2]) / l, lo: g, hi: f[1], d: 0, cap: { x: c[0], y: -c[2], h: c[1] }, noPipe: true });
    }
    return out;
  }, [AX, AY, HOUSES]);
}

/** the views of a house, each from a spot with a clear sight of what it looks at (no wall, roof or neighbour between,
 *  nothing overhead: the camera never stands inside a building) */
async function viewsOf(page, h) {
  const want = [
    // from the street, a walker's eye toward the downpipe's corner: three spots round it, the clearest
    { id: 'eye', n: 3, agl: 1.7, d: [7, 9, 11, 14], th: h.lo + (h.hi - h.lo) * 0.55, t: [h.x, h.y] },
    // under the eave, close to the wall, looking up along it
    { id: 'under', n: 1, agl: 1.7, d: [3, 4, 5], th: h.hi - 0.4, t: [h.x, h.y] },
    // the corner from above, the gutter's run
    { id: 'above', n: 1, agl: h.hi - h.lo + 5.5, d: [8, 10, 13], th: h.hi - 0.3, t: [h.x, h.y] },
  ];
  if (h.cap) want.push({ id: 'ridge', n: 2, agl: h.cap.h - h.lo + 3, d: [4, 6, 8], th: h.cap.h, t: [h.cap.x, h.cap.y], lo: h.lo });
  const V = await page.evaluate(([want, h]) => {
    const T = window.__T, rc = new T.Raycaster();
    const solid = [];
    window.__sc.traverse((o) => { if (o.isMesh && o.visible && /^(chunk|hero|walls|landmark)_/.test(o.name)) solid.push(o); });
    // (both sides: from inside a house its walls and roof face away)
    const sides = new Map();
    for (const o of solid) for (const m of [o.material].flat()) if (!sides.has(m)) { sides.set(m, m.side); m.side = T.DoubleSide; }
    const A = window.__accra;
    const out = [];
    for (const w of want) {
      const cand = [];
      for (let a = -Math.PI; a < Math.PI - 1e-6; a += Math.PI / 12) for (const d of w.d) {
        const x = w.t[0] + Math.cos(a) * d, y = w.t[1] + Math.sin(a) * d;
        const g = A.groundAt ? A.groundAt(x, y) : h.lo;
        const eye = new T.Vector3(x, g + w.agl, -y), tgt = new T.Vector3(w.t[0], w.th, -w.t[1]);
        const dir = tgt.clone().sub(eye), L = dir.length(); dir.normalize();
        rc.set(eye, dir); rc.far = L - 0.5;
        if (rc.intersectObjects(solid, false).length) continue;
        rc.set(eye, new T.Vector3(0, 1, 0)); rc.far = 60;
        if (rc.intersectObjects(solid, false).length) continue;
        cand.push({ a, d, x, y });
      }
      // the clearest spots, spread round: the nearest distance at each angle, then n of them far apart in angle
      const byA = new Map();
      for (const c of cand) if (!byA.has(c.a) || byA.get(c.a).d > c.d) byA.set(c.a, c);
      const list = [...byA.values()], pick = [];
      while (pick.length < w.n && list.length) {
        let best = null, bs = -1;
        for (const c of list) { const s = pick.length ? Math.min(...pick.map((p) => Math.abs(Math.atan2(Math.sin(c.a - p.a), Math.cos(c.a - p.a))))) : -c.d; if (best === null || s > bs) { best = c; bs = s; } }
        pick.push(best); list.splice(list.indexOf(best), 1);
      }
      pick.forEach((c, i) => out.push({ id: w.n > 1 ? `${w.id}${i}` : w.id, x: c.x, y: c.y, agl: w.agl, tx: w.t[0], ty: w.t[1], th: w.th }));
      if (!pick.length) out.push({ id: `${w.id}-none` });
    }
    for (const [m, sd] of sides) m.side = sd;
    return out;
  }, [want, h]);
  for (const z of [25, 60, 150]) V.push({ id: `down${z}`, down: true, x: h.x - h.ox * 4, y: h.y - h.oy * 4, agl: z });
  return V.filter((v) => !v.id.endsWith('-none'));
}

async function shootPose(page, h, v) {
  await page.evaluate(([v, lo]) => {
    const A = window.__accra;
    if (v.down) { A.look(v.x, v.y, v.agl, 0, -89.5); return; }
    const g = A.groundAt ? A.groundAt(v.x, v.y) : lo;
    const ey = g + v.agl;
    const dist = Math.hypot(v.tx - v.x, v.ty - v.y);
    const hd = (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI;
    A.look(v.x, v.y, v.agl, hd, (Math.atan2(v.th - ey, dist) * 180) / Math.PI);
  }, [v, h.lo]);
}

async function shoot(page, h, v, file) {
  await shootPose(page, h, v);
  await page.evaluate(() => window.__accra.idle(60000));  await page.evaluate(() => window.__accra.idle(60000));
  if (opt('noshadow', '')) {
    // (the cascades keep their depth while they cover their slice: go away and come back for them to be drawn again)
    await page.evaluate(() => window.__sc.traverse((o) => { if (o.name?.startsWith('rparts_')) o.castShadow = false; }));
    const back = await page.evaluate(() => { const c = window.__cam; return [c.position.x, -c.position.z, c.position.y]; });
    await page.evaluate(([x, y]) => window.__accra.look(x + 3000, y, 400, 0, -30), back);
    await page.waitForTimeout(1500);
    await shootPose(page, h, v);
    await page.evaluate(() => window.__sc.traverse((o) => { if (o.name?.startsWith('rparts_')) o.castShadow = false; }));
    await page.waitForTimeout(2500);
  }
  if (opt('pickonly', '')) await page.evaluate((p) => { window.__pickOnly = p; }, opt('pickonly', ''));
  if (opt('solo', '')) await page.evaluate(() => window.__sc.traverse((o) => { if (o.isMesh && /^(chunk|walls|hero|herodetail|props|veg|landmark)/.test(o.name)) o.visible = false; }));
  if (opt('partcol', '')) await page.evaluate(() => {
    const T = window.__T;
    const m = window.__partMat ??= new T.ShaderMaterial({
      side: T.DoubleSide,
      vertexShader: 'attribute vec4 aWall; varying float vP; void main() { vP = aWall.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vP; void main() { float p = floor(vP + 0.5); vec3 c = p < 1.5 ? vec3(1,0,0) : p < 2.5 ? vec3(0,0,1) : p < 3.5 ? vec3(0,1,1) : p < 4.5 ? vec3(1,1,0) : p < 5.5 ? vec3(0,1,0) : p < 6.5 ? vec3(0,0.4,0) : vec3(1,0,1); gl_FragColor = vec4(c, 1.0); }',
    });
    window.__sc.traverse((o) => { if (o.name?.startsWith('rparts_')) o.material = m; });
  });
  if (opt('noao', '')) await page.evaluate(() => window.__accra.lighting?.debug({ ao: false }));
  if (opt('hide', '')) { await page.evaluate(() => window.__sc.traverse((o) => { if (o.name?.startsWith('rparts_')) o.visible = false; })); await page.waitForTimeout(1500); }
  await page.waitForTimeout(1200);
  await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
  // --pick=<view>:<px>,<py>: what the pixel shows (the first meshes a ray from the camera through it meets)
  const [pv, pxy] = (opt('pick', '') || ':').split(':');
  if (pv && file.endsWith(`-${pv}.jpg`)) {
    const [px, py] = pxy.split(',').map(Number);
    console.log('  pick', pv, px, py, JSON.stringify(await page.evaluate(([px, py, W, H]) => {
      const T = window.__T, rc = new T.Raycaster(), cam = window.__cam, only = new URLSearchParams(location.search).get('pickonly') || window.__pickOnly;
      rc.setFromCamera(new T.Vector2((px / W) * 2 - 1, -(py / H) * 2 + 1), cam);
      const all = []; window.__sc.traverse((o) => { if (o.isMesh && o.visible && (!only || o.name.startsWith(only))) all.push(o); }); for (const o of all) o.geometry.boundingSphere = null;
      const sides = new Map(); for (const o of all) for (const m of [o.material].flat()) if (m && !sides.has(m)) { sides.set(m, m.side); m.side = T.DoubleSide; }
      const hits = rc.intersectObjects(all, false).slice(0, 4).map((h) => {
        const g = h.object.geometry, f = h.face, S = g.attributes.aStyle, Wa = g.attributes.aWall;
        return { name: h.object.name, d: +h.distance.toFixed(2), p: [+h.point.x.toFixed(2), +(-h.point.z).toFixed(2), +h.point.y.toFixed(2)], cls: S?.getX(f.a), wall: Wa ? [Wa.getX(f.a), Wa.getY(f.a), Wa.getZ(f.a), Wa.getW(f.a)] : null, tri: [f.a, f.b, f.c].map((i) => [g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)].map((v) => +v.toFixed(2))) };
      });
      for (const [m, sd] of sides) m.side = sd;
      return hits;
    }, [px, py, W, H])));
    console.log('  camera', await page.evaluate(() => { const c = window.__cam; return [c.position.x, -c.position.z, c.position.y, c.aspect, c.fov].map((v) => +v.toFixed(2)).join(' '); }));
  }
}

const browser = await launchGpuBrowser();
try {
  const page = await open(browser, '');
  const houses = await findHouses(page);
  if (!houses.length) console.log('no house with downpipes round', AX, AY);
  const plan = [];
  for (const [i, h] of houses.entries()) plan.push({ h, i, views: await viewsOf(page, h) });
  for (const { h, i, views } of plan) {
    console.log(`house ${i}: pipe at ${h.x.toFixed(1)},${h.y.toFixed(1)}, eave ${(h.hi - h.lo).toFixed(1)} m up${h.cap ? '' : ', no cap near'}`);
    console.log('  views:', views.map((v) => v.id).join(' '));
    for (const v of views) await shoot(page, h, v, join(outDir, `h${i}-${v.id}.jpg`));
  }
  await page.close();
  if (opt('off', '')) {
    const p2 = await open(browser, 'roofParts:0');
    for (const { h, i, views } of plan) for (const v of views) await shoot(p2, h, v, join(outDir, `h${i}-${v.id}-off.jpg`));
  }
  console.log('shots in', outDir);
} finally {
  await browser.close();
}
