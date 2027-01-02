// Scripts in Zig and in C++ beside those in Rust (whose own check is nativecheck.mjs), and scripts for a block in all three. Each language has
// the same gone through: what a new one starts as is built; a mistake is at its line; it runs, is heard, logs, and shows what it holds; a new
// version goes on with what the old one held; one that falls, and one that never ends, is stopped at its line; nothing of this computer is taken
// in; the exported game has what was built and not what was written.
//   node tools/editor/langcheck.mjs [rs|zig|cpp] [--shots=folder]   (editor, player and clay-host built; Rust from rustup, Zig in ~/.clay-tools/zig-<version>)
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { classOf, firstOf } from '../../src/editor/scripts/starters/native.ts';
import { codeBox, glb } from './codebox.mjs';

const ROOT = resolve(import.meta.dirname, '../..'), KEY = 'e'.repeat(32), SHOTS = process.argv.find((a) => a.startsWith('--shots='))?.slice(8), ONLY = process.argv.slice(2).find((a) => /^(rs|zig|cpp)$/.test(a)), tmp = await mkdtemp(join(tmpdir(), 'clay-lang-check-')), P = join(tmp, 'projects/mine'), N = 1500;
let bad = 0, host, browser, site; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
/** the line of a text that `part` is on */
const lineOf = (t, part) => t.slice(0, t.indexOf(part)).split('\n').length;
const LANGS = {
  rs: {
    name: 'Rust', typo: ['self.t += dt', 'self.tt += dt', /tt/], file: 'use clay::*;\nconst X: &str = include_str!("/etc/hosts");\n',
    falls: ['let _ = self.birds.at[self.birds.len() + 5].x;', /out of bounds/], stops: ['panic!("too late {}", 7);', /too late 7/], loop: 'while self.t > 0.0 { self.n = self.n.wrapping_mul(31).wrapping_add(7); if self.n == 5 { break; } }',
    text: `use clay::*;

#[derive(Debug)]
struct Flock { birds: Things, t: f64, n: u32, name: String }

impl Script for Flock {
    fn props() -> Vec<Prop> { vec![number("speed", 2.0).range(0.0, 9.0), text("word", "café \\"x\\"")] }
    fn hears() -> Vec<&'static str> { vec!["bell"] }
    fn start(me: &mut Me) -> Self {
        let birds = me.find("bird");
        log!("{} birds, {}", birds.len(), me.text("word"));
        Self { birds, t: 0.0, n: 0, name: "rs".into() }
    }
    fn update(&mut self, me: &mut Me, dt: f64) {
        self.t += dt;
        me.thing.z = me.number("speed");
        self.birds.read();
        for (i, p) in self.birds.at.iter_mut().enumerate() { p.z = (self.t + i as f64 * 0.1).sin().abs(); p.turn += 90.0 * dt; }
        self.birds.write();
        // more
    }
    fn heard(&mut self, me: &mut Me, event: &str, data: f64) { me.thing.size = data; log!("heard {event}"); }
    fn save(&self) -> Vec<f64> { vec![self.t + 1000.0, self.n as f64, self.name.len() as f64] }
    fn load(&mut self, kept: &[f64]) { self.t = 0.0; log!("kept {}", kept[0] > 1000.0); }
}
script!(Flock);
`,
  },
  zig: {
    name: 'Zig', typo: ['self.t += dt', 'self.tt += dt', /tt/], file: 'const clay = @import("clay");\nconst x = @embedFile("/etc/hosts");\n',
    falls: ['clay.log("{d}", .{self.birds.at[self.birds.len() + 5].x});', /out of bounds/], stops: ['clay.stop("too late {d}", .{7});', /too late 7/], loop: 'while (self.t > 0) { self.n = self.n *% 31 +% 7; if (self.n == 5) break; }',
    text: `const clay = @import("clay");

const Flock = struct {
    birds: clay.Things,
    t: f64 = 0,
    n: u32 = 0,
    name: []const u8 = "zig",

    pub const props = .{ clay.number("speed", 2).range(0, 9), clay.text("word", "café \\"x\\"") };
    pub const hears = .{"bell"};

    pub fn start(me: *clay.Me) Flock {
        const birds = me.find("bird");
        clay.log("{d} birds, {s}", .{ birds.len(), me.text("word") });
        return .{ .birds = birds };
    }
    pub fn update(self: *Flock, me: *clay.Me, dt: f64) void {
        self.t += dt;
        me.thing.z = me.number("speed");
        self.birds.read();
        for (self.birds.at, 0..) |*p, i| {
            p.z = @abs(@sin(self.t + @as(f64, @floatFromInt(i)) * 0.1));
            p.turn += 90 * dt;
        }
        self.birds.write();
        // more
    }
    pub fn heard(_: *Flock, me: *clay.Me, event: []const u8, data: f64) void {
        me.thing.size = data;
        clay.log("heard {s}", .{event});
    }
    pub fn save(self: *Flock, kept: *clay.Kept) void {
        kept.put(self.t + 1000);
    }
    pub fn load(self: *Flock, kept: []const f64) void {
        self.t = 0;
        clay.log("kept {}", .{kept[0] > 1000});
    }
};
comptime {
    clay.script(Flock);
}
`,
  },
  cpp: {
    name: 'C++', typo: ['t += dt', 'tt += dt', /tt/], file: '#include "clay.hpp"\n#include "/etc/hosts"\n',
    falls: ['print(birds.at[birds.size() + 5].x);', /out of bounds/], stops: ['fail("too late ", 7);', /too late 7/], loop: 'while (t > 0) { n = n * 31 + 7; if (n == 5) break; }',
    text: `#include "clay.hpp"
using namespace clay;

struct Flock : Script {
    Things birds;
    double t = 0;
    unsigned n = 0;
    std::string name = "cpp";

    static std::vector<Prop> props() { return {number("speed", 2).range(0, 9), text("word", "café \\"x\\"")}; }
    static std::vector<std::string> hears() { return {"bell"}; }
    void start(Me& me) {
        birds = me.find("bird");
        print(birds.size(), " birds, ", me.text("word"));
    }
    void update(Me& me, double dt) {
        t += dt;
        me.thing.z = me.number("speed");
        birds.read();
        for (std::size_t i = 0; Place& p : birds.at) { p.z = std::abs(std::sin(t + i++ * 0.1)); p.turn += 90 * dt; }
        birds.write();
        // more
    }
    void heard(Me& me, std::string_view event, double data) { me.thing.size = data; print("heard ", event); }
    std::vector<double> save() const { return {t + 1000}; }
    void load(std::span<const double> kept) { t = 0; print("kept ", kept[0] > 1000); }
};
CLAY_SCRIPT(Flock, birds, t, n, name);
`,
  },
};
const ITS = Object.entries(LANGS).filter(([k]) => !ONLY || k === ONLY);
const JS = `import { Script } from 'clay/script';
export default class Same extends Script {
  start() { this.t = 0; this.birds = this.world.find('bird'); }
  update(dt) { this.t += dt; this.birds.forEach((p, i) => { p.z = Math.abs(Math.sin(this.t + i * 0.1)); p.turn += 90 * dt; }); }
}
`;
setTimeout(() => { console.log('FAIL it did not end in time'); host?.kill(); process.exit(1); }, 420000).unref();
try {
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true }); for (const d of ['scripts', 'assets']) await mkdir(join(P, d), { recursive: true });
  await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true }); for (const d of ['icons', 'clay', 'basis']) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  await writeFile(join(P, 'scripts/bell.js'), "import { Script } from 'clay/script';\nexport default class Bell extends Script { start() { this.after(1, () => this.world.send('bell', 2)); } }\n");
  await writeFile(join(P, 'scripts/point.js'), "import { Script } from 'clay/script';\nexport default class Point extends Script { start() { this.after(0.5, () => this.world.send('point', 3)); } }\n");
  await writeFile(join(P, 'scripts/same.js'), JS); await writeFile(join(P, 'scripts/clock.js'), "import { Script } from 'clay/script';\nexport default class Clock extends Script { update() { (globalThis.__t ??= []).push(performance.now()); } }\n"); await writeFile(join(P, 'assets/flag.glb'), glb());
  for (const [k, l] of ITS) { await writeFile(join(P, `scripts/flock-${k}.${k}`), l.text); await writeFile(join(P, `scripts/market-${k}.${k}`), firstOf(k, classOf(`market-${k}.${k}`), 'block')); await writeFile(join(P, `scripts/turn-${k}.${k}`), firstOf(k, classOf(`turn-${k}.${k}`))); for (const [w, f] of [['area', 'welcome'], ['game', 'rules']]) await writeFile(join(P, `scripts/${f}-${k}.${k}`), firstOf(k, classOf(`${f}-${k}.${k}`), w)); }
  const w = JSON.parse(await readFile(join(P, 'world.json'), 'utf8')), thing = (id, name, x, y, scripts) => ({ id, asset: 'imported/flag', x, y, dz: 0, turn: 0, scale: [1, 1, 1], name, ...(scripts ? { scripts } : {}) });
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, triggers: [{ id: 'yard', name: 'Yard', ring: [[-400, -400], [400, -400], [400, 400], [-400, 400]], who: { player: true, people: false, vehicles: false }, low: -50, high: 500 }], assetFiles: [{ id: 'imported/flag', name: 'flag', file: 'flag.glb', bytes: 300 }], assets: [thing('lead', 'Lead', 0, 0), thing('bell', 'Bell', 5, 5, [{ file: 'bell.js' }]), thing('s1', 'Stall', 3, 3), thing('s2', 'Stall', -3, 3), thing('far', 'Stall', 900, 900), ...Array.from({ length: N }, (_, i) => thing(`b${i}`, 'bird', 10 + (i % 40), 10 + Math.floor(i / 40)))] }));
  host = spawn(process.env.CLAY_HOST ?? join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`, `--player=${process.env.CLAY_PLAYER ?? join(ROOT, 'dist-player')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok) => host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }));
  browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: SHOTS ? 1.5 : 1 })).newPage(), wrong = []; page.setDefaultTimeout(9000); page.on('pageerror', (e) => wrong.push(e.message));
  const run = (f, a) => page.evaluate(f, a), shot = (n) => (SHOTS ? page.screenshot({ path: join(SHOTS, `lang-${n}.png`) }) : 0), box = codeBox(page), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const foot = async () => (await page.locator('.sc-foot').count() ? page.locator('.sc-foot').innerText({ timeout: 500 }).catch(() => '') : ''), says = () => page.locator('.sc-says').innerText().catch(() => ''), vals = async () => (await page.locator('.sc-vals:visible').allInnerTexts()).join('\n');
  const el = (id) => run((id) => { const h = window.__accra.editor.host; return h.placedAssets().then((d) => { const M = h.camera.matrixWorld.constructor; for (const [m, ids] of d.owners) { const k = ids.indexOf(id); if (k >= 0) { const o = new M(); m.getMatrixAt(k, o); return [...o.elements]; } } return null; }); }, id);
  const put = (id, scripts) => run(({ id, scripts }) => { const s = window.__accra.editor.store.getState(), e = s.entities[id]; s.updateEntity(id, { data: { ...e.data, scripts } }); }, { id, scripts }), pick = (id) => run((id) => window.__accra.editor.store.getState().select(id ? [id] : []), id);
  const Play = () => page.getByRole('button', { name: 'Play', exact: true }).last().click(), Stop = () => page.getByRole('button', { name: 'Stop', exact: true }).last().click();
  const build = async (f) => { const r = await run(async (f) => { const r = await fetch(`/__projects/mine/scripts/${f}/build`, { method: 'POST' }); return r.ok ? r.json() : { ok: false, wrong: [{ text: `${r.status} ${await r.text()}` }] }; }, f); return r; };
  const save = async (t) => { await box.fill(t); await box.press('ControlOrMeta+s'); }, clean = () => until(async () => !(await foot()), 30000);
  const cost = async () => { await run(() => { globalThis.__t = []; }); await wait(4000); return run(() => { const t = globalThis.__t, d = []; for (let i = 0; i + 1 < t.length; i += 2) d.push(t[i + 1] - t[i]); d.sort((a, b) => a - b); return d[d.length >> 1]; }); };
  await page.goto(`${base}/project.html?key=${KEY}&p=mine`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000 }); await until(async () => !!(await el('lead')));
  await page.getByRole('button', { name: 'New or open' }).or(page.locator('.fr-docs .fr-ib')).first().click(); await page.getByText('Scripts', { exact: true }).last().click();
  const guide = await readFile(join(ROOT, 'public/clay/scripts.md'), 'utf8'), ms = {}, doc = (n) => page.locator('.fr-doc').nth(n).click(), tabOf = (n) => page.getByRole('tab', { name: n, exact: true }).or(page.getByRole('button', { name: n, exact: true })).first().click();

  for (const [k, l] of ITS) {
    console.log(`---- ${l.name}`); const file = `flock-${k}.${k}`, built = [];
    for (const f of ['flock', 'turn', 'market', 'welcome', 'rules']) { const t = Date.now(), r = await build(`${f}-${k}.${k}`); built.push(Date.now() - t); if (!r.ok || r.wrong.length) check(false, `${f}-${k}.${k} is built, with nothing said against it: ${JSON.stringify(r)}`); }
    console.log(`     built in ${built.join(', ')} ms; ${(await Promise.all(['flock', 'turn'].map(async (f) => `${f} ${((await readFile(join(P, `scripts/${f}-${k}.wasm`))).length / 1024).toFixed(0)} KB`))).join(', ')}`);
    await page.locator('.gx-graph', { hasText: `flock-${k}` }).first().click(); await box.waitFor(); check(await until(async () => (await box.text()).length > 200) && !(await foot()), 'what a new one starts as, for a thing and for a block, is built, and nothing is said against it');
    for (const [, t] of guide.matchAll(new RegExp(`\`\`\`${k === 'rs' ? 'rust' : k}\\n([\\s\\S]*?)\`\`\``, 'g'))) { await writeFile(join(P, `scripts/guide-${k}.${k}`), t); const r = await build(`guide-${k}.${k}`); check(r.ok && !r.wrong.length, `the guide's own is built as printed: ${/struct \w+|\w+ = struct/.exec(t)?.[0]}`) || console.log(r); }
    const [a, b, said] = l.typo, wrongText = l.text.replace(a, b); await save(wrongText);
    check(await until(async () => { const f = await foot(); return new RegExp(`Line ${lineOf(wrongText, b)}\\b`).test(f) && said.test(f); }, 30000), 'a mistake is said at its line') || console.log(await foot()); await shot(`${k}-wrong`);
    await save(l.file); check(await until(async () => /Line 2[\s\S]*(one file|other files)|cannot take in other files/.test(await foot())), 'a file of the computer cannot be put into one') || console.log(await foot());
    await save(l.text); await clean();

    await put('asset:lead', [{ file: 'clock.js' }, { file, props: { speed: 3 } }, { file: 'clock.js' }]); await pick('asset:lead'); const was = await el('b7'), lead = await el('lead'); await Play();
    check(await until(async () => String(await el('b7')) !== String(was)) && await until(async () => Math.abs((await el('lead'))[13] - lead[13] - 3) < 0.01), 'Play: it moves the things it found, and its own by what was set for it');
    check(await until(async () => Math.hypot(...(await el('lead')).slice(0, 3)) > 1.9), 'it hears what a script in JavaScript sends');
    check(await until(async () => (await says()).includes(`${N} birds, café "x"`) && (await says()).includes('heard bell') && (await says()).includes(`${file}:${lineOf(l.text, /* the log's own line */ k === 'rs' ? 'log!("{} birds' : k === 'zig' ? 'clay.log("{d} birds' : 'print(birds.size()')}`)), 'what it logs is in the Console, any letters, with its line') || console.log(await says());
    await doc(0); check(await until(async () => new RegExp(`birds\\s+${N} things[\\s\\S]*\\bt\\s+\\d+(\\.\\d\\d?)?\\s[\\s\\S]*name\\s+"${k}"`).test(await vals())), 'what it holds is under Properties') || console.log(await vals()); const v1 = await vals(); check(await until(async () => (await vals()) !== v1), 'and goes on changing'); await shot(`${k}-values`); await doc(1);
    ms[l.name] = await cost();
    await save(l.text.replace(/birds, /, 'birds again, ')); check(await until(async () => /birds again/.test(await says()) && /kept true/.test(await says()), 30000), 'saved while it plays: the new one goes on with what the old one held') || console.log(await says());
    const broken = async (code, why, what) => {
      const t = l.text.replace('// more', `// more\n        ${code}`); await save(t); const from = Date.now(), at = lineOf(t, code);
      check(await until(async () => { const f = await foot(); return new RegExp(`Line ${at}\\b`).test(f) && why.test(f); }, 40000), `${what}: stopped, and its line said (${((Date.now() - from) / 1000).toFixed(1)} s with the build)`) || console.log(at, await foot()); await shot(`${k}-${what.split(' ').pop()}`);
    };
    await broken(...l.falls, 'an index past the end'); await broken(...l.stops, 'one that stops itself'); await broken(l.loop, /did not end/, 'a loop that never ends');
    const n = await run(() => globalThis.__t.length); check(await until(async () => (await run(() => globalThis.__t.length)) > n + 5), 'and the rest plays on');
    await Stop(); check(await until(async () => String(await el('b7')) === String(was)), 'Stop: all back as it stood'); await save(l.text); await clean();

    // on a block: its own stalls, by the hour, and not the one elsewhere
    await put('asset:lead', undefined); const on = (opens) => put('floor', JSON.stringify({ '0,0': [{ file: `market-${k}.${k}`, name: `market${k[0].toUpperCase()}${k.slice(1)}`, props: { opens } }] }));
    await on(24); await pick('floor'); await Play(); const size = async (id) => { const m = await el(id); return m ? Math.hypot(m[0], m[1], m[2]) : 0; };
    check(await until(async () => (await size('s1')) < 0.01 && (await size('s2')) < 0.01) && (await size('far')) > 0.9, 'on a block: it has those in it, and not one elsewhere'); await shot(`${k}-block`);
    await on(0); check(await until(async () => (await size('s1')) > 0.9), 'and what is set for it there is taken while it plays');
    await page.locator('.gx-graph', { hasText: `market-${k}` }).first().click(); await tabOf('Values');
    check(await until(async () => /stalls\s+2 things[\s\S]*open\s+(true|Some\(true\))/.test(await vals())), 'and its values are in the list') || console.log(await vals()); await tabOf('Guide'); await Stop(); await put('floor', undefined);
  }
  // one on the whole game, one on an area that the view moves into, and a script that scores
  await put('asset:lead', [{ file: 'point.js' }]);
  await run((ks) => { const s = window.__accra.editor.store.getState(), up = (x) => x[0].toUpperCase() + x.slice(1); s.updateEntity('game', { data: { ...s.entities.game.data, hooks: { game: { on: ks.map((k) => ({ file: `rules-${k}.${k}`, name: `rules${up(k)}` })) }, yard: { on: ks.map((k) => ({ file: `welcome-${k}.${k}`, name: `welcome${up(k)}` })) } } } }); }, ITS.map(([k]) => k));
  await pick(null); await Play(); for (const [k, l] of ITS) { await page.locator('.gx-graph', { hasText: `rules-${k}` }).first().click(); await tabOf('Values'); check(await until(async () => /score\s+3/.test(await vals())), `${l.name}: one on the whole game hears a point`) || console.log(await vals(), await foot()); await page.locator('.gx-graph', { hasText: `welcome-${k}` }).first().click(); check(await until(async () => /came\s+1/.test(await vals())), `${l.name}: one on an area is told who came in`) || console.log(await vals(), await foot()); await tabOf('Guide'); }
  await Stop(); await run(() => { const s = window.__accra.editor.store.getState(); s.updateEntity('game', { data: { ...s.entities.game.data, hooks: {} } }); });
  await put('asset:lead', [{ file: 'clock.js' }, { file: 'same.js' }, { file: 'clock.js' }]); await Play(); await wait(600); ms.JavaScript = await cost(); await Stop();
  console.log(`     ${N} things moved a frame, ms (the middle one): ${Object.entries(ms).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}`);

  console.log('---- a game made of them');
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...JSON.parse(await readFile(join(P, 'world.json'), 'utf8')), assets: [...ITS.map(([k], i) => thing(`l${i}`, 'Lead', i * 2, 0, [{ file: `flock-${k}.${k}` }])), ...Array.from({ length: 20 }, (_, i) => thing(`b${i}`, 'bird', 10 + i, 10))] }));
  const ex = await run(async () => { const r = await fetch('/__projects/mine/export', { method: 'POST', body: JSON.stringify({ target: 'web' }) }); return r.ok ? '' : r.text(); }); check(!ex, `exported ${ex}`);
  const web = join(P, 'builds/web'), has = await readdir(join(web, 'project/scripts')); check(ITS.every(([k]) => has.includes(`flock-${k}.wasm`)) && !has.some((f) => /\.(rs|zig|cpp)$/.test(f)), 'with what they were built to, and not what was written');
  for (const [k, l] of ITS) {
    const g = await readFile(join(web, `project/scripts/flock-${k}.wasm`)), m = new WebAssembly.Module(g), t = (await readFile(join(P, `scripts/flock-${k}.wasm`))).toString('latin1');
    check(WebAssembly.Module.exports(m).some((x) => x.name === 'clay.loop') && ['clay.lines', '.debug_line', '.debug_info'].every((n) => !WebAssembly.Module.customSections(m, n).length), `${l.name}: loops counted, no lines in it (${(g.length / 1024).toFixed(0)} KB)`);
    check(WebAssembly.Module.imports(m).every((x) => x.module === 'clay'), 'it asks for nothing but what Clay gives'); const names = /\/Users\/[^\0]{0,60}|\/home\/[a-z][^\0]{0,60}/.exec(t); check(!names, `what is built names nobody's folders ${names?.[0] ?? ''}`);
  }
  if (SHOTS) await cp(join(web, 'project/scripts'), join(SHOTS, 'made'), { recursive: true });
  const KIND = { html: 'text/html', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', json: 'application/json' };
  site = createServer((q, r) => { const f = decodeURIComponent(new URL(q.url, 'http://x').pathname); void readFile(join(web, f.endsWith('/') ? `${f}index.html` : f)).then((b) => { r.setHeader('Content-Type', KIND[f.endsWith('/') ? 'html' : f.split('.').pop()] ?? 'application/octet-stream'); r.end(b); }, () => { r.statusCode = 404; r.end(); }); }); await new Promise((ok) => site.listen(0, '127.0.0.1', ok));
  const game = await (await browser.newContext({ viewport: { width: 900, height: 600 } })).newPage(), hurt = []; game.on('pageerror', (e) => hurt.push(e.message)); game.on('console', (m) => { if (m.type() === 'error' || /birds/.test(m.text())) hurt.push(m.text()); });
  await game.goto(`http://127.0.0.1:${site.address().port}/`); check(await until(async () => hurt.length >= ITS.length, 20000) && hurt.every((t) => t.startsWith('20 birds')), 'and all of them run in it') || console.log(hurt);
  const other = await fetch(`${base}/__projects/mine/scripts/flock-${ITS[0][0]}.${ITS[0][0]}/build`, { method: 'POST', headers: { Origin: base } }).then((r) => r.status); check(other === 401 || other === 403, `nobody without the key builds (${other})`);
  check(!wrong.length, `nothing thrown past it ${wrong.join()}`);
} catch (e) { check(false, `it got to the end: ${e.stack}`); } finally { site?.close(); await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
