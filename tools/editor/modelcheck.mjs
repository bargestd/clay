// The model editor on a model whose near parts ship apart (the beaches' bars: tools/hero/nearpack.mjs), by its own
// buttons, on the real GPU against a dev server: it opens whole, its far version and what cars hit too; an object taken
// away, one copied, one raised, Save, the bars' files packed again and drawn by the game; the edits known at the next
// opening; undone and saved, every file as it was; the model where it stands in the game; a beach added to another
// model; the beach moved, turned and hidden as an entity, its bars' fittings with it.
// Nothing of the city's is written: it works on a copy of the data (public/data/modelcheck: links to v1, and copies of
// what a save writes), made here and taken away at the end, and every request but a read or a save there is refused.
//   node tools/editor/modelcheck.mjs <outdir> [--base=http://localhost:5391] [--q=high] [--id=labadi-beach]
//     [--kit=nearkit_beachbar] [--gone=near_block_ring] [--at=x,y,z,heading,pitch] [--full=<complete.glb>] [--keep]
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { launchGpuBrowser, ROOT } from '../lib.mjs';

const [out, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : '1']; }));
const q = opt.q ?? 'high', id = opt.id ?? 'labadi-beach', kit = opt.kit ?? 'nearkit_beachbar', gone = opt.gone ?? 'near_block_ring', other = id === 'labadi-beach' ? 'laboma-beach' : 'labadi-beach';
const at = (opt.at ?? '8975,-5278,5,0,-8').split(',').map(Number), base = opt.base ?? 'http://localhost:5391', data = 'modelcheck';
mkdirSync(out, { recursive: true });
let fail = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail++; return ok; };

// ---- the copy of the data
const V1 = join(ROOT, 'public/data/v1'), D = join(ROOT, 'public/data', data), F = join(ROOT, 'models/model-full', data), K = join(ROOT, 'models/model-source', data);
const clear = () => { for (const d of [D, F, K]) rmSync(d, { recursive: true, force: true }); };
clear();
mkdirSync(join(D, 'landmarks/near'), { recursive: true });
mkdirSync(join(F, 'landmarks'), { recursive: true });
for (const f of readdirSync(V1)) if (f !== 'landmarks') symlinkSync(join('../v1', f), join(D, f));
for (const f of readdirSync(join(V1, 'landmarks'))) {
  if (f === 'near') for (const n of readdirSync(join(V1, 'landmarks/near'))) copyFileSync(join(V1, 'landmarks/near', n), join(D, 'landmarks/near', n));
  else if (f.startsWith(id)) copyFileSync(join(V1, 'landmarks', f), join(D, 'landmarks', f));
  else symlinkSync(join('../../v1/landmarks', f), join(D, 'landmarks', f));
}
for (const m of [id, other]) copyFileSync(m === id && opt.full ? opt.full : join(ROOT, 'models/model-full/v1/landmarks', `${m}.glb`), join(F, 'landmarks', `${m}.glb`));
if (opt.full) execFileSync('node', ['tools/hero/nearpack.mjs', id.replace(/-beach$/, ''), `--from=${join(F, 'landmarks', `${id}.glb`)}`, `--root=${data}`, '--live', '--quiet'], { cwd: ROOT, stdio: 'inherit' });
const prints = () => {
  const o = {}, put = (d, n) => { for (const f of readdirSync(d)) { const p = join(d, f), s = lstatSync(p); if (s.isFile()) o[`${n}${f}`] = createHash('sha1').update(readFileSync(p)).digest('hex'); } };
  put(join(D, 'landmarks'), ''); put(join(D, 'landmarks/near'), 'near/'); put(join(F, 'landmarks'), 'whole/');
  return o;
};
const differ = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]);

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  // (what others save meanwhile does not reload the page)
  await page.routeWebSocket(/.*/, () => {});
  const saves = new RegExp(`/__model\\?.*root=${data}$`);
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) || saves.test(r.request().url()) ? r.continue() : r.abort()));
  page.on('pageerror', (e) => { console.error('  page error:', e.message); fail++; });
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) { console.error('  console error:', m.text().slice(0, 500)); fail++; } });
  const ready = () => page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.goto(`${base}/?q=${q}&data=${data}&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await ready();
  const look = async (v) => { await page.evaluate((v) => { const a = window.__accra; a.look(v[0], v[1], v[2], v[3], v[4]); return a.idle(90000); }, v); await page.waitForTimeout(1500); };
  const shot = (n) => page.screenshot({ path: join(out, `${n}.jpg`), type: 'jpeg', quality: 90 });
  /** the game's near parts of the model: how many meshes, their triangles as loaded, where the first stands, how many show */
  const near = () => page.evaluate((id) => {
    const l = window.__accra.editor.host.scene.children.filter((o) => o.name === `landmarkseat_${id}_inst`), g = new Set(l.map((o) => o.geometry.index)), one = l[0];
    return { meshes: l.length, tris: [...g].reduce((n, i) => n + i.count / 3, 0), shown: l.filter((o) => o.visible).length, at: one ? one.position.toArray().map((v) => +v.toFixed(2)) : null, turn: one ? +one.rotation.y.toFixed(3) : null };
  }, id);
  await look(at);
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  await look(at);
  const n0 = await near();
  check(n0.meshes > 0 && n0.shown > 0, `${id}'s fittings are in the game: ${JSON.stringify(n0)}`);
  await shot('0-game');

  // ---- opened, in the studio
  const model = () => page.evaluate(() => { const s = window.__modelEditor.useModel.getState(); return { loading: s.loading, status: s.status, names: s.doc?.order ?? [], touched: s.doc ? s.doc.order.filter((k) => s.doc.objs[k].touched || s.doc.objs[k].fresh) : [], deleted: s.doc?.deleted ?? [], dirty: s.doc !== s.saved }; });
  const open = async (m, where, level) => {
    await page.evaluate(([m, w, l]) => window.__modelEditor.openModel(m, w, l), [m, where, level]);
    await page.waitForFunction(() => { const s = window.__modelEditor.useModel.getState(); return s.doc || /could not/.test(s.loading ?? ''); }, null, { timeout: 90000 });
    await page.waitForTimeout(2500);
    return model();
  };
  const row = (n) => page.locator(`.mdl-objs .mdl-obj[data-key="${n}"]`), tool = (n) => page.getByRole('toolbar', { name: 'Objects' }).getByRole('button', { name: n, exact: true });
  let m = await open(id, 'window', 'full');
  const whole = m.names.length;
  check(!m.loading && m.names.includes(kit) && m.names.includes(gone), `opened whole: ${m.loading ?? m.status}`);
  await shot('1-studio');

  // ---- edited: one taken away and one copied by the list's buttons, a bar's fittings raised by 1.2 m
  await row(gone).scrollIntoViewIfNeeded(); await row(gone).click(); await tool('Delete').click();
  await row(kit).scrollIntoViewIfNeeded(); await row(kit).click(); await tool('Duplicate').click();
  await page.evaluate((k) => {
    const M = window.__modelEditor.useModel, d = M.getState().doc, o = d.objs[k];
    M.getState().commit('raised', { ...d, objs: { ...d.objs, [k]: { ...o, touched: true, ops: [...o.ops, { op: 1, ids: Array.from({ length: o.nSrc }, (_, i) => i), m: [1, 0, 0, 0, 0, 1, 0, 1.2, 0, 0, 1, 0] }] } } });
  }, kit);
  await page.waitForTimeout(800);
  m = await model();
  check(m.dirty && m.deleted.includes(gone) && m.touched.length === 2, `edited: ${m.touched.join(', ')} by hand, ${m.deleted.join(', ')} taken away`);
  await shot('2-edited');
  const p0 = prints(), save = page.locator('.mdl-win button.tool.wide').first();
  const saved = async () => { await save.click(); await page.waitForFunction(() => /saved:|Not saved/.test(window.__modelEditor.useModel.getState().status), null, { timeout: 120000 }); return (await model()).status; };
  let said = await saved(), d = differ(p0, prints());
  check(/ saved: 2 objects by hand, 1 taken away/.test(said) && d.some((f) => f.startsWith(`near/${id}`)) && d.includes(`whole/${id}.glb`), `${said} (written: ${d.join(' ')})`);
  await page.evaluate(() => window.__modelEditor.closeModel());
  await page.waitForTimeout(3000);
  await look(at);
  const n1 = await near();
  check(n1.meshes > 0 && n1.tris !== n0.tris, `the game draws the new: ${JSON.stringify(n1)}`);
  await shot('3-game-edited');

  // ---- known at the next opening; undone, saved: every file as it was. (Undo needs the edits' own session: so they are
  // made once more over themselves, and taken back to what the scripts make through the endpoint an empty save is)
  m = await open(id, 'window', 'full');
  check(m.touched.length === 2 && m.deleted.includes(gone) && !m.names.includes(gone) && m.names.length === whole, `opened again, its edits known: ${m.touched.join(', ')}; ${m.deleted.join(', ')} taken away`);
  const r = await page.evaluate(async ([id, root]) => {
    const H = { 'x-model-meta': encodeURIComponent(JSON.stringify({ objects: [], deleted: [] })) };
    return (await fetch(`/__model?kind=landmark&id=${id}&root=${root}`, { method: 'POST', body: '', headers: H })).json();
  }, [id, data]);
  d = differ(p0, prints());
  check(r.ok && !d.length, `the edits taken back: ${d.length ? `${d.join(' ')} differ` : 'every file as it was'}`);
  // (that save was not the editor's, so the page was not told: it is loaded again, and draws what it drew at first)
  await page.reload(); await ready(); await look(at);
  await page.evaluate(() => window.__accra.editor.setOpen(true)); await look(at);
  const n2 = await near();
  check(n2.tris === n0.tris && n2.meshes === n0.meshes, `loaded again: ${n2.tris} triangles of fittings, as at first`);
  m = await open(id, 'window', 'full');
  await row(kit).scrollIntoViewIfNeeded(); await row(kit).click(); await tool('Duplicate').click();
  await page.keyboard.press('Meta+KeyZ'); await page.waitForTimeout(500);
  m = await model();
  check(!m.dirty || m.names.length === whole, `undo: ${m.names.length} objects as opened`);

  // ---- its far version, what cars hit, and the game round it
  for (const [level, n] of [['low', 'far version'], ['col', 'what cars hit']]) {
    m = await open(id, 'window', level);
    check(!m.loading && m.names.length > 0, `${n}: ${m.loading ?? m.status}`);
    await shot(`4-${level}`);
  }
  m = await open(id, 'world', 'full');
  await page.waitForTimeout(6000);
  await page.evaluate(() => window.__accra.idle(60000));
  const held = await near();
  check(!m.loading && held.shown === 0, `where it stands in the game, the game's own fittings hidden meanwhile: ${held.shown} of ${held.meshes} show`);
  await look(at); await shot('5-in-the-game');
  await page.evaluate(() => window.__modelEditor.closeModel());
  await page.waitForTimeout(1500); await look(at);
  const back = await near();
  check(back.shown > 0, `closed: the game's fittings again: ${back.shown} show`);
  await shot('6-closed');

  // ---- a beach added to another model
  m = await open('job-600', 'window', 'full');
  const alone = m.names.length;
  await tool('Add a model').click();
  await page.getByRole('searchbox', { name: 'Search' }).fill(id.replace('-', ' ').replace(/beach/, 'beach'));
  await page.locator('.mdl-addm-list button', { hasText: `landmarks/${id}.glb` }).click();
  await page.waitForFunction((n) => window.__modelEditor.useModel.getState().doc.order.length > n, alone, { timeout: 90000 }).catch(() => {});
  m = await model();
  check(m.names.length > alone + 20, `a beach added to another model: ${alone} objects, then ${m.names.length}`);
  await page.waitForTimeout(1500); await shot('7-added');
  await page.evaluate(() => window.__modelEditor.closeModel());

  // ---- the beach as an entity: moved, turned, stretched, hidden, its fittings with it
  await look(at);
  const ent = (f) => page.evaluate(([i, f]) => { const s = window.__accra.editor.store.getState(), e = s.entities[i]; s.select([i]); s.pushHistory('Place'); s.updateEntity(i, f === 'hide' ? { visible: false } : f === 'stretch' ? { scale: [1.3, 1.1, 0.85], rotation: [0, 0.3, 0] } : { position: [e.position[0] + 25, e.position[1], e.position[2] - 40], rotation: [0, 0.3, 0] }); }, [`lm:${id}`, f]);
  const undo = () => page.evaluate(() => window.__accra.editor.store.getState().undo());
  /** where the model's own mesh and its fittings' stand, as matrices */
  const stand = () => page.evaluate((id) => {
    const l = window.__accra.editor.host.scene.children, m = (o) => { o.updateMatrixWorld(true); return Array.from(o.matrixWorld.elements); };
    return { model: m(l.find((o) => o.name === `landmark_${id}`)), kits: l.filter((o) => o.name === `landmarkseat_${id}_inst`).map((o) => [o.uuid, m(o)]) };
  }, id);
  const times = (a, b) => a.map((_, i) => [0, 1, 2, 3].reduce((n, k) => n + a[(i & 3) + k * 4] * b[(i & ~3) + k], 0));
  /** the fittings carried exactly as the model was (it stood with no matrix of its own): how many were, the farthest off (m) */
  const carried = (from, to) => { const was = new Map(from.kits), d = to.kits.filter(([u]) => was.has(u)).map(([u, m]) => Math.max(...times(to.model, was.get(u)).map((v, i) => Math.abs(v - m[i])))); return [d.length, Math.max(...d)]; };
  const a0 = await near(), s0 = await stand();
  await ent('stretch'); await page.waitForTimeout(900);
  const [went, off] = carried(s0, await stand());
  check(went > 20 && off < 0.002, `turned and stretched unevenly: ${went} meshes of fittings go with the model, at most ${(off * 1000).toFixed(2)} mm off`);
  await undo(); await page.waitForTimeout(900);
  await ent('move'); await page.waitForTimeout(900);
  const a1 = await near();
  check(a1.at && a0.at && Math.hypot(a1.at[0] - a0.at[0], a1.at[2] - a0.at[2]) > 5 && Math.abs(a1.turn - 0.3) < 0.01, `moved and turned: a bar's fittings from ${a0.at} to ${a1.at}, turned ${a1.turn}`);
  await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(1500); await shot('8-moved');
  await undo(); await page.waitForTimeout(900);
  const a2 = await near();
  check(a2.at?.join() === a0.at?.join() && a2.turn === a0.turn, `undone: back at ${a2.at}`);
  await ent('hide'); await page.waitForTimeout(900);
  const a3 = await near(), rest = await page.evaluate((id) => window.__accra.editor.host.scene.children.filter((o) => /^landmark/.test(o.name) && (o.name.endsWith(`_${id}`) || o.name.endsWith(`_${id}_inst`)) && o.visible).length, id);
  check(a3.shown === 0 && rest === 0, `hidden: ${a3.shown} of its fittings and ${rest} of its objects show`);
  await undo(); await page.waitForTimeout(900);
  check((await near()).shown > 0, 'shown again');
} finally {
  await browser.close();
  if (!opt.keep) clear();
  else if (existsSync(D)) console.log(`kept: ${D}, ${F}`);
}
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
