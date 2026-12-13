// Adam's shared far body (src/human/farBody.ts, 13 Dec 2026), checked in the street-life playground:
//   --what=look   the same pose drawn two ways at the far level: each person's own far body, then its stand-in (the
//                 update held, so the palette is the one both are skinned by); a ring of views (four sides, above,
//                 low, round one person and from below it, and where the far level really is), saved as
//                 cmp-<view>-own.png / -stand.png with cmp-views.json (tools: a sheet with the difference)
//   --what=wake   each person woken against itself before it slept: the bake, the expressions' table, the L3
//                 triangles, the layer and its shape, the materials, the hair; the frames while they sleep and wake
//   node tools/human/scale/farcheck.mjs --what=look|wake [--out=<folder>] [--port=4307]
import { mkdirSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = (opt('out', ROOT + '.cache/human-scale/far') + '/').replace(/\/+$/, '/'), what = opt('what', 'look'), port = Number(opt('port', '4307'));
mkdirSync(OUT, { recursive: true });
const fs = await import('node:fs');
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: true });
try {
  if (what === 'look') await look(); else await wake();
} finally { await browser.close(); await server.close(); }

async function look() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=19&seed=7&sounds=0&pool=4&sharedfar=0&qset=humanLadder:0/0/0/0/200`);
  for (;;) { const ok = await page.evaluate(() => { const s = window.__street; return s && s.state.ready && s.people.length >= 19; }).catch(() => false); if (ok) break; await page.waitForTimeout(300); }
  await page.waitForTimeout(5000);
  await page.evaluate(() => { for (const p of window.__street.people) { p.h.update = () => {}; p.h.see = () => p.h.seen; p.held = p.held || 'cmp'; } });
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  const views = await page.evaluate(() => {
    const s = window.__street, T = s.THREE, c = new T.Vector3(); let n = 0;
    for (const p of s.people) if (p.h.object.visible) { c.add(p.h.object.getWorldPosition(new T.Vector3())); n++; }
    c.divideScalar(Math.max(1, n)); c.y = 0.9;
    const v = [];
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; v.push({ id: `side${k}`, p: [c.x + 9 * Math.sin(a), 1.6, c.z + 9 * Math.cos(a)], t: [c.x, c.y, c.z] }); }
    v.push({ id: 'above', p: [c.x + 0.5, 12, c.z + 3], t: [c.x, 0, c.z] });
    v.push({ id: 'low', p: [c.x + 6, 0.3, c.z + 2], t: [c.x, 1.2, c.z] });
    // (one close person, round and from below, and where the far level really is: 8 to 35 px)
    const h = s.people.filter((p) => p.h.object.visible).map((p) => p.h.object.getWorldPosition(new T.Vector3())).sort((a, b) => a.distanceTo(c) - b.distanceTo(c))[0];
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; v.push({ id: `one${k}`, p: [h.x + 2.2 * Math.sin(a), 1.3, h.z + 2.2 * Math.cos(a)], t: [h.x, 0.95, h.z] }); }
    v.push({ id: 'onebelow', p: [h.x + 1.4, 0.15, h.z + 0.6], t: [h.x, 1.3, h.z] });
    v.push({ id: 'far', p: [c.x + 34, 2, c.z + 26], t: [c.x, 0.9, c.z] });
    return v;
  });
  const shoot = async (suffix) => {
    for (const v of views) {
      await page.evaluate((v) => { const s = window.__street; s.camera.position.set(...v.p); s.controls.target.set(...v.t); s.camera.lookAt(...v.t); s.controls.update(); }, v);
      await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok)))));
      await page.screenshot({ path: OUT + `cmp-${v.id}-${suffix}.png` });
    }
  };
  await shoot('own');
  const r = await page.evaluate(async () => {
    const s = window.__street;
    await Promise.all(s.people.map((p) => p.h.sleep()));
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok))));
    return s.people.map((p) => ({ n: p.h.dna.name, st: p.h.standingIn, fit: p.h.farFit, vis: p.h.object.visible, gpu: p.h.figure.gpuSkinned }));
  });
  console.log('stood in', r.filter((x) => x.st).length, 'of', r.length, JSON.stringify(r.filter((x) => !x.st)));
  for (const x of r) if (x.fit) console.log(x.n, x.fit.variant, 'scale', x.fit.scale.toFixed(4), 'p95', (1000 * x.fit.p95).toFixed(1), 'most', (1000 * x.fit.most).toFixed(1), 'mm');
  await shoot('stand');
  fs.writeFileSync(OUT + 'cmp-views.json', JSON.stringify(views));
}

async function wake() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=19&seed=7&sounds=0&pool=4&sharedfar=0&qset=humanLadder:0/0/0/200/0`);
  for (;;) { const ok = await page.evaluate(() => { const s = window.__street; return s && s.state.ready && s.people.length >= 19; }).catch(() => false); if (ok) break; await page.waitForTimeout(300); }
  await page.waitForTimeout(8000);
  await page.evaluate(() => {
    window.__hash = (a) => { if (!a) return null; let h = 0, x = 0; for (let i = 0; i < a.length; i++) { x = (x + a[i] * ((i % 977) + 1)) % 1e9; } h = a.length + ':' + x.toFixed(3); return h; };
    window.__snap = () => window.__street.people.map((p) => {
      const h = p.h, f = h.figure, H = window.__hash, t = f.expr.uExprTex.value;
      const e = f.levelGeos.get(f.level);
      const mats = [f.body.material].flat().map((m) => m.name || m.type).join(',');
      return { n: h.dna.name, level: f.level, rest: H(f.restBase?.position), restN: H(f.restBase?.normal), expr: t.image ? `${t.image.width}x${t.image.height}` : null, exprData: H(t.image?.data),
        bodyIx: H(f.body.geometry.index?.array), layerIx: H(f.baseMesh.geometry.index?.array), baseVis: f.baseMesh.visible, bodyVis: f.body.visible,
        layerPos: H(f.baseMesh.geometry.attributes.position?.array), mats, hair: f.hair.group.visible, hairBody: f.hair.bodyGroup.visible, stand: h.standingIn,
        verts: f.geo?.attributes.position.count ?? 0,
        // (every attribute on the body but the ones a pose writes: the paint, the hair's paint, the skin's, the layer's)
        ...Object.fromEntries(Object.entries(f.geo?.attributes ?? {}).filter(([k]) => !['position', 'normal'].includes(k)).map(([k, a]) => [`a.${k}`, H(a.array)])) };
    });
  });
  const before = await page.evaluate(() => window.__snap());
  await page.screenshot({ path: OUT + 'wake-L3-before.png' });
  // far; then everyone asleep; then near again
  await page.evaluate(() => { window.__street.ladder.caps = [0, 0, 0, 0, 200]; });
  await page.waitForTimeout(6000);
  console.log('hair drawn at L4:', await page.evaluate(() => window.__street.people.filter((p) => p.h.figure.hair.group.visible || p.h.figure.hair.bodyGroup.visible).length));
  const fr = (a) => { const s = [...a].sort((x, y) => x - y); return `median ${s[s.length >> 1].toFixed(1)} ms, worst ${s[s.length - 1].toFixed(1)} ms, over 16.7: ${s.filter((x) => x > 16.7).length}, over 8.3: ${s.filter((x) => x > 8.4).length} of ${s.length}`; };
  // (the page's long tasks, over 50 ms: what a sleep or a wake holds the main thread for)
  await page.evaluate(() => { window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(e.duration); }).observe({ type: 'longtask' }); });
  const longs = async () => { const l = await page.evaluate(() => window.__long.splice(0)); return l.length ? `${l.length}, the longest ${Math.max(...l).toFixed(0)} ms` : 'none'; };
  // (the control: the same switch back to L3 with nobody asleep, then out to far again)
  const toL3 = () => page.evaluate(async () => {
    const s = window.__street; s.frames.length = 0;
    s.ladder.caps = [0, 0, 0, 200, 0];
    const t0 = performance.now();
    while (s.people.some((p) => p.h.form !== 'middle' || p.h.standingIn) && performance.now() - t0 < 30000) await new Promise((ok) => setTimeout(ok, 20));
    const ms = performance.now() - t0;
    await new Promise((ok) => setTimeout(ok, 500));
    return { ms, frames: [...s.frames], rouse: s.people.map((p) => p.h.farMs.rouse) };
  });
  await longs();
  const plain = await toL3();
  console.log(`never slept: all switched to L3 in ${plain.ms.toFixed(0)} ms | frames ${fr(plain.frames)} | long tasks ${await longs()}`);
  // (the fair 'before': at L3 again after a stay at far, never asleep; the first, as made, differs by the far paint
  // left in the colour attribute, which L3 does not draw)
  await page.waitForTimeout(4000);
  const control = await page.evaluate(() => window.__snap());
  // (what changes on its own over a few seconds, never asleep: what the poses write (a walker's layer at L3's upper
  // part, shaped with each pose in the worker); not compared after a wake)
  const moving = control.map(() => new Set());
  for (let k = 0; k < 4; k++) {
    await page.waitForTimeout(1500);
    const c = await page.evaluate(() => window.__snap());
    control.forEach((a, i) => { for (const key of Object.keys(a)) if (JSON.stringify(a[key]) !== JSON.stringify(c[i][key])) moving[i].add(key); });
  }
  console.log('changing on their own (the poses\'):', control.map((a, i) => moving[i].size ? `${a.n}: ${[...moving[i]].join(',')}` : '').filter(Boolean).join('; ') || 'nothing');
  await page.evaluate(() => { window.__street.ladder.caps = [0, 0, 0, 0, 200]; });
  await page.waitForTimeout(6000);
  await longs();
  const slept = await page.evaluate(async () => {
    const s = window.__street; s.frames.length = 0;
    await Promise.all(s.people.map((p) => p.h.sleep()));
    await new Promise((ok) => setTimeout(ok, 1500));
    return { n: s.people.filter((p) => p.h.sleeping).length, frames: [...s.frames] };
  });
  console.log('asleep', slept.n, '| frames while they slept:', fr(slept.frames), '| long tasks', await longs());
  const woke = await toL3();
  console.log(`asleep: all woken and switched to L3 in ${woke.ms.toFixed(0)} ms; each one's wake (ms) ${woke.rouse.map((x) => x.toFixed(0)).join(' ')}`);
  console.log('frames while they woke:', fr(woke.frames), '| long tasks', await longs());
  await page.waitForTimeout(4000);
  const after = await page.evaluate(() => window.__snap());
  await page.screenshot({ path: OUT + 'wake-L3-after.png' });
  let same = 0;
  for (let i = 0; i < before.length; i++) {
    const d0 = Object.keys(before[i]).filter((k) => JSON.stringify(before[i][k]) !== JSON.stringify(control[i][k]));
    if (d0.length) console.log(before[i].n, 'as made against after a stay at far (never asleep):', d0.join(', '));
  }
  for (let i = 0; i < before.length; i++) {
    const a = control[i], b = after[i], diff = Object.keys(a).filter((k) => !moving[i].has(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    if (diff.length) console.log(a.n, 'differs:', diff.map((k) => `${k} ${JSON.stringify(a[k])} -> ${JSON.stringify(b[k])}`).join('; '));
    else same++;
  }
  console.log('woken the same as never asleep:', same, 'of', before.length);
}
