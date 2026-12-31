// A project made into a web game (docs/research/targets, step A), as somebody would do it: a project made on the start page with what it is
// for, a thing and a script in it, exported from Settings, then opened from a plain web server in a folder of it, with none of Clay running.
//   node tools/host/exportcheck.mjs [--build] [--shots=<folder>] [--headed]
import { execFileSync, spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { serveAlone } from './shim.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
if ('build' in args) {
  execFileSync('cargo', ['build', '-q', '--offline', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' });
  for (const f of ['host', 'player']) execFileSync('npx', ['vite', 'build', '--logLevel', 'error', '--config', `tools/vite.${f}.config.ts`], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
}
const KEY = 'e'.repeat(32), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await wait(50); } return false; };
const files = async (dir, at = '') => (await Promise.all((await readdir(join(dir, at), { withFileTypes: true })).map((e) => (e.isDirectory() ? files(dir, join(at, e.name)) : [join(at, e.name)])))).flat().sort();
const tmp = await mkdtemp(join(tmpdir(), 'clay-export-'));
let host, browser, web, dev, zips; const said = [];
const shot = (p, n) => (args.shots ? p.screenshot({ path: join(args.shots, `${n}.png`) }) : Promise.resolve());
setTimeout(() => { console.log('FAIL it did not end in two minutes'); host?.kill(); process.exit(1); }, 120000).unref();
try {
  await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true });
  for (const d of ['icons', 'clay', 'basis']) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  await mkdir(join(tmp, 'public/textures')); for (const f of ['props.json', 'props_albedo.ktx2', 'props_normal.ktx2', 'props_orm.ktx2']) await cp(join(ROOT, 'public/textures', f), join(tmp, 'public/textures', f));
  const zip = (await readdir(join(ROOT, 'apps/desktop/out')).catch(() => [])).find((f) => /^electron-v.*-win32-x64\.zip$/.test(f)); if (zip) { zips = createServer((_q, r) => createReadStream(join(ROOT, 'apps/desktop/out', zip)).pipe(r)); await new Promise((ok) => zips.listen(0, '127.0.0.1', ok)); }
  host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${join(ROOT, 'dist-editor')}`, `--player=${join(ROOT, 'dist-player')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`, `--electron=${join(ROOT, 'apps/desktop/node_modules/electron/dist/Electron.app')}`], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, ...(zip ? { CLAY_WINDOWS_FROM: `http://127.0.0.1:${zips.address().port}/` } : {}) } });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', headless: !('headed' in args), args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), errors = []; page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => { errors.push(e.message); said.push(e.stack); }); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) said.push(m.text().slice(0, 300)); });

  // made, with what it is for
  await page.goto(`${base}/project.html?key=${KEY}`);
  check(await page.getByRole('checkbox', { name: 'Web' }).isChecked() && !(await page.getByRole('checkbox', { name: 'Xbox' }).isChecked()), 'a new project is for the web, unless it is said');
  await page.getByLabel('Name of the new project').fill('My <game>'); await page.getByRole('checkbox', { name: 'Windows' }).check(); await shot(page, '1-start');
  await page.getByRole('button', { name: 'New project' }).click(); await page.waitForURL(/\?p=my-game/);
  const P = join(tmp, 'projects/my-game'), about = async () => JSON.parse(await readFile(join(P, 'clay.project.json'), 'utf8'));
  check(JSON.stringify((await about()).targets) === '{"web":{},"windows":{}}', 'what was ticked is in its file');
  await page.waitForFunction(() => window.__accra?.editor?.open, null, { polling: 100, timeout: 40000 }); await page.goto('about:blank');

  // something in it: a thing that turns, one of the library's, a light, its own hour and floor; and what a game must not have
  const w = JSON.parse(await readFile(join(P, 'world.json'), 'utf8')), thing = (id, asset, x, y, o) => ({ id, asset, x, y, dz: 0, turn: 0, scale: [1, 1, 1], ...o });
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, settings: { ...w.settings, sky: { time: 0.66 }, floor: { colour: '#4a6a4a' } },
    assets: [thing('one', 'proc/parasol', 0, 0, { name: 'One', scripts: [{ file: 'spin.js' }] }), thing('two', 'proc/boulder', 6, 0)] }));
  for (const d of ['scripts', 'plugins/ama.row', 'assets']) await mkdir(join(P, d), { recursive: true });
  await writeFile(join(P, 'scripts/spin.js'), "import { Script } from 'clay/script';\n\nexport default class Spin extends Script {\n  update(dt) { this.thing.turn += 90 * dt; }\n}\n");
  await writeFile(join(P, 'plugins/ama.row/main.js'), 'secret'); await writeFile(join(P, 'assets/unused.glb'), 'unused');

  // exported from Settings
  await page.goto(`${base}/project.html?p=my-game`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { polling: 100, timeout: 40000 });
  await page.evaluate(() => { window.__accra.editor.host.cam.set({ x: 3, y: 5, z: 16, yaw: 0, pitch: -0.2 }); }); await wait(2500); await shot(page, '2-editor');
  await page.getByRole('button', { name: 'Clay menu' }).click(); await page.getByRole('menuitem', { name: 'Builds' }).click();
  await page.getByRole('switch', { name: 'Xbox' }).click(); check(await until(async () => 'xbox' in ((await about()).targets ?? {})), 'a target put in later, in Settings');
  await page.getByRole('switch', { name: 'Windows' }).click(); check(await until(async () => !('windows' in (await about()).targets)), 'and one taken out');
  await page.getByRole('button', { name: 'Export for Web' }).click(); const made = page.getByText(/files, .* MB, in /);
  await made.waitFor().catch(() => {}); await shot(page, '3-builds'); check(await made.count() === 1, `exported: ${await page.locator('.fr-sr.big p').innerText()}`);
  const at = join(P, 'builds/web'), l = await files(at);
  check(l.filter((f) => f.startsWith('project/')).join() === 'project/clay.project.json,project/scripts/spin.js,project/world.json' && !l.some((f) => /plugin|unused|people|backup/.test(f)), `the project's own files in it are what a game needs, of ${l.length}`);
  let code = ''; for (const f of l.filter((f) => f.endsWith('.js'))) code += await readFile(join(at, f), 'utf8');
  check(!/fr-top|MenuSection|react\.|__projects/.test(code), 'nothing of the editor is in its code');
  if (process.platform === 'darwin') {
    await cp(join(ROOT, 'apps/desktop/game'), join(tmp, 'apps/desktop/game'), { recursive: true });
    await page.getByRole('switch', { name: 'Mac' }).click(); await page.getByRole('button', { name: 'Export for Mac' }).click();
    check(await until(async () => (await page.getByText(/builds\/mac/).count()) === 1, 30000), 'and an app for the Mac, from the same page'); await shot(page, '3-builds-mac');
    check((await readdir(join(P, 'builds/mac'))).includes('My <game>.app'), 'it is there'); await rm(join(P, 'builds/mac'), { recursive: true });
  }
  // (Electron's file for Windows, where wincheck has brought it: from this machine, not from GitHub)
  if (zip) {
    await page.getByRole('switch', { name: 'Windows' }).click(); await page.getByRole('button', { name: 'Export for Windows' }).click();
    check(await until(async () => (await page.getByText(/builds\/windows/).count()) === 1, 40000), 'and a folder for Windows'); await shot(page, '3-builds-windows');
    check((await readdir(join(P, 'builds/windows/My -game-'))).includes('My -game-.exe'), 'its program is there'); await rm(join(P, 'builds/windows'), { recursive: true });
  }
  await page.close(); host.kill();

  // from a plain web server, in a folder of it, saying nothing special
  const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json' }, gone = [];
  web = createServer(async (q, r) => {
    const f = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/games\/mine\//, '/');
    try { if (!q.url.startsWith('/games/mine/')) throw 0; const b = await readFile(join(at, f === '/' ? 'index.html' : f)); r.writeHead(200, { 'Content-Type': TYPE[extname(f || '.html')] ?? (f === '/' ? 'text/html' : 'application/octet-stream') }); r.end(b); }
    catch { if (!q.url.endsWith('favicon.ico')) gone.push(q.url); r.writeHead(404); r.end(); }
  });
  await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
  const g = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), wrong = [], t0 = Date.now();
  g.on('pageerror', (e) => wrong.push(e.message)); g.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) wrong.push(m.text()); });
  await g.goto(`http://127.0.0.1:${web.address().port}/games/mine/`);
  check(await until(() => g.evaluate(() => window.__clay?.scripts() === 1)), `it starts, with its script (${Date.now() - t0} ms)`);
  check(await g.title() === 'My <game>' && !(await g.locator('#said').isVisible()), 'its name, and nothing said over it');
  const turn = () => g.evaluate(() => { const d = window.__clay.placed; for (const [m, ids] of d.owners) { const k = ids.indexOf('one'); if (k >= 0) return [...m.instanceMatrix.array.slice(16 * k, 16 * k + 3)].map((x) => x.toFixed(2)).join(); } return ''; });
  const was = await turn(); await wait(700); const now = await turn(); check(was && now && was !== now, `the thing turns (${was} to ${now})`);
  const pose = await g.evaluate(() => window.__clay.camera.camera.position.toArray().map((v) => Math.round(v)).join()); check(pose === '3,5,16', `it opens where the editor looked from (${pose})`);
  await wait(1500); await shot(g, '4-game');
  // (it is drawn: not one colour)
  const { data } = await g.evaluate(async (png) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), c = new OffscreenCanvas(64, 64).getContext('2d'); c.drawImage(i, 0, 0, 64, 64); return { data: [...c.getImageData(0, 0, 64, 64).data] }; }, (await g.screenshot()).toString('base64'));
  check(new Set(data.map((v, i) => (i % 4 === 0 ? v >> 4 : -1))).size > 5, 'something is drawn');
  check(!gone.length, `everything it asks for is there ${gone.slice(0, 4)}`); check(!wrong.length && !errors.length, `no errors ${[...wrong, ...errors].slice(0, 3)}`);

  // the dev server's own way to the same
  await mkdir(join(tmp, 'wasm/target'), { recursive: true }); await symlink(join(ROOT, 'wasm/target/native'), join(tmp, 'wasm/target/native')); await symlink(join(ROOT, 'dist-player'), join(tmp, 'dist-player'));
  const { projects } = await import('../vite.projects.ts'); dev = await serveAlone(tmp, [projects(tmp)]);
  const r = await fetch(`http://127.0.0.1:${dev.address().port}/__projects/my-game/export`, { method: 'POST', body: '{"target":"web"}' }), j = await r.json().catch(() => ({}));
  check(r.ok && j.files === l.length && (await files(at)).join() === l.join(), 'the dev server exports the same, over the last one');
} catch (e) { check(false, String(e.stack).split('\n').slice(0, 6).join('\n')); for (const p of browser?.contexts().flatMap((c) => c.pages()) ?? []) await shot(p, 'failed').catch(() => {}); console.log('     page:', said.slice(-6)); }
finally { await browser?.close(); host?.kill(); web?.close(); zips?.close(); dev?.close(); dev?.closeAllConnections(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
