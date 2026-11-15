// Edits keyed by index in the packs through the editor's bake (tools/vite.world.ts; tools/editor/bakepacks.py
// carry_edits; src/editor/carry.ts). world.json keys the editor's kerb, surface and furniture edits by their place among
// a block's in its road pack, and its wall and gate edits by their place in its wall pack; a bake that builds a block
// again can renumber them. On the real GPU against a dev server and the live data. By default (--edit=order) the kerbs,
// surfaces and furniture of four blocks with such edits are put in reverse order in the stage's roads.pkl, and the
// walls and gates of two in walls.pkl (each where it was, its number changed), and the packs swapped from them (POST
// /__bake?packs=1&walls=1); with --edit=kerbs or --edit=dirt a stretch of a road through blocks with kerb edits is
// given kerbs on both sides, or made dirt, in the editor and saved (30 Oct 2026 neither renumbered anything with an
// edit). Once the packs are live: every edit is on the same thing as before (the thing its new index names is the one
// its old index named, read through the editor's own readers before and after: kerbs and walls along the same line,
// surfaces over the same outline, furniture of the same type in the same place; gates read from the wall packs here);
// world.json has the carried numbering; the page that saved and a second editor page that did nothing (a stale tab)
// hold the same, so their next Save writes it. Then, for --edit=order, roads.pkl and walls.pkl are put back and the
// packs swapped again (they are put back in any case at the end); otherwise the edit is taken out and saved while what
// follows the roads still runs (a kerb on a side changes the carriageways' shape: the plots, walls and lane graph
// follow, and the new save stops them): the edits and every road pack back as they were; the wall packs and
// traffic.bin too when the bake has ended (--wait-end, and always for --edit=order). world.json is put back byte for
// byte at the end when its edits are as they were (the bake rewrites its savedAt), and city-edits.json when nothing
// else wrote it.
//   node tools/editor/carrycheck.mjs [--base=http://127.0.0.1:5173/] [--way=14017503 --t0=0.0205 --t1=0.1018]
//     [--edit=order|kerbs|dirt] [--wait-end]
import { createHash } from 'node:crypto';
import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5173/';
const way = Number(args.way ?? 14017503), t0 = Number(args.t0 ?? 0.0205), t1 = Number(args.t1 ?? 0.1018), edit = args.edit ?? 'order';
const order = edit === 'order', waitEnd = order || !!args['wait-end'];
const data = join(ROOT, 'public/data/v1'), cityFile = join(ROOT, 'public/edits/city-edits.json'), worldFile = join(ROOT, 'public/edits/world.json');
const fail = [], errors = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
const stable = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const bakeNow = async () => { for (;;) { try { return await (await fetch(`${base}__bake`)).json(); } catch { await new Promise((r) => setTimeout(r, 2000)); } } };
const PARTS = ['kerbs', 'surfaces', 'furniture', 'walls', 'gates'];
const ROAD_BLOCKS = [[44, 6], [43, 9], [51, 8], [43, 6]], WALL_BLOCKS = [[43, 6], [42, 4]];
const stageFile = (n) => join(ROOT, `pipeline/cache/stage/${n}.pkl`), keepFile = (n) => join(ROOT, `pipeline/cache/bake/${n}.pkl.keep`);
const py = (code) => execFileSync('uv', ['run', 'python', '-c', code], { cwd: join(ROOT, 'pipeline'), encoding: 'utf8', maxBuffer: 1 << 24 });
/** the kerbs, surfaces and furniture of these blocks in reverse order in roads.pkl (each as it was; its number changed) */
const reverseRoads = (blocks) => py(`import pickle, os
p = 'cache/stage/roads.pkl'
d = pickle.load(open(p, 'rb'))
for c in ${JSON.stringify(blocks)}:
    ch = d['chunks'][tuple(c)]
    for k in ('kerbs', 'furniture', 'surfaces', 'sidewalks', 'shoulders', 'decks', 'medians', 'landings'):
        if k in ch:
            ch[k] = ch[k][::-1]
    print(c, len(ch['kerbs']), 'kerbs,', len(ch['furniture']), 'furniture,', sum(len(ch.get(k, [])) for k in ('surfaces', 'sidewalks', 'shoulders', 'decks', 'medians', 'landings')), 'surfaces reversed')
pickle.dump(d, open(p + '.tmp', 'wb'), protocol=pickle.HIGHEST_PROTOCOL)
os.replace(p + '.tmp', p)`);
/** the walls and gates that start in these blocks in reverse order in walls.pkl */
const reverseWalls = (blocks) => py(`import pickle, os
p = 'cache/stage/walls.pkl'
W = pickle.load(open(p, 'rb'))
for ci, cj in ${JSON.stringify(blocks)}:
    x0, y0 = -20000.0 + ci * 500.0, -10000.0 + cj * 500.0
    inside = lambda x, y: x0 <= x < x0 + 500.0 and y0 <= y < y0 + 500.0
    I = [i for i, w in enumerate(W['walls']) if inside(w['xy'][0][0], w['xy'][0][1])]
    for i, w in zip(I, [W['walls'][i] for i in I][::-1]):
        W['walls'][i] = w
    G = [i for i, g in enumerate(W['gates']) if inside(g['x'], g['y'])]
    for i, g in zip(G, [W['gates'][i] for i in G][::-1]):
        W['gates'][i] = g
    print((ci, cj), len(I), 'walls,', len(G), 'gates reversed')
pickle.dump(W, open(p + '.tmp', 'wb'), protocol=pickle.HIGHEST_PROTOCOL)
os.replace(p + '.tmp', p)`);
const packsOnly = async () => { await fetch(`${base}__bake?packs=1&walls=1`, { method: 'POST' }); };
const partsOf = (blocks) => Object.fromEntries(Object.entries(blocks ?? {}).map(([k, b]) => [k, Object.fromEntries(PARTS.filter((f) => b[f]).map((f) => [f, b[f]]))]).filter(([, b]) => Object.keys(b).length));
const readWorld = async () => JSON.parse(await readFile(worldFile, 'utf8'));
async function packHashes(re) {
  const h = {};
  for (const f of (await readdir(join(data, 'packs'))).filter((f) => re.test(f))) h[f] = createHash('sha1').update(await readFile(join(data, 'packs', f))).digest('hex');
  return h;
}
const traffic = async () => createHash('sha1').update(await readFile(join(data, 'traffic.bin'))).digest('hex');

/** the gates of these blocks as the live wall packs have them: [x, y] by index (read here, not by the carry's reader) */
async function gatesOf(keys) {
  const DT = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array, i32: Int32Array, f32: Float32Array };
  const out = {}, man = JSON.parse(await readFile(join(data, 'manifest.json'), 'utf8'));
  for (const key of keys) {
    const [ci, cj] = key.split(',').map(Number), p = man.packs.find((q) => q.i === Math.floor(ci / 4) && q.j === Math.floor(cj / 4));
    out[key] = [];
    if (!p?.walls) continue;
    const raw = gunzipSync(await readFile(join(data, p.walls))), hl = raw.readUInt32LE(4), meta = JSON.parse(raw.subarray(8, 8 + hl).toString('utf8'));
    const at = 8 + hl + ((8 - ((8 + hl) % 8)) % 8), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
    const sec = (n) => { const s = meta.sections[n]; return new DT[s.dtype](buf, at + s.offset, s.count); };
    const ij = sec('chunk_ij'), gn = sec('gt_n'), gq = sec('gt_q');
    let g = 0;
    for (let c = 0; c < gn.length; c++) {
      const ox = -20000 + (p.i * 4 + ij[2 * c] + 0.5) * 500, oy = -10000 + (p.j * 4 + ij[2 * c + 1] + 0.5) * 500;
      for (let k = 0; k < gn[c]; k++, g++) if (p.i * 4 + ij[2 * c] === ci && p.j * 4 + ij[2 * c + 1] === cj) out[key].push([gq[2 * g] * meta.quant + ox, gq[2 * g + 1] * meta.quant + oy]);
    }
  }
  return out;
}

/** mean distance (m) from points along a to the line b, both ways, the larger */
function apart(a, b) {
  const along = (q) => { const out = []; for (let i = 0; i + 1 < q.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]) / 0.5)); for (let k = 0; k < n; k++) out.push([q[i][0] + ((q[i + 1][0] - q[i][0]) * k) / n, q[i][1] + ((q[i + 1][1] - q[i][1]) * k) / n]); } out.push(q[q.length - 1]); return out; };
  const to = (p, q) => { let d = Infinity; for (let i = 0; i + 1 < q.length; i++) { const ax = q[i][0], ay = q[i][1], ex = q[i + 1][0] - ax, ey = q[i + 1][1] - ay, l2 = ex * ex + ey * ey || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - ay) * ey) / l2)); d = Math.min(d, Math.hypot(ax + ex * t - p[0], ay + ey * t - p[1])); } return d; };
  const m = (x, y) => { const s = along(x); return s.reduce((acc, p) => acc + to(p, y), 0) / s.length; };
  return Math.max(m(a, b), m(b, a));
}
const ring = (q) => [...q, q[0]];
/** whether two reads of a thing are the same thing */
const SAME = {
  kerbs: (a, b) => a.length >= 2 && b.length >= 2 && apart(a, b) < 0.6,
  walls: (a, b) => a.length >= 2 && b.length >= 2 && apart(a, b) < 0.6,
  surfaces: (a, b) => a.length >= 3 && b.length >= 3 && apart(ring(a), ring(b)) < 0.6,
  furniture: (a, b) => !!a && !!b && a.t === b.t && Math.hypot(a.x - b.x, a.y - b.y) < 0.1,
  gates: (a, b) => !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.1,
};
const editsOf = (f, part) => (f === 'furniture' ? part : part?.edits) ?? {};

for (let b = await bakeNow(); b.running; b = await bakeNow()) await new Promise((r) => setTimeout(r, 5000));
const keptCity = await readFile(cityFile), keptWorld = await readFile(worldFile), orig = await readWorld();
const origParts = partsOf(orig.blocks), roadsBefore = await packHashes(/^r_.*\.bin$/), wallsBefore = await packHashes(/^w_.*\.bin$/), trafficBefore = await traffic();
await writeFile(join(ROOT, 'pipeline/cache/bake/carrycheck-before.json'), JSON.stringify({ ...wallsBefore, 'traffic.bin': trafficBefore }, null, 1));
let mineCity = null;
const count = (f) => Object.values(origParts).reduce((a, b) => a + Object.keys(editsOf(f, b[f])).length, 0);
console.log(`${order ? `the kerbs, surfaces and furniture of ${ROAD_BLOCKS.join(' ')} and the walls and gates of ${WALL_BLOCKS.join(' ')} in reverse order` : `the stretch: way ${way}, ${t0} to ${t1} of it, ${edit === 'dirt' ? 'made dirt' : 'kerbs on both sides'}`}; edits by index: ${PARTS.map((f) => `${count(f)} ${f}`).join(', ')}`);

let rowId = null;
const browser = await launchGpuBrowser();
try {
  const open = async (label) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label}: ${m.text().slice(0, 300)}`); });
    page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
    await page.goto(`${base}?q=high`);
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
    await page.evaluate(() => window.__accra.idle(90000));
    await page.evaluate(() => window.__accra.editor.setOpen(true));
    return page;
  };
  const A = await open('A'), B = await open('B');
  await A.evaluate(async () => (await import('/src/editor/modules/cityRoads.tsx')).indexReady());
  const pageParts = (p) => p.evaluate(async (parts) => {
    const b = (await import('/src/editor/host.ts')).host().worldEdits.data.blocks;
    return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Object.fromEntries(parts.filter((f) => v[f]).map((f) => [f, v[f]]))]).filter(([, v]) => Object.keys(v).length));
  }, PARTS);
  const samePages = async (label, disk) => {
    for (const [n, p] of [['the page that saved', A], ['the other editor page (it did nothing)', B]]) {
      const got = partsOf(await pageParts(p)), off = Object.keys({ ...got, ...disk }).filter((k) => stable(got[k] ?? null) !== stable(disk[k] ?? null));
      check(!off.length, `${label}: ${n} holds world.json's edits by index${off.length ? ` (not in ${off.join(' ')})` : ''}`);
    }
  };
  /** each edited thing as the page reads it from the live packs (gates: from the wall packs, here) */
  const things = async (parts) => ({
    ...(await A.evaluate(async (pz) => {
      const bd = await import('/src/editor/blockData.ts'), km = await import('/src/editor/modules/kerbs.tsx');
      const sm = await import('/src/editor/modules/surfaces.tsx'), wm = await import('/src/editor/modules/walls.tsx');
      const out = {};
      for (const [key, b] of Object.entries(pz)) {
        const rb = await bd.blockRoadBits(key);
        if (b.walls) await bd.blockWalls(key);
        const o = (out[key] = {});
        if (b.kerbs) o.kerbs = Object.fromEntries(Object.keys(b.kerbs.edits ?? {}).map((j) => [j, km.kerbDataPts(key, Number(j))]));
        if (b.surfaces) o.surfaces = Object.fromEntries(Object.keys(b.surfaces.edits ?? {}).map((j) => [j, sm.surfDataRings(key, Number(j))[0] ?? []]));
        if (b.furniture) o.furniture = Object.fromEntries(Object.keys(b.furniture).map((j) => [j, rb && Number(j) < rb.fn ? { t: rb.fType[j], x: rb.fX[j], y: rb.fY[j] } : null]));
        if (b.walls) o.walls = Object.fromEntries(Object.keys(b.walls.edits ?? {}).map((j) => [j, wm.dataPts(key, Number(j))]));
      }
      return out;
    }, parts)),
    gates: await gatesOf(Object.keys(parts).filter((k) => parts[k].gates)),
  });
  const thingAt = (t, key, f, j) => (f === 'gates' ? t.gates[key]?.[j] : t[key]?.[f]?.[j]);
  const thingsBefore = await things(origParts);

  /** Save (or `go`), until its road packs are live (and the bake has ended, with `toEnd`) */
  async function saveAndWait(label, toEnd, go = null) {
    const tS = Date.now(), b0 = await bakeNow(), seq0 = b0.seq;
    if (b0.running) console.log(`  saved while the bake runs ${b0.stage} (${b0.phase})`);
    if (go) await go();
    else {
      await A.evaluate(async () => (await import('/src/editor/actions.ts')).saveAll());
      mineCity = await readFile(cityFile);
    }
    let swap = null, b = b0;
    while (Date.now() - tS < 60 * 60000) {
      await new Promise((r) => setTimeout(r, 3000));
      b = await bakeNow();
      swap ??= b.swaps.find((w) => w.seq > seq0 && w.kind === 'roads') ?? null;
      if (swap && (!toEnd || !b.running)) break;
    }
    const swaps = b.swaps.filter((w) => w.seq > seq0);
    check(!!swap && b.ok !== false, `${label}: road packs live ${swap ? `${Math.round((swap.at - tS) / 1000)} s` : 'never'} after Save, ${swap?.packs.length ?? 0} swapped; the bake ${b.running ? `goes on (${b.stage}, owed ${b.owed.join(' ')})` : b.ok ? 'ended well' : 'FAILED ' + b.error}`);
    for (const w of swaps) console.log(`  ${w.kind} swap: ${w.packs.length} packs; edits carried in ${w.edits ? Object.keys(w.edits.blocks).join(' ') || 'no block' : 'no block'}${w.edits?.byHand ? `, ${w.edits.byHand} by hand` : ''}`);
    // (the pages hear of a swap within 3 s while a bake runs, within 10 s otherwise)
    await new Promise((r) => setTimeout(r, 14000));
    const disk = partsOf((await readWorld()).blocks);
    await samePages(label, disk);
    return { swaps, disk };
  }

  // ---- the stretch changed, as the road's Properties do it (or the order changed in roads.pkl and walls.pkl)
  if (order) {
    for (const n of ['roads', 'walls']) await copyFile(stageFile(n), keepFile(n));
    console.log(reverseRoads(ROAD_BLOCKS).trim());
    console.log(reverseWalls(WALL_BLOCKS).trim());
  } else await A.evaluate(async ({ way, t0, t1, edit }) => {
    const re = await import('/src/editor/roadEdit.ts');
    (await import('/src/editor/modules/cityRoads.tsx')).selectRoad(way);
    re.patchScope({ way, t0, t1 }, (b) => (edit === 'dirt' ? { ...b, surface: 'dirt' } : { ...b, sides: { l: { kerb: 1 }, r: { kerb: 1 } } }), 'carrycheck');
    const st = window.__accra.editor.store.getState();
    return Object.keys(st.entities).find((k) => k.startsWith('redit:') && Number(st.entities[k].data.way) === way);
  }, { way, t0, t1, edit }).then((id) => { rowId = id; });
  const r1 = await saveAndWait(edit, order, order ? packsOnly : null);
  // every edit on the same thing: the thing its new index names is one that had the same edit before
  const thingsAfter = await things(r1.disk);
  for (const f of PARTS) {
    let same = 0, total = 0, moved = 0;
    const blocks = Object.keys(r1.disk).filter((k) => stable(r1.disk[k]?.[f] ?? null) !== stable(origParts[k]?.[f] ?? null));
    for (const key of blocks) {
      const was = editsOf(f, origParts[key]?.[f]), now = editsOf(f, r1.disk[key]?.[f]);
      for (const [j, ed] of Object.entries(now)) {
        total++;
        const q = thingAt(thingsAfter, key, f, j), from = Object.keys(was).find((oj) => stable(was[oj]) === stable(ed) && SAME[f](thingAt(thingsBefore, key, f, oj), q));
        if (from !== undefined) { same++; if (from !== j) moved++; } else console.log(`    ${key} ${f} #${j} ${stable(ed).slice(0, 70)}: on nothing that had it`);
      }
      const d0 = (origParts[key]?.[f]?.added ?? []).length, d1 = (r1.disk[key]?.[f]?.added ?? []).length;
      console.log(`  ${key} ${f}: ${Object.keys(was).length} -> ${Object.keys(now).length} edits${d0 || d1 ? `, drawn or placed ${d0} -> ${d1}` : ''}`);
    }
    if (order || total) check(total > 0 && same === total && moved > 0, `${f}: every carried edit is on the thing it was made on (${same} of ${total}, ${moved} with a new number) in ${blocks.join(' ') || 'no block'}`);
  }

  // ---- the edit taken out (or the order put back): the edits as they were
  if (order) for (const n of ['roads', 'walls']) await copyFile(keepFile(n), stageFile(n));
  else {
    await A.evaluate((id) => window.__accra.editor.store.getState().removeEntities([id]), rowId);
    await A.waitForTimeout(500);
  }
  const r2 = await saveAndWait('back', waitEnd, order ? packsOnly : null);
  const off = Object.keys({ ...r2.disk, ...origParts }).filter((k) => stable(r2.disk[k] ?? null) !== stable(origParts[k] ?? null));
  check(!off.length, `the edits by index are as they were before the test${off.length ? ` (not in ${off.join(' ')})` : ''}`);
  const left = Object.entries(await packHashes(/^r_.*\.bin$/)).filter(([f, h]) => roadsBefore[f] !== h).map(([f]) => f);
  check(!left.length, left.length ? `road packs NOT as before: ${left.slice(0, 8).join(' ')}` : 'every road pack as before');
  if (waitEnd) {
    const now = await packHashes(/^w_.*\.bin$/), offW = Object.keys({ ...now, ...wallsBefore }).filter((f) => now[f] !== wallsBefore[f]);
    check(!offW.length, offW.length ? `wall packs NOT as before: ${offW.slice(0, 8).join(' ')}` : 'every wall pack as before');
    check((await traffic()) === trafficBefore, 'traffic.bin as before');
  }
  check(!errors.length, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
} finally {
  await browser.close();
  if (order) for (const n of ['roads', 'walls']) {
    const keep = await readFile(keepFile(n)).catch(() => null);
    if (keep && !(await readFile(stageFile(n))).equals(keep)) { await copyFile(keepFile(n), stageFile(n)); console.log(`WARN ${n}.pkl put back (the test stopped before it could)`); }
  }
  const w = await readWorld(), { savedAt: _a, ...now } = w, { savedAt: _b, ...was } = orig;
  if (stable(now) === stable(was)) await writeFile(worldFile, keptWorld);
  else console.log('WARN world.json differs from before the test (besides savedAt): left as it is');
  if (mineCity && (await readFile(cityFile)).equals(mineCity)) await writeFile(cityFile, keptCity);
}
console.log(fail.length ? `${fail.length} FAILED` : 'all ok');
process.exit(fail.length ? 1 : 0);
