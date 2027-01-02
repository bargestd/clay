// Writing a script in JavaScript while it plays: what it holds goes on into the new version, is seen beside the code, in the list and under
// Properties; how long each takes; a loop that never ends is stopped; and every ready one a new script can start from, made from the list and
// run as it is. On a project of its own, by hand, in a real editor.
//   node tools/editor/jscheck.mjs [--part=live|starters] [--shots=<folder>] [--headed]   (editor and clay-host built; CLAY_PAGE=<folder> for another build)
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { codeBox, glb } from './codebox.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), KEY = 'j'.repeat(32), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 6000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await Promise.resolve(f()).catch(() => false)) return true; await wait(50); } return false; };
const tmp = await mkdtemp(join(tmpdir(), 'clay-js-')), P = join(tmp, 'projects/mine'), thing = (id, name, x, y) => ({ id, name, asset: 'imported/flag', x, y, dz: 0, turn: 0, scale: [1, 1, 1] });
const guide = await readFile(join(ROOT, 'public/clay/scripts.md'), 'utf8'), ex = Object.fromEntries([...guide.matchAll(/```js (\S+)\n([\s\S]*?)\n```/g)].map((m) => [m[1], `${m[2]}\n`]));
let host, browser;
setTimeout(() => { console.log('FAIL it did not end in two minutes'); host?.kill(); process.exit(1); }, 120000).unref();
try {
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true }); await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true });
  for (const d of ['icons', 'clay']) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  for (const d of ['assets', 'scripts']) await mkdir(join(P, d), { recursive: true });
  await writeFile(join(P, 'assets/flag.glb'), glb());
  const w = JSON.parse(await readFile(join(P, 'world.json'), 'utf8'));
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, assetFiles: [{ id: 'imported/flag', name: 'flag', file: 'flag.glb', bytes: 300 }], assets: [thing('one', 'One', 0, 0), thing('two', 'Two', 60, 0), thing('p1', 'Point', 4, 0), thing('p2', 'Point', 4, 4), thing('p3', 'Point', 0, 0), thing('stall', 'Stall', 0, 40), ...[1, 2, 3].map((i) => thing(`c${i}`, 'Crate', -40, i * 5))] }));
  host = spawn(process.env.CLAY_HOST ?? join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', headless: !('headed' in args), args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: args.shots ? 1.5 : 1 })).newPage(), errors = []; page.setDefaultTimeout(9000); page.on('pageerror', (e) => errors.push(e.message));
  const run = (f, a) => page.evaluate(f, a), shot = (n) => (args.shots ? page.screenshot({ path: join(args.shots, `js-${n}.png`) }) : null), box = codeBox(page);
  const drawn = (id) => run(async (id) => { const h = window.__accra.editor.host, d = await h.placedAssets(), M = h.camera.matrixWorld.constructor; for (const [m, ids] of d.owners) { const k = ids.indexOf(id); if (k >= 0) { const o = new M(); m.getMatrixAt(k, o); return [...o.elements].map((v) => +v.toFixed(3)); } } return null; }, id);
  const pick = (id) => run((id) => window.__accra.editor.store.getState().select(id ? [id] : []), id), stand = (x, y) => run(([x, y]) => window.__accra.editor.host.cam.set(window.__accra.editor.host.cam.viewOf(x, y, 0, 6, 0.5)), [x, y]), night = (v) => run((v) => window.__accra.editor.host.setNight(v), v);
  const put = (id, scripts) => run(({ id, scripts }) => { const s = window.__accra.editor.store.getState(), e = s.entities[id]; s.updateEntity(id, { data: { ...e.data, scripts } }); }, { id, scripts });
  const Play = () => page.getByRole('button', { name: 'Play', exact: true }).last().click(), Stop = () => page.getByRole('button', { name: 'Stop', exact: true }).last().click(), tab = (n) => page.getByRole('tab', { name: n, exact: true }).or(page.getByRole('button', { name: n, exact: true })).first().click();
  const save = async (t) => { await box.fill(t); await box.press('ControlOrMeta+s'); }, open = (n) => page.locator('.gx-graph', { hasText: n }).first().click();
  const says = () => page.locator('.sc-says').innerText().catch(() => ''), foot = () => page.locator('.sc-foot').innerText({ timeout: 400 }).catch(() => ''), state = () => page.locator('.sc-run').first().textContent({ timeout: 400 }).catch(() => '');
  await page.goto(`${base}/project.html?key=${KEY}&p=mine`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000 }); await until(async () => !!(await drawn('one')));
  const window_ = async () => { await page.getByRole('button', { name: 'New or open' }).or(page.locator('.fr-docs .fr-ib')).first().click(); await page.getByText('Scripts', { exact: true }).last().click(); };

  if (args.part !== 'starters') {
    const SCRIPT = `import { Script } from 'clay/script';
import { step } from './ease.js';
export default class Count extends Script {
  start() {
    this.n = 0;
    this.list = [1, 2];
    this.at = { a: 1 };
    this.pace = 1;
    this.kind = 5;
    this.old = 'x';
    this.every(0.1, () => { this.n += step; });
  }
  get trap() { globalThis.__trap = (globalThis.__trap ?? 0) + 1; return 1; }
  update() {
    globalThis.__held = this;
    this.spot = this.thing.x;
  }
}
`;
    await writeFile(join(P, 'scripts/ease.js'), 'export const step = 1;\n'); await writeFile(join(P, 'scripts/count.js'), SCRIPT);
    await writeFile(join(P, 'scripts/slow.js'), "import { Script } from 'clay/script';\nexport default class Slow extends Script {\n  update() { const t = performance.now(); while (performance.now() - t < 4) ; }\n}\n");
    await put('asset:one', [{ file: 'count.js' }]); await put('asset:two', [{ file: 'count.js' }, { file: 'slow.js' }]);
    await window_(); await open('count'); await box.waitFor(); await pick('asset:two'); await Play();
    const held = (k) => run((k) => globalThis.__held?.[k], k);
    check(await until(async () => (await held('n')) > 8), 'it counts');
    // beside the code
    const beside = (word) => page.locator('.sc-code .cm-line', { hasText: word }).first().locator('.ck-live').getAttribute('data-v', { timeout: 400 }).catch(() => null);
    check(await until(async () => /\d{1,}/.test(await beside('this.n = 0'))) && /\[1, 2\]/.test(await beside('this.list')), `what it holds stands beside the lines that set it (${await beside('this.n = 0')}; ${await beside('this.list')})`);
    const a = await beside('this.n = 0'); check(await until(async () => (await beside('this.n = 0')) !== a), 'and goes on changing');
    check(/60/.test(await beside('this.spot')), `of the picked thing, where two have the script (${await beside('this.spot')})`);
    check(await box.text() === SCRIPT, 'the text itself has nothing put in it'); await shot('beside');
    await pick('asset:one'); check(await until(async () => /\b0\b/.test(await beside('this.spot'))), `another picked: its values (${await beside('this.spot')})`);
    await tab('Values'); check(await until(async () => /n\s+\d+[\s\S]*list\s+\[1, 2\][\s\S]*The thing/.test(await page.locator('.sc-vals').last().innerText())), 'and all of it in the Values list'); await shot('values');
    check(!(await run(() => globalThis.__trap)), 'a getter of the script is never asked');
    await page.getByRole('button', { name: 'Values beside the code' }).click(); check(await until(async () => !(await page.locator('.ck-live').count())), 'the eye leaves them out'); await page.getByRole('button', { name: 'Values beside the code' }).click();

    // kept
    const n0 = await held('n');
    await run(() => { const h = globalThis.__held; h.list.push(3); h.at.a = 9; });
    const V2 = SCRIPT.replace('this.pace = 1', 'this.pace = 7').replace("this.kind = 5", "this.kind = 'word'").replace("    this.old = 'x';\n", '    this.fresh = 4;\n').replace('this.n += step', 'this.n += step * 2');
    await run(() => { globalThis.__was = globalThis.__held; }); await save(V2);
    check(await until(() => run(() => globalThis.__held !== globalThis.__was && globalThis.__held.fresh === 4)), 'saved while it plays: the new one runs');
    const now = await run(() => { const { n, pace, kind, old, list, at } = globalThis.__held; return { n, pace, kind, old, list, at }; });
    check(now.n >= n0 && now.at.a === 9 && String(now.list) === '1,2,3', `and goes on with its count, its list and what was in its object (${n0}, then ${now.n}; ${now.list}; ${now.at.a})`);
    check(now.pace === 7, 'a starting value written anew is the new one'); check(now.kind === 'word', 'one of another kind now starts anew'); check(now.old === undefined, 'one that is gone is gone');
    const r = await run(async () => { const a = globalThis.__held.n; await new Promise((r) => setTimeout(r, 1000)); return globalThis.__held.n - a; }); check(r >= 14 && r <= 24, `its timers are the new one's, once (${r} in a second, 20 is right)`);
    // the file it takes from
    await open('ease'); await until(async () => /step/.test(await box.text())); const n1 = await held('n'); await save('export const step = 100;\n');
    check(await until(async () => (await held('n')) > n1 + 150), 'a file it takes from saved: it goes on with what is new in that'); await open('count'); await until(async () => /class Count/.test(await box.text()));
    // wrong, then right
    const n2 = await held('n'); await save('not a script at all'); check(await until(async () => !!(await foot())), 'one that cannot be read: said');
    check(await until(async () => (await held('n')) > n2 + 300), 'and the old one goes on meanwhile');
    await save(V2.replace('globalThis.__held = this;', 'this.no.where = 1;')); check(await until(async () => /Line 15/.test(await foot())), `one that goes wrong as it runs: stopped, at its line`) || console.log(await foot());
    const n3 = await held('n'); await save(V2); check(await until(async () => (await held('n')) >= n3 && !(await foot())), 'put right: it goes on from what was held') || console.log(n3, await held('n'));
    await save(V2.replace('  start() {', '  static keep = false;\n  start() {')); check(await until(async () => (await held('n')) < n3), 'static keep = false: it starts afresh');
    await save(V2.replace('  get trap', '  save() { return this.n; }\n  load(n) { this.n = n + 1e6; }\n  get trap')); await until(() => run(() => 'save' in globalThis.__held)); await save(V2.replace('  get trap', '  save() { return this.n; }\n  load(n) { this.n = n + 2e6; }\n  get trap'));
    check(await until(async () => (await held('n')) > 2e6), 'save and load, written: what they say');

    // told by the host that the file changed, the page reads it; and while it does, what was typed since is saved
    let reads = 0; const late = async (r) => { if (r.request().method() !== 'GET') return r.fallback(); const a = await r.fetch(); reads++; await wait(1500); await r.fulfill({ response: a }).catch(() => {}); }; await page.route('**/scripts/count.js*', late);
    reads = 0; await save(V2); await box.type('// more'); const told = await until(() => reads > 1, 5000); await box.press('ControlOrMeta+s'); await wait(2500);
    await box.type('!'); await box.press('ControlOrMeta+s'); await wait(600); check(told && !/Somebody else/.test(await foot()) && /\/\/ more!$/.test(await readFile(join(P, 'scripts/count.js'), 'utf8')), 'saved twice, quickly: its own saves are not taken for somebody else\'s') || console.log(await foot());
    await page.unroute('**/scripts/count.js*', late); await wait(300);

    // the loop
    await save(V2.replace('this.spot = this.thing.x;', 'if (this.thing.x > 1) {\n      while (true) {\n      }\n    }')); const t = Date.now();
    check(await until(async () => /Line 17[\s\S]*did not end/.test(await foot()), 15000), `a loop that never ends is stopped, and its line said (${((Date.now() - t) / 1000).toFixed(1)} s)`) || console.log(await foot());
    const n4 = await held('n'); check(/^1 stopped/.test(await state()) && await until(async () => (await held('n')) > n4), `and all else goes on (${await state()})`); await shot('loop');

    // time
    await tab('Time'); const times = () => page.locator('.sc-times').innerText().catch(() => '');
    check(await until(async () => /slow[\s\S]*4\.\d/.test(await times())) && await page.locator('.sc-times .too', { hasText: 'slow' }).count() === 1, 'Time: the slow one first, marked, at the 4 ms it takes') || console.log(await times());
    await wait(1200); console.log(`     ${(await times()).replace(/\s+/g, ' ')}`); await shot('time');
    // under Properties
    await tab('Guide'); await page.locator('.fr-doc').first().click(); await pick('asset:one'); check(await until(async () => /n\s+\d+/.test(await page.locator('.sc-vals').last().innerText())), 'under Properties, for the picked thing'); await page.locator('.sc-vals:visible').last().scrollIntoViewIfNeeded(); await shot('properties');
    await Stop(); check(await until(async () => !(await page.locator('.sc-vals:visible').count())), 'Stop: no values left standing');
    for (const id of ['asset:one', 'asset:two']) await put(id, undefined); // (the loop that never ends is on one of them still)
  }

  if (args.part !== 'live') {
    await run(() => { window.__accra.editor.host.lights.book.place([{ kind: 'custom', name: 'Lamp', at_m: [1, 0, 4] }]); });
    if (args.part === 'starters') await window_(); else await page.locator('.fr-doc', { hasText: 'Scripts' }).click();
    const make = async (name, file, typed) => {
      await page.getByRole('button', { name: 'A new script' }).click(); await page.getByRole('radio', { name }).click(); if (file === 'door') { await wait(200); await shot('starters'); }
      if (typed) await page.getByLabel('Its name').fill(typed);
      await page.getByRole('button', { name: 'Create' }).click(); await until(async () => (await readFile(join(P, `scripts/${file}.js`), 'utf8')).length > 0); await until(async () => (await box.text()).includes('export default')); await wait(150);
      return box.text();
    };
    const made = {}; for (const [name, file] of [['Turning', 'spin'], ['Door', 'door'], ['Along a path', 'path'], ['Flickering light', 'flicker'], ['Night light', 'night'], ['Collect and count', 'score'], ['One after another', 'spawn'], ['A whole block', 'market'], ['Empty', 'mine']]) made[file] = await make(name, file);
    made.script = await make('Empty', 'script', 'script'); made.math = await make('Along a path', 'math', 'math');
    for (const f of ['spin', 'door', 'flicker', 'market']) check(made[f] === ex[`${f}.js`], `${f}: as the guide prints it`);
    check(/class Path extends/.test(made.path) && /class Mine extends/.test(made.mine) && /class MyScript extends/.test(made.script) && /class MyMath extends/.test(made.math), 'each is called after its file, and never as something it needs');
    check(!(await page.locator('.sc-code .cm-lintRange').count()), 'and nothing is said against the last');
    const alone = async (id, file, props, f, what) => { await put(id, [{ file, ...(props ? { props } : {}) }]); await Play(); const ok = await until(f); check(ok && !/stopped/.test(await state()), what) || console.log(await foot(), await state()); await Stop(); await put(id, undefined); await wait(150); };
    const was = await drawn('one'), dist = async (x, y) => { const m = await drawn('one'); return Math.hypot(m[12] - was[12] - x, -(m[14] - was[14]) - y); };
    await stand(300, 300); await night(false);
    await alone('asset:one', 'spin.js', null, async () => String(await drawn('one')) !== String(was), 'Turning turns');
    await alone('asset:one', 'path.js', { speed: 12 }, (() => { const at = new Set(); return async () => { for (const [i, p] of [[4, 0], [4, 4], [0, 0]].entries()) if (await dist(...p) < 0.9 && (i < 2 || at.size > 1)) at.add(i); return at.size === 3; }; })(), 'Along a path goes to each point and round again');
    const defs = () => run(() => JSON.stringify(window.__accra.editor.host.lights.book.defs()));
    const day = await defs(); await alone('asset:one', 'flicker.js', null, async () => (await defs()) !== day, 'Flickering light flickers');
    await put('asset:one', [{ file: 'night.js', props: { light: 'Lamp' } }]); await Play(); await until(async () => (await defs()) !== day); const off = await defs(); await night(true); check(await until(async () => (await defs()) !== off), 'Night light: off by day, on by night'); await night(false); await Stop(); await put('asset:one', undefined);
    await put('asset:one', [{ file: 'score.js' }]); await put('asset:two', [{ file: 'score.js', props: { points: 5 } }]); await Play(); const line = (t) => until(async () => (await page.locator('.sc-say:not([hidden])').allTextContents()).includes(t));
    await stand(0, 0); const first = await line('Score: 1'); await stand(60, 0); check(first && await line('Score: 6') && (await drawn('one'))[0] === 0, 'Collect and count: both are taken, and counted together'); await stand(300, 300); await Stop(); await put('asset:one', undefined); await put('asset:two', undefined);
    const crates = async () => (await Promise.all(['c1', 'c2', 'c3'].map(drawn))).filter((m) => m[0] !== 0 || m[2] !== 0).length, steps = new Set();
    await alone('asset:one', 'spawn.js', { seconds: 0.4 }, async () => { steps.add(await crates()); return steps.has(0) && steps.has(1) && steps.has(3); }, 'One after another: put away, then out one by one');
    await stand(60, 0); await alone('asset:two', 'door.js', null, () => line('Come in'), 'Door opens'); await stand(300, 300);
    await run(() => { const s = window.__accra.editor.store.getState(), e = s.entities.floor; s.updateEntity('floor', { data: { ...e.data, scripts: JSON.stringify({ '0,0': [{ file: 'market.js', name: 'nightMarket' }] }) } }); });
    await alone('asset:one', 'script.js', null, async () => (await drawn('stall'))[0] === 0, 'the block shuts its stalls by day, and the empty one runs');
    check(JSON.stringify(await drawn('one')) === JSON.stringify(was), 'and all is back as it stood');
  }
  check(!errors.length, `no errors on the page${errors.length ? `: ${errors[0].slice(0, 200)}` : ''}`);
} catch (e) { check(false, e.stack.split('\n').slice(0, 6).join(' ')); } finally { await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
