// Every kind of thing drawn on the sea, through all that 06 asks of it ("Not done until": docs/research/sea-shore/06-editable.md):
// drawn new, picked, every field moves the bed, the waves or the picture's maps and comes back exactly on undo, reshaped, broken
// apart, merged, copied, hidden, deleted, undone, saved and loaded again. Run in the sea's test page, one page, held:
//   playground/surf.html?q=high&hold=1&ui=1  then  await (await import('/tools/sea/objcheck.js')).run()
// Nothing is timed and nothing is saved. What it compares is numbers (the ground's heights round the thing, and a surf kernel of
// its own run over the same forty steps each time), so the waves moving in the picture do not matter.
import { drawClick, drawFinish } from '/src/editor/draw.ts';
import { breakAt } from '/src/editor/paths.ts';
import { changeSea, changeStyle, newStyle, seaPaths, seaRec, stylesNow, removeStyle, styleRowOf, styleFrom } from '/src/editor/modules/seaObjects.tsx';
import { SEA_KIND, SEA_KINDS, SURF_FIELDS } from '/src/sea/objects.ts';
import { SeaShape } from '/src/sea/shape.ts';
import { PlainSurfKernel, seaMemory } from '/src/render/gpuocean/sea.ts';

const S = () => window.__surf, st = () => S().ed.store.getState();
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
/** the place `off` m off the shore, at `x` east */
function at(x, off) {
  const g = S().ground.k;
  let lo = -5700, hi = -5000;      // (sea, land: the stretch west of Labadi)
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2, d = g.offshore(x, m); if (Number.isNaN(d) || d > off) lo = m; else hi = m; }
  return [x, +((lo + hi) / 2).toFixed(2)];
}
const along = (x0, x1, off, n) => Array.from({ length: n }, (_, i) => at(x0 + ((x1 - x0) * i) / (n - 1), off));
const X0 = 7900, X1 = 8200;
const ring = (a, b, n = 5) => [...along(X0, X1, a, n), ...along(X0, X1, b, n).reverse()];
const PLACES = { surf: () => along(X0, X1, 0, 6), seabar: () => along(X0, X1, 35, 6), rip: () => [at(8050, 1), at(8052, 30), at(8056, 58)], seabed: () => ring(-6, 55), rockshelf: () => ring(-4, 14), waterlook: () => ring(6, 58), harbour: () => ring(22, 58) };

let h = 0;
const mix = (v) => { h = Math.imul(h ^ (v | 0), 16777619); };
/** the whole of it as one number: the ground, the rocks, and a kernel's tables, map and waves after the same steps */
function print() {
  h = 2166136261;
  const g = S().ground, row = S().shape.row;
  for (let i = 0; i <= 30; i++) for (let j = 0; j <= 40; j++) mix(Math.round(g.heightAt(X0 - 20 + (i * (X1 - X0 + 40)) / 30, at0[1] + 30 - j * 4) * 1000));
  const rocks = S().shape.beach.rocks?.length ?? 0;
  for (let k = 0; k < rocks; k++) for (const v of g.k.rock(k, 1500)) mix(Math.round(v * 1000));
  const k = new PlainSurfKernel();
  k.beach(row);
  for (let i = 0; i < 40; i++) k.step(0.5, (X0 + X1) / 2, at0[1] - 20, 0);
  const [ns, rows, blocks, side] = PlainSurfKernel.size(), m = seaMemory();
  for (const v of new Uint16Array(m.buffer, k.tables(), ns * rows * blocks * 4)) mix(v);
  for (const v of new Uint8Array(m.buffer, k.map(), side * side * 4 * (k.looks() ? 3 : 1))) mix(v);
  for (const v of new Float32Array(m.buffer, k.waves(), 80)) mix(Math.round(v * 1e4));
  for (const v of k.bed()) mix(Math.round(v * 1e4));
  k.free();
  return h >>> 0;
}
let at0 = [0, 0];
/** until what was changed has been laid */
async function laid(ms = 9000) {
  const n = S().shape.laid, t = performance.now();
  await tick(5);
  while (S().shape.laid === n && performance.now() - t < ms) await tick(20);
  await tick(10);
  return S().shape.laid !== n;
}
const rowsOf = (kind) => Object.values(st().entities).filter((e) => e.kind === kind);

export async function run(only) {
  at0 = at((X0 + X1) / 2, 0);
  const out = [], no = (k, what) => out.push(`${k}: ${what}`), did = {};
  const table = window.__pathKinds().filter((r) => SEA_KIND.has(r.kind));
  for (const r of table) for (const [f, v] of Object.entries(r.features)) if (v !== true && (v === 'off' || v === 'not given')) no(r.kind, `${f} is off with no reason`);
  if (table.length !== SEA_KINDS.length) no('table', `${table.length} kinds of ${SEA_KINDS.length}`);
  for (const d of SEA_KINDS) {
    if (only && !only.includes(d.kind)) continue;
    const was = print(), n0 = rowsOf(d.kind).length, q = PLACES[d.kind](), done = (did[d.kind] = []);
    // ---- drawn new, with its tool
    st().setTool(d.tool);
    if (st().activeTool !== d.tool) no(d.kind, `its tool ${d.tool} does not come up`);
    for (const [x, y] of q) drawClick(d.tool, x, y);
    drawFinish(d.tool);
    await laid();
    st().setTool('select');
    let e = rowsOf(d.kind).find((r) => st().selectedIds.includes(r.id));
    if (rowsOf(d.kind).length !== n0 + 1 || !e) { no(d.kind, 'not drawn'); continue; }
    const id = e.id, now = print();
    if (now === was) no(d.kind, 'drawing it changed nothing');
    if (e.parentId !== d.part) no(d.kind, `stands under ${e.parentId}`);
    done.push('drawn');
    // ---- picked from above
    const [mx, my] = d.closed ? q[1] : q[1], V = S();
    V.look(mx, my, 30, 0, -89); await V.draw(2);
    const p = V.camera.position.clone().set(mx, 0, -my).project(V.camera), c = document.getElementById('pg-view').getBoundingClientRect();
    const got = V.ed.pick(c.left + ((p.x + 1) / 2) * c.width, c.top + ((1 - p.y) / 2) * c.height);
    if (got !== id) no(d.kind, `a click on it picks ${got}`); else done.push('picked');
    // ---- every field, to its least and most
    const same = [];
    for (const f of [...d.fields, ...(d.kind === 'waterlook' ? [{ k: '#' }] : []), ...(d.node ? [{ k: '@' }] : [])]) {
      let moved = false;
      const base = print();
      for (const v of f.k === '#' ? ['#402010'] : f.k === '@' ? [0, 1.5] : [f.lo, f.hi]) {
        const r0 = JSON.stringify(seaRec(st().entities[id]));
        st().pushHistory('Check');
        changeSea(id, (r) => { if (f.k === '#') r.colour = v; else if (f.k === '@') r.by = r.pts.map((_, i) => (i === 2 ? v : 1)); else r.set[f.k] = v; });
        if (JSON.stringify(seaRec(st().entities[id])) === r0) { st().undo(); continue; }
        await laid();
        if (print() !== base) moved = true;
        st().undo();
        await laid();
        if (print() !== base) no(d.kind, `${f.k} ${v}: undo does not bring it back`);
      }
      if (!moved) same.push(f.k);
    }
    if (same.length) no(d.kind, `moves nothing: ${same.join(', ')}`); else done.push(`${d.fields.length} fields`);
    // ---- reshaped, moved whole
    const path = seaPaths.get(d.kind), pts = path.spec.pts(st().entities[id]).map((a) => [...a]);
    st().pushHistory('Check');
    path.spec.set(st().entities[id], pts.map(([x, y], i) => (i === 1 ? [x + 3, y + 6] : [x, y])));
    await laid();
    if (print() === now) no(d.kind, 'a node moved changes nothing'); else done.push('reshaped');
    st().undo(); await laid();
    // ---- broken apart (lines), merged with a second one, copied, hidden, deleted
    if (!d.closed && d.kind !== 'rip') {
      st().pushHistory('Check');
      const br = breakAt({ q: pts, gaps: [] }, [2]);
      path.spec.set(st().entities[id], br.q, br.gaps);
      await laid();
      if (print() === now || path.parts(st().entities[id]) !== 2) no(d.kind, 'a break changes nothing'); else done.push('broken');
      st().undo(); await laid();
    }
    const two = path.spec.make(pts.map(([x, y]) => (d.closed ? [x + 120, y] : [x + 310, y])), [], st().entities[id]);
    st().addEntity(two, false, 'Check'); await laid();
    st().select([id, two.id]);
    const m0 = rowsOf(d.kind).length, r = st().mergeEntities([id, two.id]);
    await laid();
    if (rowsOf(d.kind).length !== m0 - 1) no(d.kind, `two do not merge (${JSON.stringify(r) ?? st().status})`); else done.push('merged');
    while (rowsOf(d.kind).length !== n0 + 1 || !st().entities[id]) { const k = rowsOf(d.kind).length; st().undo(); await tick(10); if (rowsOf(d.kind).length === k && !st().past.length) break; }
    await laid(1500);
    if (print() !== now) no(d.kind, 'undoing the merge does not bring it back');
    st().duplicateEntities([id]); await laid(1500);
    if (rowsOf(d.kind).length !== n0 + 2) no(d.kind, 'not copied'); else done.push('copied');
    st().undo(); await laid(1500);
    st().updateEntity(id, { visible: false }); await laid();
    if (print() !== was) no(d.kind, 'hidden, it still works on the sea'); else done.push('hidden');
    st().updateEntity(id, { visible: true }); await laid();
    // ---- saved, and loaded again
    const rec = S().ed.record(), back = new SeaShape(rec, (x, y) => S().ground.k.offshore(x, y));
    if (back.row.length !== S().shape.row.length || back.row.some((v, i) => v !== S().shape.row[i])) no(d.kind, 'loaded again it is not the same'); else done.push('saved and loaded');
    st().select([id]); st().removeEntities([id]); await laid();
    if (st().entities[id] || print() !== was) no(d.kind, 'deleted, something of it stays'); else done.push('deleted');
    st().undo(); await laid();
    if (print() !== now) no(d.kind, 'undoing the delete does not bring it back'); else done.push('undone');
    st().removeEntities([id]); await laid();
  }
  // ---- the wave styles
  if (!only || only.includes('wavestyle')) {
    const q = along(X0, X1, 0, 6), path = seaPaths.get('surf'), row = path.spec.make(q, []);
    st().addEntity(row, true, 'Check'); await laid();
    const own = print();
    styleFrom(st().entities[row.id]); await laid(1500);
    const sid = seaRec(st().entities[row.id]).style, sr = styleRowOf(sid);
    if (!sr) no('wavestyle', 'not kept from a surf');
    else {
      if (print() !== own) no('wavestyle', 'keeping it as a style changed the waves');
      for (const f of SURF_FIELDS) { const v = stylesNow().find((s) => s.id === sid).set[f.k]; changeStyle(sr.id, (s) => { s.set[f.k] = v === f.hi ? f.lo : f.hi; }); await laid(); if (print() === own) no('wavestyle', `${f.k} moves nothing`); changeStyle(sr.id, (s) => { s.set[f.k] = v; }); await laid(); }
      const n = stylesNow().length;
      newStyle(stylesNow().find((s) => s.id === sid)); await tick(20);
      if (stylesNow().length !== n + 1) no('wavestyle', 'not copied');
      removeStyle(styleRowOf(sid)); await laid(1500);
      if (seaRec(st().entities[row.id]).style || print() !== own) no('wavestyle', 'deleting it changes the surf that had it');
      did.wavestyle = ['kept', `${SURF_FIELDS.length} fields`, 'copied', 'deleted'];
    }
    st().removeEntities([row.id]); await laid();
  }
  return { wrong: out, did };
}
