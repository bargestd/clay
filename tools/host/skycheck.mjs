// A sky and a weather of a developer's own (src/systems, public/clay/scripts.md), the whole way and with the SDK alone: an empty project with a sky, each made from the editor's own button
// under a name asked for, in the same menu as Clay's, set, saved and there again; broken and put right; driven by a script and put back; a sky drawn by hand; the sheet of what a script calls
// them by; then the game exported and opened from a plain web server with none of Clay running. In each, that they are SEEN, and that the world is lit by the sky it has.
// Two parts that need nothing of each other, side by side when neither is named; then the game.
//   node tools/host/skycheck.mjs [--part=sky|weather] [--build] [--q=low,high] [--shots=<folder>] [--headed]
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
if (!args.part) {
  // (the two at once, each a project and a host of its own)
  const all = await Promise.all(['sky', 'weather'].map((p) => new Promise((ok) => { let out = ''; const c = spawn(process.execPath, [process.argv[1], ...process.argv.slice(2).filter((a) => a !== '--build'), `--part=${p}`]); for (const s of [c.stdout, c.stderr]) s.on('data', (d) => { out += d; }); c.on('exit', (code) => { console.log(`---- ${p}\n${out.trim()}`); ok(code); }); })));
  process.exit(all.some(Boolean) ? 1 : 0);
}
const KEY = 'd'.repeat(32), PRESETS = (args.q ?? 'low,high').split(','), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f().catch(() => false)) return true; await wait(60); } return false; };
/** a sky drawn by hand, each side of it green above and dark under, and red by night */
const HAND = `import { sky } from 'clay/script';
export const box = sky({
  name: 'By hand', round: true,
  start({ gl }) {
    const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\\nprecision highp float;' + text); gl.compileShader(s); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, 'out vec2 at; void main() { at = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(at, 0.0, 1.0); }'));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, 'in vec2 at; out vec4 c; uniform mat3 rays; void main() { float y = normalize(rays * vec3(at, 1.0)).y; c = vec4(y > 0.0 ? vec3(0.05, 0.5, 0.1) : vec3(0.02), 1.0); }'));
    gl.linkProgram(p);
    const none = gl.createVertexArray();
    return { frame(v) { gl.useProgram(p); gl.bindVertexArray(none); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.uniformMatrix3fv(gl.getUniformLocation(p, 'rays'), false, v.rays); gl.drawArrays(gl.TRIANGLES, 0, 3); }, stop() { gl.deleteProgram(p); } };
  },
});
`;
const RULE = `import { onGame } from 'clay/script';
export const all = onGame({ start() { this.world.sky.set('disc', 20); this.world.weather.set('hard', 1); this.on('rain:started', () => this.world.say('It rains')); } });
`;
const WET = `import { weather } from 'clay/script';
export const wet = weather({ name: 'Wet', frame: (now) => ({ rain: now.time > 1 ? 0.7 : 0, wind: 9, windFrom: 90 }) });
`;
const tmp = await mkdtemp(join(tmpdir(), 'clay-sky-')), said = [], P = 'sky-game', dir = join(tmp, 'projects', P), json = async (f) => JSON.parse(await readFile(join(dir, f), 'utf8'));
let host, browser, web;
const shot = async (p, n) => { if (args.shots) { await mkdir(args.shots, { recursive: true }); await p.screenshot({ path: join(args.shots, `${n}.png`) }); } };
setTimeout(() => { console.log('FAIL it did not end in three minutes'); host?.kill(); process.exit(1); }, 180000).unref();
/** the colour (0 to 255) of the sky high up, of it over the horizon, and of the ground near by; `grain`: how much one place of the sky differs from the next; `specks`: how many points of the upper half, at full size, stand out from the one beside them */
const SEEN = `window.SEEN = async () => { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const c = document.getElementById('c'), o = new OffscreenCanvas(160, 90), x = o.getContext('2d', { willReadFrequently: true }), b = await new Promise((r) => requestAnimationFrame(async () => r(await createImageBitmap(c)))); x.drawImage(b, 0, 0, 160, 90); const d = x.getImageData(0, 0, 160, 90).data;
  const mean = (x0, x1, y0, y1) => { const s = [0, 0, 0]; let n = 0; for (let y = y0; y < y1; y++) for (let i = x0; i < x1; i++, n++) for (let k = 0; k < 3; k++) s[k] += d[(y * 160 + i) * 4 + k]; return s.map((v) => Math.round(v / n)); };
  let g = 0; for (let y = 2; y < 40; y++) for (let i = 60; i < 100; i++) g += Math.abs(d[(y * 160 + i) * 4 + 1] - d[(y * 160 + i + 1) * 4 + 1]); const w = c.width, h = c.height >> 1, full = new OffscreenCanvas(w, h), f = full.getContext('2d', { willReadFrequently: true }); f.drawImage(b, 0, 0); const e = f.getImageData(0, 0, w, h).data; let specks = 0; for (let i = 8; i < e.length; i += 4) if (i % (w * 4) > 8 && Math.abs(e[i + 1] - e[i - 7]) > 9) specks++; return { specks, high: mean(60, 100, 2, 8), low: mean(60, 100, 50, 56), ground: mean(60, 100, 78, 88), grain: +(g / 1520).toFixed(2) }; };`;
const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
try {
  await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true });
  for (const d of ['icons', 'clay', 'basis']) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--player=${process.env.CLAY_PLAYER ?? join(ROOT, 'dist-player')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', headless: !('headed' in args), args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), errors = []; page.setDefaultTimeout(12000); await page.addInitScript(SEEN);
  page.on('pageerror', (e) => { errors.push(e.message); said.push(e.stack); }); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { said.push(m.text().slice(0, 900)); if (m.type() === 'error') errors.push(m.text().slice(0, 200)); } });
  const E = (f, a) => page.evaluate(f, a), stand = () => E(() => window.__accra.editor.host.cam.set({ x: 0, y: 3, z: 60, yaw: 0, pitch: 0.15 }));
  const ready = () => page.waitForFunction(() => window.__accra?.editor?.open, null, { polling: 100, timeout: 40000 }), open = async (q) => { await page.goto(`${base}/project.html?p=${P}&q=${q}`); await ready(); await stand(); };
  const now = (row) => E((row) => { const h = window.__accra.editor.host, d = h.doors()[row], s = row === 'sky' ? h.skies().stats() : h.weathers().stats(); return { ...s, bad: d.bad && { ...d.bad } }; }, row);
  const seen = async (ms = 1100) => { await wait(ms); return E(() => window.SEEN()); }, panel = page.getByRole('region', { name: 'Properties' }), pickRow = (row) => E((r) => window.__accra.editor.store.getState().select([r]), row);
  const menu = (one) => panel.locator('select', { has: page.locator('option', { hasText: one }) }), use = async (row, id) => { await E(([r, id]) => { const s = window.__accra.editor.store.getState(); s.updateEntity(r, { data: { ...s.entities[r].data, system: id } }); }, [row, id]); return until(async () => (await now(row)).at === id); };
  const put = (row, k, v) => E(([r, k, v]) => { const s = window.__accra.editor.store.getState(); s.updateEntity(r, { data: { ...s.entities[r].data, [k]: v } }); }, [row, k, v]), fresh = async (row, one, name) => {
    await pickRow(row); await panel.getByRole('button', { name: `New ${one}` }).click(); const box = page.getByRole('dialog', { name: `New ${one}` }); if (name) await box.getByRole('textbox').fill(name); await box.getByRole('button', { name: 'Create' }).click(); };
  const make = (f, t) => E(([p, f, t]) => fetch(`/__projects/${p}/scripts/${f}`, { method: 'POST', headers: { 'Content-Type': 'text/plain', 'x-onto': '' }, body: t }).then((r) => r.ok), [P, f, t]);

  // ---- an empty project: Clay's sky, then two colours
  await page.goto(`${base}/project.html?key=${KEY}`); await page.getByLabel('Name of the new project').fill('Sky game'); await page.getByRole('button', { name: 'New project' }).click(); await page.waitForURL(/\?p=/); await ready();
  await writeFile(join(dir, 'clay.project.json'), JSON.stringify({ ...await json('clay.project.json'), packs: { sky: {} } }));
  await open(PRESETS.at(-1)); await pickRow('sky'); await menu('Clay’s sky').waitFor();
  await until(async () => E(() => { const v = window.__accra.editor.host.lighting?.vsky; return !v || v.coloursReady; }));
  if (args.part === 'sky') {
  const clay = await seen(), atClay = await now('sky'); check(atClay.at === 'clay' && !atClay.seen, 'a new project has Clay’s sky, and nothing of anybody else’s is drawn'); await shot(page, 'sky-clay');
  await menu('Clay’s sky').selectOption('colours'); check(await until(async () => (await now('sky')).seen), 'two colours: picked from the menu');
  await put('sky', 'colours.top', '#c01818'); await put('sky', 'colours.horizon', '#18a030'); const two = await seen(), lit = await now('sky');
  check(two.high[0] > two.high[1] * 1.5 && two.low[1] > two.low[0] * 1.2, `both are seen where they belong (${JSON.stringify(two)})`); check(lit.fog[1] > lit.fog[0] * 2, `the haze is the horizon’s (${lit.fog.map((v) => v.toFixed(2))})`);
  check(far(two.ground, clay.ground) > 6, `and the ground is lit by it (${clay.ground} to ${two.ground})`); await shot(page, 'sky-two');
  if (atClay.rest !== null) check(lit.rest === true, 'Clay’s own rests meanwhile');

  // ---- their own, from the button, under the name they give it
  await fresh('sky', 'sky', 'evening'); check(await until(async () => (await now('sky')).at === 'evening.js:dusk'), 'New sky: named in its window, a script of the project, picked'); await pickRow('sky');
  const mine = await seen(); check(far(mine.high, two.high) > 30, `it is seen (${JSON.stringify(mine)})`); await shot(page, 'sky-own');
  check((await menu('Clay’s sky').locator('option').allTextContents()).join() === 'Clay’s sky,Two colours,Painted · evening.js', 'all three are in one menu');
  await E(() => window.__accra.editor.host.setNight(true)); const night = await seen(1600); check(night.high.every((v) => v < 60) && night.ground.every((v, i) => v < mine.ground[i] * 0.3), `by night it is dark, and so is what it lights (${JSON.stringify(night)})`); await shot(page, 'sky-night'); await E(() => window.__accra.editor.host.setNight(false));
  const file = join(dir, 'scripts/evening.js'), text = await readFile(file, 'utf8'), broken = text.replace('float near =', 'float near = nothing +'), line = broken.split('\n').findIndex((l) => l.includes('nothing +')) + 1;
  await writeFile(file, broken); check(await until(async () => { const b = (await now('sky')).bad; return b?.file === 'evening.js' && b.line === line; }, 9000), `wrong in the shader: said, with its line in the file (${JSON.stringify((await now('sky')).bad)}, line ${line})`);
  check((await now('sky')).at === 'evening.js:dusk' && far((await seen()).high, mine.high) < 12, 'and the one from before stays'); await writeFile(file, text); check(await until(async () => !(await now('sky')).bad, 9000), 'put right, it goes on');

  // ---- drawn by hand
  await make('box.js', HAND); await E(() => window.__accra.editor.host.doors().sky.find()); check(await use('sky', 'box.js:box'), 'a sky drawn by hand runs');
  const hand = await seen(1500); check(hand.high[1] > hand.high[0] * 1.4 && hand.high[1] > hand.high[2] * 1.4, `and is seen (${JSON.stringify(hand)})`); await shot(page, 'sky-hand');
  await use('sky', 'clay'); const back = await seen(1800); check(far(back.high, clay.high) < 14 && far(back.ground, clay.ground) < 14, `Clay’s again, as it was (${JSON.stringify(clay)} to ${JSON.stringify(back)})`); await shot(page, 'sky-clay-again'); await use('sky', 'evening.js:dusk');
  } else { await make('evening.js', await readFile(join(ROOT, 'src/editor/scripts/starters/sky.js'), 'utf8')); await E(() => window.__accra.editor.host.doors().sky.find()); await use('sky', 'evening.js:dusk'); }

  // ---- a weather
  if (args.part === 'weather') {
  const dry = await seen(), wind = await E(() => window.__accra.editor.host.weathers().stats().wind);
  await make('wet.js', WET); await E(() => window.__accra.editor.host.doors().weather.find()); await use('weather', 'wet.js:wet'); check(await until(async () => { const w = await now('weather'); return w.rain === 0.7 && w.wind === 9; }), 'a weather of a few lines: after a second it rains, and the wind turns'); await shot(page, 'weather-wet');
  await use('weather', 'clay'); check(await until(async () => { const w = await now('weather'); return w.rain === 0 && w.wind === wind; }), 'with Clay’s again it is dry, and the wind as it was');
  await fresh('weather', 'weather', ''); check(await until(async () => (await now('weather')).at === 'weather.js:snow'), 'New weather: made and picked');
  await put('weather', 'weather.js:snow.lasts', 12); check(await until(async () => { const w = await now('weather'); return w.falling > 0 && w.says.ground > 0.75; }, 25000), 'it snows, and it lies'); const white = await seen(100);
  check(Math.min(...white.ground) > Math.min(...dry.ground) + 15, `the ground is white (${dry.ground} to ${white.ground})`); await shot(page, 'weather-snow'); await put('weather', 'weather.js:snow.lasts', 600);
  } else { await make('weather.js', await readFile(join(ROOT, 'src/editor/scripts/starters/weather.js'), 'utf8')); await E(() => window.__accra.editor.host.doors().weather.find()); await use('weather', 'weather.js:snow'); await put('weather', 'weather.js:snow.lasts', 600); }

  // ---- saved; a script sets both while it plays
  await page.keyboard.press('ControlOrMeta+s'); check(await until(async () => { const s = (await json('world.json')).settings; return s.sky.system === 'evening.js:dusk' && s.weather.system === 'weather.js:snow' && s.weather['weather.js:snow.lasts'] === 600; }, 8000), 'saved in the project, with what is set');
  await make('rules.js', RULE); await E(() => { const s = window.__accra.editor.store.getState(), e = s.entities.game; s.updateEntity('game', { data: { ...e.data, hooks: { game: { on: [{ file: 'rules.js', name: 'all' }] } } } }); });
  const v = (row, k) => E(([r, k]) => window.__accra.editor.host.doors()[r].value(k), [row, k]);
  await page.getByRole('button', { name: 'Play' }).first().click(); check(await until(async () => await v('sky', 'disc') === 20 && await v('weather', 'hard') === 1), 'while it plays a script sets them');
  await page.getByRole('button', { name: 'Stop' }).first().click(); check(await until(async () => await v('sky', 'disc') === 4 && await v('weather', 'hard') === 0.8), 'and with Stop they are as they were');
  await page.keyboard.press('ControlOrMeta+s'); await wait(1500); await page.getByText('Saved', { exact: true }).first().waitFor();
  const meant = errors.filter((e) => !/nothing|sky evening\.js/.test(e)); check(!meant.length, `the editor says no error ${meant.slice(0, 3)}`);

  // ---- the game by itself
  const r = await E(async (p) => { const r = await fetch(`/__projects/${p}/export`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target: 'web' }) }); return [r.status, await r.text()]; }, P); check(r[0] === 200, `exported ${r[0] === 200 ? '' : r[1]}`);
  await page.context().close(); host.kill();
  const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json' }, gone = [];
  web = createServer(async (q, a) => {
    const f = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    try { const b = await readFile(join(dir, 'builds/web', f === '/' ? 'index.html' : f)); a.writeHead(200, { 'Content-Type': f === '/' ? 'text/html' : TYPE[extname(f)] ?? 'application/octet-stream' }); a.end(b); } catch { if (!f.endsWith('favicon.ico')) gone.push(f); a.writeHead(404); a.end(); }
  });
  await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
  // (each part on half of the presets: the game is the same)
  for (const q of PRESETS.filter((_, i) => PRESETS.length < 2 || (i % 2 === 0) === (args.part === 'sky'))) {
    const g = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), wrong = []; await g.addInitScript(SEEN); g.on('pageerror', (e) => { wrong.push(e.message); said.push(e.stack); }); g.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) wrong.push(m.text().slice(0, 300)); });
    await g.goto(`http://127.0.0.1:${web.address().port}/?q=${q}`); let s;
    check(await until(async () => (s = await g.evaluate(() => { const o = window.__clay.sky(); return { sky: o.skies.stats(), weather: o.weathers.stats(), disc: o.doors.sky.value('disc') }; })).sky.seen && s.disc === 20 && s.weather.falling > 0, 20000), `the game on ${q} has both, and its script sets them (${s?.sky.at}, ${s?.weather.at}, ${s?.weather.falling} flakes)`);
    await g.evaluate(() => window.__clay.camera.set({ x: 0, y: 3, z: 60, yaw: 0, pitch: 0.15 })); await wait(5000); const m = await g.evaluate(() => window.SEEN()); await shot(g, `game-${q}`);
    await g.evaluate(() => { const o = window.__clay.sky(); void o.doors.weather.use('clay'); }); await wait(600); const dry = await g.evaluate(() => window.SEEN()); await g.evaluate(() => void window.__clay.sky().doors.sky.use('clay')); await wait(2500); const plain = await g.evaluate(() => window.SEEN());
    check(far(dry.high, plain.high) > 12 && m.specks > dry.specks + 150, `and they are seen in it (${JSON.stringify(m)}, dry ${JSON.stringify(dry)}, Clay’s ${JSON.stringify(plain)})`);
    check(!wrong.length, `the game on ${q} says no error ${wrong.slice(0, 2)}`); await g.context().close();
  }
  check(!gone.length, `everything the game asks for is there ${gone.slice(0, 4)}`);
} catch (e) { check(false, e.stack ?? String(e)); for (const p of browser?.contexts().flatMap((c) => c.pages()) ?? []) await shot(p, 'failed').catch(() => {}); } finally { if (bad) console.log([...new Set(said)].slice(0, 8).join('\n')); await browser?.close(); host?.kill(); web?.close(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} wrong` : 'ok: a sky and a weather of one’s own go the whole way'); process.exit(bad ? 1 : 0);
