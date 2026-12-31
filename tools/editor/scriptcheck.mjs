// Scripts in a project (docs/research/studio, step 8), as somebody new would do it from the guide alone (public/clay/scripts.md): the first
// one made, put on a thing and played by hand in a real editor; then every other example of the guide run as it is printed; one that goes
// wrong, one changed while it plays, and Stop, after which the world and the picture are as they were. On a project of its own.
//   node tools/editor/scriptcheck.mjs [--build] [--shots=<folder>] [--headed]
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { codeBox } from './codebox.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
if ('build' in args) { execFileSync('cargo', ['build', '-q', '--offline', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' }); execFileSync('npx', ['vite', 'build', '--logLevel', 'error', '--config', 'tools/vite.host.config.ts'], { cwd: ROOT, stdio: 'inherit' }); }
const KEY = 's'.repeat(32), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await wait(50); } return false; };
const glb = () => {
  const f = new Float32Array([0, 0, 0, 3, 0, 0, 0, 4, 0]), j = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], materials: [{ doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [0.8, 0.2, 0.1, 1], metallicFactor: 0 } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }], buffers: [{ byteLength: f.byteLength }], bufferViews: [{ buffer: 0, byteLength: f.byteLength }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [3, 4, 0] }] }), t = Buffer.from(j.padEnd(Math.ceil(j.length / 4) * 4)), h = Buffer.alloc(20), k = Buffer.alloc(8);
  [0x46546c67, 2, 28 + t.length + f.byteLength, t.length, 0x4e4f534a].forEach((x, i) => h.writeUInt32LE(x, 4 * i)); k.writeUInt32LE(f.byteLength, 0); k.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, t, k, Buffer.from(f.buffer)]);
};
const tmp = await mkdtemp(join(tmpdir(), 'clay-script-')), P = join(tmp, 'projects/mine'), thing = (id, name, x, y) => ({ id, name, asset: 'imported/flag', x, y, dz: 0, turn: 0, scale: [1, 1, 1] });
const guide = await readFile(join(ROOT, 'public/clay/scripts.md'), 'utf8'), ex = Object.fromEntries([...guide.matchAll(/```js (\S+)\n([\s\S]*?)\n```/g)].map((m) => [m[1], `${m[2]}\n`]));
let host, browser;
// (never waited for longer than it could take)
setTimeout(() => { console.log('FAIL it did not end in two minutes'); host?.kill(); process.exit(1); }, 120000).unref();
try {
  // what the declarations say is there, is there
  const said = [...(await readFile(join(ROOT, 'public/clay/script.d.ts'), 'utf8')).matchAll(/^export (?:class|function|const) (\w+)/gm)].map((m) => m[1]).sort().join(), has = Object.keys(await import(join(ROOT, 'public/clay/script.js'))).sort().join();
  check(said === has, `the reference names what there is (${has})`);
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true }); await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true });
  for (const d of ['icons', 'clay']) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  await mkdir(join(P, 'assets')); await writeFile(join(P, 'assets/flag.glb'), glb());
  const w = JSON.parse(await readFile(join(P, 'world.json'), 'utf8'));
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, assetFiles: [{ id: 'imported/flag', name: 'flag', file: 'flag.glb', bytes: 300 }], assets: [thing('one', 'One', 0, 0), thing('door', 'Door', 60, 0), thing('stall', 'Stall', 0, 40), thing('bell', 'Bell', -60, 0)] }));
  host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${join(ROOT, 'dist-editor')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', headless: !('headed' in args), args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), errors = [], asked = []; page.setDefaultTimeout(9000);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => asked.push(r.url()));
  const run = (f, a) => page.evaluate(f, a), shot = (n) => (args.shots ? page.screenshot({ path: join(args.shots, `${n}.png`) }) : null);
  const drawn = (id) => run(async (id) => { const h = window.__accra.editor.host, d = await h.placedAssets(), p = d.placed.find((x) => x.id === id), M = h.camera.matrixWorld.constructor; for (const [m, ids] of d.owners) { const k = ids.indexOf(id); if (k >= 0) { const o = new M(); m.getMatrixAt(k, o); return [...o.elements].map((v) => +v.toFixed(4)); } } return p ? 'not made' : 'none'; }, id);
  const world = () => run(() => { const d = JSON.parse(window.__accra.editor.host.worldEdits.file.copy.text()); delete d.savedAt; return JSON.stringify(d); });
  /** all the editor would save */
  const held = () => run(() => { const a = window.__accra.editor; return JSON.stringify([Object.values(a.store.getState().entities).map((e) => [e.id, e.name, e.position, e.rotation, e.scale, e.visible, e.data]), a.host.lights.book.save()]); });
  const pick = (id) => run((id) => window.__accra.editor.store.getState().select([id]), id), stand = (x, y) => run(([x, y]) => window.__accra.editor.host.cam.set(window.__accra.editor.host.cam.viewOf(x, y, 0, 6, 0.5)), [x, y]);
  const put = (id, scripts) => run(({ id, scripts }) => { const s = window.__accra.editor.store.getState(), e = s.entities[id]; s.pushHistory('Script'); s.updateEntity(id, { data: { ...e.data, scripts } }); }, { id, scripts });
  const line = (t) => until(async () => (await page.locator('.sc-say:not([hidden])').allTextContents()).includes(t), 5000), Play = () => page.getByRole('button', { name: 'Play', exact: true }).last(), Stop = () => page.getByRole('button', { name: 'Stop', exact: true }).last();
  await page.goto(`${base}/project.html?key=${KEY}&p=mine`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000 });
  await until(async () => Array.isArray(await drawn('one')));

  // the guide's first part, by hand
  await page.getByRole('button', { name: 'New or open' }).or(page.locator('.fr-docs .fr-ib')).first().click(); await page.getByText('Scripts', { exact: true }).last().click();
  await page.getByRole('button', { name: 'A new script' }).click(); await page.getByLabel('Its name').fill('spin'); await page.getByRole('button', { name: 'Create' }).click();
  const box = codeBox(page); await box.waitFor();
  check(await box.text() === ex['spin.js'], 'a new script starts as the guide prints it');
  // (what is typed twice, a bracket that is already shut, is typed over)
  await box.end(); await box.type('function f() {'); await box.press('Enter'); await box.press('Tab'); await box.press('Shift+Tab'); await box.type('return 1;'); await box.press('ArrowDown'); await box.press('End'); await box.type(' // mine');
  const typed = await box.text(); check(typed.endsWith('function f() {\n  return 1;\n} // mine'), 'it is typed in as in any code box: spaces, Tab, and a new line set in as far as the one above') || console.log(JSON.stringify(typed.slice(-80))); await shot('1-window'); await box.press('ControlOrMeta+s');
  check(await until(async () => /\} \/\/ mine$/.test(await readFile(join(P, 'scripts/spin.js'), 'utf8'))), 'written in the window and saved with the key');
  await page.locator('.fr-doc').first().click(); await pick('asset:one');
  const adder = page.locator('select').filter({ has: page.locator('option', { hasText: 'a script…' }) }).last(); await adder.waitFor(); await adder.selectOption({ label: 'spin' });
  check(await until(async () => /"scripts":\[\{"file":"spin.js"/.test(await world())), 'put on a thing under Properties');
  const before = await held(), was = await Promise.all(['one', 'door', 'stall', 'bell'].map(drawn));
  await Play().click(); check(await until(async () => String(await drawn('one')) !== String(was[0])), 'Play: it turns'); await shot('2-playing');
  // (its rate: 45 degrees a second)
  const turn = async () => run(() => performance.now()).then(async (t) => { const m = await drawn('one'); return [t, Math.atan2(-m[2], m[0]) * 180 / Math.PI]; }), [t0, a0] = await turn(); await wait(1500); const [t1, a1] = await turn(), rate = (((a1 - a0 + 720) % 360) / (t1 - t0)) * 1000;
  check(Math.abs(rate - 45) < 6, `at the speed it says, the other way from the clock (${rate.toFixed(1)} degrees a second)`);
  await put('asset:one', [{ file: 'spin.js', props: { speed: 0 } }]); await wait(300); const still = String(await drawn('one')); await wait(300); check(still === String(await drawn('one')), 'its speed set to nothing while it plays: it stands');
  await put('asset:one', [{ file: 'spin.js' }]);
  await Stop().click(); check(await until(async () => String(await drawn('one')) === String(was[0])), 'Stop: back as it stood');
  check(await held() === before, 'and the project is not changed by any of it');

  // the guide's other examples, as printed
  for (const [f, text] of Object.entries(ex)) if (f !== 'spin.js') await writeFile(join(P, 'scripts', f), text);
  check(await until(() => run(async () => (await (await fetch('/__projects/mine/scripts')).json()).length === 5)), 'files put in the folder by another program are there');
  await run(() => { window.__accra.editor.host.lights.book.place([{ kind: 'custom', name: 'Lamp', at_m: [30, 30, 4] }]); });
  await put('asset:door', [{ file: 'door.js' }]); await put('asset:bell', [{ file: 'bell.js' }]); await put('asset:one', [{ file: 'flicker.js' }]);
  await run(() => { const s = window.__accra.editor.store.getState(), e = s.entities.floor; s.updateEntity('floor', { data: { ...e.data, scripts: JSON.stringify({ '0,0': [{ file: 'market.js', name: 'nightMarket' }] }) } }); });
  await pick('floor'); await wait(500); await page.getByText('Scripts on blocks').last().scrollIntoViewIfNeeded(); await wait(200); await shot('5-block');
  check(await page.getByRole('button', { name: 'Reset floor (0 changed)' }).count() === 1, 'Reset on the floor leaves its blocks and scripts');
  await stand(300, 300); await wait(300); const two = await held(); await Play().click();
  check(await until(async () => (await page.locator('.sc-run').textContent()) === '4 running'), 'four scripts, on three things and a block');
  check(await until(async () => (await drawn('stall'))[0] === 0), 'on a block: the stall is shut by day');
  const lum = () => run(() => { const b = window.__accra.editor.host.lights.book, d = b.defs(); return d[4]; }), l = []; for (let i = 0; i < 8; i++) { l.push(await lum()); await wait(110); }
  check(new Set(l).size > 3, `a light flickers (${new Set(l).size} brightnesses of 8 looks)`);
  await stand(60, 0); check(await line('Come in') && await until(async () => String(await drawn('door')) !== String(was[1])), 'somebody near: the door opens and says so'); await shot('3-door');
  await stand(-60, 0); check(await line('Bell rang'), 'a message from one script to another');
  await run(() => window.__accra.editor.host.setNight(true)); check(await until(async () => (await drawn('stall'))[0] !== 0), 'and by night the stall is open'); await run(() => window.__accra.editor.host.setNight(false));

  // wrong ones
  await writeFile(join(P, 'scripts/bell.js'), "import { Script } from 'clay/script';\nexport default class Bell extends Script {\n  update() {\n    console.log('ding', { turn: 1 / 3 });\n    this.nothing.here = 1;\n  }\n}\n");
  check(await until(async () => /1 stopped/.test(await page.locator('.sc-run').textContent())), 'changed on the disk while it plays, and wrong: it alone is stopped');
  await page.locator('.sc-run').click(); await page.locator('.gx-graph', { hasText: 'bell' }).click();
  check(await until(async () => /Line 5.*here/.test(await page.locator('.sc-foot').textContent().catch(() => ''))), 'what went wrong is said, and in which line'); await shot('4-wrong');
  await page.getByRole('button', { name: 'Reference' }).or(page.getByRole('tab', { name: 'Reference' })).first().click(); await wait(200); await shot('6-reference');
  await page.getByRole('button', { name: 'Console' }).first().click(); const says = page.locator('.sc-says button', { hasText: 'ding' }); check(await until(async () => /ding \{"turn":0\.3333\}.*bell:4/s.test(await says.first().innerText())), 'the Console has what it wrote, and where'); await shot('6-console');
  await says.first().click(); check(await until(async () => /^4:1$/m.test(await page.locator('.ck-foot').innerText())), 'a click goes to that line');
  await box.fill(ex['bell.js']); await box.press('ControlOrMeta+s'); check(await until(async () => (await page.locator('.sc-run').first().textContent()) === '4 running'), 'put right and saved: it goes on');
  await writeFile(join(P, 'scripts/bell.js'), 'this is not a script'); check(await until(async () => /1 stopped/.test(await page.locator('.sc-run').first().textContent())), 'one that cannot be read at all: said, and the rest go on');
  // (a world's own words are no way to run anything but the project's scripts)
  const n = asked.length; await put('asset:door', [{ file: '../assets/flag.glb' }, { file: 'https://elsewhere.example/x.js' }, { file: 'x.js?y' }]); await wait(600);
  check(!asked.slice(n).some((u) => /elsewhere|flag\.glb|x\.js/.test(u)), 'a name in the world that is not one of its scripts is never fetched');
  await put('asset:door', [{ file: 'door.js' }]); await wait(200);
  await page.locator('.fr-doc').first().click(); await Stop().click();
  check(await until(async () => JSON.stringify(await Promise.all(['one', 'door', 'stall', 'bell'].map(drawn))) === JSON.stringify(was)), 'Stop: everything drawn where it was');
  check(await held() === two && await run(() => window.__accra.editor.host.lights.book.playing === null), 'and the project as it was');

  // saved, and opened again
  await page.getByRole('button', { name: /^Save/ }).first().click(); check(await until(async () => /market\.js/.test(await readFile(join(P, 'world.json'), 'utf8'))), 'saved with the project');
  await page.reload(); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000 }); await until(async () => Array.isArray(await drawn('one')));
  await Play().click(); check(await until(async () => (await page.locator('.sc-run').textContent()) === '1 stopped' && (await drawn('stall'))[0] === 0), 'opened again: its scripts are there and play, and the broken one is still said'); await Stop().click();

  // what it costs
  const many = await run(async () => {
    const h = window.__accra.editor.host, d = await h.placedAssets(), list = Array.from({ length: 1000 }, (_, i) => ({ id: `m${i}`, asset: 'imported/flag', x: (i % 40) * 8, y: Math.floor(i / 40) * 8, dz: 0, turn: 0, scale: [1, 1, 1] }));
    await d.set(list); const t = performance.now(); for (let k = 0; k < 20; k++) d.moveAll(list.map((p) => ({ ...p, turn: k }))); return (performance.now() - t) / 20;
  });
  check(many < 4, `a thousand things moved in one frame: ${many.toFixed(2)} ms`);
  check(!errors.length, `no errors on the page${errors.length ? `: ${errors[0].slice(0, 200)}` : ''}`);
} catch (e) { check(false, e.stack.split('\n').slice(0, 6).join(' ')); } finally { await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
