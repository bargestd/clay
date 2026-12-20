// Grass areas' edges, withering and mowing in the editor, by the pane's own buttons and fields: a city patch picked, two
// of its nodes made sharp and then 45% sharp, undone and redone, mown as a pitch, withered, saved (every write is stubbed: nothing reaches
// the project) and loaded again from what Save wrote.
//   node tools/editor/grassedgecheck.mjs [--base=http://localhost:5173/] [--out=DIR] [--q=high]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://localhost:5173/'), out = opt('out', 'docs/screens/look/grass-ed');
mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser(), errors = [], posted = [];
let bad = 0;
const ok = (name, yes, got = '') => { if (!yes) bad++; console.log(`${yes ? 'ok  ' : 'BAD '} ${name}${got === '' ? '' : `  ${JSON.stringify(got)}`}`); };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route('**/*', (r) => {
    const q = r.request();
    if (q.method() === 'GET' || q.method() === 'HEAD') return r.continue();
    if (q.url().includes('/__world')) posted.push(q.postData());
    return r.fulfill({ status: 200, body: 'ok' });
  });
  // (the Blocks window shows the same buttons: the Properties pane's)
  const pane = page.getByRole('region', { name: 'Properties' });
  const open = async () => {
    await page.goto(`${base}?q=${opt('q', 'high')}&qset=sounds:0,engineVoices:0,sfxVoices:0,veg:false#@5.5560,-0.1820,500,20,-50`);
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 240000, polling: 250 });
    await page.evaluate(() => window.__accra.idle(90000));
    await page.keyboard.press('KeyT');
  };
  await open();
  const info = await page.evaluate(async () => {
    const gp = await import('/src/editor/grassPatches.ts'), ix = await gp.patchesLoaded(), host = window.__accra.editor.host;
    const own = host.worldEdits.data.grassPatches ?? [], saved = new Set(own.map((p) => p.id));
    // (clear of the world's own patches: one laid over this one would hide what is set here)
    const covered = (x, y) => own.some((p) => [...p.ring, ...p.orig].some(([a, b]) => Math.hypot(a - x, b - y) < 250));
    let k = -1, bd = 1e9;
    for (let i = 0; i < ix.n; i++) {
      if (ix.kind[i] !== 1 || ix.area[i] < 60 || ix.area[i] > 200 || saved.has(`grass:${ix.tag}-${i}`)) continue;
      const x = ix.x0 + ((ix.box[i * 4] + ix.box[i * 4 + 2]) / 2 + 0.5) * ix.cell, y = ix.y1 - ((ix.box[i * 4 + 1] + ix.box[i * 4 + 3]) / 2 + 0.5) * ix.cell, d = Math.hypot(x - 1400, y + 3600);
      if (d < bd && !covered(x, y)) { bd = d; k = i; }
    }
    const ring = gp.patchRing(gp.patchRuns(ix, k), ix.x0, ix.y1, ix.cell), n = ring.length;
    return { k, id: `grass:${ix.tag}-${k}`, cx: ring.reduce((a, p) => a + p[0], 0) / n, cy: ring.reduce((a, p) => a + p[1], 0) / n, ring };
  });
  // a number typed in a field (a slider until it is typed in: focused, then Enter opens its text)
  const type = async (label, v) => {
    const field = pane.getByLabel(label, { exact: true }).first();
    await field.scrollIntoViewIfNeeded(); await field.focus(); await page.keyboard.press('Enter');
    if (!await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT', null, { timeout: 4000 }).then(() => true, () => false)) console.log('     focus is on', await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 300)));
    await page.keyboard.press(`${MOD}+KeyA`); await page.keyboard.type(String(v)); await page.keyboard.press('Enter');
  };
  const look = async () => { await page.evaluate(([x, y]) => window.__accra.look(x, y - 70, 70, 0, -45), [info.cx, info.cy]); await page.evaluate(() => window.__accra.idle(60000)); };
  const row = () => page.evaluate((id) => { const d = window.__accra.editor.store.getState().entities[id]?.data; return d ? { edge: d.edge ?? null, mow: d.rec?.mow ?? null, wither: d.rec?.wither ?? null } : null; }, info.id);
  const shot = async (n) => { await page.evaluate(async () => { await window.__accra.idle(30000); for (let k = 0; k < 40; k++) await new Promise(requestAnimationFrame); }); await page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88 }); };
  await look();
  await page.evaluate(async ([id, k]) => {
    const { moduleFor } = await import('/src/editor/accra.ts');
    moduleFor('grass').materialise({ entityId: id, kind: 'grass', subject: { grass: id, k }, specificity: 0, distance: 0 });
    window.__accra.editor.store.getState().select([id]);
  }, [info.id, info.k]);
  await pane.getByRole('button', { name: 'Sharp, all round' }).waitFor();
  await shot('1-picked');
  // two nodes picked by the mouse: a click, and a Ctrl or Cmd click (those on screen, clear of the panes and each other)
  const at = await page.evaluate((ring) => {
    const h = window.__accra.editor.host, r = document.querySelector('canvas').getBoundingClientRect(), v = h.camera.position.clone();
    return ring.map(([x, y], i) => { v.set(x, h.terrain.heightAt(x, y) + 0.1, -y).project(h.camera); return { i, x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, z: v.z }; });
  }, info.ring);
  const free = at.filter((p) => p.x > 300 && p.x < 1120 && p.y > 130 && p.y < 620 && at.every((q) => q === p || Math.hypot(q.x - p.x, q.y - p.y) > 30));
  console.log(`     ${info.ring.length} nodes, ${free.length} clear to click`);
  const [a, b] = free.slice(0, 2);
  await page.mouse.click(a.x, a.y); await page.keyboard.down(MOD); await page.mouse.click(b.x, b.y); await page.keyboard.up(MOD);
  await pane.getByRole('button', { name: 'Sharp, the 2 nodes' }).click();
  let r = await row(); ok('two nodes sharp, the rest natural', r.edge?.every((v, i) => v === (i === a.i || i === b.i ? 1 : 0)), r.edge);
  await page.keyboard.press(`${MOD}+KeyZ`); r = await row(); ok('undo takes it back', !r?.edge?.some((v) => v > 0), r?.edge ?? null);
  await page.keyboard.press(`${MOD}+Shift+KeyZ`); r = await row(); ok('redo puts it back', r?.edge?.filter((v) => v === 1).length === 2, r?.edge ?? null);
  // an edge between natural and sharp, at the same two nodes
  await type('Sharpness', 45);
  r = await row(); ok('the two nodes 45% sharp, typed', r.edge?.every((v, i) => v === (i === a.i || i === b.i ? 0.45 : 0)), r.edge);
  ok('the pane says so', await pane.getByText(`45% sharp at 2 of ${info.ring.length} nodes`).count() > 0);
  await page.keyboard.press(`${MOD}+KeyZ`); r = await row(); ok('one undo takes the level back', r?.edge?.filter((v) => v === 1).length === 2, r?.edge ?? null);
  await page.keyboard.press(`${MOD}+Shift+KeyZ`); r = await row(); ok('redo puts it back', r?.edge?.filter((v) => v === 0.45).length === 2, r?.edge ?? null);
  await shot('1b-two-sharp');
  await page.keyboard.press('Escape');
  await pane.getByRole('button', { name: 'Sharp, all round' }).click();
  await pane.getByRole('button', { name: 'Football pitch' }).click();
  r = await row(); ok('sharp all round', r.edge?.every((v) => v === 1), r.edge?.length); ok('mown as a pitch', r.mow?.on && r.mow.pattern === 1, r.mow);
  await shot('2-pitch');
  // what the ground's shader has of it: the map on, the patch's mowing in its settings' row
  console.log('     map', await page.evaluate(() => { const h = window.__accra.editor.host, t = h.turf?.(); return t ? JSON.stringify({ n: t.n, slots: t.slots, live: t.live, mid: t.mid, cam: h.camera.position.toArray().map(Math.round) }) : null; }));
  await type('Dried', 40);
  await page.waitForFunction((id) => window.__accra.editor.store.getState().entities[id]?.data.rec?.wither?.amount > 0, info.id, { timeout: 4000 }).catch(() => {});
  r = await row(); ok('withered 40% typed in the field', Math.abs((r.wither?.amount ?? 0) - 0.4) < 0.001, r.wither);
  await shot('3-withered');
  await type('Sharpness', 70);
  r = await row(); ok('70% all round', r.edge?.every((v) => v === 0.7), r.edge?.[0]);
  await page.evaluate(async () => { const { saveAll } = await import('/src/editor/actions.ts'); await saveAll(); });
  const body = posted.at(-1), kept = body && (JSON.parse(body).grassPatches ?? []).find((p) => p.id === info.id);
  ok('Save writes the edge and the mowing', kept?.edge?.every((v) => v === 0.7) && kept.rec?.mow?.on, kept && { edge: kept.edge?.length, ring: kept.ring.length, mow: kept.rec?.mow?.pattern });
  if (kept) {
    await page.route('**/edits/world.json*', (q) => q.fulfill({ status: 200, contentType: 'application/json', body }));
    await open(); await look();
    r = await row(); ok('loaded again as saved', r?.edge?.every((v) => v === 0.7) && r.mow?.on, r && { edge: r.edge?.length, mow: r.mow?.pattern });
    await shot('4-reloaded');
  }
} catch (e) { bad++; console.log('BAD ', String(e).slice(0, 600)); } finally {
  console.log('page errors:', errors.length ? [...new Set(errors)].slice(0, 8) : 'none');
  await browser.close();
}
process.exit(bad ? 1 : 0);
