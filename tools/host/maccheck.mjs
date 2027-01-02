// A project made into an app for the Mac (docs/research/targets, step B): made from the command line as Settings does it, then opened by itself with
// nothing of Clay running, and looked at. The window is never shown.   node tools/host/maccheck.mjs [--build] [--shots=<folder>] [--electron=<Clay.app: out of a packed Clay>]
import { execFileSync, spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
if (process.platform !== 'darwin') { console.log('ok   not on a Mac: nothing to check'); process.exit(0); }
if ('build' in args) {
  execFileSync('cargo', ['build', '-q', '--offline', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' });
  execFileSync('npx', ['vite', 'build', '--logLevel', 'error', '--config', 'tools/vite.player.config.ts'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), run = (c, ...a) => execFileSync(c, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f().catch(() => false)) return true; await wait(50); } return false; };
const tmp = await mkdtemp(join(tmpdir(), 'clay-mac-')), P = join(tmp, 'my-game');
let app;
/** the app opened by itself, and looked into once its page is there. Not with Playwright's own `_electron.launch`: that looks in as soon as there is a window, and
 *  one launch in four before the window has come to its page; it then waits for ever to be told of a page that has come already (2 Jan 2027) */
async function opened(exe) {
  const t = Date.now(), p = spawn(exe, ['--inspect=0', '--remote-debugging-port=0', '--mute-audio'], { env: { ...process.env, CLAY_USER_DATA: join(tmp, 'home'), CLAY_HIDDEN: '1' }, stdio: ['ignore', 'ignore', 'pipe'] });
  let said = '', over = false; p.stderr.on('data', (d) => { said += d; }); const gone = new Promise((r) => p.on('exit', () => { over = true; r(); }));
  app = { kill: () => p.kill('SIGKILL'), close: async () => { app.kill(); await gone; } };
  const port = () => /DevTools listening on ws:\/\/([\d.]+:\d+)/.exec(said)?.[1], node = () => /Debugger listening on (ws:\S+)/.exec(said)?.[1];
  const there = async () => (await (await fetch(`http://${port()}/json/list`)).json()).some((x) => x.type === 'page' && x.url === 'game://game/' && x.title && !x.title.startsWith('game:'));
  if (!await until(async () => over || (!!port() && !!node() && await there())) || over) throw new Error(`the app ${over ? 'ended' : 'showed no page'}: ${said.slice(-600)}`);
  const ms = Date.now() - t, b = await chromium.connectOverCDP(`http://${port()}`), page = b.contexts()[0].pages().find((x) => x.url() === 'game://game/');
  const main = (expression) => new Promise((ok, no) => { const w = new WebSocket(node()); w.onerror = () => no(new Error('its main process does not answer')); w.onopen = () => w.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(({ app }) => ${expression})(process.mainModule.require('electron'))`, returnByValue: true } })); w.onmessage = (m) => { const a = JSON.parse(m.data); if (a.id === 1) { w.close(); ok(a.result?.result?.value); } }; });
  app.close = async () => { await b.close().catch(() => {}); await main('{ app.quit(); }').catch(() => {}); if (!await Promise.race([gone.then(() => true), wait(8000)])) { app.kill(); throw new Error('the app does not quit'); } };
  return { page, main, ms };
}
const name = 'My <game>: é';
setTimeout(() => { console.log('FAIL it did not end in two minutes'); app?.kill(); rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }); process.exit(1); }, 120000).unref();
try {
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true });
  const about = JSON.parse(await readFile(join(P, 'clay.project.json'), 'utf8')), w = JSON.parse(await readFile(join(P, 'world.json'), 'utf8'));
  await writeFile(join(P, 'clay.project.json'), JSON.stringify({ ...about, name, targets: { mac: {} } }));
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, settings: { ...w.settings, sky: { time: 0.66 }, floor: { colour: '#4a6a4a' } },
    assets: [{ id: 'one', asset: 'proc/parasol', x: 0, y: 0, dz: 0, turn: 0, scale: [1, 1, 1], name: 'One', scripts: [{ file: 'spin.js' }] }, { id: 'two', asset: 'proc/boulder', x: 6, y: 0, dz: 0, turn: 0, scale: [1, 1, 1] }] }));
  await mkdir(join(P, 'scripts'), { recursive: true });
  await writeFile(join(P, 'scripts/spin.js'), "import { Script } from 'clay/script';\n\nexport default class Spin extends Script {\n  update(dt) { this.thing.turn += 90 * dt; }\n}\n");
  const make = () => JSON.parse(run(join(ROOT, 'wasm/target/native/clay-host'), `--root=${ROOT}`, `--export=${P}`, '--target=mac', ...(args.electron ? [`--electron=${args.electron}`] : []), '--start={"x":3,"y":5,"z":16,"yaw":0,"pitch":-0.2}'));
  const t0 = Date.now(), made = make(); console.log(`     ${made.files} files, ${(made.bytes / 1e6).toFixed(0)} MB, in ${Date.now() - t0} ms`);
  const at = join(P, 'builds/mac'), file = 'My <game>- é', A = join(at, `${file}.app`), info = (k) => run('/usr/bin/plutil', '-extract', k, 'raw', '-o', '-', join(A, 'Contents/Info.plist'));
  check((await readdir(at)).sort().join() === `${'clay-build.json'},${file}.app`.split(',').sort().join(), 'one app in its folder');
  check(info('CFBundleName') === file && info('CFBundleIdentifier') === 'game.clay.my-game', 'it has the project’s name, and an identity of its own');
  check((await readdir(join(A, 'Contents/Resources'))).every((f) => !/^clay$|asar$|electron\.icns/.test(f)), 'nothing of Clay’s or of Electron’s own app is left in it');
  let signed = true; try { run('/usr/bin/codesign', '--verify', '--deep', '--strict', A); } catch (e) { signed = false; console.log('    ', e.stderr); } check(signed, 'its seal holds (signed by nobody)');

  // opened by itself, with a home of its own
  const exe = join(A, 'Contents/MacOS/my-game'), { page: g, main, ms } = await opened(exe), wrong = [], gone = [];
  g.on('pageerror', (e) => wrong.push(e.message)); g.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) wrong.push(m.text()); });
  g.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) gone.push(r.url()); });
  // (from its first line again, heard this time)
  await g.reload(); const t1 = Date.now();
  check(await until(() => g.evaluate(() => window.__clay?.scripts() === 1)), `it starts, with its script (its page ${ms} ms after it was opened, its script ${Date.now() - t1} ms after that)`);
  check(await main('app.getName()') === file && await g.title() === name, 'its name, in the menu and on the window');
  const turn = () => g.evaluate(() => { const d = window.__clay.placed; for (const [m, ids] of d.owners) { const k = ids.indexOf('one'); if (k >= 0) return [...m.instanceMatrix.array.slice(16 * k, 16 * k + 3)].map((x) => x.toFixed(2)).join(); } return ''; });
  await until(async () => !!(await turn()));
  const pose = await g.evaluate(() => window.__clay.camera.camera.position.toArray().map((v) => Math.round(v)).join()); check(pose === '3,5,16', `it opens where the editor looked from (${pose})`);
  const was = await turn(); check(await until(async () => (await turn()) !== was, 3000) && !!was, 'the thing turns');
  await wait(1000); const png = await g.screenshot(args.shots ? { path: join(args.shots, 'mac.png') } : {});
  const { data } = await g.evaluate(async (b) => { const i = await createImageBitmap(new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))])), c = new OffscreenCanvas(64, 64).getContext('2d'); c.drawImage(i, 0, 0, 64, 64); return { data: [...c.getImageData(0, 0, 64, 64).data] }; }, png.toString('base64'));
  check(new Set(data.map((v, i) => (i % 4 === 0 ? v >> 4 : -1))).size > 5, 'something is drawn');
  // (what it may not have: files outside the game, node in the page, another page)
  const out = await g.evaluate(async () => { const l = []; for (const u of ['game://game/../main.js', 'game://game/%2e%2e/main.js', 'game://game/..%2fmain.js', 'game://game/..%2fpackage.json']) l.push(await fetch(u).then((r) => r.status, () => 0)); return { l, node: typeof window.require + typeof window.process, iso: crossOriginIsolated }; });
  check(out.l.every((s) => s === 404 || s === 0) && out.node === 'undefinedundefined', `nothing outside the game can be asked for (${out.l})`); console.log(`     shared memory: ${out.iso}`);
  await g.evaluate(() => { location.href = 'https://example.invalid/'; }).catch(() => {}); await wait(300); check(g.url() === 'game://game/', 'and it goes to no other page');
  const real = gone.filter((u) => !/main\.js|package\.json/.test(u)), err = wrong.filter((x) => !/status of 404/.test(x) || real.length);
  check(!real.length, `everything it asks for is there ${real.slice(0, 4)}`); check(!err.length, `no errors ${err.slice(0, 3)}`);
  await app.close(); app = null;
  const { page: h, ms: ms2 } = await opened(exe), t2 = Date.now(); check(await until(() => h.evaluate(() => window.__clay?.scripts() === 1)), `opened a second time (${ms2 + Date.now() - t2} ms)`);
  await app.close(); app = null;
  const again = make(); check(again.files === made.files, 'made again over the last one');
  await rm(join(at, 'clay-build.json')); let kept = false; try { make(); } catch (e) { kept = /move it first/.test(e.stderr); } check(kept, 'a folder that is not Clay’s is left alone');
} catch (e) { check(false, String(e.stack).split('\n').slice(0, 6).join('\n') + (e.stderr ?? '')); }
finally { await app?.close().catch(() => {}); await rm(tmp, { recursive: true, force: true, maxRetries: 3 }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
