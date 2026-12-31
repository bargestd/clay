// The plants of the city's editor, which are a plugin that comes with Clay (src/editor/ext/plants, run by src/editor/plugins/builtin.ts):
// all it adds is there (its two tools with their options, its models in Assets, its switches, its row's field) and does what it did:
// a plant placed, a stroke painted and taken out again with Shift, each one step to undo. Nothing is saved.
//   node tools/editor/plantscheck.mjs [--base=http://localhost:5191/] [--shots=<folder>]
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), base = args.base ?? 'http://localhost:5191/';
const browser = await launchGpuBrowser(), errors = [];
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 860 } }); page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/__world*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5466,-0.1893,90,20,-55`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 120000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(60000));
  await page.waitForFunction(() => window.__accra.veg?.ready, null, { timeout: 60000, polling: 250 });
  await page.keyboard.press('KeyT'); await page.waitForTimeout(1200);
  const shot = (n) => (args.shots ? page.screenshot({ path: join(args.shots, `${n}.png`) }) : null);
  const view = await page.evaluate(async () => ({ ...(await import('/src/ui/viewport.ts')).viewRect })), at = (x, y) => [view.x + view.w * x, view.y + view.h * y];
  const count = () => page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'plant' && e.data.placed).length);
  const undo = async () => { await page.evaluate(() => window.__accra.editor.store.getState().undo()); await page.waitForTimeout(400); };
  const until = async (f) => { for (let i = 0; i < 80; i++) { if (await f()) return true; await page.waitForTimeout(100); } return false; };
  const all = await page.evaluate(async () => { const [t, x] = await Promise.all([import('/src/editor/frame/tools.ts'), import('/src/editor/extensions.ts')]); return { info: ['place.plant', 'paint.plant'].map((i) => t.toolInfo(i)?.name), buttons: x.toolButtonList().map((b) => b.id) }; });
  check(all.info.join() === 'Place Plant,Paint Plants' && all.buttons.join() === 'place.plant,paint.plant', `its two tools are there (${all.info.join(', ')})`);
  await page.click('.status-tool-btn[title="Debug"]'); await page.waitForTimeout(500); await shot('p0-debug'); await page.getByRole('button', { name: 'World' }).last().click(); await page.waitForTimeout(400);
  check(await page.locator('.status-tool-btn[title^="Trees and shrubs"]').count() === 1 && await page.locator('.status-tool-btn[title^="Far trees"]').count() === 1, 'its switches are in Debug'); await page.keyboard.press('Escape');

  await page.evaluate(async () => (await import('/src/editor/frame/commands.ts')).run('assets'));
  await page.click('.fr-br [data-cat="Plants"]'); const cards = await page.locator('.asset-card').count();
  await page.click('.asset-card[title^="Coconut palm"]'); await shot('p1-assets'); await page.click('.fr-br .fr-pri');
  check(cards > 4 && await page.evaluate(() => window.__accra.editor.store.getState().activeTool) === 'place.plant', `its plants are in Assets, and one is taken from there (${cards})`);
  const n0 = await count(); await page.mouse.click(...at(0.5, 0.6)); check(await until(async () => await count() === n0 + 1), 'a click places it'); await page.waitForTimeout(1500); await shot('p2-placed');
  await undo(); check(await count() === n0, 'one undo takes it back');

  const drag = async (a, b) => { await page.mouse.move(...at(a, 0.6)); await page.mouse.down(); for (let i = 1; i <= 20; i++) { await page.mouse.move(...at(a + (b - a) * i / 20, 0.6)); await page.waitForTimeout(20); } await page.mouse.up(); await page.waitForTimeout(1200); };
  await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('paint.plant'); s.setBrush({ radius: 14, strength: 0.6 }); }); await page.waitForTimeout(300);
  check(await page.locator('.to-field', { hasText: 'Density' }).count() === 1, 'painting has its options in the bar');
  await drag(0.3, 0.7); const painted = await count(); await shot('p3-painted'); check(painted > n0 + 3, `a stroke paints them (${painted - n0})`);
  await page.keyboard.down('Shift'); await drag(0.7, 0.45); await page.keyboard.up('Shift'); const left = await count(); check(left < painted, `Shift takes them out again (${painted - left})`);
  await undo(); check(await count() === painted, 'one undo for each stroke'); await undo(); check(await count() === n0, 'and all of it is as it was');

  await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select([Object.values(s.entities).find((e) => e.name === 'Ground' && e.kind === 'terrain').id]); }); await page.waitForTimeout(500);
  check(await until(async () => await page.getByText(/^Season/).count() > 0) , 'the season is among the Ground\'s settings'); await shot('p4-ground');
  check(!errors.length, `no errors in the page${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
} catch (e) { check(false, e.stack.split('\n').slice(0, 6).join('\n')); } finally { await browser.close(); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
