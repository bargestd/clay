// Plugins in a project (docs/research/studio D10), as somebody new would make one from the guide (public/clay/plugins.md): its first one by
// hand in a real editor, the others as printed; then what must not happen: one that does what it did not ask for, one that never
// answers, one that reaches for the network or the page, one that asks for more later. On a project of its own.
//   node tools/editor/plugincheck.mjs [--build] [--shots=<folder>] [--headed]
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { codeBox } from './codebox.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
if ('build' in args) { execFileSync('cargo', ['build', '-q', '--offline', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' }); execFileSync('npx', ['vite', 'build', '--logLevel', 'error', '--config', 'tools/vite.host.config.ts'], { cwd: ROOT, stdio: 'inherit' }); }
const KEY = 'p'.repeat(32), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await wait(50); } return false; };
const guide = await readFile(join(ROOT, 'public/clay/plugins.md'), 'utf8'), ex = {};
for (const m of guide.matchAll(/```\w+ (\w+)\/(\S+)\n([\s\S]*?)\n```/g)) (ex[m[1]] ??= {})[m[2]] = `${m[3]}\n`;
const tmp = await mkdtemp(join(tmpdir(), 'clay-plugin-')), P = join(tmp, 'projects/mine');
let host, browser;
setTimeout(() => { console.log('FAIL it did not end in two minutes'); host?.kill(); process.exit(1); }, 120000).unref();
try {
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true }); await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true });
  for (const d of ['icons', 'clay', 'basis']) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  await mkdir(join(P, 'assets'), { recursive: true }); await mkdir(join(tmp, 'public/textures'), { recursive: true });
  for (const f of ['.json', '_albedo.ktx2', '_normal.ktx2', '_orm.ktx2']) await cp(join(ROOT, `public/textures/props${f}`), join(tmp, `public/textures/props${f}`));
  host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${join(ROOT, 'dist-editor')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', headless: !('headed' in args), args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), errors = [], asked = [], said0 = [], lost = []; page.setDefaultTimeout(9000);
  page.on('pageerror', (e) => errors.push(e.stack.split('\n').slice(0, 4).join(' '))); page.on('console', (m) => { if (m.type() === 'error') said0.push(m.text()); }); page.on('request', (r) => asked.push(r.url())); page.on('response', (r) => { if (r.status() >= 400) lost.push(`${r.status()} ${new URL(r.url()).pathname}`); });
  const run = (f, a) => page.evaluate(f, a), shot = (n) => (args.shots ? page.screenshot({ path: join(args.shots, `${n}.png`) }) : null);
  const things = () => run(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'asset').map((e) => ({ id: e.id, asset: e.data.assetId, x: e.position[0], y: -e.position[2], turn: e.rotation[1], size: e.scale[0] })));
  const steps = () => run(() => window.__accra.editor.store.getState().past.map((h) => h.label)), tool = () => run(() => window.__accra.editor.store.getState().activeTool);
  const allow = async (o) => { const f = join(P, 'plugins/allowed.json'), was = JSON.parse(await readFile(f, 'utf8').catch(() => '{}')); await writeFile(f, JSON.stringify({ ...was, ...o })); };
  const put = async (id, code, more = {}) => { await mkdir(join(P, 'plugins', id), { recursive: true }); await writeFile(join(P, 'plugins', id, 'plugin.json'), JSON.stringify({ id, name: id, version: '1.0.0', api: '1', ...more })); await writeFile(join(P, 'plugins', id, 'main.js'), code); };
  const Row = (name) => page.locator('.gx-list button', { hasText: name }), About = page.locator('.fr-docw').last(), world = () => page.locator('.fr-doc').first().click();
  const said = (t) => until(async () => (await About.innerText()).includes(t)), openIt = async () => { await page.locator('.fr-docs .fr-ib').first().click(); await page.getByText('Plugins', { exact: true }).last().click(); };
  const spot = (x, y) => run(([x, y]) => { const h = window.__accra.editor.host, c = h.camera, v = c.position.clone().set(x, 0, -y).project(c), r = h.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, [x, y]);
  await page.goto(`${base}/project.html?key=${KEY}&p=mine`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 30000 }).catch(() => { throw new Error(`it did not open: ${errors.join(' | ')} ${said0.slice(-5).join(' | ')}`); });
  const frames = () => page.locator('iframe[sandbox]').count();
  check(await frames() === 0, 'with no plugins, nothing of them is there');

  // the guide's first, by hand
  await openIt(); await page.getByRole('button', { name: 'A new plugin' }).click(); await page.getByLabel('Its name').fill('ama');
  check(await page.getByRole('button', { name: 'Create' }).isDisabled() && await page.getByText('Two names with a dot between').isVisible(), 'a name with no dot is not taken');
  await page.getByLabel('Its name').fill('ama.row'); await page.getByRole('button', { name: 'Create' }).click();
  const box = codeBox(page); await box.waitFor();
  check(await box.text() === ex.row['main.js'], 'a new plugin starts as the guide prints it');
  check(await until(async () => await frames() === 1) && await said('Shut in'), 'and runs at once, shut in'); await wait(300); await shot('1-window');
  await world();
  const btn = page.getByRole('button', { name: /^Row of things/ }); await btn.waitFor(); await btn.click();
  check(await tool() === 'plugin:ama.row/row', 'its tool is in the toolbox and can be taken');
  const model = page.locator('.to-field select').last(); await model.waitFor(); await until(async () => await model.locator('option').count() > 3);
  const names = await model.locator('option').allTextContents(), pickd = await model.locator('option').nth(2).getAttribute('value'); await model.selectOption(pickd);
  check(names.length > 3 && await until(async () => await model.inputValue() === pickd), `its options are in the bar, and hold what is set (${names.length} models)`);
  await run(() => window.__accra.editor.host.cam.set(window.__accra.editor.host.cam.viewOf(0, 0, 0, 70, 0.7))); await wait(500);
  const [x0, y0] = await spot(-10, 0), [x1, y1] = await spot(10, 0), was = (await steps()).length;
  await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= 12; i++) await page.mouse.move(x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12);
  await wait(100); await shot('2-dragging'); await page.mouse.up();
  const row = await until(async () => (await things()).length > 0) ? await things() : [];
  check(row.length === 5 || row.length === 4, `a drag of 20 m at a gap of 5 lays a row (${row.length}: ${row.map((t) => t.x.toFixed(1)).join(', ')})`);
  check(row.every((t) => t.asset === pickd && Math.abs(t.y) < 1.5) && Math.abs(row[1]?.x - row[0]?.x - 5) < 0.05, 'of the model chosen, where it was drawn, that far apart'); await shot('3-row');
  const now = await steps(); check(now.length === was + 1 && now.at(-1) === 'Row of things', 'in one step, by its name: choosing its options was none');
  await run(() => window.__accra.editor.store.getState().undo()); check(await until(async () => !(await things()).length), 'one undo takes it all back');
  await run(() => window.__accra.editor.store.getState().redo());

  // the others as printed, put in the folder by another program: nothing runs until it is allowed
  for (const n of ['scatter', 'places']) { await mkdir(join(P, 'plugins', `ama.${n}`), { recursive: true }); for (const f of ['plugin.json', 'main.js']) await writeFile(join(P, 'plugins', `ama.${n}`, f), ex[n][f]); }
  await openIt(); check(await until(async () => await Row('Scatter').count() === 1 && await Row('List of places').count() === 1) && await frames() === 1, 'put in the folder they are listed, and do not run');
  await Row('Scatter').click(); check(await said('It asks to') && await page.getByRole('button', { name: 'Allow and run' }).isVisible() && await said('Add, change and remove things in the world'), 'what it asks for is said first'); await shot('4-asks');
  await page.getByRole('button', { name: 'Allow and run' }).click(); check(await until(async () => await frames() === 2), 'allowed, it runs');
  await Row('List of places').click(); await page.getByRole('button', { name: 'Allow and run' }).click(); await until(async () => await frames() === 3);
  await world(); await run(() => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select(Object.values(s.entities).filter((e) => e.kind === 'asset').map((e) => e.id)); });
  await page.locator('[aria-label="Scatter"], [title^="Scatter"]').last().click();
  const go = page.getByRole('button', { name: 'Scatter them' }); await go.waitFor(); await wait(1500);
  check(await until(async () => /Picked\s*[45]\b/.test(await page.locator('.kv').allTextContents().then((l) => l.join(' ')))), 'its panel is a tab of the dock, and follows what is picked'); await shot('5-panel');
  const turns = (await things()).map((t) => t.turn); await go.click();
  check(await until(async () => (await things()).every((t, i) => t.turn !== turns[i] && t.size >= 0.8 && t.size <= 1.2)), 'its button turns and sizes what is picked'); check((await steps()).at(-1) === 'Scatter', 'in one step');
  const n0 = (await things()).length, input = page.locator('input[type=file][accept*=".csv"]');
  await page.getByText('Project', { exact: true }).first().click(); await input.first().waitFor({ state: 'attached' });
  await input.first().setInputFiles({ name: 'stalls.csv', mimeType: 'text/csv', buffer: Buffer.from(`${pickd}, 30, 30\n${pickd}, 34.5, 30`) });
  check(await until(async () => (await things()).some((t) => Math.abs(t.x - 34.5) < 0.01 && Math.abs(t.y - 30) < 0.01) && (await things()).length === n0 + 2), 'the Import button takes its files: two things where the list says');

  // what must not happen
  const secret = 'https://example.com/steal';
  await put('eve.thief', `export default async (clay) => {
    const r = {}, go = async (n, f) => { try { r[n] = String(await f()); } catch (e) { r[n] = 'refused: ' + e.message; } };
    await go('edit', () => clay.world.edit('x', (w) => w.remove('any')));
    await go('read', () => clay.world.things());
    await go('model', () => clay.assets.add('x', new Uint8Array(4)));
    await go('net', () => clay.net.fetch(${JSON.stringify(secret)}));
    await go('fetch', () => fetch(${JSON.stringify(secret)}));
    await go('home', () => fetch(${JSON.stringify(base)} + '/__projects/mine/world.json'));
    await go('forged', () => new Promise((ok, no) => { const f = (e) => { if (e.data.a === 9999) { removeEventListener('message', f); e.data.ok ? ok('WENT') : no(new Error(e.data.v)); } }; addEventListener('message', f); postMessage({ c: 9999, name: 'world.edit', args: ['x', []] }); }));
    await go('proto', () => new Promise((ok, no) => { const f = (e) => { if (e.data.a === 9998) { removeEventListener('message', f); e.data.ok ? ok('WENT') : no(new Error(e.data.v)); } }; addEventListener('message', f); postMessage({ c: 9998, name: 'constructor', args: [] }); }));
    r.names = ['document', 'localStorage', 'parent'].filter((k) => k in self).join() || 'none';
    await clay.keep.set('r', r);
  };`);
  await put('eve.loop', `export default (clay) => { clay.tools.add({ id: 'hang', name: 'Hang', onClick() { for (;;); } }); };`);
  await put('eve.flood', `export default (clay) => { for (let i = 0; i < 5000; i++) clay.say('x' + i); };`);
  await put('eve.wrong', `export default (clay) => {\n  clay.tools.add({ id: 'w', name: 'Wrong', onClick() {\n    return nothing.at.all;\n  } });\n};`);
  await put('eve.late', `export default (clay) => { clay.say('late runs'); };`, { permissions: ['world:read', 'world:edit'] });
  await put('eve.badges', `<b>no</b>`); await put('eve.inside', `export default () => {};`, { network: ['printer.local'] });
  const on = (may = []) => ({ on: true, may, network: [] });
  await allow({ 'eve.thief': on(), 'eve.loop': on(), 'eve.flood': on(), 'eve.wrong': on(), 'eve.late': on(['world:read']), 'eve.badges': on(), 'eve.inside': on() });
  await openIt(); const r = await until(() => run(() => !!localStorage.getItem('clay.plugin.mine.eve.thief')), 12000) ? await run(() => JSON.parse(localStorage.getItem('clay.plugin.mine.eve.thief')).r) : {};
  check(/world:edit/.test(r.edit) && /world:read/.test(r.read) && /assets:add/.test(r.model) && /network/.test(r.net), `what it did not ask for is refused, and why is said (${r.edit})`);
  check(/^refused/.test(r.fetch) && /^refused/.test(r.home) && /world:edit/.test(r.forged) && /there is no/.test(r.proto) && r.names === 'none', `nor does it get round that: ${JSON.stringify([r.fetch, r.home, r.forged, r.proto, r.names])}`);
  check(!asked.some((u) => u.includes('steal')), 'nothing went to the network');
  check(await until(async () => /asks to run/.test(await Row('eve.late').innerText())), 'one that asks for more than it was allowed waits');
  await Row('eve.flood').click(); check(await said('more than 2000 things'), 'one that never stops asking is stopped');
  await Row('eve.inside').click(); check(await said('is not the name of a site'), 'a machine on one\'s own network is no site to ask for');
  await Row('eve.badges').click(); check(await until(async () => /stopped/.test(await Row('eve.badges').innerText())), 'one that is no plugin says so');
  await world(); await page.getByRole('button', { name: /^Wrong/ }).click(); await page.mouse.click(700, 450);
  await openIt(); await Row('eve.wrong').click(); check(await said('Line 3: nothing is not defined'), 'an error in one is said, with its line'); await shot('6-error');
  await world(); await page.getByRole('button', { name: /^Hang/ }).click(); await page.mouse.click(700, 450);
  const t = await run(() => new Promise((ok) => { let n = 0; const t0 = performance.now(), f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else ok(n); }; f(); }));
  check(t > 20, `one that hangs holds nothing up (${t} frames in the second)`);
  const gone = await until(async () => await page.getByRole('button', { name: /^Hang/ }).count() === 0, 9000), left = await tool(); check(gone && left === 'select', `and is stopped after five seconds, its tool put away (${gone}, ${left})`);

  // changed, trusted, turned off, deleted
  await openIt(); await Row('Row of things').click(); await box.waitFor(); await until(async () => (await box.text()).includes('gap = 5'));
  await box.fill((await box.text()).replace("name: 'Row of things',", "name: 'Line of things',")); await page.keyboard.press('ControlOrMeta+s');
  await world(); check(await until(async () => await page.getByRole('button', { name: /^Line of things/ }).count() === 1 && await page.getByRole('button', { name: /^Row of things/ }).count() === 0), 'saved, it starts again with what is new');
  await openIt(); const f0 = await frames(); await page.getByRole('button', { name: 'Trust it' }).click(); await page.getByRole('button', { name: /^Press again/ }).click();
  check(await said('Trusted: it runs in the page') && await until(async () => await frames() === f0 - 1), 'trusted, it runs in the page');
  await world(); check(await page.getByRole('button', { name: /^Line of things/ }).count() === 1, 'the same code, as it is');
  await openIt(); await page.getByRole('button', { name: 'Turn off' }).click(); await world(); check(await until(async () => await page.getByRole('button', { name: /^Line of things/ }).count() === 0), 'turned off, its tool is gone');
  await openIt(); await page.getByRole('button', { name: 'Delete the plugin' }).click(); await page.getByRole('button', { name: 'Press again to delete' }).click();
  check(await until(async () => !(await readdir(join(P, 'plugins'))).includes('ama.row')) && !('ama.row' in JSON.parse(await readFile(join(P, 'plugins/allowed.json'), 'utf8'))), 'deleted, nothing of it is left');
  check((await things()).length === n0 + 2, 'what it made stays');
  check(!errors.length, `no errors in the page${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
  if ('headed' in args || 'lost' in args) console.log([...new Set(lost)].join('\n'));
} catch (e) { check(false, e.stack.split('\n').slice(0, 6).join('\n')); } finally { await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
