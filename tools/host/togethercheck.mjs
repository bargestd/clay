// Two real editors in one project (docs/research/studio, step 7): one opens it alone and invites the other from Share; what each makes the
// other sees, an undo takes back only one's own, what somebody holds is refused and kept, the line cut and back, sent away. After each part
// both pages and the file must hold the same world. On a project of its own.
// --far: the other is on a clay-host of their own, over the encrypted line, by the invitation pasted on the start page.
//   node tools/host/togethercheck.mjs [--far] [--build] [--shots=<folder>] [--headed]
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
if ('build' in args) { execFileSync('cargo', ['build', '-q', '--offline', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' }); execFileSync('npx', ['vite', 'build', '--logLevel', 'error', '--config', 'tools/vite.host.config.ts'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] }); }
const KEY = 'togethertogethertogether', wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await wait(60); } return false; };
const glb = () => {
  const f = new Float32Array([0, 0, 0, 6, 0, 0, 0, 9, 0]), j = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], buffers: [{ byteLength: f.byteLength }], bufferViews: [{ buffer: 0, byteLength: f.byteLength }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [6, 9, 0] }] }), t = Buffer.from(j.padEnd(Math.ceil(j.length / 4) * 4)), h = Buffer.alloc(20), k = Buffer.alloc(8);
  [0x46546c67, 2, 28 + t.length + f.byteLength, t.length, 0x4e4f534a].forEach((x, i) => h.writeUInt32LE(x, 4 * i)); k.writeUInt32LE(f.byteLength, 0); k.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, t, k, Buffer.from(f.buffer)]);
};
const tmp = await mkdtemp(join(tmpdir(), 'clay-together-')), P = join(tmp, 'projects/mine'), asset = (id, x, y) => ({ id, asset: 'imported/flag', x, y, dz: 0, turn: 0, scale: [1, 1, 1] });
let host, there, browser, line;
const run = async (more) => {
  const h = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, ...more], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok, no) => { h.on('error', no); h.on('exit', (c) => no(new Error(`clay-host ended (${c})`))); h.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  h.removeAllListeners('exit');
  return [h, base];
};
/** a line to the host of its own, that can be cut: the same address but for the port, put right on the way */
const relay = async (to) => {
  const open = new Set(); let cut = false;
  const srv = createServer((c) => {
    if (cut) { c.destroy(); return; }
    const h = connect(to, '127.0.0.1'), here = `localhost:${srv.address().port}`, there = `localhost:${to}`;
    open.add(c).add(h);
    c.on('data', (d) => { let t = d.toString('latin1'); if (t.includes(here)) t = t.replaceAll(here, there); h.write(Buffer.from(t, 'latin1')); }); h.on('data', (d) => c.write(d));
    for (const [x, y] of [[c, h], [h, c]]) { x.on('error', () => y.destroy()); x.on('close', () => { open.delete(x); y.destroy(); }); }
  });
  // (the two ports as long as each other: a request's own length stays)
  for (;;) { await new Promise((r) => srv.listen(0, '127.0.0.1', r)); if (String(srv.address().port).length === String(to).length) break; await new Promise((r) => srv.close(r)); }
  return { port: srv.address().port, cut: () => { cut = true; for (const s of open) s.destroy(); }, mend: () => { cut = false; }, close: () => { srv.close(); for (const s of open) s.destroy(); } };
};
/** one person's editor */
class Ed {
  constructor(name, page) { this.name = name; this.page = page; this.errors = []; page.on('pageerror', (e) => this.errors.push(e.message.slice(0, 220))); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) this.errors.push(m.text().slice(0, 220)); }); }
  open() { return this.page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000, polling: 100 }); }
  run(f, a) { return this.page.evaluate(f, a); }
  /** moved as the editor's own fields move a thing: a step, then the row */
  move(id, x, y) { return this.run(({ id, x, y }) => { const s = window.__accra.editor.store.getState(), e = s.entities[id]; s.pushHistory('Move'); s.updateEntity(id, { position: [x, e.position[1], -y] }); }, { id, x, y }); }
  at(id) { return this.run((id) => { const e = window.__accra.editor.store.getState().entities[id]; return e ? [Math.round(e.position[0]), Math.round(-e.position[2])].join() : 'none'; }, id); }
  add(id, x, y) { return this.run(({ id, x, y }) => { const s = window.__accra.editor.store.getState(), e = Object.values(s.entities).find((e) => e.kind === 'asset'); s.addEntity({ ...structuredClone(e), id: `asset:${id}`, name: id, position: [x, e.position[1], -y] }); }, { id, x, y }); }
  drop(id) { return this.run((id) => window.__accra.editor.store.getState().removeEntities([id]), id); }
  undo() { return this.run(() => window.__accra.editor.store.getState().undo()); }
  status() { return this.run(() => window.__accra.editor.store.getState().status); }
  sees(id, at) { return until(async () => await this.at(id) === at); }
  world() { return this.run(() => { const d = JSON.parse(window.__accra.editor.host.worldEdits.file.copy.text()); delete d.savedAt; return JSON.stringify(d); }); }
  share() { return this.page.getByRole('button', { name: /^Share/ }).click(); }
  tab(t) { return this.page.getByRole('tab', { name: new RegExp(`^${t}`) }).last().click(); }
  shot(f) { return args.shots ? this.page.screenshot({ path: join(args.shots, `${f}.png`) }) : null; }
}
/** both pages, and the file */
let a, b;
const same = async (what) => {
  const file = async () => { const { savedAt: _, ...d } = JSON.parse(await readFile(join(P, 'world.json'), 'utf8')); return JSON.stringify(d); }, sort = (t) => JSON.stringify(JSON.parse(t), (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
  let l = [];
  const ok = await until(async () => { l = (await Promise.all([a.world(), b.world(), file()])).map(sort); return l[0] === l[1] && l[1] === l[2]; });
  if (!check(ok, `${what}: both pages and the file hold the same world`)) l.forEach((t, i) => console.log(`     ${['first', 'second', 'file'][i]}: ${t.slice(0, 900)}`));
};
try {
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true }); await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true }); await cp(join(ROOT, 'public/icons'), join(tmp, 'public/icons'), { recursive: true });
  await mkdir(join(P, 'assets')); await writeFile(join(P, 'assets/flag.glb'), glb());
  const w = JSON.parse(await readFile(join(P, 'world.json'), 'utf8'));
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, assetFiles: [{ id: 'imported/flag', name: 'flag', file: 'flag.glb', bytes: 200 }], assets: [asset('one', 0, 20), asset('two', 600, 20), asset('three', -600, 20)] }, null, 1));
  let base; [host, base] = await run([`--root=${tmp}`, `--home=${join(tmp, 'home-a')}`, '--far=127.0.0.1:0']);
  browser = await chromium.launch({ channel: 'chromium', headless: !('headed' in args), args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const ctxs = await Promise.all([0, 1].map(() => browser.newContext({ viewport: { width: 1360, height: 820 } })));
  a = new Ed('Ama', await ctxs[0].newPage()); b = new Ed('Kofi', await ctxs[1].newPage());

  await a.page.goto(`${base}/project.html?key=${KEY}&p=mine`); await a.open();
  check(await a.page.getByRole('button', { name: /^Save/ }).count() > 0, 'alone, it has its Save as before');
  await a.share(); await a.shot('1-alone');
  if ('far' in args) { await a.page.getByRole('switch', { name: 'Reached from other machines' }).click(); check(await until(async () => await a.page.getByText(/encrypted/).count() === 1), 'reached from other machines, by a switch of the owner'); }
  await a.page.getByLabel('Name of who to invite').fill('Kofi'); await a.page.getByRole('button', { name: 'Invite', exact: true }).click();
  const link = await a.page.getByLabel('Invitation').inputValue({ timeout: 8000 });
  check(('far' in args ? /^clay:\/\/127\.0\.0\.1:\d+\/mine#/ : /key=mine~/).test(link), 'invited from Share, with a way in'); await a.shot('2-invited');
  if ('far' in args) {
    const port = /:(\d+)\//.exec(link)[1]; line = await relay(+port);
    await mkdir(join(tmp, 'b')); await cp(join(tmp, 'templates'), join(tmp, 'b/templates'), { recursive: true }); await cp(join(tmp, 'public'), join(tmp, 'b/public'), { recursive: true });
    let at; [there, at] = await run([`--root=${join(tmp, 'b')}`, `--home=${join(tmp, 'home-b')}`]);
    await b.page.goto(`${at}/project.html?key=${KEY}`); await b.page.getByLabel('Invitation').fill(link.replace(port, line.port)); await b.shot('9-start'); await b.page.getByRole('button', { name: 'Join' }).click(); await b.page.waitForURL(/p=mine-/); await b.open();
  } else { line = await relay(+new URL(base).port); await b.page.goto(link.replace(new URL(base).port, line.port)); await b.open(); }
  check(!b.page.url().includes('key='), 'the other comes in by it, and the key is gone from the address');
  check(await until(async () => await a.page.locator('.lv-faces .lv-face').count() === 1), 'and is seen to be there');
  check(await until(async () => await b.page.getByText('Saved', { exact: true }).count() === 1), 'the project is saved as they work: no Save');
  await same('to begin with');

  const t0 = Date.now(); await a.move('asset:one', 40, 30);
  check(await b.sees('asset:one', '40,30'), `moved by one, moved for the other (${Date.now() - t0} ms)`);
  await b.move('asset:two', 640, 50); check(await a.sees('asset:two', '640,50'), 'and the other way');
  await a.undo(); check(await b.sees('asset:one', '0,20') && await a.at('asset:two') === '640,50', "an undo takes back one's own, and leaves the other's");
  await b.undo(); check(await a.sees('asset:two', '600,20') && await b.at('asset:one') === '0,20', "the other's undo the same");
  await a.add('four', 60, 60); check(await b.sees('asset:four', '60,60'), 'added by one, there for the other');
  await a.drop('asset:four'); check(await b.sees('asset:four', 'none'), 'taken out, gone for the other');
  await same('after those');

  await b.move('asset:one', 90, 90);
  check(await b.sees('asset:one', '0,20') && /drafts/.test(await b.status()) && /Not in/.test(await b.status()), `what somebody holds goes back where it was: ${await b.status()}`);
  check(await a.at('asset:one') === '0,20', 'and never moved for who holds it');
  await b.share(); await b.tab('Waiting'); check(await until(async () => await b.page.getByRole('button', { name: 'Try again' }).count() === 1), 'it is kept as a draft'); await b.shot('3-draft');
  await b.tab('Blocks'); await wait(300); await b.shot('4-blocks');
  await a.tab('Blocks'); const mine = a.page.locator('[data-block-key].held', { hasText: 'O' }).first(); await mine.click(); await a.page.getByRole('menuitem', { name: /Let go/ }).click();
  check(await until(async () => await b.page.locator('[data-block-key].held').count() === 1), 'let go of on the map of blocks');
  await b.tab('Waiting'); await b.page.getByRole('button', { name: 'Try again' }).click(); check(await a.sees('asset:one', '90,90'), 'tried again, the draft goes in');
  await same('after a refusal'); await a.tab('History'); await wait(300); await a.shot('5-history'); await a.page.keyboard.press('Escape'); await b.page.keyboard.press('Escape');

  // both at once, each in their own blocks, fast
  await Promise.all([a, b].map(async (e, k) => { for (let i = 0; i < 25; i++) { await e.move(k ? 'asset:one' : 'asset:three', k ? 10 + i : -600 - i, 20 + i); if (i % 5 === 2) await e.add(`${e.name}${i}`, k ? 30 + i : -560 - i, 80); if (i % 9 === 8) await e.undo(); await wait(20 + 30 * (i % 3)); } }));
  await same('both working at once');

  await b.run(() => { const h = window.__accra.editor.host; h.lights?.book.place?.([{ kind: 'custom', at_m: [30, 60, 4] }]); });
  check(await until(() => a.run(() => (window.__accra.editor.host.worldEdits.data.lights?.lights ?? []).length === 1)), 'a light placed by one is there for the other'); await same('with a light');
  await a.run(() => { const s = window.__accra.editor.store.getState(), e = s.entities['asset:three']; s.pushHistory('Script'); s.updateEntity(e.id, { data: { ...e.data, scripts: [{ file: 'spin.js', props: { speed: 3 } }] } }); });
  check(await until(() => b.run(() => window.__accra.editor.store.getState().entities['asset:three'].data.scripts?.[0]?.props?.speed === 3)), 'a script put on by one is there for the other'); await same('with a script');
  await a.run(() => { const s = window.__accra.editor.store.getState(), e = s.entities['asset:three']; s.pushHistory('Script'); s.updateEntity(e.id, { data: { ...e.data, scripts: undefined } }); });

  // the line cut
  line.cut();
  check(await until(async () => await b.page.getByText('Not connected').count() === 1), 'cut off, it says so');
  await b.move('asset:one', 111, 77); await b.add('alone', 66, 33); await a.move('asset:three', -620, 90); await wait(600); await b.shot('8-cut-off');
  check(await b.at('asset:one') === '111,77' && await a.at('asset:one') !== '111,77', 'and goes on by itself');
  line.mend(); check(await a.sees('asset:one', '111,77') && await b.sees('asset:three', '-620,90') && await a.sees('asset:alone', '66,33'), 'back, each has what the other made meanwhile'); await same('after the line was cut');
  // cut off while the owner takes the block and builds in it
  line.cut(); await until(async () => await b.page.getByText('Not connected').count() === 1);
  await b.move('asset:one', 5, 5); await a.run(async () => { const f = (o) => fetch('/__live/mine/do', { method: 'POST', body: JSON.stringify(o) }); await f({ op: 'release', key: 'block:32,32' }); });
  await a.move('asset:one', 120, 120); await wait(600); line.mend();
  check(await b.sees('asset:one', '120,120') && /drafts/.test(await b.status()), `made on a claim that was taken meanwhile: a draft, and the world as it is (${await b.status()})`); await same('after that');
  await a.run(() => { const h = window.__accra.editor.host; h.cam.set?.({ x: 60, y: 30, z: 40, yaw: 0.5, pitch: -0.4 }); });
  await b.run(() => window.__accra.editor.store.setState({ selectedIds: ['asset:one'] })); await wait(1200); await a.shot('6-together'); await b.shot('7-the-other');
  check(await a.page.locator('.lv-over .lv-pick').count() === 1, 'what the other has picked has their name on it');

  await a.page.reload(); await a.open(); await same('opened again');
  await a.share(); await a.page.locator('[data-person=Kofi]').getByRole('button', { name: 'Take out' }).click(); await a.page.getByRole('button', { name: 'Take out for good' }).click();
  check(await until(async () => /taken out/.test(await b.status())), 'sent away, the other is told');
  for (const e of [a, b]) check(!e.errors.length, `no errors on ${e.name}'s page${e.errors.length ? `: ${[...new Set(e.errors)].slice(0, 5).join(' | ')}` : ''}`);
} catch (e) { check(false, e instanceof Error ? e.message.split('\n').slice(0, 4).join(' ') : String(e)); for (const e of [a, b]) if (e) { console.log(`     ${e.name}: ${e.errors.slice(0, 5).join(' | ')} ${await e.status().catch(() => '')}`); await e.shot(`end-${e.name}`)?.catch(() => {}); } } finally {
  await browser?.close(); line?.close(); host?.kill(); there?.kill(); await rm(tmp, { recursive: true, force: true });
}
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
