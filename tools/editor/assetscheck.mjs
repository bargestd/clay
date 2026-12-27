// The Assets window (src/editor/frame/Browser.tsx, Wide.tsx): its pictures, its size and its panes' pulled and kept, and
// what the preview's buttons do.   node tools/editor/assetscheck.mjs <outdir> [--base=http://127.0.0.1:5173]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const out = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'out', base = process.argv.find((a) => a.startsWith('--base='))?.slice(7).replace(/\/$/, '') ?? 'http://127.0.0.1:5173'; // (a double slash after it stops the dev server)
mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser();
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  // (the page's own copies of the editor's modules are found by what it loaded: more than the browser keeps by itself)
  await page.addInitScript(() => performance.setResourceTimingBufferSize(20000));
  page.on('pageerror', (e) => check(false, `page error: ${e.message.slice(0, 200)}`));
  await page.route('**/__*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  const open = async (again) => {
    if (again) await page.reload(); else await page.goto(`${base}/?q=high&qset=engineVoices:0,sfxVoices:0,sounds:0#@5.6075,-0.1755,40,20,-25`);
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 80000, polling: 250 });
    await page.evaluate(() => window.__accra.ready);
    // (the editor opens by itself where it was open before the reload)
    if (!again) await page.keyboard.press('KeyT');
    await page.waitForSelector('.fr-rail .fr-tl', { timeout: 20000 });
    await page.getByText('Unpacking Accra').waitFor({ state: 'hidden', timeout: 40000 }).catch(() => {});
    await page.waitForTimeout(1200);
    await wide();
  };
  const run = (c) => page.evaluate(async (x) => { const u = performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('/src/editor/frame/commands.ts')).pop(); (await import(u)).run(x); }, c);
  const wide = async () => { await run('assets'); await page.waitForSelector('.fr-br', { timeout: 8000 }); await page.waitForTimeout(500); };
  const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
  const w = (sel) => page.locator(sel).first().evaluate((e) => [Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)]);
  const cat = async (n) => { await page.locator(`.fr-br nav button[data-cat="${n}"]`).click(); await page.waitForTimeout(700); };
  const pull = async (sel, dx, dy) => {
    const b = await page.locator(sel).first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(250);
  };
  const act = (name) => page.locator(`.fr-bft .fr-ib[aria-label^="${name}"]`);
  const store = (f, a) => page.evaluate(f, a);

  await open();
  await page.waitForTimeout(1500);
  await shot('1-all');
  // every card has its picture, category by category
  const cats = await page.locator('.fr-br nav button[data-cat]').evaluateAll((l) => l.map((b) => b.dataset.cat).filter((c) => c !== 'All' && !c.startsWith('page:')));
  for (const c of cats) {
    await cat(c);
    // (a picture is taken when its card is seen: down the list a screen at a time)
    const seen = () => page.waitForFunction(() => { const g = document.querySelector('.fr-bgrid').getBoundingClientRect(); return [...document.querySelectorAll('.fr-bgrid .asset-card')].every((x) => { const r = x.getBoundingClientRect(); return r.bottom < g.top || r.top > g.bottom || x.querySelector('img'); }); }, null, { timeout: 5000, polling: 60 }).catch(() => {});
    if (c !== 'Coming next') for (let more = true; more;) {
      await seen();
      more = await page.evaluate(() => { const g = document.querySelector('.fr-bgrid'), t = g.scrollTop; g.scrollTop += g.clientHeight * 0.9; return g.scrollTop > t; });
      if (more) await page.waitForTimeout(60);
    }
    const none = await page.locator('.fr-bgrid .asset-card').evaluateAll((l) => l.filter((x) => !x.querySelector('img')).map((x) => x.textContent));
    check(!none.length || c === 'Coming next', `${c}: ${none.length ? `no picture for ${none.join(', ')}` : 'a picture on every card'}`);
    await page.evaluate(() => { document.querySelector('.fr-bgrid').scrollTop = 0; });
    await page.waitForTimeout(150);
    await shot(`2-${c.replace(/\W+/g, '-').toLowerCase()}`);
  }
  // its size, and the panes'
  const a = await w('.fr-wide'); await pull('.fr-wrz.se', -120, -70); const b = await w('.fr-wide');
  check(Math.abs(a[0] - b[0] - 240) < 4 && Math.abs(a[1] - b[1] - 140) < 4, `the corner pulled in 120, 70: ${a} -> ${b}`);
  const n0 = await w('.fr-br > nav'), d0 = await w('.fr-bdet');
  await pull('.fr-brz.cats', 60, 0); await pull('.fr-brz.info', -110, 0);
  const n1 = await w('.fr-br > nav'), d1 = await w('.fr-bdet');
  check(n1[0] === n0[0] + 60 && d1[0] === d0[0] + 110, `the lines pulled: categories ${n0[0]} -> ${n1[0]}, preview ${d0[0]} -> ${d1[0]}`);
  await cat('Accra trade'); await shot('3-sized');
  await pull('.fr-brz.info', -900, 0);
  check((await w('.fr-bgrid'))[0] >= 236, `pulled as far as it goes, the cards keep ${(await w('.fr-bgrid'))[0]} px`);
  await page.locator('.fr-brz.info').dblclick(); await page.waitForTimeout(200);
  check((await w('.fr-bdet'))[0] === 268, 'a double-click: its first width');
  await page.locator('.fr-brz.info').focus(); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150);
  check((await w('.fr-bdet'))[0] === 284, 'the arrow keys size it too');
  // the star, and its list
  await page.locator('.asset-card').nth(2).click();
  const name = await page.locator('.fr-bh h3').textContent();
  await page.locator('.fr-bh .fr-ib').click(); await cat('Starred');
  check((await page.locator('.asset-card').count()) === 1 && (await page.locator('.asset-card').textContent()) === name, `starred: ${name}, in a list of its own`);
  // placed with a click on the ground; then it can be swapped
  check(!(await act('Swap').count()), 'nothing picked in the city: no Swap in the foot');
  const count = () => store(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'asset').length);
  const c0 = await count();
  await page.locator('.fr-bft .fr-pri').click(); await page.waitForTimeout(400);
  const v = await page.locator('.viewport-host').boundingBox(); await page.mouse.click(v.x + v.width * 0.5, v.y + v.height * 0.6); await page.waitForTimeout(900);
  await store(() => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select([Object.values(s.entities).filter((e) => e.kind === 'asset').at(-1).id]); });
  check(await count() === c0 + 1 && !(await page.locator('.fr-br').count()), 'Place, a click on the ground: it stands there, and the window shut');
  await shot('4-put');
  await wide();
  check(await page.locator('.fr-br nav button[data-cat="Placed lately"]').count() === 1, 'a list of those placed lately');
  await cat('Accra events'); await page.locator('.asset-card').first().click(); await page.waitForTimeout(300);
  const to = await page.locator('.fr-bh h3').textContent(), was = await store(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]]; return [e.data.assetId, e.position.join(), e.name]; });
  await shot('5-swap');
  await act('Swap').click(); await page.waitForTimeout(800);
  const is = await store(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]]; return [e.data.assetId, e.position.join(), e.name]; });
  check(is[0] !== was[0] && is[1] === was[1] && is[2] === to, `swapped where it stands: ${was[2]} -> ${is[2]}`);
  await shot('6-swapped');
  await store(() => window.__accra.editor.store.getState().undo()); await page.waitForTimeout(400);
  check(await store(() => { const s = window.__accra.editor.store.getState(); return Object.values(s.entities).filter((e) => e.kind === 'asset').map((e) => e.data.assetId); }).then((l) => l.includes(was[0]) && !l.includes(is[0])), 'one undo takes the swap back');
  await store(() => { window.__accra.editor.store.getState().select([]); window.__accra.editor.host.flyTo(0, 0, 300); });
  await page.waitForTimeout(1500);   // along the bottom, and Sounds
  await wide(); await page.getByLabel('Keep it along the bottom instead').click(); await page.waitForTimeout(600); await cat('Buildings'); await shot('8-bottom');
  await pull('.fr-low .fr-brz.info', -60, 0);
  check((await w('.fr-low .fr-bdet'))[0] === 296, 'the bottom pane\'s panes are pulled too');
  await run('sounds'); await page.waitForTimeout(700);
  check(await page.locator('.fr-wide .sounds .fr-so').count() > 5, 'Sounds opens in the same window'); await shot('9-sounds'); await page.keyboard.press('Escape');
  // on a small screen the window stays inside it
  await page.setViewportSize({ width: 1000, height: 640 }); await run('sounds'); await page.waitForTimeout(400);
  const edge = await page.locator('.fr-wide').boundingBox();
  check(edge.x >= 20 && edge.y >= 20 && edge.x + edge.width <= 980 && edge.y + edge.height <= 620, `inside a small screen (${Math.round(edge.width)} x ${Math.round(edge.height)} of 1000 x 640)`);
  await page.keyboard.press('Escape'); await page.setViewportSize({ width: 1440, height: 900 });
  // kept over a reload
  await open(true); await page.waitForTimeout(300);
  check((await w('.fr-low .fr-bdet'))[0] === 296 && (await w('.fr-low nav'))[0] === 168, 'the sizes are kept over a reload');
} finally { await browser.close(); }
console.log(bad ? `${bad} FAILED` : 'all ok');
process.exit(bad ? 1 : 0);
