// A script in Rust, in a project of its own: made in the window, built as it is saved, run beside the ones in JavaScript; its mistakes at
// their lines, a new version going on with what the old one held, nothing taken in from outside, only the owner building, the exported game
// with what it was built to and not what was written. And its speed beside the same script in JavaScript.
//   node tools/editor/nativecheck.mjs [--shots=folder]   (editor, player and clay-host built; Rust from rustup, with wasm32-unknown-unknown)
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { codeBox, glb } from './codebox.mjs';

const ROOT = resolve(import.meta.dirname, '../..'), KEY = 'c'.repeat(32), SHOTS = process.argv.find((a) => a.startsWith('--shots='))?.slice(8), tmp = await mkdtemp(join(tmpdir(), 'clay-native-check-')), P = join(tmp, 'projects/mine'), N = 1500;
let bad = 0, host, browser, site; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
const FLOCK = `use clay::*;

struct Flock { birds: Things, t: f64 }

impl Script for Flock {
    fn props() -> Vec<Prop> { vec![number("speed", 2.0).range(0.0, 9.0), text("word", "caf\\u{e9} \\"x\\"")] }
    fn hears() -> Vec<&'static str> { vec!["bell"] }
    fn start(me: &mut Me) -> Self {
        let birds = me.find("bird");
        log!("{} birds, {}", birds.len(), me.text("word"));
        Self { birds, t: 0.0 }
    }
    fn update(&mut self, me: &mut Me, dt: f64) {
        self.t += dt;
        me.thing.z = me.number("speed");
        self.birds.read();
        for (i, p) in self.birds.at.iter_mut().enumerate() { p.z = (self.t + i as f64 * 0.1).sin().abs(); p.turn += 90.0 * dt; }
        self.birds.write();
    }
    fn heard(&mut self, me: &mut Me, event: &str, data: f64) { me.thing.size = data; log!("heard {event}"); }
    fn save(&self) -> Vec<f64> { vec![self.t + 1000.0] }
    fn load(&mut self, kept: &[f64]) { self.t = kept[0]; log!("kept {}", self.t > 1000.0); }
}
script!(Flock);
`;
const JS = `import { Script } from 'clay/script';
export default class Same extends Script {
  start() { this.t = 0; this.birds = this.world.find('bird'); }
  update(dt) { this.t += dt; this.birds.forEach((p, i) => { p.z = Math.abs(Math.sin(this.t + i * 0.1)); p.turn += 90 * dt; }); }
}
`;
const CLOCK = "import { Script } from 'clay/script';\nexport default class Clock extends Script { update() { (globalThis.__t ??= []).push(performance.now()); } }\n";
setTimeout(() => { console.log('FAIL it did not end in three minutes'); host?.kill(); process.exit(1); }, 170000).unref();
try {
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true }); for (const d of ['scripts', 'assets']) await mkdir(join(P, d), { recursive: true });
  await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true }); for (const d of ['icons', 'clay', 'basis']) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  await writeFile(join(P, 'scripts/bell.js'), "import { Script } from 'clay/script';\nexport default class Bell extends Script { start() { this.after(1, () => this.world.send('bell', 2)); } }\n");
  await writeFile(join(P, 'scripts/same.js'), JS); await writeFile(join(P, 'scripts/clock.js'), CLOCK); await writeFile(join(P, 'assets/flag.glb'), glb());
  const w = JSON.parse(await readFile(join(P, 'world.json'), 'utf8')), thing = (id, name, x, y, scripts) => ({ id, asset: 'imported/flag', x, y, dz: 0, turn: 0, scale: [1, 1, 1], name, ...(scripts ? { scripts } : {}) });
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, assetFiles: [{ id: 'imported/flag', name: 'flag', file: 'flag.glb', bytes: 300 }], assets: [thing('lead', 'Lead', 0, 0), thing('bell', 'Bell', 5, 5, [{ file: 'bell.js' }]), ...Array.from({ length: N }, (_, i) => thing(`b${i}`, 'bird', 10 + (i % 40), 10 + Math.floor(i / 40)))] }));
  host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`, `--player=${process.env.CLAY_PLAYER ?? join(ROOT, 'dist-player')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok) => host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }));
  browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: SHOTS ? 1.5 : 1 })).newPage(), wrong = []; page.setDefaultTimeout(9000); page.on('pageerror', (e) => wrong.push(e.message));
  const run = (f, a) => page.evaluate(f, a), shot = (n) => (SHOTS ? page.screenshot({ path: join(SHOTS, `native-${n}.png`) }) : 0), box = codeBox(page), saved = () => box.press('ControlOrMeta+s'), foot = async () => (await page.locator('.sc-foot').count() ? page.locator('.sc-foot').innerText({ timeout: 500 }).catch(() => '') : '');
  const el = (id) => run((id) => { const h = window.__accra.editor.host; return h.placedAssets().then((d) => { const M = h.camera.matrixWorld.constructor; for (const [m, ids] of d.owners) { const k = ids.indexOf(id); if (k >= 0) { const o = new M(); m.getMatrixAt(k, o); return [...o.elements]; } } return null; }); }, id);
  const put = (scripts) => run((scripts) => { const s = window.__accra.editor.store.getState(), e = s.entities['asset:lead']; s.updateEntity('asset:lead', { data: { ...e.data, scripts } }); }, scripts);
  const Play = () => page.getByRole('button', { name: 'Play', exact: true }).last(), Stop = () => page.getByRole('button', { name: 'Stop', exact: true }).last(), console_ = () => page.locator('.sc-says').innerText().catch(() => '');
  await page.goto(`${base}/project.html?key=${KEY}&p=mine`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000 }); await until(async () => !!(await el('lead')));
  await page.getByRole('button', { name: 'New or open' }).or(page.locator('.fr-docs .fr-ib')).first().click(); await page.getByText('Scripts', { exact: true }).last().click();
  await page.getByRole('button', { name: 'A new script' }).click(); await page.getByLabel('Its name').fill('flock.rs'); await page.getByRole('button', { name: 'Create' }).click(); await box.waitFor();
  const built = () => readdir(join(P, 'scripts')).then((l) => l.includes('flock.wasm'));
  check((await box.text()).startsWith('use clay::*;') && await until(built, 30000) && !(await foot()), 'a new script in Rust is made, built, and nothing is wrong with it') || console.log(await foot());
  let t = Date.now(); await box.fill(FLOCK.replace('self.t += dt', 'self.tt += dt')); await saved();
  check(await until(async () => /Line 14[\s\S]*no field `tt`/.test(await foot()), 20000), `a mistake is said at its line (${Date.now() - t} ms)`) || console.log(await foot()); await shot('1-wrong');
  t = Date.now(); await box.fill(FLOCK); await saved(); check(await until(async () => !(await foot()), 20000), `put right and saved: built (${Date.now() - t} ms)`) || console.log(await foot());

  await put([{ file: 'clock.js' }, { file: 'flock.rs', props: { speed: 3 } }, { file: 'clock.js' }]);
  const was = await el('b7'); await Play().click();
  check(await until(async () => String(await el('b7')) !== String(was)), 'Play: it moves the things it found'); check(await until(async () => Math.abs((await el('lead'))[13] - was[13] - 3) < 0.01), 'and its own, by what was set for it');
  check(await until(async () => Math.hypot(...(await el('lead')).slice(0, 3)) > 1.9), 'it hears what a script in JavaScript sends');
  await page.getByRole('button', { name: 'Console' }).first().click();
  check(await until(async () => (await console_()).includes(`${N} birds, café "x"`) && (await console_()).includes('heard bell')), 'what it logs is in the Console, any letters') || console.log(await console_()); await shot('2-playing');
  const cost = async () => { await run(() => { globalThis.__t = []; }); await new Promise((r) => setTimeout(r, 4000)); return run(() => { const t = globalThis.__t, d = []; for (let i = 0; i + 1 < t.length; i += 2) d.push(t[i + 1] - t[i]); return [d.reduce((a, b) => a + b, 0) / d.length, d.length]; }); };
  const [rust, n1] = await cost(); await Stop().click(); await put([{ file: 'clock.js' }, { file: 'same.js' }, { file: 'clock.js' }]); await Play().click(); await new Promise((r) => setTimeout(r, 600)); const [js, n2] = await cost();
  console.log(`     ${N} things moved a frame: Rust ${rust.toFixed(3)} ms (${n1} frames), the same in JavaScript ${js.toFixed(3)} ms (${n2})`);
  await put([{ file: 'flock.rs' }]); await new Promise((r) => setTimeout(r, 500));
  await box.fill(FLOCK.replace('{} birds,', '{} birds again,')); await saved();
  check(await until(async () => /birds again/.test(await console_()) && /kept true/.test(await console_()), 20000), 'saved while it plays: the new one goes on with what the old one held') || console.log(await console_());
  await box.fill(FLOCK.replace('self.t += dt;', 'self.t += dt; if self.t > 0.5 { panic!("too late"); }')); await saved();
  check(await until(async () => /Line 14[\s\S]*too late/.test(await foot()), 20000), 'one that stops itself says why, at its line') || console.log(await foot());
  check(await run(() => fetch('/__projects/mine/scripts').then((r) => r.ok)), 'and the page goes on'); await Stop().click(); check(await until(async () => String(await el('b7')) === String(was)), 'Stop: all back as it stood');

  // loops that never end, each in a way of its own; what else plays goes on
  await put([{ file: 'clock.js' }, { file: 'flock.rs' }]); await Play().click(); const ticks = () => run(() => globalThis.__t.length);
  for (const [what, with_, line] of [['loop {}', 'if self.t > 0.2 { loop {} }', 19], ['a while', 'let mut n = 0u64;\n        while self.t > 0.2 {\n            n = n.wrapping_mul(31).wrapping_add(7);\n            if n == 5 { me.thing.x += 1.0; }\n        }', 20], ['one that logs and calls', '// (a line of its own)\n        if self.t > 0.2 {\n            for i in 0u64.. {\n                let _ = me.find("bird");\n                if i % 20000 == 0 { log!("{}", "{"); }\n            }\n        }', 21]]) {
    await box.fill(FLOCK.replace('self.birds.write();', `self.birds.write();\n        ${with_}`).replace('self.t + 1000.0', '0.0')); await saved(); const from = Date.now();
    check(await until(async () => new RegExp(`Line ${line}\\b[\\s\\S]*did not end`).test(await foot()), 25000), `a loop that never ends, ${what}: stopped, and its line said (${((Date.now() - from) / 1000).toFixed(1)} s with the build)`) || console.log(await foot()); await shot(`4-loop-${line}`);
    const n = await ticks(); check(await until(async () => (await ticks()) > n + 5), 'and the rest plays on');
  }
  await Stop().click();

  await box.fill('use clay::*;\nconst X: &str = include_str!("/etc/hosts");\n'); await saved(); check(await until(async () => /cannot take in other files/.test(await foot())), 'a file of the machine cannot be put into one') || console.log(await foot());
  const other = await fetch(`${base}/__projects/mine/scripts/flock.rs/build`, { method: 'POST', headers: { Origin: base } }).then((r) => r.status); check(other === 401 || other === 403, `nobody without the key builds (${other})`);
  await box.fill(FLOCK); await saved(); await until(async () => !(await foot()), 20000);
  // the guide's own, built as printed
  const ex = /```rust\n([\s\S]*?)```/.exec(await readFile(join(ROOT, 'public/clay/scripts.md'), 'utf8'))[1];
  const wave = await run(async (t) => { const at = '/__projects/mine/scripts/wave.rs'; await fetch(at, { method: 'POST', headers: { 'x-onto': '' }, body: t }); return (await fetch(`${at}/build`, { method: 'POST' })).json(); }, ex);
  check(wave.ok && !wave.wrong.length, 'the one in the guide builds, with nothing said against it') || console.log(wave);
  // a game made of it
  await put([{ file: 'flock.rs' }]); await page.locator('.fr-doc').first().click(); await page.getByRole('button', { name: 'Save', exact: true }).first().click().catch(() => {}); await until(async () => /flock\.rs/.test(await readFile(join(P, 'world.json'), 'utf8')));
  await page.getByRole('button', { name: 'Clay menu' }).click(); await page.getByRole('menuitem', { name: 'Builds' }).click(); await page.getByRole('button', { name: 'Export for Web' }).click(); await page.getByText(/files, .* MB, in /).waitFor({ timeout: 20000 }).catch(async (e) => { await shot('3-export'); throw e; });
  const web = join(P, 'builds/web'), has = await readdir(join(web, 'project/scripts')); check(has.includes('flock.wasm') && !has.some((f) => f.endsWith('.rs')), `exported with what it was built to, not what was written (${has.join(', ')})`);
  const KIND = { html: 'text/html', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', json: 'application/json' };
  site = createServer((q, r) => { const f = decodeURIComponent(new URL(q.url, 'http://x').pathname); void readFile(join(web, f.endsWith('/') ? `${f}index.html` : f)).then((b) => { r.setHeader('Content-Type', KIND[f.endsWith('/') ? 'html' : f.split('.').pop()] ?? 'application/octet-stream'); r.end(b); }, () => { r.statusCode = 404; r.end(); }); }); await new Promise((ok) => site.listen(0, '127.0.0.1', ok));
  const game = await (await browser.newContext({ viewport: { width: 900, height: 600 } })).newPage(), hurt = []; game.on('pageerror', (e) => hurt.push(e.message)); game.on('console', (m) => { if (m.type() === 'error' || /birds/.test(m.text())) hurt.push(m.text()); });
  await game.goto(`http://127.0.0.1:${site.address().port}/`); check(await until(async () => hurt.some((t) => t.startsWith(`${N} birds`)), 20000) && hurt.length === 1, 'and it runs in the game') || console.log(hurt);
  const kept = await readFile(join(web, 'project/scripts/flock.wasm')); check(WebAssembly.Module.exports(new WebAssembly.Module(kept)).some((x) => x.name === 'clay.loop') && !kept.includes('.debug'), `the game has it with a count in its loops (loopcheck), and no lines or folders (${(kept.length / 1024).toFixed(0)} KB)`);
  check(!/\/Users\/|\/home\/[a-z]/.test((await readFile(join(P, 'scripts/flock.wasm'))).toString('latin1')), 'what is built names nobody\'s folders');
  check(!wrong.length, `nothing thrown past it ${wrong.join()}`);
} catch (e) { check(false, `it got to the end: ${e.message}`); } finally { site?.close(); await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
