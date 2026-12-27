// The selling points in the editor, checked by clicks on the real GPU against a dev server: one of the city's own picked,
// what it sells, its goods, age and hours changed, deleted and undone, moved and turned, "Back as the city has it", its
// block's list; one placed from the asset library, picked, changed, deleted; and a building's shops told what to sell.
// Nothing is saved.
//   node tools/trade/editcheck.mjs <outdir> [--base=http://127.0.0.1:5391/] [--only=city:vegetables,list,place,shops]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const out = process.argv.slice(2).find((a) => !a.startsWith('--')), base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://127.0.0.1:5391/';
if (!out) throw new Error('say where the pictures go: node tools/trade/editcheck.mjs <outdir>');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
let fail = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail++; return ok; };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.on('pageerror', (e) => { console.error('  page error:', e.message); fail++; });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.addInitScript(() => performance.setResourceTimingBufferSize(20000));
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  // (a module as the page has it: the dev server stamps an edited one's address, and a bare one would be a second copy)
  await page.evaluate(() => { window.mod = (p) => import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => new URL(n).pathname === p) ?? p); });
  const E = (f, a) => page.evaluate(f, a), pane = page.getByRole('region', { name: 'Properties' });
  const shot = (n) => page.screenshot({ path: join(out, `${n}.jpg`), type: 'jpeg', quality: 90, timeout: 60000 }).catch((e) => console.log(`     (no picture of ${n}: ${e.message.split('\n')[0]})`));
  const stands = () => E(() => window.__accra.editor.host.worldEdits.data.stands ?? null);
  const undo = async () => { await E(() => window.__accra.editor.store.getState().undo()); await page.waitForTimeout(350); };
  const key = async (k) => { await E(() => document.activeElement?.blur?.()); await page.keyboard.press(k); await page.waitForTimeout(500); };
  const sel = () => E(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]]; return e ? { id: e.id, kind: e.kind, name: e.name, data: e.data, position: e.position, scale: e.scale } : null; });
  // what the game draws within half a metre of a place: each one's recipe (Trade.nearby: the stands as drawn, edits and all)
  const drawn = (x, y) => E(([x, y]) => { const n = window.__accra.trade.nearby(x, y, 4, 24, 12), o = []; for (let i = 0; i < n.length; i += 8) if (Math.hypot(n[i + 1] - x, n[i + 2] - y) < 0.5) o.push(window.KINDS[n[i]].id); return o; }, [x, y]);
  await E(async () => { const G = await window.mod('/src/render/gameProps.ts'); window.KINDS = G.TRADE_KINDS; window.standKey = G.standKey; });
  // before it at `f` metres and `h` up, looking at `up` over its foot: where that is on the page
  const aim = async (b, f, h, up) => {
    await E(([b, f, h, up]) => { const A = window.__accra, x = b.x + Math.sin(b.head) * f, y = b.y + Math.cos(b.head) * f, g = A.groundAt(x, y), z = b.z ?? A.groundAt(b.x, b.y), e = b.z === undefined ? h : b.z + h - g; A.look(x, y, e, (Math.atan2(b.x - x, b.y - y) * 180) / Math.PI, (Math.atan2(z + up - g - e, f) * 180) / Math.PI); }, [b, f, h, up]);
    await E(() => window.__accra.idle(60000)); await page.waitForTimeout(500);
    return E(async ([b, up]) => { const h = window.__accra.editor.host, { viewRect } = await window.mod('/src/ui/viewport.ts'), v = new h.camera.position.constructor(b.x, (b.z ?? window.__accra.groundAt(b.x, b.y)) + up, -b.y).project(h.camera); return [viewRect.x + ((v.x + 1) / 2) * viewRect.w, viewRect.y + ((1 - v.y) / 2) * viewRect.h]; }, [b, up]);
  };
  const click = async (at) => {
    await E(() => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select([]); }); await page.waitForTimeout(200);
    await page.mouse.click(...at); await page.waitForTimeout(600);
    return sel();
  };

  // ---- the city's own, at Makola; a bar's tables, which stand on its floor, at Labadi
  const near = async ([x, y]) => {
    await E(([x, y]) => window.__accra.look(x, y, 30, 0, -60), [x, y]); await E(() => window.__accra.idle(90000));
    const l = await E(([x, y]) => [...window.__accra.trade.within(x - 110, y - 110, x + 110, y + 110)].map((i) => { const r = window.__accra.trade.record(i); return { i, id: window.KINDS[r[0]].id, x: r[1], y: r[2], ...(Number.isFinite(r[3]) ? { z: r[3] } : {}), head: r[4], stock: r[10], d: Math.hypot(r[1] - x, r[2] - y) }; }).sort((a, b) => a.d - b.d), [x, y]);
    console.log(`the city's within 110 m of ${x}, ${y}: ${l.length}`);
    return l;
  };
  const C = [4418, -2331];
  let all = await near(C);
  for (const [kind, to, up, f] of only && !only.some((o) => o.startsWith('city')) ? [] : [['vegetables', 'popcorn-table', 0.75, 4], ['timber-mercy', 'moca-booth-large', 1.6, 6], ['moca-counter', 'ice-drinks', 0.6, 4], ['bar-table', 'bar-table-food', 0.7, 3.2]].filter((q) => !only?.some((o) => o.startsWith('city:')) || only.includes(`city:${q[0]}`))) {
    if (kind === 'bar-table') all = await near([8820, -5312]);
    let b = null, at = null, s = null;
    for (const q of all.filter((q) => q.id === kind).slice(0, 6)) {
      at = await aim(q, f, 1.9, up); s = await click(at);
      if (s?.kind === 'citystand' && Math.hypot(s.data.bx - q.x, s.data.by - q.y) < 0.01) { b = q; break; }
      console.log(`     (${kind} at ${q.x.toFixed(1)}, ${q.y.toFixed(1)}: the click picked ${s ? `${s.kind} ${s.name}` : 'nothing'})`);
    }
    if (!b) await shot(`${kind}-0-missed`);
    if (!check(!!b, `a click picks one of the city's (${kind})`)) continue;
    const k = await E((b) => window.standKey(b.id, b.x, b.y, b.z), b);
    check((await stands()) === null, '  picking it writes nothing');
    await shot(`${kind}-1-picked`);
    if (!check(await pane.getByText('What it sells').first().waitFor({ timeout: 8000 }).then(() => true, () => false), '  its Properties open')) { console.log((await pane.innerText().catch((e) => e.message)).slice(0, 500)); continue; }
    await pane.getByRole('combobox').first().selectOption(to).catch(async () => { await pane.getByRole('combobox').first().click(); await page.getByRole('option', { name: await E((t) => window.KINDS.find((q) => q.id === t).name, to), exact: true }).click(); });
    await page.waitForTimeout(700);
    check((await stands())?.[k]?.recipe === to && (await drawn(b.x, b.y)).includes(to) && !(await drawn(b.x, b.y)).includes(kind), `  it sells ${to} instead: ${JSON.stringify((await stands())?.[k])}, drawn ${await drawn(b.x, b.y)}`);
    await shot(`${kind}-2-changed`);
    await undo(); check((await stands()) === null && (await drawn(b.x, b.y)).includes(kind), `  undo: drawn ${await drawn(b.x, b.y)}`);
    if (await pane.getByText('Open all night', { exact: true }).count()) {
      await pane.getByText('Open all night', { exact: true }).click(); await page.waitForTimeout(300);
      check((await stands())?.[k]?.trade?.open === true, `  open all night: ${JSON.stringify((await stands())?.[k])}`);
      await undo();
    }
    await key('Delete');
    check((await stands())?.[k]?.hidden === true && !(await drawn(b.x, b.y)).includes(kind), `  Delete takes it out: drawn ${await drawn(b.x, b.y)}`);
    await shot(`${kind}-3-deleted`);
    await undo(); check((await drawn(b.x, b.y)).includes(kind), '  undo brings it back');
    await E((id) => { const st = window.__accra.editor.store.getState(), e = st.entities[id]; st.select([id]); st.pushHistory('Move'); st.updateEntity(id, { position: [e.position[0] + 2, e.position[1], e.position[2]], rotation: [0, 0, 0] }); }, s.id);
    await page.waitForTimeout(600);
    const m = (await stands())?.[k];
    check(Math.abs(m?.x - b.x - 2) < 0.011 && (await drawn(b.x + 2, b.y)).includes(kind) && !(await drawn(b.x, b.y)).includes(kind), `  moved 2 m east and turned: ${JSON.stringify(m)}`);
    if (b.z !== undefined) { const p = await sel(), i = await E(([x, y]) => { const n = window.__accra.trade.nearby(x, y, 1, 8, 12); return n[3]; }, [b.x + 2, b.y]); check(Math.abs(p.position[1] - b.z) < 0.02 && Math.abs(i - b.z) < 0.02, `  still on its floor at ${b.z.toFixed(2)} m: ${p.position[1].toFixed(2)}, drawn ${i?.toFixed(2)}`); }
    await shot(`${kind}-4-moved`);
    await pane.getByText('Back as the city has it', { exact: true }).click(); await page.waitForTimeout(500);
    check((await stands()) === null && !(await sel()) && (await drawn(b.x, b.y)).includes(kind), '  "Back as the city has it": nothing kept, drawn where it was');
    const again = await click(at); check(again?.id === s.id, '  and a click picks it again');
  }

  if (only?.length === 1 && only[0] === 'city:bar-table') { console.log(fail ? `${fail} wrong` : 'all right'); process.exitCode = fail ? 1 : 0; await browser.close(); process.exit(); }
  // ---- its block's list
  const listed = await E(async ([x, y]) => { const f = window.__accra.editor.host.frame, b = `${Math.floor((x - f.detail[0]) / f.chunk)},${Math.floor((y - f.detail[1]) / f.chunk)}`; const { blockGroupList } = await window.mod('/src/editor/extensions.ts'); const g = blockGroupList().find((g) => g.key === 'stands'); if (!g) return -blockGroupList().length - 1; g.expand(b); return Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'citystand').length; }, C);
  check(listed > 20, `the block's "Selling points" lists ${listed}`);

  // ---- placed from the asset library, on open ground beside the car park
  const spot = await E(([x, y]) => { for (let r = 6; r < 90; r += 3) for (let a = 0; a < 24; a++) { const p = [x + Math.cos(a * 0.262) * r, y + Math.sin(a * 0.262) * r]; if (!window.__accra.trade.within(p[0] - 5, p[1] - 14, p[0] + 5, p[1] + 5).length) return p; } return null; }, C);
  for (const id of ['umbrella', 'umbrella-beach', 'juice', 'corn', 'popcorn', 'moca-booth', 'container-blessed-hour', 'front-shoes']) {
    const kind = await E((id) => window.KINDS.find((q) => q.id === id)?.id ?? null, id);
    if (!kind) { console.log(`     (no recipe called ${id})`); continue; }
    const at = await aim({ x: spot[0], y: spot[1], head: Math.PI }, 8, 3, 0), had = await E(() => Object.keys(window.__accra.editor.store.getState().entities));
    await E((a) => { window.__accra.editor.tools.getState().set({ assetId: a }); window.__accra.editor.store.getState().setTool('place.asset'); }, `accra/trade/${id}`); await page.waitForTimeout(300);
    await page.mouse.click(...at); await page.waitForTimeout(900);
    const e = await E((had) => { const e = Object.values(window.__accra.editor.store.getState().entities).find((e) => e.kind === 'asset' && !had.includes(e.id)); return e ? { id: e.id, x: e.position[0], y: -e.position[2] } : null; }, had);
    if (!check(!!e && (await drawn(e.x, e.y)).includes(id), `${id} placed by a click`)) continue;
    const up = id.startsWith('umbrella') ? 1.2 : 0.7, p = await aim({ x: e.x, y: e.y, head: Math.PI }, 6, 1.9, up), s = await click(p);
    check(s?.id === e.id, `  a click picks it (${s?.name ?? 'nothing'})`);
    await shot(`placed-${id}`);
    await E((id) => window.__accra.editor.store.getState().select([id]), e.id); await key('Delete');
    check(!(await drawn(e.x, e.y)).includes(id), '  Delete takes it out');
  }

  // ---- a building's shops, at Nima
  await E(() => window.__accra.look(2262, -3322, 6, 20, -8)); await E(() => window.__accra.idle(90000)); await page.waitForTimeout(800);
  // (the shops' goods out on the ground say where their fronts are and which way they face: from the street, a click over
  // one, on the wall its sign is on)
  let got = null, from = null;
  const fronts = await E(() => { const n = window.__accra.trade.nearby(2262, -3322, 250, 400, 12), o = []; for (let i = 0; i < n.length; i += 8) if (window.KINDS[n[i]].id.startsWith('front-')) o.push({ x: n[i + 1], y: n[i + 2], head: Math.atan2(n[i + 4], n[i + 5]), id: window.KINDS[n[i]].id }); return o; });
  console.log(`     shop fronts with goods out: ${fronts.length}`);
  for (const b of fronts.slice(0, 12)) {
    const at = await aim(b, 9, 1.9, 2.9), s = await click(at);
    console.log(`     (${b.id} at ${b.x.toFixed(1)}, ${b.y.toFixed(1)}: the click picked ${s ? `${s.kind} ${s.name}` : 'nothing'})`);
    if (s?.kind === 'building' && s.data?.shopSells !== undefined && await pane.getByText('Shops', { exact: true }).count()) { got = { s }; from = b; break; }
  }
  if (check(!!got, `a building with shops picked by a click (${got?.s.name})`)) {
    await pane.getByText('Shops', { exact: true }).first().click(); await page.waitForTimeout(400); await shot('shops-1-as-they-are');
    // (its fronts from the street, the outline off: the goods behind the glass and the grilles)
    const front = async (n) => {
      await E(() => window.__accra.editor.store.getState().select([])); await aim(from, 7, 1.7, 1.5);
      await page.waitForTimeout(400); await E(() => window.__accra.idle(60000)); await page.waitForTimeout(900); await shot(n);
    };
    await front('shops-1-fronts');
    for (const n of [0, 3, 4]) {
      await E(([id, n]) => { const st = window.__accra.editor.store.getState(), e = st.entities[id]; st.updateEntity(id, { data: { ...e.data, shopSells: n, shopStock: 1, shopOpen: 1 } }); }, [got.s.id, n]);
      await front(`shops-2-sells-${n}`);
    }
    const kept = await E((bid) => { for (const b of Object.values(window.__accra.editor.host.worldEdits.data.blocks)) if (b.buildings?.[bid]) return b.buildings[bid]; return null; }, got.s.data.bid);
    check(kept?.shopSells === 4 && kept.shopStock === 1 && kept.shopOpen === 1, `  kept for Save: ${JSON.stringify(kept)}`);
  }
} finally { await browser.close(); }
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
