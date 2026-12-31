// The list's three tabs in the real editor (docs/research/studio, D8): a model goes from a folder (Drive) into the project and onto the
// ground, is renamed, saved and loaded again, and still stands; its original changes, is broken, goes away and is found again, embedded and
// linked. The folder is the browser's own private one, given by a stand-in for the window that chooses a folder: the rest is what a person
// uses. The page reads and saves copies in a temporary folder: the repository's edits and assets are not written.
//   node tools/editor/projectcheck.mjs [--base=http://localhost:5173/] [--shots=<folder>]
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { writeOnto } from '../guard.mjs';
import { ROOT } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || '1']; }));
const base = args.base ?? 'http://localhost:5173/', dir = await mkdtemp(join(tmpdir(), 'accra-project-'));
if (args.shots) await mkdir(args.shots, { recursive: true });
let bad = 0, page;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const ours = (n) => join(dir, `${n}.json`), world = async () => JSON.parse(await readFile(ours('world'), 'utf8'));
for (const n of ['world', 'city-edits']) await copyFile(join(ROOT, 'public/edits', `${n}.json`), ours(n));

/** a box of these sizes (m) and colour, as a .glb */
function box(w, h, d, rgb) {
  const pos = [], nor = [], idx = [];
  for (const [n, u, v] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const s of [-1, 1]) {
    const at = pos.length / 3, half = [w / 2, h / 2, d / 2];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], q = [0, 0, 0]; p[n] = s * half[n]; p[u] = a * half[u]; p[v] = b * half[v]; q[n] = s; pos.push(p[0], p[1] + h / 2, p[2]); nor.push(...q); }
    idx.push(...(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => at + i));
  }
  const bin = Buffer.concat([Buffer.from(new Float32Array(pos).buffer), Buffer.from(new Float32Array(nor).buffer), Buffer.from(new Uint16Array(idx).buffer)]), P = pos.length * 4;
  const j = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'box' }], meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ name: 'paint', pbrMetallicRoughness: { baseColorFactor: [...rgb, 1], metallicFactor: 0, roughnessFactor: 0.8 } }], buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: P }, { buffer: 0, byteOffset: P, byteLength: P }, { buffer: 0, byteOffset: P * 2, byteLength: idx.length * 2 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: pos.length / 3, type: 'VEC3', min: [-w / 2, 0, -d / 2], max: [w / 2, h, d / 2] }, { bufferView: 1, componentType: 5126, count: pos.length / 3, type: 'VEC3' }, { bufferView: 2, componentType: 5123, count: idx.length, type: 'SCALAR' }] };
  let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc((4 - (t.length % 4)) % 4, 32)]);
  const b = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]), out = Buffer.alloc(28 + t.length + b.length);
  [0x46546c67, 2, out.length, t.length, 0x4e4f534a].forEach((v, i) => out.writeUInt32LE(v, i * 4)); t.copy(out, 20);
  out.writeUInt32LE(b.length, 20 + t.length); out.writeUInt32LE(0x004e4942, 24 + t.length); b.copy(out, 28 + t.length);
  return out;
}
const small = box(2, 3, 2, [0.8, 0.1, 0.1]), tall = box(2, 9, 2, [0.1, 0.3, 0.8]);

const ctx = await chromium.launchPersistentContext(join(dir, 'profile'), { headless: true, channel: 'chromium', viewport: { width: 1360, height: 860 }, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const kept = new Map(), deleted = [];
for (const n of ['world', 'city-edits']) await ctx.route(`**/edits/${n}.json`, async (r) => r.fulfill({ contentType: 'application/json', body: await readFile(ours(n)) }));
for (const [p, n] of [['world', 'world'], ['edits', 'city-edits']]) await ctx.route(`**/__${p}`, async (r) => { const ok = await writeOnto(ours(n), r.request().headers()['x-onto'], r.request().postDataBuffer()); await r.fulfill({ status: ok ? 200 : 409, body: ok ? 'ok' : 'saved since' }); });
await ctx.route('**/__bake**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"running":false}' }));
await ctx.route('**/__asset?**', async (r) => {
  const n = new URL(r.request().url()).searchParams.get('name');
  if (r.request().method() === 'DELETE') { deleted.push(n); await r.fulfill({ status: 200 }); return; }
  const b = r.request().postDataBuffer() ?? Buffer.from(await page.evaluate(() => window.__sent)); kept.set(n, b);
  await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ file: n, bytes: b.length }) });
});
await ctx.route('**/edits/assets/box*.glb*', (r) => { const n = new URL(r.request().url()).pathname.split('/').pop(); return kept.has(n) ? r.fulfill({ contentType: 'model/gltf-binary', body: kept.get(n) }) : r.fulfill({ status: 404 }); });
await ctx.addInitScript(() => {
  const root = () => navigator.storage.getDirectory().then((d) => d.getDirectoryHandle('Props', { create: true }));
  window.showDirectoryPicker = root;
  window.showOpenFilePicker = async () => [await (await root()).getFileHandle(window.__find)];
  // (a File's bytes are not in what the browser tells of a request: kept here for the stand-in server)
  const f = window.fetch.bind(window);
  window.fetch = async (u, o) => { if (String(u).includes('/__asset') && o?.body instanceof Blob) window.__sent = [...new Uint8Array(await o.body.arrayBuffer())]; return f(u, o); };
  window.__put = async (n, bytes) => { const w = await (await (await root()).getFileHandle(n, { create: true })).createWritable(); await w.write(new Uint8Array(bytes)); await w.close(); };
  window.__rm = async (n) => (await root()).removeEntry(n);
});
page = ctx.pages()[0] ?? await ctx.newPage();
page.setDefaultTimeout(20000);
page.on('pageerror', (e) => { console.log('     page error', e.message.slice(0, 200)); bad++; });
const go = async () => {
  await page.goto(`${base}?q=low&veg=0&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5478,-0.1925,60,0,-35`);
  await page.waitForFunction(() => window.__accra?.editor?.host, null, { timeout: 60000, polling: 200 });
  await page.evaluate(() => window.__accra.editor.setOpen(true)); await page.locator('.fr-lt').waitFor();
};
const tab = (n) => page.getByRole('tab', { name: n }).click(), row = (n) => page.locator('.pj-l').getByRole('option', { name: n }), foot = (n) => page.locator('.pj-f').getByRole('button', { name: n, exact: true });
const put = (n, b) => page.evaluate(([n, b]) => window.__put(n, b), [n, [...b]]), looked = () => page.evaluate(() => dispatchEvent(new Event('focus')));
/** the box of what is placed of it, as it is drawn (m); and what the world says */
const drawn = () => page.evaluate(async () => {
  const d = await window.__accra.editor.host.placedAssets(), out = [];
  d.group.traverse((o) => { if (String(o.userData.asset ?? '').startsWith('imported/box')) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; out.push({ id: o.userData.asset, h: +(b.max.y - b.min.y).toFixed(2), n: o.count }); } });
  return out;
});
const until = async (f, ms = 12000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await page.waitForTimeout(150); } return false; };
const tall_ = async (h) => until(async () => { const l = await drawn(); return l.length > 0 && l[0].h === h; });
const data = () => page.evaluate(() => window.__accra.editor.host.worldEdits.data.assetFiles ?? []), mine = async () => (await data()).find((f) => f.id === 'imported/box');
const shot = async (n) => { if (args.shots) await page.screenshot({ path: join(args.shots, `${n}.png`) }); };
try {
  await go();
  check(/Scene entities/.test(await page.locator('.fr-lt').getByRole('tab', { selected: true }).innerText()) && await page.locator('.hierarchy').isVisible(), 'the list opens on Scene entities');
    check(await page.locator('.fr-lt .ctv-strip').first().evaluate((e) => e.scrollWidth <= e.clientWidth), 'the three tabs fit the list');
  await put('box.glb', small); await put('notes.txt', Buffer.from('x')); await put('half.glb', small.subarray(0, 200));
  await tab('Drive'); await shot('drive-first');
  await page.getByRole('button', { name: 'Open a folder…' }).click();
  await row('box.glb').waitFor();
  check(await row('notes.txt').count() === 0 && await page.locator('.pj-m.off', { hasText: 'notes.txt' }).count() === 1, 'Drive lists the folder; what is not a model cannot be picked');
  await row('half.glb').dblclick();
  check(await until(async () => /not a whole \.glb/.test(await page.evaluate(() => window.__accra.editor.store.getState().status))) && !(await data()).some((f) => /half/.test(f.id)), 'a half-written file is refused, and says why');
  await row('box.glb').click(); await row('half.glb').click({ modifiers: ['ControlOrMeta'] });
  check(await page.locator('.pj-l [aria-selected=true]').count() === 2, 'Ctrl or ⌘ and a click adds');
  await row('box.glb').click(); await shot('drive'); await foot('Import').click();
  check(await until(async () => !!(await mine())) && !(await mine()).link && kept.get('box.glb')?.equals(small), 'Import: a whole copy of it in the project, embedded');
  check(await row('box.glb').getByText('in Project').count() === 1, 'and Drive says it is there');
  await tab('Project'); await row(/^Box/).click(); await foot('Place').click();
  const v = await page.locator('main.viewport-host').boundingBox();
  await page.mouse.move(v.x + v.width / 2, v.y + v.height / 2); await page.mouse.click(v.x + v.width / 2, v.y + v.height / 2);
  check(await tall_(3), 'Place, and a click on the ground: it stands there');
  await page.keyboard.press('Escape');
  await tab('Project'); await row(/^Box/).click(); await foot('Rename').click();
  await page.getByLabel('Its name').fill('Red kiosk'); await page.keyboard.press('Enter');
  check(await row('Red kiosk').count() === 1 && /1×/.test(await row('Red kiosk').innerText()), 'renamed: it is still used once');
  await shot('project');
  check(await foot('Take out of the project').isDisabled(), 'what is used cannot be taken out');
  await page.keyboard.press('ControlOrMeta+s');
  check(await until(async () => (await world()).assetFiles?.some((f) => f.name === 'Red kiosk')), 'saved');
  await go();
  check(await tall_(3), 'loaded again: it still stands under its new name');
  await tab('Project'); await row('Red kiosk').click();
  // embedded: a newer original is said, and waits
  await put('box.glb', tall); await looked();
  check(await until(() => row('Red kiosk').getByText('Newer version').count()) && (await drawn())[0]?.h === 3, 'embedded: the original changed, the row says so and the copy stays');
  await shot('newer'); await foot('Update').click();
  check(await tall_(9), 'Update: the newer one stands in its place');
  await foot('Link').click();
  check(await until(async () => (await mine()).link === true), 'Link');
  await put('box.glb', small); 
  check(await tall_(3), 'linked: it reloads by itself');
  await put('box.glb', small.subarray(0, 300)); await page.waitForTimeout(3600);
  check((await drawn())[0]?.h === 3 && kept.get('box.glb').equals(small), 'a broken original never takes the place of the good copy');
  await page.evaluate(() => window.__rm('box.glb')); await looked();
  check(await until(() => row('Red kiosk').getByText('Missing').count()) && (await drawn())[0]?.h === 3, 'the original gone: Missing, and the last good copy stands');
  await shot('missing');
  await put('moved.glb', tall); await page.evaluate(() => { window.__find = 'moved.glb'; }); await foot('Find it…').click();
  check(await tall_(9) && (await mine()).link === true && (await mine()).name === 'Red kiosk', 'Find it: linked again where it is now, its name kept');
  await foot('Embed').click();
  check(await until(async () => !(await mine()).link) && (await drawn())[0]?.n === 1, 'Embed: its own copy again, and nothing was placed again');
  await tab(/Scene entities/); await page.locator('.hierarchy').waitFor(); await shot('scene');
  // a second of the same name, from elsewhere, is another file; unused, it can go
  await put('box.glb', small); await tab('Drive'); await page.getByRole('button', { name: 'Look again' }).click(); await row('box.glb').dblclick();
  check(await until(async () => (await data()).filter((f) => /^imported\/box/.test(f.id)).length === 2) && (await drawn())[0]?.h === 9, 'another file of the same name is another file');
  // dragged from the folder into the view: imported (the second one again: from the same place it is the same file) and placed
  await row('box.glb').dragTo(page.locator('main.viewport-host'), { targetPosition: { x: 520, y: 560 } });
  check(await until(async () => (await drawn()).some((d) => d.id === 'imported/box-2')) && (await data()).filter((f) => /^imported\/box/.test(f.id)).length === 2, 'dragged from Drive into the view: imported, and it stands there');
  await page.keyboard.press('ControlOrMeta+z');
  check(await until(async () => !(await drawn()).some((d) => d.id === 'imported/box-2')), 'undone: it is gone from the ground');
  // the list as a tab of the dock
  await page.getByRole('button', { name: "The list's menu" }).click(); await page.getByText('Put the list in the dock').click();
  await page.locator('.right-dock .fr-lt').waitFor(); await page.waitForTimeout(500); await shot('dock');
  check(await page.locator('.fr-list').count() === 0, 'in the dock, the same three tabs');
  await page.getByRole('button', { name: "The list's menu" }).click(); await page.getByText('Put the list on the left').click(); await page.locator('.fr-list .fr-lt').waitFor();
  await tab('Project'); await row(/^Box/).click(); await foot('Take out of the project').click();
  await page.keyboard.press('ControlOrMeta+s');
  check(await until(() => deleted.length === 1) && deleted[0] === 'box-2.glb' && (await world()).assetFiles.length === (await data()).length, 'taken out: its copy goes with the next Save');
} catch (e) { check(false, String(e).split('\n').slice(0, 3).join(' ')); await shot('stopped'); }
await ctx.close(); await rm(dir, { recursive: true, force: true });
console.log(bad ? `${bad} wrong` : 'all right'); process.exit(bad ? 1 : 0);
