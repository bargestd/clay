// The editor on clay-host with no Vite anywhere (docs/research/studio, step 5): a project opened with the key, edited, saved and opened
// again; a model and a picture changed on the disk that show by themselves; the city's own page, saved; the tools that bake, answering.
// On a clone of the files in a folder of its own, so nothing of the project is written.
//   node tools/host/hostcheck.mjs [--build: the program and the editor for it first] [--only=project|city] [--shots=<folder>] [--host=<the program>] [--page=<the built editor>]
//   --as-app: the city as a desktop app has it: Clay carries none of it, its folder is opened from the menu, and it is there the next time
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
if ('build' in args) { execFileSync('cargo', ['build', '-q', '--offline', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' }); execFileSync('npx', ['vite', 'build', '--logLevel', 'error', '--config', 'tools/vite.host.config.ts'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] }); }
const KEY = 'hostcheckhostcheckhost', APP = 'as-app' in args, has = (k) => (APP ? k === 'city' : !args.only || args.only === k);
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const sha = async (f) => createHash('sha256').update(await readFile(f)).digest('hex'), real = join(ROOT, 'public/edits/world.json'), was = await sha(real);
const glb = (n) => {
  const f = new Float32Array(9 * n); for (let i = 0; i < n; i++) f.set([i, 0, 0, i + 1, 0, 0, i, 3, 0], 9 * i);
  const j = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], buffers: [{ byteLength: f.byteLength }], bufferViews: [{ buffer: 0, byteLength: f.byteLength }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3 * n, type: 'VEC3', min: [0, 0, 0], max: [n, 3, 0] }] }), t = Buffer.from(j.padEnd(Math.ceil(j.length / 4) * 4)), h = Buffer.alloc(20), k = Buffer.alloc(8);
  [0x46546c67, 2, 28 + t.length + f.byteLength, t.length, 0x4e4f534a].forEach((x, i) => h.writeUInt32LE(x, 4 * i)); k.writeUInt32LE(f.byteLength, 0); k.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, t, k, Buffer.from(f.buffer)]);
};
const tmp = await mkdtemp(join(tmpdir(), 'clay-hostcheck-')), P = join(tmp, 'projects/mine');
let host, browser;
try {
  // (on a Mac a clone takes no room and no time; elsewhere it is a copy)
  if (has('city')) execFileSync('cp', [...(process.platform === 'darwin' ? ['-c'] : []), '-R', join(ROOT, 'public'), tmp]); else { await mkdir(join(tmp, 'public/textures'), { recursive: true }); await cp(join(ROOT, 'public/icons'), join(tmp, 'public/icons'), { recursive: true }); }
  await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true }); await cp(join(ROOT, 'templates/blank'), P, { recursive: true });
  for (const d of ['tools', 'src', 'node_modules', 'games', 'package.json']) await symlink(join(ROOT, d), join(tmp, d));
  await mkdir(join(P, 'assets')); await mkdir(join(tmp, 'pipeline')); await writeFile(join(P, 'assets/flag.glb'), glb(1));
  const w = JSON.parse(await readFile(join(P, 'world.json'), 'utf8'));
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, assetFiles: [{ id: 'imported/flag', name: 'flag', file: 'flag.glb', bytes: 200 }], assets: [{ id: 'a1', asset: 'imported/flag', x: 0, y: 0, dz: 0, turn: 0, scale: [1, 1, 1] }] }, null, 1));
  const carried = join(tmp, 'clay');
  if (APP) {
    // (what apps/desktop/carry.mjs takes along: the pages but the city's, and three folders of public/)
    execFileSync('cp', ['-R', join(ROOT, 'dist-editor'), join(tmp, 'dist-editor')]); await cp(join(ROOT, 'index.html'), join(tmp, 'index.html'));
    await cp(join(ROOT, 'dist-editor'), join(carried, 'page'), { recursive: true }); await rm(join(carried, 'page/index.html')); await cp(join(ROOT, 'templates'), join(carried, 'templates'), { recursive: true });
    for (const d of ['icons', 'basis', 'clay']) await cp(join(ROOT, 'public', d), join(carried, 'public', d), { recursive: true });
  }
  // (an app opened from the Finder has a short PATH, with no Node in it)
  const start = () => { host = APP ? spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--shell', `--root=${carried}`, `--page=${join(carried, 'page')}`, `--projects=${join(tmp, 'projects')}`, `--home=${join(tmp, 'home')}`, '--port=0', `--key=${KEY}`], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' } })
    : spawn(args.host ?? join(ROOT, 'wasm/target/native/clay-host'), [`--root=${tmp}`, `--home=${join(tmp, 'home')}`, '--port=0', `--key=${KEY}`, `--page=${args.page ?? join(ROOT, 'dist-editor')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
    return new Promise((ok, no) => { host.on('error', no); host.on('exit', (c) => no(new Error(`clay-host ended (${c})`))); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); }).then((b) => { host.removeAllListeners('exit'); return b; }); };
  let base = await start();
  browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }), page = await ctx.newPage();
  const errors = [], lost = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200))); page.on('response', (r) => { if (r.status() >= 400) lost.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  const until = async (f, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await page.waitForTimeout(150); } return false; };
  const opened = (ms) => page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: ms, polling: 200 });
  const press = (k) => page.keyboard.press(k), status = () => page.evaluate(() => window.__accra.editor.store.getState().status);
  if (has('project')) {
    await page.goto(`${base}/project.html`); check(/has the key/.test(await page.locator('body').innerText()), 'without the key: told where the key is');
    await page.goto(`${base}/project.html?key=${KEY}`); await page.getByRole('heading', { name: 'Projects' }).waitFor();
    check(!page.url().includes('key'), 'with it: the start page, and the key gone from the address');
    await page.getByLabel('Name of the new project').fill('Second'); await press('Enter'); await opened(60000);
    check(await readFile(join(tmp, 'projects/second/world.json'), 'utf8').then(() => true, () => false), 'New project makes its folder');
    await page.goto(`${base}/project.html?p=mine`); await opened(60000);
    const drawn = () => page.evaluate(async () => { const d = await window.__accra.editor.host.placedAssets(); let n = 0; d.group.traverse((o) => { if (o.isMesh) n += (o.geometry.index?.count ?? o.geometry.attributes.position?.count ?? 0) / 3; }); return n; });
    check(await until(async () => await drawn() === 1), 'its model stands there (1 triangle)');
    const t0 = Date.now(); await writeFile(join(P, 'assets/flag.glb'), glb(5));
    check(await until(async () => await drawn() === 5), `changed on the disk, it shows by itself (5 triangles, ${Date.now() - t0} ms)`);
    check(/flag\.glb changed on the disk/.test(await status()), 'and the status line says so');
    await writeFile(join(P, 'assets/flag.glb'), glb(7).subarray(0, 60)); await page.waitForTimeout(3000);
    check(await drawn() === 5, 'a broken file leaves what was there'); await writeFile(join(P, 'assets/flag.glb'), glb(5));
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.updateEntity(Object.values(s.entities).find((e) => e.kind === 'asset').id, { name: 'My flag' }); });
    await press('ControlOrMeta+s');
    check(await until(async () => /My flag/.test(await readFile(join(P, 'world.json'), 'utf8'))), 'an edit saved into its world.json');
    await page.reload(); await opened(60000);
    check(await until(() => page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).some((e) => e.name === 'My flag'))), 'and there again after a reload');
    check(!errors.length && !lost.filter((l) => !/^403 GET \/project/.test(l)).length, `no errors, nothing missing${errors.length || lost.length > 1 ? `: ${[...errors, ...lost].slice(0, 6).join(' | ')}` : ''}`);
  }
  if (has('city')) {
    const file = join(tmp, 'public/edits/world.json');
    if (APP) {
      const row = () => page.locator('.st-row', { hasText: 'the city' }), tell = (l) => new Promise((ok) => { host.stdout.once('data', (d) => ok(String(d).trim())); host.stdin.write(`${l}\n`); });
      await page.goto(`${base}/project.html?key=${KEY}`); await page.getByText('projects/mine').waitFor(); check(!(await row().count()), 'Clay as an app: no city in the list');
      check((await page.request.get(`${base}/data/v1/manifest.json`)).status() === 404, 'and none of its files');
      check(/^refused .*not a Clay project/.test(await tell(`open ${join(tmp, 'templates')}`)), 'a folder that is neither is refused');
      const said = await tell(`open ${tmp}`); check(said === 'opened ~city', `its folder opened from the menu: ${said}`);
      host.kill(); base = await start(); await page.goto(`${base}/project.html?key=${KEY}`); await row().waitFor(); check(true, 'and it is in the list when Clay is started again');
      await page.goto(`${base}/project.html?p=mine`); await opened(60000); check(true, 'a project of its own still opens beside it');
      await page.goto(`${base}/project.html?p=~city`); await page.waitForURL(`${base}/`); check(true, "opened: it goes to the city's own page");
    }
    errors.length = lost.length = 0;
    await page.goto(`${base}/?key=${KEY}&q=low&veg=0&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5478,-0.1925,60,0,-35`);
    await page.waitForFunction(() => window.__accra?.editor?.host, null, { timeout: 120000, polling: 200 }); await page.evaluate(() => window.__accra.editor.setOpen(true)); await opened(30000);
    check(true, 'the city opens in the editor');
    const n = await page.evaluate(() => Object.keys(window.__accra.editor.store.getState().entities).length);
    check(n > 100, `with its rows (${n})`);
    const said = await page.evaluate(async () => { const o = {}; for (const a of ['/__bake', '/__carpack', '/__cars', '/__hair', '/__roadlive', '/__graphs', '/__engine/tables', '/__model?kind=landmark&id=none']) { const r = await fetch(a); o[a] = r.ok && (r.headers.get('content-type') ?? '').includes('json') ? 'ok' : `${r.status}`; } return o; });
    check(Object.values(said).every((v) => v === 'ok'), `the tools that bake answer, with no dev server: ${Object.entries(said).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    const save = async (n) => { await page.evaluate((n) => { window.__accra.editor.host.worldEdits.put('settings', 'hostcheck', { n }); window.__accra.editor.store.setState((s) => ({ dirty: s.dirty + 1 })); }, n); await press('ControlOrMeta+s'); return until(async () => JSON.parse(await readFile(file, 'utf8')).settings?.hostcheck?.n === n, 30000); };
    // (the first Save also writes what the editor tidies in any file it has read, on the dev server too: the second is the one to look at)
    check(await save(1), 'the city saved'); const before = JSON.parse(await readFile(file, 'utf8')); delete before.settings.hostcheck;
    await page.waitForTimeout(500); check(await save(2), 'and again');
    const { savedAt: _a, ...x } = JSON.parse(await readFile(file, 'utf8')), { savedAt: _b, ...y } = before; delete x.settings.hostcheck;
    const other = Object.keys({ ...x, ...y }).filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k]) && !(Array.isArray(x[k]) && !x[k].length && y[k] === undefined));
    for (const k of args.show ? other : []) { const ids = (v) => (Array.isArray(v) ? Object.fromEntries(v.map((e, i) => [e?.id ?? i, e])) : v ?? {}), A = ids(y[k]), B = ids(x[k]), d = [...new Set([...Object.keys(A), ...Object.keys(B)])].filter((i) => JSON.stringify(A[i]) !== JSON.stringify(B[i])); console.log(`     ${k}: was ${typeof y[k]} ${Object.keys(A).length}, now ${Object.keys(B).length}; ${d.length} differ; ${d.slice(0, 2).map((i) => `${i}\n       was ${JSON.stringify(A[i])?.slice(0, 260)}\n       now ${JSON.stringify(B[i])?.slice(0, 260)}`).join('\n     ')}`); }
    check(!other.length, `and nothing else in it changed${other.length ? `: ${other}` : ''}`);
    check(await page.evaluate(async () => (await fetch('/data/v1/ways-baked.json')).status) === 200, 'the list of baked roads is there with the tools running');
    // the roads' colours changed on the disk for their bumps: the same layers, another picture
    const tex = join(tmp, 'public/textures'), look = async (f) => { const b = await page.screenshot(); if (args.shots) await writeFile(join(args.shots, `${f}.png`), b); return b; };
    await page.waitForTimeout(1500); await look('road-before');
    const t0 = Date.now(); await cp(join(tex, 'roads_normal.ktx2'), join(tex, 'roads_albedo.ktx2')); await cp(join(tex, 'roads_normal.ktx2'), join(tex, 'roads_albedo_etc1s.ktx2'));
    check(await until(async () => /roads_albedo.* changed on the disk/.test(await status())), `a texture changed on the disk shows by itself (${Date.now() - t0} ms): ${await status()}`);
    await page.waitForTimeout(800); await look('road-after');
    check(!errors.length, `no errors on the page${errors.length ? `: ${errors.slice(0, 4).join(' | ')}` : ''}`);
    check(!lost.length, `nothing missing${lost.length ? `: ${[...new Set(lost)].slice(0, 12).join(', ')}` : ''}`);
  }
} catch (e) { check(false, e instanceof Error ? e.message.split('\n')[0] : String(e)); } finally {
  await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true });
}
if (await sha(real) !== was) console.log('     (public/edits/world.json was written by somebody else meanwhile)');
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
