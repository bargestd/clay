// Clouds of a developer's own (src/systems, public/clay/scripts.md "Clouds of your own"), the whole way and with the SDK alone: an empty project with a sky, the clouds
// made from the editor's own button, in the same menu as Clay's, set, saved and there again; broken and put right; driven by a script and put back; drawn by hand with WebGL; then the
// game exported and opened from a plain web server with none of Clay running. In each, that they are SEEN, on the sky, in the light things are lit by and as shade on the ground.
//   node tools/host/cloudscheck.mjs [--build] [--q=low,high] [--shots=<folder>] [--headed]
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
if ('build' in args) {
  execFileSync('cargo', ['build', '-q', '--offline', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' });
  for (const f of ['host', 'player']) execFileSync('npx', ['vite', 'build', '--logLevel', 'error', '--config', `tools/vite.${f}.config.ts`], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
}
const KEY = 'c'.repeat(32), PRESETS = (args.q ?? 'low,high').split(','), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f().catch(() => false)) return true; await wait(60); } return false; };
/** clouds drawn by hand: a plain grey lid over half the sky, and its shade */
const LID = `import { clouds, prop } from 'clay/script';
export const lid = clouds({
  name: 'A lid', props: { grey: prop.number(0.5, { min: 0, max: 1 }) },
  start({ gl }) {
    const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\\nprecision highp float;' + text); gl.compileShader(s); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, 'out vec2 at; void main() { at = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(at, 0.0, 1.0); }'));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, 'in vec2 at; out vec4 c; uniform mat3 rays; uniform float grey, map; void main() { float a = map > 0.5 || (rays * vec3(at, 1.0)).y > 0.0 ? 0.9 : 0.0; c = map > 0.5 ? vec4(a) : vec4(vec3(grey) * a, a); }'));
    gl.linkProgram(p);
    const none = gl.createVertexArray(), u = (n) => gl.getUniformLocation(p, n);
    const draw = (v, map) => { gl.useProgram(p); gl.bindVertexArray(none); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.uniformMatrix3fv(u('rays'), false, v.rays); gl.uniform1f(u('grey'), v.props.grey); gl.uniform1f(u('map'), map); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    return { frame: (v) => draw(v, 0), shade: (v) => draw(v, 1), stop() { gl.deleteProgram(p); gl.deleteVertexArray(none); } };
  },
});
`;
const RULE = `import { onGame } from 'clay/script';
export const weather = onGame({ start() { this.world.clouds.set('amount', 1); } });
`;
const tmp = await mkdtemp(join(tmpdir(), 'clay-clouds-')), said = [], P = 'sky-game', dir = join(tmp, 'projects', P), json = async (f) => JSON.parse(await readFile(join(dir, f), 'utf8'));
let host, browser, web;
const shot = async (p, n) => { if (args.shots) { await mkdir(args.shots, { recursive: true }); await p.screenshot({ path: join(args.shots, `${n}.png`) }); } };
setTimeout(() => { console.log('FAIL it did not end in three minutes'); host?.kill(); process.exit(1); }, 180000).unref();
/** what is on the screen: how light the sky is, from one place to another (a clear one is smooth), and the mean of the ground */
const MEAN = `window.MEAN = async () => { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const c = document.getElementById('c'), o = new OffscreenCanvas(160, 90), x = o.getContext('2d', { willReadFrequently: true }); const b = await new Promise((r) => requestAnimationFrame(async () => r(await createImageBitmap(c)))); x.drawImage(b, 0, 0, 160, 90); const d = x.getImageData(0, 0, 160, 90).data, l = (i, j) => (d[(j * 160 + i) * 4] + d[(j * 160 + i) * 4 + 1] + d[(j * 160 + i) * 4 + 2]) / 3; let rough = 0, top = 0, foot = 0; for (let j = 8; j < 34; j++) for (let i = 40; i < 119; i++) { rough += Math.abs(l(i + 1, j) - l(i, j)); top += l(i, j); } for (let j = 78; j < 88; j++) for (let i = 40; i < 120; i++) foot += l(i, j); return { sky: Array.from({ length: 160 * 26 }, (_, k) => l(k % 160, 8 + (k / 160 | 0))).filter((_, k) => k % 160 > 40 && k % 160 < 119), rough: +(rough / 2054).toFixed(2), top: Math.round(top / 2054), foot: Math.round(foot / 800) }; };`;
/** what the clouds in use change on the screen, held against none at all on the same page */
const shown = async (p, door) => {
  const with_ = await p.evaluate(() => window.MEAN()), id = await p.evaluate(`${door}.at`);
  await p.evaluate(`${door}.use('none')`); await wait(900); const none = await p.evaluate(() => window.MEAN()); await wait(300); const again = await p.evaluate(() => window.MEAN()); await p.evaluate(`${door}.use(${JSON.stringify(id)})`); await wait(300);
  // (`still`: what a sky with nothing changed differs by from itself)
  const away = (a, b) => +(a.sky.reduce((n, v, i) => n + Math.abs(v - b.sky[i]), 0) / a.sky.length).toFixed(1);
  return { sky: away(with_, none), still: away(none, again), ground: none.foot - with_.foot };
};
try {
  await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true });
  for (const d of ['icons', 'clay', 'basis']) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--player=${process.env.CLAY_PLAYER ?? join(ROOT, 'dist-player')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', headless: !('headed' in args), args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), errors = []; page.setDefaultTimeout(12000); await page.addInitScript(MEAN);
  page.on('pageerror', (e) => { errors.push(e.message); said.push(e.stack); }); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { said.push(m.text().slice(0, 500)); if (m.type() === 'error') errors.push(m.text().slice(0, 200)); } });
  const E = (f, a) => page.evaluate(f, a), stand = () => E(() => window.__accra.editor.host.cam.set({ x: 0, y: 3, z: 60, yaw: 0, pitch: 0.3 }));
  const ready = () => page.waitForFunction(() => window.__accra?.editor?.open, null, { polling: 100, timeout: 40000 }), open = async (q) => { await page.goto(`${base}/project.html?p=${P}&q=${q}`); await ready(); await stand(); };
  const now = () => E(() => { const c = window.__accra.editor.host.clouds(); return { ...c.stats(), bad: c.door.bad && { ...c.door.bad }, amount: c.door.value('amount') }; });
  const mean = async () => { await wait(1200); return E(async () => ({ ...await window.MEAN(), sky: undefined })); }, menu = () => page.getByRole('region', { name: 'Properties' }).locator('select', { has: page.locator('option', { hasText: 'Clay’s clouds' }) }), pick = async (id) => { await menu().selectOption(id); return until(async () => (await now()).at === id); };
  const save = () => page.keyboard.press('ControlOrMeta+s');

  // ---- an empty project with a sky: its clouds are Clay's
  await page.goto(`${base}/project.html?key=${KEY}`); await page.getByLabel('Name of the new project').fill('Sky game'); await page.getByRole('button', { name: 'New project' }).click(); await page.waitForURL(/\?p=/); await ready();
  await writeFile(join(dir, 'clay.project.json'), JSON.stringify({ ...await json('clay.project.json'), packs: { sky: {} } }));
  await open(PRESETS.at(-1)); await E(() => window.__accra.editor.store.getState().select(['clouds'])); await menu().waitFor();
  check((await now()).at === 'clay' && (await now()).seen === null, 'a new project has Clay’s clouds, and nothing of anybody else’s is drawn');
  await pick('none'); const clear = await mean(); check(clear.rough < 1, `“None” is a clear sky (${JSON.stringify(clear)})`); await shot(page, 'none');

  // ---- their own, from the button
  await page.getByRole('region', { name: 'Properties' }).getByRole('button', { name: 'New clouds' }).click(); await page.getByRole('dialog', { name: 'New clouds' }).getByRole('button', { name: 'Create' }).click();
  check(await until(async () => (await now()).at === 'clouds.js:puffs'), 'New clouds: a script of the project, made and picked'); await E(() => window.__accra.editor.store.getState().select(['clouds']));
  const mine = await mean(); await until(async () => (await now()).mirrored);
  check(mine.rough > clear.rough + 0.5, `they are seen (${JSON.stringify(mine)})`); check((await now()).mirrored && (await now()).shade > 0, 'in what shines, and with a shade'); await shot(page, 'puffs');
  check((await menu().locator('option').allTextContents()).join() === 'Clay’s clouds,None,Puffs · clouds.js', 'all three are in one menu');
  await E(() => { const s = window.__accra.editor.store.getState(), e = s.entities.clouds; s.updateEntity('clouds', { data: { ...e.data, 'clouds.js:puffs.amount': 0.95 } }); });
  const more = await mean(); check((await now()).amount === 0.95 && more.foot < mine.foot - 3, `more of them: the ground is darker under them (${mine.foot} to ${more.foot})`); await shot(page, 'more');
  await save(); check(await until(async () => { const c = (await json('world.json')).settings.clouds; return c.system === 'clouds.js:puffs' && c['clouds.js:puffs.amount'] === 0.95; }, 6000), 'saved in the project, with what is set');

  // ---- broken, and put right, from outside as another editor would
  const file = join(dir, 'scripts/clouds.js'), text = await readFile(file, 'utf8'), put = (t) => E(async ([p, t]) => { const u = `/__projects/${p}/scripts/clouds.js`, was = await (await fetch(u, { cache: 'no-store' })).text(), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(was)))].map((b) => b.toString(16).padStart(2, '0')).join(''); const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain', 'x-onto': h }, body: t }); return [r.status, await r.text()]; }, [P, t]);
  const broken = text.replace('float heap =', 'float heap = nothing +'), line = broken.split('\n').findIndex((l) => l.includes('nothing +')) + 1;
  await writeFile(file, broken);
  if (!await until(async () => (await now()).bad, 5000)) await put(`${broken} `);
  check(await until(async () => { const b = (await now()).bad; return b?.file === 'clouds.js' && b.line === line && /nothing/.test(b.text); }, 6000), `wrong in the shader: said, with its line in the file (${JSON.stringify((await now()).bad)}, line ${line})`);
  check((await now()).at === 'clouds.js:puffs' && Math.abs((await mean()).top - clear.top) > 20, 'and the ones from before stay'); await shot(page, 'broken');
  await writeFile(file, text); if (!await until(async () => !(await now()).bad, 5000)) await put(`${text}\n`);
  check(await until(async () => !(await now()).bad), 'put right, they go on');

  // ---- a script sets them while it plays
  await E(async ([r, l]) => { const post = (f, b) => fetch(`/__projects/sky-game/scripts/${f}`, { method: 'POST', headers: { 'Content-Type': 'text/plain', 'x-onto': '' }, body: b }); await post('weather.js', r); await post('lid.js', l); }, [RULE, LID]);
  await E(() => { const s = window.__accra.editor.store.getState(), e = s.entities.game; s.updateEntity('game', { data: { ...e.data, hooks: { game: { on: [{ file: 'weather.js', name: 'weather' }] } } } }); });
  await page.getByRole('button', { name: 'Play' }).first().click(); check(await until(async () => (await now()).amount === 1), 'while it plays a script sets them');
  await page.getByRole('button', { name: 'Stop' }).first().click(); check(await until(async () => (await now()).amount === 0.95), 'and with Stop they are as they were');

  // ---- drawn by hand
  await E(() => window.__accra.editor.host.clouds().door.find()); check(await pick('lid.js:lid'), 'clouds drawn by hand with WebGL are in the menu, and run');
  const lid = await mean(); check(Math.abs(lid.top - clear.top) > 8 && lid.foot < clear.foot - 5 && lid.rough < 1, `they are seen, and their shade (${JSON.stringify(lid)})`); await shot(page, 'lid');
  await pick('clay'); check(await until(async () => (await now()).seen === null), 'Clay’s again: nothing else is drawn'); await pick('clouds.js:puffs'); check((await now()).amount === 0.95, 'and what was set for the others is kept');
  await save(); await wait(1500); await page.getByText('Saved', { exact: true }).first().waitFor();
  const meant = errors.filter((e) => !/nothing|clouds clouds\.js/.test(e)); check(!meant.length, `the editor says no error ${meant.slice(0, 3)}`);
  for (const q of PRESETS) { await open(q); check(await until(async () => (await now()).at === 'clouds.js:puffs') && (await wait(1500), true), `opened again on ${q}, they are there`); { const m = await shown(page, 'window.__accra.editor.host.clouds().door'); check(m.sky > m.still * 4 + 2 && m.ground > 3, `and seen, with their shade (${JSON.stringify(m)})`); } await shot(page, `again-${q}`); }

  // ---- the game by itself
  const r = await E(async (p) => { const r = await fetch(`/__projects/${p}/export`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target: 'web' }) }); return [r.status, await r.text()]; }, P); check(r[0] === 200, `exported ${r[0] === 200 ? '' : r[1]}`);
  await page.context().close(); host.kill();
  const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json' }, gone = [];
  web = createServer(async (q, a) => {
    const f = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    try { const b = await readFile(join(dir, 'builds/web', f === '/' ? 'index.html' : f)); a.writeHead(200, { 'Content-Type': f === '/' ? 'text/html' : TYPE[extname(f)] ?? 'application/octet-stream' }); a.end(b); } catch { if (!f.endsWith('favicon.ico')) gone.push(f); a.writeHead(404); a.end(); }
  });
  await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
  for (const q of PRESETS) {
    const g = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), wrong = []; await g.addInitScript(MEAN); g.on('pageerror', (e) => { wrong.push(e.message); said.push(e.stack); }); g.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) wrong.push(m.text().slice(0, 300)); });
    await g.goto(`http://127.0.0.1:${web.address().port}/?q=${q}`); let s;
    check(await until(async () => (s = await g.evaluate(() => { const c = window.__clay.sky().clouds; return { ...c.stats(), amount: c.door.value('amount') }; })).at === 'clouds.js:puffs' && s.amount === 1, 20000), `the game on ${q} has them, and its script sets them (${JSON.stringify(s)})`);
    await g.evaluate(() => window.__clay.camera.set({ x: 0, y: 3, z: 60, yaw: 0, pitch: 0.3 })); await wait(1500); await shot(g, `game-${q}`); const m = await shown(g, 'window.__clay.sky().clouds.door'); check(m.sky > m.still * 4 + 2 && m.ground > 3, `and they are seen in it, with their shade (${JSON.stringify(m)})`);
    check(!wrong.length, `the game on ${q} says no error ${wrong.slice(0, 2)}`); await g.context().close();
  }
  check(!gone.length, `everything the game asks for is there ${gone.slice(0, 4)}`);
} catch (e) { check(false, e.stack ?? String(e)); } finally { if (bad) console.log([...new Set(said)].slice(0, 8).join('\n')); await browser?.close(); host?.kill(); web?.close(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} wrong` : 'ok: clouds of one’s own go the whole way'); process.exit(bad ? 1 : 0);
