// The city's own dumpsters and bins in the editor (src/editor/modules/cityBins.tsx), checked by clicks on the real GPU
// against a dev server: a click picks one nobody placed, its switches reach what Save would write and what the game draws,
// Delete takes it out and undo brings it back, the gizmo's move and turn, "Back as the city has it", the block's list, and
// a placed home bin and a placed dumpster deleted. Nothing is saved.
//   node tools/editor/citybins.mjs [--base=http://127.0.0.1:5371/]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';
const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://127.0.0.1:5371/';
const out = join(ROOT, 'docs/screens/looks/homebins/editor');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
let fail = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail++; return ok; };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.on('pageerror', (e) => { console.error('  page error:', e.message); fail++; });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  const pane = page.getByRole('region', { name: 'Properties' });
  const shot = (n) => page.screenshot({ path: join(out, `${n}.jpg`), type: 'jpeg', quality: 90 });
  const E = (f, a) => page.evaluate(f, a);
  const bins = () => E(() => window.__accra.editor.host.worldEdits.data.bins ?? null);
  const total = () => E(() => window.__accra.wasteBins.kept.total());
  const flip = async (label) => { const t = pane.getByText(label, { exact: true }); await t.scrollIntoViewIfNeeded(); await t.click(); await page.waitForTimeout(350); };
  const undo = async () => { await E(() => window.__accra.editor.store.getState().undo()); await page.waitForTimeout(350); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // from `c` ahead of its front, look at it and answer where on the page it is
  const aim = async (b, f, h) => {
    await E(([b, f, h]) => { const A = window.__accra, x = b.x + Math.sin(b.head) * f, y = b.y + Math.cos(b.head) * f, g = A.groundAt(x, y); A.look(x, y, h, (Math.atan2(b.x - x, b.y - y) * 180) / Math.PI, (Math.atan2(b.z + 0.5 - g - h, f) * 180) / Math.PI); }, [b, f, h]);
    await E(() => window.__accra.idle(60000)); await page.waitForTimeout(500);
    return E(async (b) => { const h = window.__accra.editor.host, { viewRect } = await import('/src/ui/viewport.ts'); const v = new h.camera.position.constructor(b.x, b.z + 0.5, -b.y).project(h.camera); return [viewRect.x + ((v.x + 1) / 2) * viewRect.w, viewRect.y + ((1 - v.y) / 2) * viewRect.h]; }, b);
  };
  const sel = () => E(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]]; return e ? { id: e.id, kind: e.kind, name: e.name, data: e.data, position: e.position } : null; });
  await E(([x, y]) => window.__accra.look(x, y, 30, 0, -60), [2868.8, -1356]); await E(() => window.__accra.idle(90000));
  const all = await E(() => window.__accra.wasteBins.within(2740, -1480, 3000, -1230));
  const skip = all.find((b) => b.type === 42);
  // a home bin a ray from 2.6 m before it reaches (no wall or leaf between)
  const homes = all.filter((b) => b.type === 41 && (b.variant & 7) === 0 && !(b.variant & 4096)).sort((a, b) => Math.hypot(a.x - 2868, a.y + 1356) - Math.hypot(b.x - 2868, b.y + 1356));
  console.log(`the city's here: ${all.length}, skips ${all.filter((b) => b.type === 42).length}, full home bins ${homes.length}`);

  const pickOne = async (b, f, h, what) => {
    const [x, y] = await aim(b, f, h);
    await E(() => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select([]); }); await page.waitForTimeout(200);
    await page.mouse.click(x, y); await page.waitForTimeout(600);
    const s = await sel();
    return s?.kind === 'citybin' && Math.hypot(s.data.bx - b.x, s.data.by - b.y) < 0.01 ? s : (console.log(`  (${what} at ${b.x.toFixed(1)}, ${b.y.toFixed(1)}: the click picked ${s ? `${s.kind} ${s.name}` : 'nothing'})`), null);
  };
  const run = async (b, f, h, what) => {
    const key = `${b.type}:${b.x.toFixed(2)},${b.y.toFixed(2)}`, n0 = await total(), s = await pickOne(b, f, h, what);
    if (!check(!!s, `a click picks the city's own ${what}`)) return;
    check((await bins()) === null, '  picking it writes nothing');
    await pane.getByText('Trash in it', { exact: true }).waitFor({ timeout: 15000 });
    await shot(`${what}-1-picked`);
    const was = (await sel()).data.waste, v = b.variant;
    const own = { 'Trash in it': !(v & 4096), 'Trash around it': ((v >> 10) & 3) !== 2, Flies: !(v & 8192), Roaches: !(v & 16384) }, k = { 'Trash in it': 'trash', 'Trash around it': 'litter', Flies: 'flies', Roaches: 'roaches' };
    for (const l of Object.keys(own)) {
      await flip(l);
      const w = (await bins())?.[key]?.waste;
      check(w?.[k[l]] === !own[l], `  "${l}" ${own[l] ? 'off' : 'on'}: ${JSON.stringify(w)}`);
      if (l === 'Trash around it' && !own[l]) await shot(`${what}-2-litter`);
      await flip(l);
      check((await bins()) === null, `  and back: nothing kept (${JSON.stringify(await bins())})`);
    }
    if (was) check(false, '  it came with a record');
    await flip('Trash in it'); await shot(`${what}-3-switched`);
    // deleted by the key, and back by undo
    await E(() => document.activeElement?.blur?.());
    await page.keyboard.press('Delete'); await page.waitForTimeout(600);
    check((await total()) === n0 - 1 && (await bins())?.[key]?.hidden === true, `  Delete takes it out: ${n0} -> ${await total()}, kept ${JSON.stringify((await bins())?.[key])}`);
    await shot(`${what}-4-deleted`);
    await undo();
    check((await total()) === n0 && !(await bins())?.[key]?.hidden, `  undo brings it back: ${await total()}, kept ${JSON.stringify((await bins())?.[key])}`);
    // moved and turned (as the gizmo writes it)
    const id = s.id;
    await E((id) => window.__accra.editor.store.getState().select([id]), id);
    await E((id) => { const st = window.__accra.editor.store.getState(), e = st.entities[id]; st.pushHistory('Move'); st.updateEntity(id, { position: [e.position[0] + 1.5, e.position[1], e.position[2]], rotation: [0, 0, 0] }); }, id);
    await page.waitForTimeout(500);
    const m = (await bins())?.[key], foot = await E((id) => { const e = window.__accra.editor.store.getState().entities[id], h = window.__accra.editor.host; return e.position[1] - h.terrain.drawnAt(e.position[0], -e.position[2]); }, id);
    check(Math.abs(m?.x - b.x - 1.5) < 0.011 && m?.hd === 0 && Math.abs(foot) < 0.02, `  moved 1.5 m and turned north: ${JSON.stringify(m)}, its foot ${(foot * 1000).toFixed(0)} mm off the ground`);
    await shot(`${what}-5-moved`);
    await pane.getByText('Back as the city has it', { exact: true }).click(); await page.waitForTimeout(500);
    check((await bins()) === null && !(await sel()) && (await total()) === n0, '  "Back as the city has it": nothing kept');
    check(!!(await pickOne(b, f, h, what)), '  and a click picks it again where it was');
  };
  if (skip) await run(skip, 7, 2.2, 'dumpster'); else check(false, 'a skip of the city’s here');
  let ok = null;
  for (const b of homes) if (await pickOne(b, 2.6, 1.75, 'home bin')) { ok = b; break; }
  if (ok) await run(ok, 2.6, 1.75, 'homebin'); else check(false, 'a home bin reached by a click');

  // its block's list
  const block = await E((b) => { const f = window.__accra.editor.host.frame; return `${Math.floor((b.x - f.detail[0]) / f.chunk)},${Math.floor((b.y - f.detail[1]) / f.chunk)}`; }, skip);
  const listed = await E(async (block) => { const { blockGroupList } = await import('/src/editor/extensions.ts'); blockGroupList().find((g) => g.key === 'bins').expand(block); return Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'citybin').length; }, block);
  check(listed > 1, `the block's "Bins and dumpsters" lists ${listed}`);

  // several at once, then the placed ones
  const n1 = await total(), three = await E(() => { const st = window.__accra.editor.store.getState(), ids = Object.values(st.entities).filter((e) => e.kind === 'citybin').slice(0, 3).map((e) => e.id); st.select(ids); return ids; });
  await E(() => document.activeElement?.blur?.()); await page.keyboard.press('Delete'); await page.waitForTimeout(500);
  check((await total()) === n1 - 3, `three deleted at once: ${n1} -> ${await total()}`);
  await undo(); check((await total()) === n1 && (await bins()) === null, `undo: ${await total()}`);
  const spot = await aim({ ...skip, x: 2868.8, y: -1356, z: await E(() => window.__accra.groundAt(2868.8, -1356)), head: Math.PI }, 8, 5);
  for (const [asset, what] of [['accra/waste/wheelie-full', 'home bin'], ['accra/waste/skip', 'dumpster']]) {
    const n = await total(), had = await E(() => Object.keys(window.__accra.editor.store.getState().entities));
    await E((a) => { window.__accra.editor.tools.getState().set({ assetId: a }); window.__accra.editor.store.getState().setTool('place.asset'); }, asset); await page.waitForTimeout(300);
    await page.mouse.click(...spot); await page.waitForTimeout(1200);
    const id = await E((had) => Object.values(window.__accra.editor.store.getState().entities).find((e) => e.kind === 'asset' && !had.includes(e.id))?.id ?? null, had);
    if (!check(!!id && (await total()) === n + 1, `a ${what} placed by a click`)) continue;
    // picked by a click, switched, deleted
    await E(() => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select([]); }); await page.waitForTimeout(200);
    await page.mouse.click(spot[0], spot[1]); await page.waitForTimeout(600);
    check((await sel())?.id === id, `  a click picks it (${(await sel())?.name})`);
    await flip('Trash in it'); check((await E((id) => window.__accra.editor.store.getState().entities[id].data.rec?.waste ?? window.__accra.editor.host.worldEdits.data.assets.at(-1).waste, id))?.trash === false, '  its trash off');
    await shot(`placed-${asset.split('/').pop()}`);
    await E(() => document.activeElement?.blur?.()); await page.keyboard.press('Delete'); await page.waitForTimeout(500);
    check((await total()) === n, `  Delete takes it out: ${n + 1} -> ${await total()}`);
  }
} finally { await browser.close(); }
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
