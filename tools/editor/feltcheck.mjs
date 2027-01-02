// What is felt under the finger (src/platform/haptics.ts) in the editor itself, on a project and a home of its own: a pane at its narrowest, its
// widest and its first width; a window's sizes; a thing carried into the view, over ground and over sky; something locked; a drop that is
// not taken; a wire at a socket it fits and at one it does not. The app's own call is stood in for and written down. Under a minute.
//   node tools/editor/feltcheck.mjs [--shots=<folder>]      (after npx vite build --config tools/vite.host.config.ts)
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { glb } from './codebox.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), KEY = 'f'.repeat(32), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0, host, browser; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const tmp = await mkdtemp(join(tmpdir(), 'clay-felt-')), P = join(tmp, 'projects/mine');
setTimeout(() => { console.log('FAIL it did not end in 90 s'); host?.kill(); process.exit(1); }, 90000).unref();
try {
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true }); await cp(join(ROOT, 'templates'), join(tmp, 'templates'), { recursive: true });
  for (const d of ['icons', 'clay']) await cp(join(ROOT, 'public', d), join(tmp, 'public', d), { recursive: true });
  await mkdir(join(P, 'assets')); await writeFile(join(P, 'assets/flag.glb'), glb()); await mkdir(join(P, 'scripts')); await writeFile(join(P, 'scripts/door.js'), await readFile(join(ROOT, 'src/editor/scripts/starters/door.js'), 'utf8'));
  const w = JSON.parse(await readFile(join(P, 'world.json'), 'utf8'));
  await writeFile(join(P, 'world.json'), JSON.stringify({ ...w, assetFiles: [{ id: 'imported/flag', name: 'flag', file: 'flag.glb', bytes: 300 }], assets: [{ id: 'one', name: 'One', asset: 'imported/flag', x: 0, y: 0, dz: 0, turn: 0, scale: [3, 3, 3] }] }));
  host = spawn(process.env.CLAY_HOST ?? join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${process.env.CLAY_PAGE ?? join(ROOT, 'dist-editor')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(), errors = []; page.setDefaultTimeout(6000); page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { window.__felt = []; window.__clayHaptic = (k) => { window.__felt.push(k); }; });
  await page.goto(`${base}/project.html?key=${KEY}&p=mine`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 40000 }); await wait(500);
  const felt = () => page.evaluate(() => window.__felt.splice(0).join()), mid = async (l) => { const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; }, shot = (n) => (args.shots ? page.screenshot({ path: join(args.shots, `${n}.png`) }) : null);
  const said = () => page.evaluate(() => window.__accra.editor.store.getState().status);
  /** pressed at the first, through each of the others, what was felt at each, let go */
  const pull = async (from, ...to) => { await felt(); await page.mouse.move(...from); await page.mouse.down(); const out = []; let at = from; for (const p of to) { for (let i = 1; i <= 10; i++) { await page.mouse.move(at[0] + (p[0] - at[0]) * i / 10, at[1] + (p[1] - at[1]) * i / 10); await wait(25); } at = p; await wait(120); out.push(await felt()); } await page.mouse.up(); await wait(250); out.push(await felt()); return out; };

  // sizes
  const grip = page.locator('.dock-resizer:visible').last(), g = await mid(grip), side = (await grip.getAttribute('class')).includes('right') ? -1 : 1;
  const d = await pull(g, [g[0] - side * 300, g[1]], [g[0] + side * 30, g[1]], [g[0] + side * 800, g[1]], [g[0], g[1]]); check(d[0] === 'step' && d[1] === 'snap' && d[2] === 'step' && d[4] === '', `a pane: its narrowest, its first width on the way back, its widest, nothing as it is let go (${d.map((x) => x || '-').join('; ')})`);
  const tab = page.locator('[data-dock-tab]').first(), t = await mid(tab); await pull(t, [t[0] - 20, t[1] + 10], [500, 300]); await wait(500); const win = page.locator('.dfw').first(), b = await win.boundingBox();
  const r = b.x + b.width - 2, y = b.y + 120, e = await pull([r, y], [b.x + 60, y], [r, y]); check(e[0] === 'step' && e[1] === '', `a window: its narrowest, and nothing on the way out (${e.map((x) => x || '-').join('; ')})`); await page.getByRole('button', { name: /^Dock .* back$/ }).click(); await win.waitFor({ state: 'detached' }); await wait(300);

  // something locked; something greyed
  const one = await page.evaluate(() => { const s = window.__accra.editor.store, i = Object.keys(s.getState().entities).find((k) => s.getState().entities[k].name === 'One'), c = window.__accra.camera ?? window.__accra.editor.host.camera; s.setState((x) => ({ entities: { ...x.entities, [i]: { ...x.entities[i], locked: true } } })); c.updateMatrixWorld(); const v = c.position.clone().set(0, 1.2, 0).project(c), r = document.querySelector('main.viewport-host').getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; });
  await felt(); await shot('locked'); await page.mouse.click(...one); await wait(300); const l1 = await felt(); check(l1 === 'step,step' && /is locked/.test(await said()), `a locked thing pressed: two short ones (${l1 || '-'}), and why: ${await said()}`);
  await page.evaluate(() => { const x = document.createElement('button'); x.id = 'off'; x.disabled = true; x.textContent = 'Off'; x.style.cssText = 'position:fixed;left:400px;top:300px;z-index:9999'; document.body.append(x); }); await wait(400); await page.mouse.click(...await mid(page.locator('#off'))); await wait(200); const l2 = await felt(); check(l2 === 'step,step', `a greyed button the same (${l2 || '-'})`); await page.evaluate(() => document.getElementById('off').remove());

  // a thing carried into the view
  await page.evaluate(() => window.__accra.editor.store.getState().select([])); const n = () => page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).filter((x) => x.kind === 'asset' || /flag/i.test(x.name)).length), n0 = await n();
  const assets = async () => { if (!await page.locator('.fr-wide').isVisible()) await page.getByRole('button', { name: 'Place Asset' }).click(); }; await assets(); await page.locator('.fr-wide nav').getByText('Imported', { exact: true }).click(); const card = page.locator('[data-item="asset:imported/flag"]').first(); await card.waitFor(); await wait(300); const c = await mid(card), v = await page.locator('main.viewport-host').boundingBox();
  const sky = [v.x + v.width / 2, v.y + 60], ground = [v.x + v.width / 2 + 60, v.y + v.height * 0.7];
  const a1 = await pull(c, [c[0] + 8, c[1]], sky, ground); await shot('placed'); check(a1[0] === 'snap' && a1[2] === 'snap' && a1[3] === 'step' && await n() === n0 + 1, `carried into the view: picked up, a place to stand, let go there, and it stands there (${a1.map((x) => x || '-').join('; ')}; ${await n() - n0} more)`);
  await assets(); await page.locator('.fr-wide nav').getByText('Imported', { exact: true }).click(); await card.waitFor(); await wait(300); const c2 = await mid(card), a2 = await pull(c2, [c2[0] + 8, c2[1]], sky); check(a2.at(-1) === 'step,step' && await n() === n0 + 1, `let go over the sky: two short ones, and nothing is placed (${a2.map((x) => x || '-').join('; ')})`);
  await page.keyboard.press('Escape');

  // a graph's wires
  await page.getByRole('button', { name: 'New or open' }).or(page.locator('.fr-docs .fr-ib')).first().click(); await page.getByText('Scripts', { exact: true }).last().click(); await page.locator('.fd-row[title^="door.js"]').first().click(); await page.locator('.sc-one').first().getByRole('radio', { name: 'Graph', exact: true }).click(); await page.locator('.react-flow__node').first().waitFor(); await wait(400);
  await page.getByRole('button', { name: 'See all of it' }).click(); await wait(500); await shot('graph');
  const ends = await page.evaluate(() => { const at = (h) => { const r = h.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, all = [...document.querySelectorAll('.react-flow__handle')].map((h) => ({ id: h.dataset.handleid, node: h.dataset.nodeid, out: h.classList.contains('source'), at: at(h), cls: h.className, name: h.parentElement.textContent })); return all; });
  const start = ends.find((x) => x.out), others = ends.filter((x) => !x.out && x.node !== start.node);
  const fit = await pull(start.at, others.find((x) => x.id === others[0].id && x.cls.includes('exec') || x.id === 'in')?.at ?? others[0].at);
  const not = await pull(start.at, others.find((x) => x.id === 'within' || x.id === 'value').at);
  check(fit?.[1] === 'step', `a wire at a socket it fits, and joined (${fit?.map((x) => x || '-').join('; ')})`); check(not?.[1] === 'step,step', `at one it does not fit: nothing, and two short ones as it is let go (${not?.map((x) => x || '-').join('; ')})`);
  check(!errors.length, `no errors${errors.length ? `: ${errors[0]}` : ''}`);
} catch (e) { check(false, String(e).slice(0, 400)); } finally { await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} wrong` : 'all right'); process.exit(bad ? 1 : 0);
