// The bake as Kobina uses it (30 Oct 2026: "when a road is edited and the editor save button is pressed, the edit is
// saved and applied and the ghost goes away"), on the real GPU against a dev server and the live data: a stretch of a
// main road near Makola given concrete in the editor's own way (the road picked, its stretch patched, Save), then
// timed: when the bake swaps the road packs, when the page has loaded them again and the ghost has gone, and that
// ways-baked.json as the server serves it stays as it was until the swap. Then the edit taken out and saved, and every file checked back to
// what it was. public/edits/city-edits.json and world.json are put back as they were at the end (Save writes both),
// unless something else wrote them since this check's last Save (then they are left, and it says so).
// Screenshots into docs/screens/<out>/ (kept out of git).
//   node tools/editor/bakecheck.mjs [--base=http://127.0.0.1:5173/] [--out=bakecheck] [--keep]   (--keep: leave the edit baked in)
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5173/';
const out = join(ROOT, 'docs/screens', args.out ?? 'bakecheck');
const data = join(ROOT, 'public/data/v1'), cityFile = join(ROOT, 'public/edits/city-edits.json'), worldFile = join(ROOT, 'public/edits/world.json');
await mkdir(out, { recursive: true });
const fail = [], errors = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
const sec = (t, t0) => `${((t - t0) / 1000).toFixed(0)} s`;

async function hashes() {
  const h = {};
  const files = ['manifest.json', 'ways-baked.json', 'ways-edit.json', 'ways.json', 'traffic.bin', ...(await readdir(join(data, 'packs'))).filter((f) => /^[rw]_.*\.bin$/.test(f)).map((f) => `packs/${f}`)];
  for (const f of files) { try { h[f] = createHash('sha1').update(await readFile(join(data, f))).digest('hex'); } catch { h[f] = null; } }
  for (const f of ['src/roads/interchanges.gen.ts']) h[f] = createHash('sha1').update(await readFile(join(ROOT, f))).digest('hex');
  return h;
}
const diff = (a, b) => Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k]);
const bakeNow = async () => (await fetch(`${base}__bake`)).json();
const servedBaked = async () => Buffer.from(await (await fetch(`${base}data/v1/ways-baked.json`, { cache: 'no-store' })).arrayBuffer());

// (a bake already running is waited out first)
while ((await bakeNow()).running) await new Promise((r) => setTimeout(r, 5000));
const before = await hashes();
const kept = { city: await readFile(cityFile), world: await readFile(worldFile) }, mine = { city: null, world: null };

// a main road of asphalt near Makola, longer than 300 m (as tools/editor/baketest.mjs picks it)
const idx = JSON.parse(await readFile(join(data, 'ways-edit.json'), 'utf8'));
const mak = [4937, -497];
let pick = null;
for (const w of idx.ways) {
  const [id, cls, , , , , , , mat, line] = w;
  if (cls > 3 || mat > 2 || line.length < 6) continue;
  let len = 0, x = line[0], y = line[1];
  const pts = [[x, y]];
  for (let i = 2; i < line.length; i += 2) { x += line[i]; y += line[i + 1]; pts.push([x, y]); }
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const d = Math.hypot(pts[0][0] - mak[0], pts[0][1] - mak[1]);
  if (len > 300 && (!pick || d < pick.d)) pick = { id, d, len };
}
console.log('the stretch: way', pick.id, `(${Math.round(pick.len)} m), 0.2 to 0.6 of it, asphalt to concrete`);

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?q=high`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  await page.evaluate(async () => (await import('/src/editor/modules/cityRoads.tsx')).indexReady());
  const shot = async (name) => { await page.evaluate(() => window.__accra.idle(30000)).catch(() => {}); await page.waitForTimeout(600); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('  shot', name); };
  const ghost = () => page.evaluate(async () => {
    const g = (await import('/src/editor/host.ts')).host().scene.getObjectByName('editor_road_ghosts');
    return { visible: !!g?.visible, n: g?.geometry.index?.count ?? 0 };
  });
  const status = () => page.evaluate(() => window.__accra.editor.store.getState().status);

  /** Save, then the timeline until the road packs are in and the bake has ended */
  async function saveAndWatch(label, ghostWanted) {
    const t0 = Date.now(), wb0 = await servedBaked();
    await page.evaluate(async () => (await import('/src/editor/actions.ts')).saveAll());
    mine.city = await readFile(cityFile); mine.world = await readFile(worldFile);
    console.log(`${label}: saved, "${await status()}"`);
    const first = await bakeNow();
    check(first.running && first.phase === 'roads', `${label}: the bake runs at once, roads first (${first.phase}, steps ${first.steps.join(' ')})`);
    const seq0 = first.seq;
    let swap = null, ghostGone = null, ended = null, early = false, pulsed = false, lastStage = '';
    while (Date.now() - t0 < 30 * 60000) {
      await new Promise((r) => setTimeout(r, 2000));
      const b = await bakeNow(), g = await ghost();
      if (b.stage !== lastStage) { console.log(`  ${sec(Date.now(), t0)}: ${b.phase || 'idle'} ${b.stage}`); lastStage = b.stage; }
      const s = b.swaps.find((w) => w.seq > seq0 && w.kind === 'roads');
      if (!swap && s) { swap = s; console.log(`  ${sec(s.at, t0)}: road packs live, ${s.packs.length} swapped (${s.packs.map((p) => p.join('_')).join(' ')})`); }
      if (!swap) {
        if (!(await servedBaked()).equals(wb0)) early = true;
        if (ghostWanted && g.visible && g.n > 0) pulsed = true;
      }
      if (swap && !ghostGone && !(g.visible && g.n > 0)) { ghostGone = Date.now(); console.log(`  ${sec(ghostGone, t0)}: no ghost; "${await status()}"`); }
      if (swap && !b.running) { ended = Date.now(); break; }
    }
    check(!!swap, `${label}: the road packs were swapped live${swap ? ` ${sec(swap.at, t0)} after Save` : ''}`);
    check(!early, `${label}: ways-baked.json stayed as it was until then`);
    if (ghostWanted) check(pulsed, `${label}: the ghost showed until then`);
    check(!!ghostGone && (!swap || ghostGone - swap.at < 30000), `${label}: no ghost ${ghostGone && swap ? `${sec(ghostGone, swap.at)} after the swap` : '(still there)'}`);
    const end = await bakeNow();
    check(!!ended && end.ok === true, `${label}: the bake ended well${ended ? ` ${sec(ended, t0)} after Save` : ''} (${end.error || 'no error'})`);
    const pending = await page.evaluate(async () => (await import('/src/editor/roadEdit.ts')).pendingCount());
    check(pending === 0, `${label}: nothing waits for the bake (${pending})`);
    return swap;
  }

  // ---- the edit, as the Properties make it
  const rowId = await page.evaluate(async (way) => {
    const cr = await import('/src/editor/modules/cityRoads.tsx'), re = await import('/src/editor/roadEdit.ts');
    cr.selectRoad(way);
    re.patchScope({ way, t0: 0.2, t1: 0.6 }, (b) => ({ ...b, surface: 'concrete' }), 'bakecheck');
    const st = window.__accra.editor.store.getState();
    const id = Object.keys(st.entities).find((k) => k.startsWith('redit:') && st.entities[k].data.way === way && st.entities[k].data.r.surface === 'concrete');
    st.select([id]);
    globalThis.__gwmZoom.fitSelection();
    return id;
  }, pick.id);
  check(!!rowId, `the edit row ${rowId}`);
  await page.waitForTimeout(1500);
  const g0 = await ghost();
  check(g0.visible && g0.n > 0, `a ghost over the stretch before Save (${g0.n} indices)`);
  await shot('1-ghost-before-save');
  const swap = await saveAndWatch('with the edit', true);
  await shot('2-baked');
  const mid = await hashes();
  console.log('changed by the edit:', diff(before, mid).join(', ') || 'nothing');
  if (swap) check(diff(before, mid).filter((f) => f.startsWith('packs/r_')).every((f) => swap.packs.some(([i, j]) => f === `packs/r_${i}_${j}.bin`)), 'every road pack that changed was told to the page');

  if (!args.keep) {
    // ---- the edit taken out, saved: the road as it was
    await page.evaluate((id) => window.__accra.editor.store.getState().removeEntities([id]), rowId);
    await page.waitForTimeout(500);
    await saveAndWatch('without it', false);
    await shot('3-as-before');
    const after = await hashes();
    const left = diff(before, after).filter((f) => f !== 'ways-baked.json');
    check(!left.length, left.length ? `NOT as before: ${left.join(', ')}` : 'every pack and file as it was before');
  }
  check(!errors.length, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
} finally {
  await browser.close();
  if (!args.keep) {
    for (const [k, f] of [['city', cityFile], ['world', worldFile]]) {
      const now = await readFile(f);
      if (!mine[k] || now.equals(mine[k])) await writeFile(f, kept[k]);
      else console.log(`WARN ${f} was written by something else during the check: left as it is`);
    }
  }
}
console.log(fail.length ? `${fail.length} FAILED` : 'all ok');
process.exit(fail.length ? 1 : 0);
