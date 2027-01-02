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
  host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--player=${process.env.CLAY_PLAYER ?? join(ROOT, 'dist-player')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`, `--electron=${join(ROOT, 'apps/desktop/node_modules/electron/dist/Electron.app')}`], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, ...(zip ? { CLAY_WINDOWS_FROM: `http://127.0.0.1:${zips.address().port}/` } : {}) } });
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
    assets: [thing('one', 'proc/parasol', 0, 0, { name: 'One', scripts: [{ file: 'spin.js' }] }), thing('two', 'proc/boulder', 6, 0)], hooks: { game: { on: [{ file: 'rules.js', name: 'rules' }] } },
    // (a prefab of two with a script on one of them, twice, the second with a change of its own; and a shake of its own)
    prefabs: { pair: { name: 'Pair', pieces: [{ id: 'p1', list: 'assets', rec: { asset: 'proc/parasol', x: 0, y: 0, dz: 0, turn: 0, scale: [1, 1, 1], scripts: [{ file: 'spin.js' }] } }, { id: 'p2', list: 'assets', rec: { asset: 'proc/boulder', x: 2, y: 0, dz: 0, turn: 0, scale: [1, 1, 1] } }] } },
    copies: [{ id: 'c1', prefab: 'pair', x: -6, y: 0, dz: 0, g: 0, turn: 0, size: 1 }, { id: 'c2', prefab: 'pair', x: -6, y: 6, dz: 0, g: 0, turn: Math.PI / 2, size: 1, changes: { p2: { asset: 'proc/barrel' } } }],
    shakes: { kinds: { big: { name: 'Big', side: 0, up: 20, over: 0, speed: 8, held: 8, lasts: 1.4, strong: 0, weak: 0 } }, on: {} },
    triggers: [{ id: 'a', name: 'Wide', ring: [[-5, -25], [12, -25], [12, -8], [-5, -8]], who: { player: true, people: false, vehicles: false }, low: -2, high: 9, camera: { wide: 12, ease: 0.3 } }] }));
  for (const d of ['scripts', 'plugins/ama.row', 'assets']) await mkdir(join(P, d), { recursive: true });
  await writeFile(join(P, 'scripts/rules.js'), "import { onGame } from 'clay/script';\n\nexport const rules = onGame({ start() { this.world.send('go'); this.every(1.5, () => this.world.shake(1, 'Big')); } });\n");
  await writeFile(join(P, 'scripts/spin.js'), "import { Script } from 'clay/script';\n\nexport default class Spin extends Script {\n  update(dt) { this.thing.turn += 90 * dt; }\n}\n");
  await writeFile(join(P, 'plugins/ama.row/main.js'), 'secret'); await writeFile(join(P, 'assets/unused.glb'), 'unused');

  // exported from Settings
  await page.goto(`${base}/project.html?p=my-game`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { polling: 100, timeout: 40000 });
  await page.evaluate(() => { window.__accra.editor.host.cam.set({ x: 3, y: 5, z: 16, yaw: 0, pitch: -0.2 }); }); await wait(2500); await shot(page, '2-editor');
  await page.getByRole('button', { name: 'Clay menu' }).click(); await page.getByRole('menuitem', { name: 'Builds' }).click();
  // (its own icon and loading picture, from any picture, made the kind and size a game takes)
  const pic = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 2600; c.height = 1300; const g = c.getContext('2d'); g.fillStyle = '#c43'; g.fillRect(0, 0, 2600, 1300); g.fillStyle = '#fc3'; g.fillRect(900, 250, 800, 800); return c.toDataURL('image/png').split(',')[1]; });
  for (const n of ['Icon', 'Loading picture']) await page.getByLabel(n, { exact: true }).setInputFiles({ name: 'mine.png', mimeType: 'image/png', buffer: Buffer.from(pic, 'base64') });
  await page.getByRole('img', { name: /as it is/ }).nth(1).waitFor().catch(() => {});
  const size = async (f) => { const b = await readFile(join(P, f)).catch(() => Buffer.alloc(0)); return page.evaluate(async (d) => { const i = await createImageBitmap(await (await fetch(d)).blob()); return `${i.width}x${i.height}`; }, `data:;base64,${b.toString('base64')}`).catch(() => 'none'); };
  check(await size('icon.png') === '512x512' && await size('loading.jpg') === '1920x960', `its pictures, made to fit (${await size('icon.png')}, ${await size('loading.jpg')})`);
  const no = await page.evaluate(async () => (await fetch('/__projects/my-game/icon.png', { method: 'POST', body: 'not one' })).status); check(no === 400 && await size('icon.png') === '512x512', `what is no picture is not taken (${no})`);
  await page.getByRole('switch', { name: 'Xbox' }).click(); check(await until(async () => 'xbox' in ((await about()).targets ?? {})), 'a target put in later, in Settings');
  await page.getByRole('switch', { name: 'Windows' }).click(); check(await until(async () => !('windows' in (await about()).targets)), 'and one taken out');
  await page.getByRole('button', { name: 'Export for Web' }).click(); const made = page.getByText(/files, .* MB, in /);
  await made.waitFor().catch(() => {}); await shot(page, '3-builds'); check(await made.count() === 1, `exported: ${await made.innerText().catch(() => '')}`);
  const at = join(P, 'builds/web'), l = await files(at);
  check(l.filter((f) => f.startsWith('project/')).join() === 'project/clay.project.json,project/scripts/rules.js,project/scripts/spin.js,project/world.json' && !l.some((f) => /plugin|unused|people|backup/.test(f)), `the project's own files in it are what a game needs, of ${l.length}`);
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
  check(await until(() => g.evaluate(() => window.__clay?.scripts() === 4)), `it starts, with its scripts, on a thing, on the whole game and on a piece of each copy of a prefab (${Date.now() - t0} ms)`);
  check(await until(async () => !(await g.locator('#loading').count())), 'the loading screen goes');
  const icon = await g.evaluate(async () => { const m = await (await fetch(document.querySelector('link[rel=manifest]').href)).json(); return [m.name, m.display, (await fetch(document.querySelector('link[rel=icon]').href)).status, (await fetch(m.icons[0].src)).status].join(); });
  check(icon === 'My <game>,fullscreen,200,200', `its icon, and what a Home Screen needs (${icon})`);
  await g.getByRole('button', { name: 'Full screen' }).click(); check(await until(() => g.evaluate(() => !!document.fullscreenElement)), 'full screen'); await g.getByRole('button', { name: 'Leave full screen' }).click(); check(await until(() => g.evaluate(() => !document.fullscreenElement)), 'and back');
  check(!(await g.locator('#pad').isVisible()), 'no stick where there is a mouse');
  check(await g.title() === 'My <game>' && !(await g.locator('#said').isVisible()), 'its name, and nothing said over it');
  const drawn = await g.evaluate(() => Object.fromEntries([...window.__clay.placed.owners.values()].flat().filter((i) => String(i).includes('~')).sort().map((i) => [i, 1]))), ids = Object.keys(drawn);
  check(ids.join() === 'c1~p1,c1~p2,c2~p1,c2~p2', `both copies of a prefab are drawn (${ids})`);
  const turn = () => g.evaluate(() => { const d = window.__clay.placed; for (const [m, ids] of d.owners) { const k = ids.indexOf('one'); if (k >= 0) return [...m.instanceMatrix.array.slice(16 * k, 16 * k + 3)].map((x) => x.toFixed(2)).join(); } return ''; });
  const was = await turn(); await wait(700); const now = await turn(); check(was && now && was !== now, `the thing turns (${was} to ${now})`);
  const pose = await g.evaluate(() => window.__clay.camera.camera.position.toArray().map((v) => Math.round(v)).join()); check(pose === '3,5,16', `it opens where the editor looked from (${pose})`);
  // (docs/game/kit.md, 12: an area that makes the camera see wider, and a shake asked for by a script)
  const seen = await g.evaluate(async () => { const c = window.__clay.camera.camera, q = []; for (let k = 0; k < 100; k++) { await new Promise((r) => setTimeout(r, 25)); q.push(c.quaternion.x); } return { fov: c.fov, turned: (Math.max(...q) - Math.min(...q)) * 115 }; });
  const own = await g.evaluate(async () => { const c = window.__clay.camera.camera; c.position.set(40, 5, 40); await new Promise((r) => setTimeout(r, 1500)); return c.fov; });
  check(Math.abs(seen.fov - own - 12) < 0.3, `an area makes the camera see wider, and out of it it is as it was (${seen.fov.toFixed(1)} and ${own.toFixed(1)})`);
  check(seen.turned > 5 && seen.turned < 20, `a script shakes the picture with a kind of the game's own (${seen.turned.toFixed(2)} degrees)`);
  await g.evaluate(() => window.__clay.camera.camera.position.set(3, 5, 16));
  await wait(1500); await shot(g, '4-game');
  // (its menus: Esc stands it still, a key is changed in its settings and flies, and the game goes on)
  await g.keyboard.press('Escape'); await g.getByText('Paused').waitFor(); await wait(200); await shot(g, '4-paused');
  const still = await turn(); await wait(500); check(still === await turn(), 'Esc: paused, and the thing stands still');
  const z = () => g.evaluate(() => window.__clay.camera.camera.position.z), z0 = await z();
  await g.getByRole('button', { name: 'Photo mode' }).click(); await g.locator('.gs-photo').waitFor(); await g.keyboard.down('s'); await wait(400); await g.keyboard.up('s'); const z1 = await z(); await shot(g, '4-photo');
  const got = g.waitForEvent('download'); await g.keyboard.press('Enter'); const kept = (await got).suggestedFilename(); await g.keyboard.press('Escape'); await g.getByText('Paused').waitFor();
  check(z1 > z0 + 0.5 && Math.abs(await z() - z0) < 0.01 && /^My .*\.png$/.test(kept) && still === await turn(), `photo mode: it flies, saves and puts the view back (${kept})`);
  await g.getByRole('button', { name: 'Settings' }).click(); await g.getByRole('button', { name: 'Keys and buttons' }).click(); await wait(200); await shot(g, '4-keys');
  check(!/Kick|Horn|train|jet/i.test(await g.locator('.gs-keylist').innerText()), 'its keys are its own: nothing of another game');
  await g.locator('[data-key="free.forward:0"]').click(); await g.keyboard.press('t'); check(await g.locator('[data-key="free.forward:0"]').innerText() === 'T', 'a key is changed');
  for (let k = 0; k < 3; k++) await g.keyboard.press('Escape');
  check(!(await g.locator('.gs-hold').count()) && await until(async () => still !== await turn()), 'Esc back out, and it goes on');
  const fly = async (k) => { const a = await z(); await g.keyboard.down(k); await wait(300); await g.keyboard.up(k); return a - await z(); };
  const [t, w0] = [await fly('t'), await fly('w')]; check(t > 0.3 && Math.abs(w0) < 0.01, `the new key flies forward and the old one does not (${t.toFixed(2)}, ${w0.toFixed(2)})`);
  await g.evaluate(() => window.__clay.camera.camera.position.set(3, 5, 16));
  // (it is drawn: not one colour)
  const { data } = await g.evaluate(async (png) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), c = new OffscreenCanvas(64, 64).getContext('2d'); c.drawImage(i, 0, 0, 64, 64); return { data: [...c.getImageData(0, 0, 64, 64).data] }; }, (await g.screenshot()).toString('base64'));
  check(new Set(data.map((v, i) => (i % 4 === 0 ? v >> 4 : -1))).size > 5, 'something is drawn');
  // (docs/game/kit.md, 15: the quality is the player's once chosen, and a test's when they ask)
  const back = () => until(() => g.evaluate(() => window.__clay?.scripts() === 2).catch(() => false)), kept2 = () => g.evaluate(() => JSON.parse(localStorage.getItem('clay.quality') ?? 'null')), settings = async () => { await g.keyboard.press('Escape'); await g.getByRole('button', { name: 'Settings' }).click(); await wait(200); };
  await settings(); await g.evaluate(() => { window.before = 1; location.hash = 'here'; }); await g.locator('.gs-hold select').last().selectOption({ label: 'Medium' }); await until(() => g.evaluate(() => !window.before).catch(() => false)); await back();
  await settings(); await shot(g, '4-quality'); const chose = await kept2(); check(chose?.by === 'player' && chose.q === 'medium' && await g.getByText('your own choice').count() === 1, 'a quality chosen is kept, and it starts with it');
  await g.evaluate(() => { window.before = 1; history.replaceState(null, '', '?pick=1'); }); await g.getByRole('button', { name: 'Pick the quality for me' }).click(); await until(() => g.evaluate(() => !window.before).catch(() => false)); await back();
  const tested = await kept2(); check(tested?.by === 'test', `asked to, it tests the device and picks (${tested?.q})`);
  // on a phone: the loading screen held to be looked at, then thumbs
  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage(); phone.on('pageerror', (e) => wrong.push(e.message));
  let let_go; const held = new Promise((ok) => { let_go = ok; }); await phone.route('**/world.json', async (q) => { await held; await q.continue(); });
  await phone.goto(`http://127.0.0.1:${web.address().port}/games/mine/`); await wait(500);
  check(await phone.locator('#loading').isVisible() && await phone.evaluate(() => { const i = document.querySelector('#loading img'); return i.complete && i.naturalWidth === 1920; }), 'its picture is up before the game is'); await shot(phone, '5-phone-loading'); let_go();
  check(await until(() => phone.evaluate(() => !!window.__clay && !document.getElementById('loading'))), 'it starts on a phone'); await wait(800); await shot(phone, '6-phone');
  const at0 = () => phone.evaluate(() => { const { camera: { position: p }, yaw } = window.__clay.camera; return [p.x, p.y, p.z, yaw]; }), cdp = await phone.context().newCDPSession(phone), box = async (s) => { const b = await phone.locator(s).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const finger = (type, l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([x, y], id) => ({ x, y, id })) });
  const [sx, sy] = await box('#stick'), a = await at0();
  await finger('touchStart', [[sx, sy]]); await finger('touchMove', [[sx, sy - 50]]); await wait(500); const b = await at0();
  // (the other thumb looks round meanwhile)
  await finger('touchStart', [[sx, sy - 50], [300, 300]]); await finger('touchMove', [[sx, sy - 50], [340, 300]]); await wait(300); const c = await at0(); await finger('touchEnd', []); await wait(100); const d = await at0(); await wait(300); const e = await at0();
  check(b[2] < a[2] - 0.5 && Math.abs(b[3] - a[3]) < 1e-6, `the stick goes forward (${a[2].toFixed(1)} to ${b[2].toFixed(1)})`);
  check(c[3] < b[3] - 0.1 && c[2] < b[2], `a finger on the picture looks round while it goes (${c[3].toFixed(2)})`); check(d.join() === e.join(), 'let go, it stops');
  await finger('touchStart', [await box('#rise button')]); await wait(400); await finger('touchEnd', []); check((await at0())[1] > e[1] + 0.3, 'and up');
  await phone.setViewportSize({ width: 844, height: 390 }); await wait(500); await shot(phone, '7-phone-lying');
  check(!gone.length, `everything it asks for is there ${gone.slice(0, 4)}`); check(!wrong.length && !errors.length, `no errors ${[...wrong, ...errors].slice(0, 3)}`);

  // the dev server's own way to the same
  await mkdir(join(tmp, 'wasm/target'), { recursive: true }); await symlink(join(ROOT, 'wasm/target/native'), join(tmp, 'wasm/target/native')); await symlink(process.env.CLAY_PLAYER ?? join(ROOT, 'dist-player'), join(tmp, 'dist-player'));
  const { projects } = await import('../vite.projects.ts'); dev = await serveAlone(tmp, [projects(tmp)]);
  const r = await fetch(`http://127.0.0.1:${dev.address().port}/__projects/my-game/export`, { method: 'POST', body: '{"target":"web"}' }), j = await r.json().catch(() => ({}));
  check(r.ok && j.files === l.length && (await files(at)).join() === l.join(), 'the dev server exports the same, over the last one');
} catch (e) { check(false, String(e.stack).split('\n').slice(0, 6).join('\n')); for (const p of browser?.contexts().flatMap((c) => c.pages()) ?? []) await shot(p, 'failed').catch(() => {}); console.log('     page:', said.slice(-6)); }
finally { await browser?.close(); host?.kill(); web?.close(); zips?.close(); dev?.close(); dev?.closeAllConnections(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
