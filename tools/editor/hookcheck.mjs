// Scripts on what is no placed model (docs/research/script-hooks): the whole game, an area, every one of a model, a light; how they are put there
// by hand (the Game row, "Add a script…" on a row's menu and in the view); what they hear; saved, opened again, and taken off.
//   node tools/editor/hookcheck.mjs [--shots=<folder>] [--headed]     (CLAY_PAGE, CLAY_HOST: another page, another host)
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { glb } from './codebox.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const KEY = 'h'.repeat(32), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await wait(50); } return false; };
const tmp = await mkdtemp(join(tmpdir(), 'clay-hook-')), P = join(tmp, 'projects/mine'), thing = (id, name, x, y) => ({ id, name, asset: 'imported/flag', x, y, dz: 0, turn: 0, scale: [1, 1, 1] });
let host, browser;
setTimeout(() => { console.log('FAIL it did not end in two minutes'); host?.kill(); process.exit(1); }, 120000).unref();
const SCRIPTS = {
  'rules.js': `import { onGame } from 'clay/script';
export const rules = onGame({
  start() { this.n = 0; console.log('game on, hour', Math.round(this.world.hour)); this.on('score', () => { this.n++; this.world.say('score ' + this.n); });
    this.on('night:started', () => this.world.say('night')); this.on('day:started', () => this.world.say('day')); const l = this.world.lights(); console.log('lights', l.length, this.world.find('Lamp')[0]?.kind, this.world.find('Yard')[0]?.kind); },
  stop() { console.log('game off'); },
});
`,
  'yard.js': `import { onArea } from 'clay/script';
export const yard = onArea({ enter(who) { if (who.player) { this.world.say('in ' + this.area.name); this.world.send('score'); } }, leave() { this.world.say('out'); } });
`,
  'tilt.js': `import { Script } from 'clay/script';
export default class Tilt extends Script { start() { this.thing.turn += 90; } }
`,
  'dim.js': `import { Script } from 'clay/script';
export default class Dim extends Script { start() { this.thing.power = 0.25; } }
`,
};
try {
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true }); await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true });
  for (const d of ['icons', 'clay']) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  for (const d of ['assets', 'scripts']) await mkdir(join(P, d), { recursive: true });
  await writeFile(join(P, 'assets/flag.glb'), glb()); for (const [f, t] of Object.entries(SCRIPTS)) await writeFile(join(P, 'scripts', f), t);
  const w = JSON.parse(await readFile(join(P, 'world.json'), 'utf8')), who = { player: true, people: false, vehicles: false };
  // (forty flags: one every 20 m to the east, so that some are near whoever plays and some are not)
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, assetFiles: [{ id: 'imported/flag', name: 'flag', file: 'flag.glb', bytes: 300 }], assets: Array.from({ length: 40 }, (_, i) => thing(`f${i}`, `Flag ${i}`, i * 20, 0)),
    triggers: [{ id: 'trigger-1', name: 'Yard', ring: [[-50, -50], [-30, -50], [-30, -30], [-50, -30]], who, low: -2, high: 6 }] }));
  host = spawn(process.env.CLAY_HOST ?? join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', headless: !('headed' in args), args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), errors = []; page.setDefaultTimeout(9000);
  page.on('pageerror', (e) => errors.push(e.message));
  const run = (f, a) => page.evaluate(f, a), shot = (n) => (args.shots ? page.screenshot({ path: join(args.shots, `hook-${n}.png`) }) : null);
  const drawn = (id) => run(async (id) => { const h = window.__accra.editor.host, d = await h.placedAssets(), p = d.placed.find((x) => x.id === id), M = h.camera.matrixWorld.constructor; for (const [m, ids] of d.owners) { const k = ids.indexOf(id); if (k >= 0) { const o = new M(); m.getMatrixAt(k, o); return [...o.elements].map((v) => +v.toFixed(4)); } } return p ? 'not made' : 'none'; }, id);
  const pick = (id) => run((id) => window.__accra.editor.store.getState().select([id]), id), stand = (x, y) => run(([x, y]) => window.__accra.editor.host.cam.set(window.__accra.editor.host.cam.viewOf(x, y, 0, 6, 0.5)), [x, y]);
  const line = (t) => until(async () => (await page.locator('.sc-say:not([hidden])').allTextContents()).includes(t), 5000), play = page.getByRole('button', { name: 'Play', exact: true }).last(), stop = page.getByRole('button', { name: 'Stop', exact: true }).last();
  const hooks = () => run(() => window.__accra.editor.store.getState().entities.game.data.hooks ?? {}), running = async () => Number(/^\d+/.exec(await page.locator('.sc-run').textContent().catch(() => ''))?.[0] ?? 0);
  const turned = async (i) => { const m = await drawn(`f${i}`); return Math.abs(m[0]) < 0.01; };
  const open = async () => { await page.goto(`${base}/project.html?key=${KEY}&p=mine`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000 }); await until(async () => Array.isArray(await drawn('f0'))); };
  const choose = async (label) => { const s = page.locator('select').filter({ has: page.locator('option', { hasText: 'a script…' }) }).last(); await s.waitFor(); await s.selectOption({ label }); };
  await open(); await run(() => { window.__accra.editor.host.lights.book.place([{ kind: 'custom', name: 'Lamp', at_m: [30, 30, 4] }]); });
  await stand(0, 0);

  // put there by hand
  const row = (name) => page.locator('[role=treeitem], .lp-row, .entity-row').filter({ hasText: new RegExp(`^${name}$`) }).first();
  for (const g of ['lights', 'g:triggers']) { await pick(g); check(await until(async () => await page.getByText('Scripts on each of them').count() > 0, 2000), `each of a kind: on the row ${g}`); }
  await pick('game'); await page.getByText('Scripts on the whole game').first().waitFor(); await choose('rules'); check(await until(async () => (await hooks()).game?.on[0].file === 'rules.js'), 'the Game row: a script on the whole game'); await shot('game');
  await pick('trigger-1'); await choose('yard'); check(await until(async () => (await hooks())['trigger-1']?.on[0].file === 'yard.js'), 'on an area, from its Properties'); await shot('area');
  await pick('asset:f0'); await page.getByText('Scripts on every flag').first().click(); await shot('every'); await choose('tilt'); check(await until(async () => (await hooks())['every asset:imported/flag']?.on[0].file === 'tilt.js'), 'on every one of a model');
  const lamp = await run(() => Object.values(window.__accra.editor.store.getState().entities).find((e) => e.name === 'Lamp').id); await pick(lamp); await choose('dim'); check(await until(async () => (await hooks())[lamp]?.on[0].file === 'dim.js'), 'on a light'); await pick('game'); await shot('all');
  check((await hooks())[lamp].kind === 'light' && (await hooks())['trigger-1'].name === 'Yard', 'and what each is on is kept with it');
  await run(() => window.__accra.editor.store.getState().undo()); check(!(await hooks())[lamp], 'undone as anything is'); await run(() => window.__accra.editor.store.getState().redo()); check(!!(await hooks())[lamp], 'and done again');

  // played
  const lum = () => run(() => window.__accra.editor.host.lights.book.defs()[4]), l0 = await lum();
  await play.click(); check(await until(async () => await turned(0) && await turned(7)), 'every flag near the player has it'); check(!await turned(20), 'and one 400 m off has not');
  const n0 = await running(); check(n0 === 3 + 8, `so many run: the game, the area, the light and eight flags (${n0})`); check(Math.abs(await lum() / l0 - 0.25) < 0.01, 'the light is a quarter as strong');
  await stand(-40, -40); check(await line('score 1'), 'into the area: it says so, and the whole game counts it'); await shot('in');
  await stand(600, 0); check(await line('out'), 'and out of it'); check(await until(async () => await turned(30) && !await turned(0)), 'the flags there have it now, and those left behind are as they were');
  await run(() => window.__accra.editor.host.setNight(true)); check(await line('night'), 'night is told'); await run(() => window.__accra.editor.host.setNight(false)); check(await line('day'), 'and day');
  const says = await run(() => document.querySelector('.sc-says')?.innerText ?? ''); void says;
  await stop.click(); check(await until(async () => !await turned(30) && Math.abs(await lum() - l0) < 1e-6), 'Stop: all as it was');

  // another from a row's menu, saved, opened again
  await run(() => window.__accra.editor.store.getState().select([])); const r = page.getByText('Yard', { exact: true }).first(); await r.click({ button: 'right' }); const addIt = page.locator('[role^=menuitem]').filter({ hasText: 'Add a script…' }).first(); await addIt.waitFor(); await shot('menu-row'); await addIt.click();
  const made = page.locator('[role^=menuitem]').filter({ hasText: 'A new script for Yard' }).first(); await made.waitFor(); await shot('menu-add'); await made.click(); check(await until(async () => (await hooks())['trigger-1']?.on[1]?.file === 'yard-2.js' && (await hooks())['trigger-1'].on[1].name === 'welcome'), '“Add a script…” on its row: a new one made for an area, put on it and opened') || console.log(JSON.stringify(await hooks())); await shot('new');
  check(await until(async () => /onArea/.test(await readFile(join(P, 'scripts/yard-2.js'), 'utf8').catch(() => ''))), 'written as one for an area');
  await page.locator('.fr-doc').first().click(); await page.getByRole('button', { name: /^Save/ }).first().click();
  const kept = async () => JSON.parse(await readFile(join(P, 'world.json'), 'utf8')).hooks ?? {}; check(await until(async () => Object.keys(await kept()).length === 4), 'saved with the project') || console.log(JSON.stringify(await kept()));
  await open(); await stand(0, 0); await play.click(); check(await until(async () => await running() === 4 + 8), 'opened again, all of it plays'); await stop.click();
  await run(() => window.__accra.editor.store.getState().removeEntities(['trigger-1'])); await page.getByRole('button', { name: /^Save/ }).first().click(); check(await until(async () => !(await kept())['trigger-1']), 'an area taken away takes its scripts with it, once saved');
  check(!errors.length, `no errors on the page ${errors.join(' | ').slice(0, 300)}`);
} catch (e) { check(false, e.stack.split('\n').slice(0, 6).join(' ')); if (args.shots) await browser?.contexts()[0]?.pages()[0]?.screenshot({ path: join(args.shots, 'hook-failed.png') }).catch(() => {}); } finally { await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
