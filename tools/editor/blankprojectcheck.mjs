// A project that is not the city (project.html, docs/research/studio D6), as a person makes one: New project on the start page, what is
// in it and what is not, things placed, a block added, saved into its own folder and there again after a reload, beside a second project
// and the city, which is not touched. The two projects made for it are taken away at the end.
//   node tools/editor/blankprojectcheck.mjs [--base=http://localhost:5173/] [--shots=<folder>]
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || '1']; }));
const base = args.base ?? 'http://localhost:5173/', DIR = join(ROOT, 'projects'), NAME = `Check ${process.pid}`, ID = `check-${process.pid}`;
if (args.shots) await mkdir(args.shots, { recursive: true });
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const city = async () => createHash('sha256').update(await readFile(join(ROOT, 'public/edits/world.json'))).digest('hex'), was = await city();
const saved = async (id = ID) => JSON.parse(await readFile(join(DIR, id, 'world.json'), 'utf8'));

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
page.setDefaultTimeout(15000);
page.on('pageerror', (e) => { console.log('     page error', e.message.slice(0, 300)); bad++; });
const asked = [];
page.on('request', (r) => { const u = new URL(r.url()); asked.push(`${r.method()} ${u.pathname}`); });
// (the city's own savers: a project must never reach them, and if one did nothing would be written)
await page.route(/\/__(world|edits|asset|bake)\b/, (r) => r.fulfill({ status: 500, body: 'the city' }));
const until = async (f, ms = 12000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await page.waitForTimeout(150); } return false; };
const open = async () => { await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000, polling: 200 }); await page.locator('.fr-lt').waitFor(); };
const rows = () => page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).map((e) => ({ id: e.id, kind: e.kind, name: e.name, parent: e.parentId, data: e.data })));
const list = page.locator('.hierarchy'), shot = async (n) => { if (args.shots) await page.screenshot({ path: join(args.shots, `${n}.png`) }); };
const at = async (dx = 0, dy = 0) => { const v = await page.locator('main.viewport-host').boundingBox(); await page.mouse.move(v.x + v.width / 2 + dx, v.y + v.height * 0.6 + dy); await page.waitForTimeout(500); await page.mouse.click(v.x + v.width / 2 + dx, v.y + v.height * 0.6 + dy); };
/** how many things are drawn (whether their files are read yet or not), and whether any of it is on the graphics card */
const barrels = () => page.evaluate(async () => { const d = await window.__accra.editor.host.placedAssets(); let n = 0; d.group.traverse((o) => { if (o.userData.asset === 'proc/barrel') n++; }); return n ? d.count : 0; });
const press = (k) => page.keyboard.press(k), pick = (id) => page.evaluate((id) => window.__accra.editor.store.getState().select([id]), id);
try {
  await page.goto(`${base}project.html`);
  await page.getByRole('heading', { name: 'Projects' }).waitFor();
  check(!asked.some((u) => /\/src\/editor\/(boot|App)|\/vendor\/sculptor\/App/.test(u)), 'the start page comes up without the editor');
  await page.getByRole('button', { name: 'New project' }).click();
  check(await page.getByRole('status').innerText() === 'Give it a name first', 'a project needs a name');
  await page.getByLabel('Name of the new project').fill(NAME); await shot('start'); await press('Enter');
  await open();
  check((await readdir(join(DIR, ID))).sort().join() === 'assets,clay.project.json,world.json', `New project: projects/${ID}, from the template`);
  const first = await rows();
  check(first.length === 9 && ['game', 'sky', 'sun', 'floor', 'g:assets', 'lights', 'g:triggers', 'prefabs', 'shakes'].every((id) => first.some((e) => e.id === id)), `it opens with a game, a sky, a sun, a floor, camera shakes and four empty folders (${first.length} rows), none of the city's`);
  const theirs = [...new Set(asked.filter((u) => /\/data\/|\/edits\/|\/models\/|\/textures\/|\/veg\/|\/npc\/|__roadlive|__world|__edits|people|recipes/.test(u) && !/\/src\/|\/games\/|\/node_modules\//.test(u)))];
  check(!theirs.length, `none of the city's files is asked for${theirs.length ? `: ${theirs.slice(0, 6).join(', ')} (${theirs.length})` : ''}`);
  check(!asked.some((u) => /\/games\//.test(u)), 'nor any of its code (games/accra)');
  check(await page.locator('.fr-doc').first().innerText() === NAME && await page.locator('.fr-go').count() === 1, 'its tab has its name, and Play, for its scripts');
  check(await page.locator('[title="Graphs"], [aria-label="Graphs"], [aria-label="Materials"]').count() === 0, 'the graphs are the city’s files as yet: nothing opens them here');
  await shot('new');
  // (the map is the city's alone: nothing here names it. Kobina, 2 Jan 2027: "the engine is not the game")
  await page.getByLabel('Clay menu').click(); const menu = await page.locator('[role=menu]').last().innerText(); await press('Escape');
  await page.evaluate(async () => { (await import('/src/editor/tools.ts')).useTools.getState().set({ creditsOpen: true }); }); const own = await page.getByRole('dialog', { name: 'Copyright' }).innerText(); await shot('copyright'); await press('Escape');
  const maps = /map data|OpenStreetMap|Open Buildings|WorldCover|Copernicus|Accra/i;
  check(!/copyright/i.test(menu) && !maps.test(menu) && /MIT licence/.test(own) && /three\.js/.test(own) && !maps.test(own), 'the Clay menu has no copyright row, and Copyright is the engine’s own, with no map in it');
  // the toolbox and Find
  const tools = await page.evaluate(async () => { const t = await import('/src/editor/frame/tools.ts'); return { box: t.TOOLBOX.length, loose: t.loose() }; });
  check(!tools.loose.length, `no tool of the city hangs loose${tools.loose.length ? `: ${tools.loose}` : ''}`);
  await page.getByRole('button', { name: 'Find any tool' }).click(); await page.keyboard.type('road'); await page.waitForTimeout(300);
  check(!/Road/.test(await page.locator('[role=listbox]').last().innerText().catch(() => '')), 'Find offers no roads'); await shot('find'); await press('Escape');
  // (Esc empties Find's field first, and then shuts it)
  if (await page.evaluate(() => document.activeElement?.tagName === 'INPUT')) { await press('Escape'); await page.waitForTimeout(200); }
  await press('g');
  check(await until(async () => await page.locator('[role="region"][aria-label="Blocks"]').count() === 1, 4000), 'the key for blocks opens its own (tools/editor/blockscheck.mjs)'); await press('g'); await page.waitForTimeout(200);
  // the library, and one of its things on the floor
  await page.evaluate(async () => { (await import('/src/editor/frame/commands.ts')).run('assets'); });
  await page.waitForTimeout(800);
  const cats = await page.evaluate(async () => { const { useBrowse } = await import('/src/editor/frame/browse.ts'); return useBrowse.getState().assets.count; });
  check(cats > 0 && !/Accra|Vehicles|People/.test(await page.locator('body').innerText()), `Assets has the engine's own (${cats}), none of Accra's`); await shot('assets');
  await press('Escape');
  const arm = (id) => page.evaluate(async (id) => { const { useTools } = await import('/src/editor/tools.ts'); useTools.getState().set({ assetId: id }); window.__accra.editor.store.getState().setTool('place.asset'); }, id);
  await arm('proc/barrel'); await at(); await at(120, 20); await press('Escape');
  check(await until(async () => (await rows()).filter((e) => e.parent === 'g:assets').length === 2), 'two barrels placed on the floor');
  check(await until(() => barrels().then((n) => n === 2)), 'and drawn');
  await page.evaluate(() => window.__accra.editor.store.getState().setTool('place.light')); await at(-140, 0); await press('Escape');
  check(await until(async () => (await rows()).some((e) => e.parent === 'lights')), 'a light placed');
  await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
  // the floor's blocks
  await pick('floor'); await page.locator('.bl-grid').waitFor(); await shot('floor');
  await page.locator('[data-block="1,0"]').click();
  check(await until(async () => (await rows()).find((e) => e.id === 'floor').data.blocks === '0,0 1,0'), 'Add block: the next one beside it');
  await page.locator('[data-block="0,0"]').click();
  check(/not empty/.test(await page.evaluate(() => window.__accra.editor.store.getState().status)), 'a block with something in it is not taken out');
  await press('ControlOrMeta+z');
  check(await until(async () => ((await rows()).find((e) => e.id === 'floor').data.blocks ?? '0,0') === '0,0'), 'undo takes the block back');
  await press('ControlOrMeta+Shift+z'); await page.waitForTimeout(300);
  const off = await page.evaluate(() => { const h = window.__accra.editor.host, c = h.camera, q = c.quaternion.clone(); c.lookAt(c.position.x + 100, c.position.y + 400, c.position.z); c.updateMatrixWorld(); const p = h.pick(680, 100); c.quaternion.copy(q); return p; });
  check(off === null, 'where there is no floor there is nothing to place on');
  await page.evaluate(() => window.__accra.editor.host.setNight(true)); await page.waitForTimeout(800); await shot('night');
  await page.evaluate(() => window.__accra.editor.host.setNight(false));
  // saved, and there again
  await press('ControlOrMeta+s');
  check(await until(async () => (await saved()).settings.floor?.blocks === '0,0 1,0'), 'saved into its own world.json');
  const w = await saved();
  check(w.assets?.length === 2 || Object.values(w).some((v) => Array.isArray(v) && v.filter((x) => /barrel/.test(JSON.stringify(x))).length === 2), 'with the two barrels');
  const count = (await rows()).length;
  await page.reload(); await open(); await page.waitForTimeout(800);
  check((await rows()).length === count && (await rows()).find((e) => e.id === 'floor').data.blocks === '0,0 1,0', 'loaded again: all of it is there');
  check(await until(() => barrels().then((n) => n === 2)), 'and drawn');
  await page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = Object.values(s.entities).find((x) => x.kind === 'asset'), h = window.__accra.editor.host; h.cam.set(h.cam.viewOf(e.position[0], -e.position[2], 20, 3, 6)); });
  await page.waitForTimeout(500); await shot('again-near');
  check(!await page.evaluate(() => window.__accra.editor.store.getState().dirty), 'and nothing waits to be saved'); await shot('again');
  // a model of one's own: into the project's folder
  const glb = await page.evaluate(async () => {
    const f = new Float32Array([0, 0, 0, 2, 0, 0, 0, 3, 0]), j = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      buffers: [{ byteLength: 36 }], bufferViews: [{ buffer: 0, byteLength: 36 }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [2, 3, 0] }] }), t = j.padEnd(Math.ceil(j.length / 4) * 4);
    const b = new Uint8Array(28 + t.length + 36), v = new DataView(b.buffer); [0x46546c67, 2, b.length, t.length, 0x4e4f534a].forEach((x, i) => v.setUint32(i * 4, x, true));
    b.set(new TextEncoder().encode(t), 20); v.setUint32(20 + t.length, 36, true); v.setUint32(24 + t.length, 0x004e4942, true); b.set(new Uint8Array(f.buffer), 28 + t.length); return [...b];
  });
  await page.evaluate(async () => { (await import('/src/editor/frame/commands.ts')).run('assets'); });
  await page.locator('input[accept=".glb,.gltf"]').setInputFiles({ name: 'flag.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(glb) });
  check(await until(async () => (await readdir(join(DIR, ID, 'assets'))).join() === 'flag.glb'), 'Import: the model is in the project’s own assets folder');
  // (the file is there a moment before the page has heard so)
  check(await until(() => page.evaluate(() => (window.__accra.editor.host.worldEdits.data.assetFiles ?? []).some((f) => f.file === 'flag.glb'))), 'and the page has it');
  await press('Escape'); await press('ControlOrMeta+s');
  check(await until(async () => (await saved()).assetFiles?.some((f) => f.file === 'flag.glb')), 'and saved with it');
  check(await page.evaluate(async (p) => (await fetch(p)).status, `/__projects/${ID}/assets/flag.glb`) === 200, 'and served from there');
  check(await page.evaluate(async (p) => (await fetch(p, { method: 'DELETE' })).status, `/__projects/${ID}/assets/flag.glb`) === 409, 'a model the saved world has cannot be deleted');
  // work not saved stays with its own project
  await arm('proc/barrel'); await at(60, 40); await press('Escape'); await page.waitForTimeout(2500);
  const dbs = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  check(dbs.includes(`accra.unsaved@${ID}`) && !dbs.includes('accra.unsaved'), 'work not saved is kept under the project’s own name');
  page.on('dialog', (d) => void d.accept());
  const two = await page.evaluate(async (name) => (await fetch('/__projects', { method: 'POST', body: JSON.stringify({ name }) })).json(), NAME);
  check(two.id === `${ID}-2`, 'a second of the same name is a folder of its own');
  await page.goto(`${base}project.html?p=${two.id}`); await open(); await page.waitForTimeout(500);
  check((await rows()).length === 9, 'and opens empty: nothing of the first is in it');
  await page.goto(`${base}project.html`); await page.locator('.st-row').first().waitFor();
  check(await page.locator('.st-row', { hasText: NAME }).count() === 2 && await page.locator('.st-row', { hasText: 'Accra' }).count() === 1, 'the start page lists both, and the city'); await shot('list');
  // what the server refuses
  const say = (path, o) => page.evaluate(async ([p, o]) => (await fetch(p, o)).status, [path, o]);
  check(await say(`/__projects/${ID}/world.json`, { method: 'POST', headers: { 'x-onto': 'old' }, body: JSON.stringify(w) }) === 409, 'a save onto an older version is refused');
  check(await say(`/__projects/${ID}/..%2f..%2fpackage.json`) === 404 && await say(`/__projects/${ID}/other.json`) === 404, 'only a project’s own files can be named');
  check(await city() === was, 'the city’s world.json is as it was');
} catch (e) { console.log('FAIL', e.message.slice(0, 600)); bad++; await shot('failed'); }
await browser.close();
for (const id of [ID, `${ID}-2`]) await rm(join(DIR, id), { recursive: true, force: true });
console.log(bad ? `${bad} wrong` : 'all right');
process.exit(bad ? 1 : 0);
