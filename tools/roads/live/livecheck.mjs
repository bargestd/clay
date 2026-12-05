// The live road preview in the game (.claude/skills/look-check): one road edited in the editor's own way, never saved,
// and the same ring of views shot before the edit (the live packs) and once the preview is in (the roads stage's
// chunks for the edit), with the ghost, the status, the time from the edit to the preview and the page's frame
// intervals while the chunks change. Then the edit taken out again and the preview seen to go. public/edits is never
// written (nothing is saved) and is checked to be as it was. Shots go to docs/screens/look/roadlive/<way>/ (ignored).
//   node tools/roads/live/livecheck.mjs [--base=http://127.0.0.1:5252/] [--way=478124463] [--width=10]
//        [--size=1600x900] [--q=high] [--only=view,view] [--settle=2200]
// Needs a dev server with the live roads (tools/vite.roadlive.config.ts on :5252, or the project's own once it has
// tools/vite.roadlive.ts).
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, v] = a.slice(2).split('=');
  return [k, v ?? '1'];
}));
const base = args.base ?? 'http://127.0.0.1:5252/';
const way = Number(args.way ?? 478124463), width = Number(args.width ?? 10);
const [W, H] = (args.size ?? '1600x900').split('x').map(Number);
const out = args.out ?? join(ROOT, 'docs/screens/look/roadlive', String(way));
const only = args.only ? new Set(args.only.split(',')) : null;
const settle = Number(args.settle ?? 2200);
const kept = ['public/edits/city-edits.json', 'public/edits/world.json'];
const hash = async (f) => createHash('sha1').update(await readFile(join(ROOT, f))).digest('hex');
const before = Object.fromEntries(await Promise.all(kept.map(async (f) => [f, await hash(f)])));
const t00 = Date.now(), at = () => `${((Date.now() - t00) / 1000).toFixed(0).padStart(4)} s`;
const log = (...a) => console.log(at(), ...a);

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => log('page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /live roads/i.test(m.text())) log('console:', m.text().slice(0, 300)); });
  await page.goto(`${base}?q=${args.q ?? 'high'}&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await waitForApp(page);
  await page.evaluate(() => window.__accra.idle(120000));
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  const ready = await page.evaluate(async () => {
    const cr = await import('/src/editor/modules/cityRoads.tsx');
    window.__rl = await import('/src/editor/roadLive.ts');
    return cr.indexReady();
  });
  if (!ready) throw new Error('no road index');
  const live = await page.evaluate(async () => (await fetch('/__roadlive')).json().catch(() => null));
  log('city in; the preview endpoint:', JSON.stringify(live));
  const status = () => page.evaluate(() => window.__accra.editor.store.getState().status);
  const ghost = () => page.evaluate(async () => {
    const g = (await import('/src/editor/host.ts')).host().scene.getObjectByName('editor_road_ghosts');
    return { visible: !!g?.visible, n: g?.geometry?.index?.count ?? 0 };
  });

  // ---- the views: the ring (air, far), the driver's eye along the road both ways, round both ends and the middle,
  // and round every chunk seam the road crosses (where the preview's chunks meet the live ones)
  const views = await page.evaluate(async (way) => {
    const L = await import('/tools/look/ring.ts');
    const { roadIndex } = await import('/src/editor/modules/cityRoads.tsx');
    const { host } = await import('/src/editor/host.ts');
    const line = roadIndex.stretch(way, 0, 1);
    if (!line?.length) return null;
    let len = 0;
    const cum = [0];
    for (let i = 1; i < line.length; i++) cum.push(len += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const point = (s) => {
      let i = 1;
      while (i < line.length - 1 && cum[i] < s) i++;
      const t = (s - cum[i - 1]) / Math.max(cum[i] - cum[i - 1], 1e-6);
      return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t];
    };
    const g = (p) => L.ground(p[0], p[1]);
    const mid = point(len / 2);
    const site = { name: 'roadlive', x: mid[0], y: mid[1], z: g(mid), r: Math.max(60, len / 2) };
    const v = [...L.ring(site, ['air', 'far'])];
    // (from the ring's height a few metres of road do not show: straight down over the middle and both ends, close)
    v.push(L.at('top_mid', mid[0], mid[1], g(mid) + 70, 0, -89.9));
    for (const [id, p] of [['top_end0', line[0]], ['top_end1', line[line.length - 1]]]) v.push(L.at(id, p[0], p[1], g(p) + 45, 0, -89.9));
    v.push(...L.along('road', line, 1.3, 30, 40));
    for (const [id, p] of [['end0', line[0]], ['end1', line[line.length - 1]], ['mid', mid]]) v.push(...L.orbit(id, p[0], p[1], g(p), 30, 14, 4));
    const f = host().frame, ch = (p) => `${Math.floor((p[0] - f.detail[0]) / f.chunk)}_${Math.floor((p[1] - f.detail[1]) / f.chunk)}`;
    let was = ch(line[0]);
    for (let s = 2; s <= len; s += 2) {
      const p = point(s), c = ch(p);
      if (c !== was) v.push(...L.orbit(`seam_${was}_${c}`, p[0], p[1], g(p), 25, 10, 4));
      was = c;
    }
    return { views: v, line, len, site, chunks: [...new Set(line.map(ch))] };
  }, way);
  if (!views) throw new Error(`way ${way} is not in the road index`);
  const V = only ? views.views.filter((v) => only.has(v.id)) : views.views;
  log(`way ${way}: ${views.len.toFixed(0)} m, centre ${views.site.x.toFixed(0)}, ${views.site.y.toFixed(0)}; ${V.length} views`);

  const shoot = async (dir) => {
    await mkdir(dir, { recursive: true });
    for (const v of V) {
      const b64 = await page.evaluate(async ([v, settle]) => {
        const A = window.__accra, L = await import('/tools/look/ring.ts');
        A.setFov?.(v.fov ?? 56.8);
        const free = A.game?.o.free[0];
        if (free) free.set({ x: v.x, y: v.z, z: -v.y, yaw: (-v.hd * Math.PI) / 180, pitch: (v.p * Math.PI) / 180 });
        else A.look(v.x, v.y, v.z - L.ground(v.x, v.y), v.hd, v.p);
        await new Promise((r) => setTimeout(r, 600));
        await A.idle(60000);
        await new Promise((r) => setTimeout(r, settle));
        return new Promise((res) => requestAnimationFrame(() => res(document.getElementById('c').toDataURL('image/jpeg', 0.9))));
      }, [v, settle]);
      await writeFile(join(dir, `${v.id}.jpg`), Buffer.from(b64.slice(b64.indexOf(',') + 1), 'base64'));
    }
    await page.evaluate(() => window.__accra.setFov?.());
    log(`  ${V.length} shots -> ${dir}`);
  };

  // ---- before: the live packs
  log('before the edit:', await status());
  await shoot(join(out, 'before'));

  // ---- the edit, with the camera on the road from above and the page's frames timed while its chunks change
  const air = views.views.find((v) => v.id === 'air_n');
  await page.evaluate(([v]) => {
    const A = window.__accra, free = A.game?.o.free[0];
    if (free) free.set({ x: v.x, y: v.z, z: -v.y, yaw: (-v.hd * Math.PI) / 180, pitch: (v.p * Math.PI) / 180 });
    window.__fi = [];
    let last = performance.now();
    const tick = (t) => { window.__fi.push([t, t - last]); last = t; if (!window.__fiStop) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }, [air]);
  await page.evaluate(() => window.__accra.idle(60000));
  await page.waitForTimeout(3000);
  const tEdit = await page.evaluate(async ([way, width]) => {
    const re = await import('/src/editor/roadEdit.ts');
    re.patchScope({ way, t0: 0, t1: 1 }, (b) => ({ ...b, width }), 'livecheck');
    return performance.now();
  }, [way, width]);
  await page.waitForTimeout(800);
  const g0 = await ghost();
  log(`edited: width ${width} m over the whole way; ghost ${g0.visible ? 'shown' : 'NOT shown'} (${g0.n} indices); "${await status()}"`);
  await page.waitForFunction(() => window.__rl.roadLiveCurrent(), null, { timeout: 240000, polling: 100 });
  const tIn = await page.evaluate(() => performance.now());
  const g1 = await ghost();
  log(`preview in ${((tIn - tEdit) / 1000).toFixed(1)} s after the edit; ghost ${g1.visible ? 'STILL SHOWN' : 'gone'}; "${await status()}"`);
  await page.evaluate(() => window.__accra.idle(60000));
  await page.waitForTimeout(3000);
  const fi = await page.evaluate(([tEdit]) => { window.__fiStop = true; return window.__fi.filter(([t]) => t > tEdit - 3000); }, [tEdit]);
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
  const pre = fi.filter(([t]) => t < tEdit).map(([, d]) => d), post = fi.filter(([t]) => t >= tEdit).map(([, d]) => d);
  log(`frame intervals (ms, capped page): before the edit p50 ${q(pre, 0.5).toFixed(1)} p99 ${q(pre, 0.99).toFixed(1)} max ${Math.max(...pre).toFixed(1)}; ` +
    `from the edit to 3 s after the preview p50 ${q(post, 0.5).toFixed(1)} p99 ${q(post, 0.99).toFixed(1)} max ${Math.max(...post).toFixed(1)}; ` +
    `${post.filter((d) => d > 20).length} of ${post.length} over 20 ms`);
  const long = fi.filter(([t, d]) => t >= tEdit && d > 20).map(([t, d]) => `${d.toFixed(0)} ms at ${((t - tEdit) / 1000).toFixed(2)} s`);
  if (long.length) log(`  the long frames, from the edit (the preview came in at ${((tIn - tEdit) / 1000).toFixed(2)} s): ${long.join(', ')}`);
  const tick = await page.evaluate(async () => {
    const { host } = await import('/src/editor/host.ts');
    const h = host(), t = performance.now();
    for (let i = 0; i < 200; i++) JSON.stringify({ city: h.cityEdits.data, bridges: (h.worldEdits.data.bridges ?? []).filter((b) => !String(b.id).startsWith('city-')) });
    return (performance.now() - t) / 200;
  });
  log(`  the page's check of the edits (every 300 ms): ${(tick * 1000).toFixed(0)} us`);

  // ---- after: the preview
  await shoot(join(out, 'after'));

  // ---- the edit taken out: back to the live packs
  const undone = await page.evaluate(() => {
    const st = window.__accra.editor.store.getState(), top = st.past[st.past.length - 1];
    if (top?.label !== 'livecheck') return top?.label ?? null;
    st.undo();
    return 'livecheck';
  });
  if (undone !== 'livecheck') throw new Error(`the last undo step is "${undone}", not this check's edit: left as it is`);
  await page.waitForTimeout(800);
  await page.waitForFunction(() => window.__rl.roadLiveCurrent(), null, { timeout: 240000, polling: 100 });
  log(`edit taken out: "${await status()}"`);
  if (args.revert) {
    await page.evaluate(() => window.__accra.idle(60000));
    await shoot(join(out, 'reverted'));
  }
  await page.close();
} finally {
  await browser.close();
  const now = Object.fromEntries(await Promise.all(kept.map(async (f) => [f, await hash(f)])));
  for (const f of kept) log(now[f] === before[f] ? `${f}: as it was` : `${f}: CHANGED while this ran (by someone else: this check never saves)`);
}
