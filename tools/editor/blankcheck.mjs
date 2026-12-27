// The editor on nothing (playground/editor.html, src/playground/editor.ts), checked against a dev server: how soon it is
// up and what it fetches, then every dock tab, every tool and every wide window opened, a light placed and Save pressed,
// with no error and nothing sent that writes. Under a minute.
//   node tools/editor/blankcheck.mjs [--base=http://localhost:5173/] [--shot=<folder>] [--part=rows|tools]   (the two parts may run at once)
import { readFileSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5173/', browser = await launchGpuBrowser(), fail = [];
let step = 'load';
const seen = new Set();
const bad = (t) => { const k = `[${step}] ${t.slice(0, 400)}`; if (!seen.has(k)) { seen.add(k); console.log('FAIL', k); fail.push(k); } };
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.setDefaultTimeout(6000);
  const data = new Set(), wrote = [];
  page.on('console', (m) => { if (m.type() === 'error') bad(m.text()); });
  page.on('pageerror', (e) => bad(e.stack ?? e.message));
  page.on('request', (r) => { const u = new URL(r.url()); if (r.method() !== 'GET') wrote.push(u.pathname); if (/^\/(data|edits)\//.test(u.pathname)) data.add(u.pathname); });
  const shot = (n) => (args.shot ? page.screenshot({ path: `${args.shot}/${n}.png` }) : null);
  const up = async () => { await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 15000, polling: 50 }); await page.waitForSelector(".fr-rail .fr-tl", { timeout: 8000 }); };
  // (the dev server's own message that a file changed, sent to this page alone: no file is touched)
  let ws = null;
  await page.routeWebSocket(/.*/, (w) => { ws = w; w.connectToServer(); });
  await page.goto(`${base}playground/editor.html`); await up();
  for (const n of ['first', 'second']) { const t = Date.now(); await page.reload(); await up(); console.log(`     ${n} reload: ${((Date.now() - t) / 1000).toFixed(1)} s`); }
  await page.waitForTimeout(800);
  console.log(`     data fetched: ${[...data].join(' ') || 'none'}`);
  await shot('start');
  const changed = async (f) => { await page.evaluate(() => { window.__same = 1; }); ws.send(JSON.stringify({ type: 'full-reload', path: '*', triggeredBy: `${process.cwd()}/${f}` })); await page.waitForTimeout(600); await up(); return page.evaluate(() => !window.__same); };
  check(!(await changed('src/main.ts')) && !(await changed('src/render/terrain.ts')), 'a change to the game does not reload it');
  check(await changed('src/editor/frame/Toolbox.tsx'), 'a change to the editor does');

  if (args.part !== 'tools') {
  const tabs = await page.locator('.fr-rail .fr-tl').evaluateAll((a) => a.map((e) => e.dataset.dockTab));
  for (const id of tabs) { step = `tab ${id}`; await page.locator(`.fr-rail [data-dock-tab="${id}"]`).click(); await page.waitForTimeout(150); }
  const kinds = await page.evaluate(() => Object.keys(window.__accra.editor.store.getState().entities));
  for (const id of kinds) { step = `row ${id}`; await page.evaluate((i) => window.__accra.editor.store.setState({ selectedIds: [i] }), id); await page.waitForTimeout(40); }
  check(kinds.length > 0, `${tabs.length} dock tabs and ${kinds.length} rows opened`);

  }
  if (args.part !== 'rows') {
  // (every tool there is a name for: src/editor/vendor/sculptor/core/types.ts)
  const tools = [...readFileSync(new URL('../../src/editor/vendor/sculptor/core/types.ts', import.meta.url), 'utf8').split('export type ToolId =')[1].split(';\n')[0].matchAll(/^ *\| '([\w.]+)'/gm)].map((m) => m[1]);
  const v = await page.locator('.viewport-host').boundingBox();
  for (const t of tools) {
    step = `tool ${t}`;
    await page.evaluate((i) => window.__accra.editor.store.getState().setTool(i), t);
    await page.mouse.move(v.x + v.width / 2, v.y + v.height * 0.6, { steps: 2 }); await page.mouse.click(v.x + v.width / 2 + 30, v.y + v.height * 0.62);
    await page.waitForTimeout(80); await page.keyboard.press('Escape');
  }
  check(tools.length > 0, `${tools.length} tools armed and clicked on the floor`);
  await shot('tools');
  step = 'place'; await page.evaluate(() => { const e = window.__accra.editor.store.getState(); e.setTool('select'); });
  const rows = () => page.evaluate(() => Object.keys(window.__accra.editor.store.getState().entities).length);
  // (Assets and Sounds: the toolbox's last two)
  const open = async (back) => { await page.locator('.toolbox button').nth(-back).click(); await page.waitForTimeout(1200); };
  await open(2); step = 'assets'; await shot('assets');
  await page.locator('.fr-br nav button[data-cat="Accra trade"]').click(); await page.locator('.asset-card').first().click(); await page.waitForTimeout(400);
  const n = await rows();
  await page.locator('.fr-bft .fr-pri').click(); await page.waitForTimeout(300); await page.mouse.click(v.x + v.width / 2, v.y + v.height * 0.62);
  await page.waitForFunction(() => { let k = 0; window.__accra.editor.host.scene.getObjectByName('placed_assets')?.traverse((o) => { k += o.isMesh ? 1 : 0; }); return k > 0; }, null, { timeout: 8000 }).then(() => check(true, 'a model placed from Assets is drawn'), () => check(false, 'a model placed from Assets is drawn'));
  check(await rows() > n, 'and is a row in Entities');
  await page.waitForTimeout(500); await shot('placed');
  step = 'sounds'; await open(1); await shot('sound'); await page.keyboard.press('Escape');
  step = 'save'; await page.locator('.fr-top button', { hasText: 'Save' }).click(); await page.waitForTimeout(500);
  }
  check(!wrote.length, `nothing written${wrote.length ? `: ${wrote.join(' ')}` : ''}`);
} finally { await browser.close(); }
console.log(fail.length ? `${fail.length} failed` : 'all ok');
process.exit(fail.length ? 1 : 0);
