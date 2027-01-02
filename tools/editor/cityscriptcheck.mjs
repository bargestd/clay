// Scripts in a whole game (Accra): its own are made, put on the game and on a placed thing, saved with it, played by it, and cost nothing where
// there are none. Never on the real world: the public folder is cloned (APFS: no room taken) beside the host's home, and removed after.
//   node tools/editor/cityscriptcheck.mjs [--shots=<folder>] [--headed]     (CLAY_PAGE, CLAY_HOST: another page, another host)
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const PAGE = process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor'), KEY = 'c'.repeat(32), wait = (ms) => new Promise((r) => setTimeout(r, ms)), SOFT = 'q=low&veg=0&qset=sounds:0,engineVoices:0,sfxVoices:0';
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await wait(80); } return false; };
const tmp = await mkdtemp(join(tmpdir(), 'clay-city-')); let host, browser;
setTimeout(() => { console.log('FAIL it did not end in three minutes'); host?.kill(); process.exit(1); }, 180000).unref();
try {
  execFileSync('cp', ['-Rc', join(ROOT, 'public'), join(tmp, 'public')]); for (const f of ['index.html', 'package.json', 'node_modules', 'templates', 'src', 'tools', 'tsconfig.json']) await symlink(join(ROOT, f), join(tmp, f)); await mkdir(join(tmp, 'projects')); await rm(join(tmp, 'public/edits/scripts'), { recursive: true, force: true });
  host = spawn(process.env.CLAY_HOST ?? join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${PAGE}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', headless: !('headed' in args), args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), errors = []; let asked = []; page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => asked.push(r.url()));
  const run = (f, a) => page.evaluate(f, a), shot = (n) => (args.shots ? page.screenshot({ path: join(args.shots, `city-${n}.png`) }) : null);
  const open = async () => { await page.goto(`${base}/?key=${KEY}&${SOFT}`); await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 90000, polling: 200 }); };
  await open(); await wait(1500); // (the editor's own page has the code that plays scripts beside its Play button; a game that ships fetches it by the hook or the script alone: src/main.ts)
  check(!asked.some((u) => /edits\/scripts|__city/.test(u)), 'with no script in it, none is asked for');
  await run(() => window.__accra.editor.setOpen(true)); await until(() => run(() => !!window.__accra.editor.store?.getState().entities.game), 30000);

  // one made and put on, from the list
  const game = page.getByText('Game', { exact: true }).first(); await game.waitFor(); await game.click({ button: 'right' }); await page.locator('[role^=menuitem]').filter({ hasText: 'Add a script…' }).first().click();
  const made = page.locator('[role^=menuitem]').filter({ hasText: 'A new script for the game' }).first(); await made.waitFor(); await shot('menu'); await made.click();
  const at = (f) => readFile(join(tmp, 'public/edits/scripts', f), 'utf8').catch(() => ''); check(await until(async () => /onGame/.test(await at('rules.js'))), 'a script made in the city, in public/edits/scripts');
  await page.locator('.sc-one .cm-content').waitFor(); await shot('window'); check(await page.locator('.fd-row, .sc-one .ctv-tab').filter({ hasText: 'rules' }).count() > 0, 'open to be written');
  const text = "import { onGame } from 'clay/script';\nexport const rules = onGame({ start() { this.world.say('Akwaaba'); this.on('night:started', () => this.world.say('Dark now')); globalThis.__ran = (globalThis.__ran ?? 0) + 1; const t = this.world.find('Yard gate')[0]; globalThis.__seen = [this.world.find().length, this.world.lights().length]; }, update() { globalThis.__ticks = (globalThis.__ticks ?? 0) + 1; }, stop() { globalThis.__ended = true; } });\n";
  await page.locator('.sc-one .cm-content').fill(text); await page.keyboard.press('ControlOrMeta+s'); check(await until(async () => await at('rules.js') === text), 'written and saved');
  await page.locator('.fr-doc').first().click(); await page.getByText('Scripts on the whole game').first().waitFor(); await shot('game');
  // one of the game's graphs as a script: the graphs are only read here
  await page.locator('.fr-docs .fr-ib').first().click(); await page.getByText('Graphs', { exact: true }).last().click(); await page.getByRole('button', { name: 'Every graph' }).click(); await page.locator('.gx-graph').filter({ hasText: 'Road rage' }).first().click(); await wait(400); await shot('graph');
  await page.getByRole('button', { name: 'Make a script of it' }).click(); check(await until(async () => /this\.on\('person:missed', /.test(await at('road-rage.js'))), "the game's graph Road rage as a script"); await page.locator('.sc-one .ctv-tab').filter({ hasText: 'road-rage' }).waitFor(); await wait(400); await shot('graph-script');
  await page.getByRole('radio', { name: 'Graph', exact: true }).click(); check(await until(async () => await page.locator('.sg').count() > 20), `and that as a graph again: ${await page.locator('.sg').count()} nodes`); await wait(400); await shot('graph-again'); await rm(join(tmp, 'public/edits/scripts/road-rage.js')); await page.locator('.fr-doc').first().click();
  // and one on something that was placed
  const first = await run(() => Object.values(window.__accra.editor.store.getState().entities).find((e) => e.kind === 'asset' && e.data.assetId)?.id); await run((id) => window.__accra.editor.store.getState().select([id]), first);
  check(await until(async () => await page.getByText(/^Scripts on every /).count() > 0), 'a thing the city has takes scripts too'); await shot('thing');
  for (const g of ['lights', 'g:sounds', 'g:fx', 'g:texts', 'g:triggers']) { const there = await run((g) => { const s = window.__accra.editor.store.getState(); if (!s.entities[g]) return false; s.select([g]); return true; }, g); if (there) check(await until(async () => await page.getByText('Scripts on each of them').count() > 0, 3000), `each of a kind: ${g}`); else console.log(`     (no row ${g})`); }
  // two of the city's things made a prefab, from the list's own menu: they stand where they stood, and the game has as many as before (below)
  const two = await run(() => { const s = window.__accra.editor.store.getState(), l = Object.values(s.entities).filter((e) => e.kind === 'asset' && /^asset:ad-/.test(e.id)).slice(0, 2).map((e) => e.id); s.select(l); return [l, window.__accra.editor.host.worldEdits.data.assets.length]; });
  const find = page.getByPlaceholder('Search').first(); await find.fill(await run((id) => window.__accra.editor.store.getState().entities[id].name, two[0][0])); await wait(400); await run((l) => window.__accra.editor.store.getState().select(l), two[0]);
  await page.locator(`[data-id="${two[0][0]}"]`).first().click({ button: 'right' }); await page.locator('[role^=menuitem]').filter({ hasText: 'Make a prefab of these 2' }).first().click(); await wait(600); await shot('prefab'); await find.fill('');
  check(await run(([l, n]) => { const h = window.__accra.editor.host.worldEdits, f = JSON.parse(h.json()); return h.data.assets.length === n && f.assets.length === n - 2 && f.copies?.length === 1; }, two), 'two of its things made one prefab, from the list');
  await page.getByRole('button', { name: /^Save/ }).first().click(); const world = async () => JSON.parse(await readFile(join(tmp, 'public/edits/world.json'), 'utf8'));
  check(await until(async () => (await world()).hooks?.game?.on[0].file === 'rules.js', 30000), 'saved with the city'); check((await world()).copies?.length === 1 && Object.keys((await world()).prefabs ?? {}).length === 1, 'and the prefab with it');

  // played in the editor
  await shot('before-play'); const go = page.locator('.fr-go').first(); await go.click(); check(await until(() => run(() => globalThis.__ticks > 5), 40000), 'the city plays, and its script with it') || console.log(await page.locator('.topbar, .fr-top').first().innerText().catch(() => '')); if (args.shots) await wait(6000); await shot('play');
  const seen = await run(() => globalThis.__seen); check(seen?.[0] > 0, `it finds what the city has (${seen?.[0]} things, ${seen?.[1]} lights)`);
  const t0 = await run(() => globalThis.__ticks); await wait(300); check(await run(() => globalThis.__ticks) > t0, 'every frame');
  // an area that notices animals, round where the player starts, with a script on it
  const w = await world(), where = () => run(() => { const v = new Float32Array(3); return window.__accra.game.where(v) && v[0] ? [v[0], -v[1]] : null; }); check(await until(where, 20000), 'there is somebody in the game'); const here = await where(), yard = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]) => [here[0] + x, here[1] + y]);
  await writeFile(join(tmp, 'public/edits/scripts/yard.js'), "import { onArea } from 'clay/script';\nexport const yard = onArea({ enter(who) { if (who.animal !== undefined) (globalThis.__herd ??= []).push('in ' + who.kind); }, leave(who) { if (who.animal !== undefined) globalThis.__herd.push('out ' + who.kind); } });\n");
  w.triggers = [...(w.triggers ?? []), { id: 'trigger-yard', name: 'Yard', ring: yard(12), who: { player: false, people: false, vehicles: false, animals: true }, low: -6, high: 9 }]; w.hooks['trigger-yard'] = { on: [{ file: 'yard.js', name: 'yard' }] }; await writeFile(join(tmp, 'public/edits/world.json'), JSON.stringify(w));
  // and by who only plays it
  await page.goto('about:blank'); asked = []; await page.goto(`${base}/?key=${KEY}&${SOFT},animals:20&game=1`); check(await until(() => run(() => globalThis.__ticks > 5), 60000), 'played with no editor open, it runs there too'); const alone = await run(() => globalThis.__seen); check(alone[0] === seen[0], `with the prefab's things in it (${alone[0]})`); if (args.shots) await wait(9000); await shot('game-alone');
  await until(() => run(() => !!window.__accra.animals), 20000); await until(where, 20000); await run(([x, y]) => { globalThis.__put = window.__accra.animals.add([{ kind: 'horse', x, y, heading: 0, do: 'stand' }]); }, here);
  check(await until(async () => (await run(() => globalThis.__herd))?.join() === 'in horse', 20000), 'an area that notices animals tells its script of a horse') || console.log('     heard', JSON.stringify([here, await run(() => { const a = window.__accra.animals, v = new Float32Array(3); return [globalThis.__herd, window.__accra.game.where(v), [...v], a.st, a.ask.length, !!a.buf, window.__accra.game.running, a.enabled, a.watched && [...a.watched.data], [...a.recs.values()].at(-1), a.worker && 1, JSON.stringify(a.owed)]; })]));
  await run(() => globalThis.__put.remove()); check(await until(async () => (await run(() => globalThis.__herd))?.join() === 'in horse,out horse', 5000), 'and of its going');
  check(await run(() => globalThis.__ran) === 1, 'started once'); check(!errors.length, `no errors on the page ${errors.join(' | ').slice(0, 400)}`);
} catch (e) { check(false, e.stack.split('\n').slice(0, 7).join(' ')); if (args.shots) await browser?.contexts()[0]?.pages()[0]?.screenshot({ path: join(args.shots, 'city-failed.png') }).catch(() => {}); } finally { await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
