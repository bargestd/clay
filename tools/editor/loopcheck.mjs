// Loops that never end in an exported game: a script in JavaScript and one in Rust are each stopped after ten seconds, at their lines, and the
// game plays on; a slow loop that does end is left alone, and nobody else answers for one that was stopped. No editor: the project is written here
// and made into a game by clay-host. About 45 seconds, most of them the loops'.
//   node tools/editor/loopcheck.mjs [--time]   (player and clay-host built; Rust from rustup) --time instead: what the count costs in the game
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { glb } from './codebox.mjs';

const ROOT = resolve(import.meta.dirname, '../..'), KEY = 'd'.repeat(32), TIME = process.argv.includes('--time'), N = 1500, tmp = await mkdtemp(join(tmpdir(), 'clay-loop-check-')), P = join(tmp, 'projects/mine');
let bad = 0, host, browser, site; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
const thing = (id, x, scripts, name = id) => ({ id, asset: 'imported/flag', x, y: 0, dz: 0, turn: 0, scale: [1, 1, 1], name, ...(scripts ? { scripts: scripts.map((file) => ({ file })) } : {}) });
const js = (name, body) => `import { Script } from 'clay/script';\nexport default class ${name} extends Script {\n  t = 0;\n${body}\n}\n`;
const FILES = {
  // (it has loops too, and comes after those that are stopped)
  'clock.js': js('Clock', '  update() { let s = 0; for (let i = 0; i < 5000; i++) s += i; (globalThis.__t ??= []).push(performance.now()); this.s = s; }'),
  'slow.js': js('Slow', "  update(dt) {\n    if (this.done || (this.t += dt) < 0.3) return;\n    this.done = true; const from = performance.now(); let n = 0;\n    while (true) { n++; if (performance.now() - from > 4000) break; }\n    console.log('slow ended');\n  }"),
  'stuck.js': js('Stuck', '  update(dt) {\n    this.t += dt;\n    while (this.t > 1) { if (this.thing.x === 99) break; }\n  }'),
  'stuck-too.rs': 'use clay::*;\nstruct Stuck { t: f64 }\nimpl Script for Stuck {\n    fn start(_me: &mut Me) -> Self { Self { t: 0.0 } }\n    fn update(&mut self, _me: &mut Me, dt: f64) {\n        self.t += dt;\n        if self.t > 1.0 { loop {} }\n    }\n}\nscript!(Stuck);\n',
  // (for the time: the same work with loops of its own, between two looks at the clock)
  'a.js': js('A', '  update() { globalThis.__a = performance.now(); }'), 'b.js': js('B', '  update() { (globalThis.__ms ??= []).push(performance.now() - globalThis.__a); }'),
  'same.js': js('Same', "  start() { this.birds = this.world.find('bird'); }\n  update(dt) { this.t += dt; for (let i = 0; i < this.birds.length; i++) { const p = this.birds[i]; p.z = Math.abs(Math.sin(this.t + i * 0.1)); p.turn += 90 * dt; } }"),
  'sum.js': js('Sum', '  update() { let s = 0; for (let i = 0; i < 1e6; i++) s = (s * 31 + i) | 0; this.s = s; }'),
};
setTimeout(() => { console.log('FAIL it did not end in time'); host?.kill(); process.exit(1); }, 115000).unref();
try {
  for (const d of ['scripts', 'assets']) await mkdir(join(P, d), { recursive: true }); await cp(join(ROOT, 'templates/blank'), P, { recursive: true });
  for (const d of ['icons', 'clay', 'basis']) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  for (const [f, t] of Object.entries(FILES)) await writeFile(join(P, 'scripts', f), t); await writeFile(join(P, 'assets/flag.glb'), glb());
  const w = JSON.parse(await readFile(join(P, 'world.json'), 'utf8')), KIND = { html: 'text/html', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', json: 'application/json' };
  const player = process.env.CLAY_PLAYER ?? join(ROOT, 'dist-player');
  host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`, `--player=${player}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok) => host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); })), cookie = (await fetch(`${base}/project.html?key=${KEY}`, { redirect: 'manual' })).headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const ask = async (at, body) => { const r = await fetch(`${base}/__projects/mine/${at}`, { method: 'POST', headers: { Origin: base, cookie }, body }); return r.ok ? r.json() : Promise.reject(new Error(`${at}: ${r.status} ${await r.text()}`)); };
  const built = await ask('scripts/stuck-too.rs/build'); check(built.ok, 'the one in Rust is built') || console.log(built);
  const web = join(P, 'builds/web'), game = async (assets) => { await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, assetFiles: [{ id: 'imported/flag', name: 'flag', file: 'flag.glb', bytes: 300 }], assets })); await ask('export', JSON.stringify({ target: 'web' })); };
  site = createServer((q, r) => { const f = decodeURIComponent(new URL(q.url, 'http://x').pathname), n = f.endsWith('/') ? `${f}index.html` : f; void readFile(join(web, n)).then((b) => { r.setHeader('Content-Type', KIND[n.split('.').pop()] ?? 'application/octet-stream'); r.end(b); }, () => { r.statusCode = 404; r.end(); }); }); await new Promise((ok) => site.listen(0, '127.0.0.1', ok));
  browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const open = async () => { const page = await (await browser.newContext({ viewport: { width: 900, height: 600 } })).newPage(), said = []; page.on('pageerror', (e) => said.push({ t: Date.now(), m: e.message })); page.on('console', (m) => { if (m.type() === 'error' || /slow/.test(m.text())) said.push({ t: Date.now(), m: m.text() }); }); await page.goto(`http://127.0.0.1:${site.address().port}/`); return { page, said }; };
  if (TIME) {
    const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1];
    for (const [f, what] of [['same.js', `${N} things moved`], ['sum.js', 'a million turns of next to nothing']]) {
      await game([thing('a', 0, ['a.js', f, 'b.js']), ...Array.from({ length: N }, (_, i) => thing(`b${i}`, 5 + i, null, 'bird'))]);
      const at = join(web, 'project/scripts', f), counted = await readFile(at, 'utf8'), got = { asis: [], counted: [] };
      for (const k of ['asis', 'counted', 'counted', 'asis']) { await writeFile(at, k === 'asis' ? FILES[f] : counted); const { page } = await open(); await page.waitForFunction(() => globalThis.__ms?.length > 400, null, { timeout: 20000 }); got[k].push(mid(await page.evaluate(() => globalThis.__ms.slice(150)))); await page.context().close(); }
      console.log(`     ${what}, ms a frame: as written ${got.asis.map((x) => x.toFixed(2)).join(' and ')}, with the count ${got.counted.map((x) => x.toFixed(2)).join(' and ')}`);
    }
  } else {
    await game([thing('slow', 0, ['slow.js']), thing('js', 2, ['stuck.js']), thing('rust', 4, ['stuck-too.rs']), thing('clock', 6, ['clock.js'])]);
    const { page, said } = await open(), of = (r) => said.find((s) => r.test(s.m)), left = () => page.evaluate(() => globalThis.__clay.scripts());
    await until(() => of(/stuck-too/) && of(/stuck\.js/), 60000); const [slow, one, two] = [of(/slow ended/), of(/stuck\.js on .*stopped, at line 6.*did not end: it was stopped after 10 seconds/s), of(/stuck-too\.rs on .*stopped, at line 7.*did not end: it was stopped after 10 seconds/s)];
    check(slow, 'a loop that takes four seconds and ends is left alone');
    check(one, 'one in JavaScript that never ends: stopped after ten, and its line said'); check(two, 'and one in Rust'); if (!one || !two) console.log(said);
    if (one && two) { const s = (Math.max(one.t, two.t) - Math.min(one.t, two.t)) / 1000; check(s > 9 && s < 14, `each had its own ten seconds (${s.toFixed(1)} s between them)`); }
    const n = await page.evaluate(() => globalThis.__t.length); check(await until(async () => await page.evaluate(() => globalThis.__t.length) > n + 30, 5000), 'the game plays on'); check(await left() === 2 && said.length === 3, `with its other scripts (${await left()}), and nothing else went wrong`) || console.log(said);
  }
} catch (e) { check(false, `it got to the end: ${e.stack}`); } finally { site?.close(); await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
