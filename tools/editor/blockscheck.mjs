// The Blocks window in a project of its own, by hand, and then with somebody else in it: the map with the ground on and off, one picked and
// several, named, locked, isolated, flown to, added and taken out, an undo; then whose each block is, claimed, let go and refused.
//   node tools/editor/blockscheck.mjs [--shots=folder]   (editor and clay-host built; CLAY_PAGE: another build of the editor)
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const ROOT = resolve(import.meta.dirname, '../..'), KEY = 'b'.repeat(32), SHOTS = process.argv.find((a) => a.startsWith('--shots='))?.slice(8), tmp = await mkdtemp(join(tmpdir(), 'clay-blocks-')), P = join(tmp, 'projects/mine'), MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
setTimeout(() => { console.log('FAIL it did not end in 90 seconds'); host?.kill(); process.exit(1); }, 90000).unref();
let bad = 0, host, browser; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 6000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await Promise.resolve().then(f).catch(() => false)) return true; await wait(60); } return false; };
/** a box 1 m each way, standing on its foot */
const box = () => {
  const V = [], q = (a, b, c, d) => V.push(...a, ...b, ...c, ...a, ...c, ...d), p = (x, y, z) => [x - .5, y, z - .5];
  q(p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0)); q(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)); q(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0)); q(p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1)); q(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0));
  const f = new Float32Array(V), j = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], materials: [{ pbrMetallicRoughness: { baseColorFactor: [.75, .28, .12, 1], metallicFactor: 0 } }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }], buffers: [{ byteLength: f.byteLength }],
    bufferViews: [{ buffer: 0, byteLength: f.byteLength }], accessors: [{ bufferView: 0, componentType: 5126, count: V.length / 3, type: 'VEC3', min: [-.5, 0, -.5], max: [.5, 1, .5] }] }), t = Buffer.from(j.padEnd(Math.ceil(j.length / 4) * 4)), h = Buffer.alloc(20), k = Buffer.alloc(8);
  [0x46546c67, 2, 28 + t.length + f.byteLength, t.length, 0x4e4f534a].forEach((x, i) => h.writeUInt32LE(x, 4 * i)); k.writeUInt32LE(f.byteLength, 0); k.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, t, k, Buffer.from(f.buffer)]);
};
const put = (id, x, y, s) => ({ id, asset: 'imported/box', x, y, dz: 0, turn: .3, scale: s, fit: false });

/** one person's editor, with the Blocks window */
class Ed {
  constructor(name, page) { this.name = name; this.page = page; this.errors = []; page.setDefaultTimeout(8000); page.on('pageerror', (e) => this.errors.push(e.message.slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) this.errors.push(m.text().slice(0, 300)); }); this.win = page.locator('[role="region"][aria-label="Blocks"]'); }
  ready() { return this.page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000, polling: 100 }); }
  get(f, a) { return this.page.evaluate(f, a); }
  state() { return this.get(() => { const s = window.__accra.editor.store.getState(); return { blocks: s.blocks, isolated: s.isolated, status: s.status, floor: s.entities.floor.data, tool: s.activeTool }; }); }
  async g(open = true) { if ((await this.win.count() > 0) !== open) await this.page.keyboard.press('g'); await until(async () => (await this.win.count() > 0) === open); if (open) await until(async () => (await this.win.locator('.bgrid-map canvas').getAttribute('width')) > 600); await wait(80); }
  /** the middle of the block so many east and north of the middle one, on the screen: the map opens on all of them, with a little over half a block round */
  async spot(i, j, dx = 0, dy = 0) {
    const r = await this.win.locator('.bgrid-map canvas').boundingBox(), l = (await this.state()).floor.blocks.split(' ').map((k) => k.split(',').map(Number)), xs = l.map((k) => k[0]), ys = l.map((k) => k[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), px = 1 / Math.max((x1 - x0 + 2.3) / r.width, (y1 - y0 + 2.3) / r.height);
    return [r.x + r.width / 2 + (i - (x0 + x1) / 2 + dx) * px, r.y + r.height / 2 - (j - (y0 + y1) / 2 + dy) * px];
  }
  async whole() { await this.win.getByRole('button', { name: 'The whole world', exact: true }).click(); await wait(80); }
  async click(i, j, o = {}) { const [x, y] = await this.spot(i, j, .2, .2); for (const k of o.keys ?? []) await this.page.keyboard.down(k); await this.page.mouse.click(x, y, { button: o.button ?? 'left', clickCount: o.n ?? 1 }); for (const k of o.keys ?? []) await this.page.keyboard.up(k); await wait(60); }
  tool(name) { return this.win.getByRole('button', { name, exact: true }).first(); }
  /** the map's own colour at a place */
  async ink(i, j, dx, dy) { const [x, y] = await this.spot(i, j, dx, dy); return this.win.locator('.bgrid-map canvas').evaluate((c, [x, y]) => { const r = c.getBoundingClientRect(); return [...c.getContext('2d').getImageData(Math.round((x - r.left) * c.width / r.width), Math.round((y - r.top) * c.height / r.height), 1, 1).data]; }, [x, y]); }
  /** the middle of a block 1 or 2 m over the ground in the 3D view, looked at from above, and clicked */
  async hit(x, y, h) {
    await this.get(([x, y]) => { const c = window.__accra.editor.host.cam; c.set({ ...c.viewOf(x, y, 0, 140, 160) }); }, [x, y]); await wait(350);
    const at = await this.get(async ([x, y, h]) => { const c = window.__accra.editor.host.camera; c.updateMatrixWorld(); const v = c.position.clone().set(x, h, -y).project(c), r = window.__accra.editor.host.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, [x, y, h]);
    await this.page.mouse.click(...at); await wait(150); return this.get(() => window.__accra.editor.store.getState().selectedIds.join());
  }
  drawn() { return this.get(async () => { const d = await window.__accra.editor.host.placedAssets(); let n = 0; d.group.traverse((o) => { if (o.isInstancedMesh) n += o.count; }); return n; }); }
  status() { return this.state().then((s) => s.status); }
  async shot(n) { if (!SHOTS) return; await wait(700); await this.page.screenshot({ path: join(SHOTS, `blocks-${n}.png`) }); }
}
const file = async () => JSON.parse(await readFile(join(P, 'world.json'), 'utf8')), blockIn = async (k) => (await file()).blocks[k] ?? {};
try {
  if (SHOTS) await mkdir(SHOTS, { recursive: true });
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true }); await mkdir(join(P, 'assets')); await writeFile(join(P, 'assets/box.glb'), box());
  const w = await file();
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, settings: { ...w.settings, floor: { blocks: '0,0 1,0 0,1 -1,0' } }, assetFiles: [{ id: 'imported/box', name: 'box', file: 'box.glb', bytes: 1000 }],
    assets: [put('hall', 0, 0, [90, 30, 60]), put('shed', 120, 90, [40, 12, 40]), put('store', 500, 20, [120, 20, 70]), put('tower', 620, -90, [30, 90, 30]), put('barn', 20, 480, [70, 15, 110])] }, null, 1));
  host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--root=${ROOT}`, `--projects=${join(tmp, 'projects')}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok) => host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }));
  browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const pageOf = async () => (await browser.newContext({ viewport: { width: 1400, height: 860 } })).newPage(), a = new Ed('Ama', await pageOf());
  await a.page.goto(`${base}/project.html?key=${KEY}&p=mine`); await a.ready(); await until(async () => await a.drawn() === 5); await wait(300);

  // ---- alone
  check(await a.page.locator('.status-tool-btn', { hasText: 'Blocks' }).count() === 1, 'the status bar has Blocks');
  await a.g(); check(await a.win.count() === 1, 'G opens the window'); check((await a.win.innerText()).includes('4 blocks of 500 m'), 'with the project’s blocks');
  check(!/claim|whose|city/i.test(await a.win.innerText()), 'alone, nothing is said of claims, nor of a city');
  check(await until(async () => await a.page.getByText('Painting the map').count() === 0), 'the ground is drawn'); await wait(300);
  const roof = await a.ink(0, 0, 0, 0), bare = await a.ink(0, 0, -.35, -.33), none = await a.ink(1, 1, .38, .38);
  check(roof[0] > roof[2] + 40 && Math.abs(bare[0] - bare[2]) < 25 && bare[0] > 60 && none[3] === 0, `what stands on it in its own colour, the floor in its, nothing where there is no block (${roof} · ${bare} · ${none})`); await a.shot('1-map');
  await a.tool('The ground map').click(); await wait(100); const off = await a.ink(1, 0, .04, -.04); check(Math.abs(off[0] - off[2]) < 25, 'the ground map off: the grid alone'); await a.shot('2-map-off'); await a.tool('The ground map').click();

  await a.click(0, 0); check((await a.state()).blocks.join() === '32,32', 'a click picks one');
  const name = a.win.getByLabel("The block's name"); await name.fill('Town square'); await name.press('Enter'); check(await until(async () => (await a.state()).floor['b:32,32']?.label === 'Town square'), 'named');
  await a.click(1, 0, { keys: [MOD] }); check((await a.state()).blocks.join(' ') === '32,32 33,32', 'Ctrl or Cmd adds one'); await a.shot('3-several');
  await a.click(0, 0); await a.click(0, 1, { keys: ['Shift'] }); check((await a.state()).blocks.length === 2, 'Shift picks the range');
  await a.click(1, 0); await a.tool('Lock').click(); check(await until(async () => (await a.state()).floor['b:33,32']?.locked === true), 'locked');
  await a.page.keyboard.press('i'); await wait(100); check(await a.win.count() === 1 && /unlock/.test(await a.status()), `a locked one is not isolated: ${await a.status()}`); await a.shot('4-locked');
  await a.page.keyboard.press(`${MOD}+z`); check(await until(async () => !(await a.state()).floor['b:33,32'] && (await a.state()).floor['b:32,32']?.label === 'Town square'), 'an undo unlocks it, and leaves the name');
  check(await a.get(() => !window.__accra.editor.host.worldEdits.data.blocks['33,32']?.locked), 'in the world too');
  await a.tool('Lock').click();

  await a.click(1, 1); check(await until(async () => (await a.state()).floor.blocks.endsWith(' 1,1')), 'a plus beside them adds a block'); await a.whole();
  await a.click(1, 1); await a.tool('Take out the block').click(); check(await until(async () => !(await a.state()).floor.blocks.includes('1,1')), 'taken out again, empty'); await a.whole();
  await a.click(0, 0); await a.tool('Take out the block').click(); check(/not empty: 2 things/.test(await a.status()), `one with things in it stays: ${await a.status()}`);
  await a.tool('Fly there').click(); check(await until(async () => await a.win.count() === 0), 'flown to, the window closes'); await wait(300);

  check(await a.hit(500, 20, 20) === '' && /locked/.test(await a.status()), `in the view, nothing in the locked block is picked: ${await a.status()}`);
  check(await a.hit(0, 0, 30) === 'asset:hall', 'and what is in another is');
  await a.g(); await a.click(0, 0); await a.page.keyboard.press('i'); check(await until(async () => (await a.state()).isolated.join() === '32,32' && await a.win.count() === 0), 'isolated, with its key');
  check(await until(async () => await a.drawn() === 2), 'only what stands in it is drawn'); await wait(1200); await a.shot('5-isolated');
  check(await a.hit(20, 480, 15) === '' && /Outside/.test(await a.status()), 'outside it nothing is picked');
  await a.g(); await wait(400); const barn = await a.ink(0, 1, .04, -.04); check(barn[0] > barn[2] + 30, `on the map the others are still there (${barn})`); await a.shot('6-map-isolated');
  await a.tool('Show the whole world').click(); await a.g(false); check(await until(async () => await a.drawn() === 5), 'the whole world again');
  await a.page.keyboard.press(`${MOD}+s`); check(await until(async () => (await blockIn('32,32')).label === 'Town square' && (await blockIn('33,32')).locked === true), 'saved with the blocks in world.json'); check(!Object.keys((await file()).settings.floor).some((k) => k.startsWith('b:')), 'and not among the floor’s settings');
  await a.page.reload(); await a.ready(); check((await a.state()).floor['b:32,32']?.label === 'Town square' && (await a.state()).floor['b:33,32']?.locked, 'there again after a reload'); check(await until(async () => await a.drawn() === 5), 'as is everything in them');

  // ---- with somebody else
  await a.page.getByRole('button', { name: /^Share/ }).click(); await a.page.getByLabel('Name of who to invite').fill('Kofi'); await a.page.getByRole('button', { name: 'Invite', exact: true }).click();
  const link = await a.page.getByLabel('Invitation').inputValue(), b = new Ed('Kofi', await pageOf()); await a.page.keyboard.press('Escape');
  await b.page.goto(link); await b.ready(); await until(async () => await b.drawn() === 5); await b.g(); await a.g(); await wait(300);
  check((await b.win.innerText()).includes('Claimed · 0'), 'shared, the window has who holds what: nobody yet');
  await b.click(0, 1); await b.tool('Claim').click(); check(await until(async () => (await b.win.innerText()).includes('Claimed · 1') && await b.win.getByText('Yours', { exact: true }).count() > 0), 'claimed from the window, it is yours'); await b.shot('7-mine');
  await a.click(0, 1); check(await until(async () => await a.win.getByText('Kofi has it', { exact: true }).count() === 1), 'and theirs to everybody else'); await a.shot('8-theirs');
  check(await a.win.getByLabel("The block's name").isDisabled() && await a.win.getByRole('switch', { name: 'Locked' }).count() === 0, 'neither named nor locked by anybody else');
  await a.page.keyboard.press('i'); await wait(150); check((await a.state()).isolated.length === 0 && (await a.status()) === 'Kofi has it', 'nor isolated, and it is said why');
  await a.g(false); check(await a.hit(20, 480, 15) === '' && /Kofi has it/.test(await a.status()), `nor is anything in it picked in the view: ${await a.status()}`);
  await b.click(0, 1); const bn = b.win.getByLabel("The block's name"); await bn.fill('Barnyard'); await bn.press('Enter'); check(await until(async () => (await a.state()).floor['b:32,33']?.label === 'Barnyard'), 'its name by who holds it, there for the other');
  check(await until(async () => (await blockIn('32,33')).label === 'Barnyard'), 'and in the file');
  await b.click(0, 0); await b.page.keyboard.press('i'); await until(async () => (await b.state()).isolated.length === 1); await a.g(); await a.click(0, 0); await a.tool('Claim').click();
  check(await until(async () => (await b.state()).isolated.length === 0 && /has it/.test(await b.status())), `one isolated and then claimed by somebody else leaves isolation: ${await b.status()}`);
  await a.click(0, 1, { button: 'right' }); await a.page.getByRole('menuitem', { name: 'Take it from Kofi' }).click(); check(await until(async () => (await a.win.innerText()).includes('Claimed · 1') && !(await a.win.innerText()).includes('Kofi')), 'the owner may take it from them, by a right-click: it is free');
  await b.g(); await b.click(0, 0); await b.click(0, 0, { button: 'right' }); check(await b.page.getByRole('menuitem', { name: 'Owner has it' }).count() + await b.page.getByRole('menuitem', { name: /has it$/ }).count() > 0, 'a builder may not: it says to ask'); await b.shot('9-ask'); await b.page.keyboard.press('Escape');
  await a.click(0, 0); await a.tool('Let go').click(); check(await until(async () => (await b.win.innerText()).includes('Claimed · 0')), `let go of, every block is free (${await a.status()} · ${await a.get(() => window.__accra.editor.store.getState().blocks.join(' '))} · ${(await b.win.innerText()).replace(/\s+/g, ' ').slice(0, 260)})`);
  for (const e of [a, b]) check(!e.errors.length, `${e.name}: no errors${e.errors.length ? `: ${[...new Set(e.errors)].slice(0, 4).join(' | ')}` : ''}`);
} catch (e) { check(false, `stopped: ${e.message.split('\n').slice(0, 3).join(' ')}`); if (SHOTS) for (const c of browser?.contexts() ?? []) for (const p of c.pages()) await p.screenshot({ path: join(SHOTS, `blocks-stopped-${Date.now()}.png`) }).catch(() => {}); } finally { await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `FAIL: ${bad}` : 'PASS'); process.exit(bad ? 1 : 0);
