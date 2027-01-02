// The site's pictures, taken in a Clay of its own (./clay.mjs). Git ignores them (website/pictures): run this, then build.
//   node website/tools/shots.mjs [front|first]     one part of them; both if none is named
// `first` does every step of the page "Your first project" by the names on the buttons, so it is that page's check too: it ends with an error
// when a step is no longer as the page says.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { openClay, ROOT } from './clay.mjs';

const OUT = join(ROOT, 'website/pictures'), only = process.argv[2], clay = await openClay(), t = Date.now();
mkdirSync(OUT, { recursive: true });
setTimeout(() => { console.log('FAIL it did not end in 55 seconds'); clay.close().then(() => process.exit(1)); }, 55000).unref();
/** kept as a JPEG: a picture of a 3D view is ten times smaller so */
const shot = async (p, name, clip) => { const png = join(clay.tmp, `${name}.png`); await p.screenshot({ path: png, clip }); execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', png, '--out', join(OUT, `${name}.jpg`)], { stdio: 'ignore' }); rmSync(png); console.log(`${((Date.now() - t) / 1000).toFixed(1)} s  ${name}`); };
const wait = (p, ms) => p.waitForTimeout(ms);
let bad = 0;
const parts = {
  async front() {
    await clay.add('lakeside', join(ROOT, 'website/examples/lakeside'));
    const p = await clay.page(1440, 900); await clay.open(p, 'lakeside');
    await p.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([Object.values(s.entities).filter((e) => e.name === 'Parasol' && e.id.endsWith('-2'))[0].id]); window.__accra.editor.host.cam.set({ x: 26, y: 7, z: 50, yaw: 0.75, pitch: -0.12 }); });
    await wait(p, 9000); await shot(p, 'editor');
  },
  async first() {
    const p = await clay.page(1280, 800); p.setDefaultTimeout(6000); const button = (name) => p.getByRole('button', { name, exact: true });
    await p.getByLabel('Name of the new project').fill('My world'); await shot(p, 'first-1-start', { x: 240, y: 60, width: 800, height: 240 });
    await button('New project').click(); await p.waitForURL(/\?p=/); await p.waitForFunction(() => window.__accra?.editor?.open, null, { polling: 100, timeout: 20000 }); await wait(p, 800);
    await button('Place Asset').click(); await p.getByText('Water Tower', { exact: true }).first().click(); await wait(p, 2200); await shot(p, 'first-2-assets');
    await p.getByRole('button', { name: 'Place', exact: true }).last().click(); await wait(p, 400);
    await p.mouse.move(640, 640); await wait(p, 300); await p.mouse.click(640, 640); await wait(p, 300); await p.keyboard.press('Escape');
    await button('New or open').click(); await p.getByText('Scripts', { exact: true }).last().click();
    await button('A new script').click(); await p.getByLabel('Its name').fill('spin'); await wait(p, 300); await shot(p, 'first-3-new-script'); await button('Create').click(); await wait(p, 900); await p.keyboard.press('ControlOrMeta+s');
    await p.locator('.fr-doc').first().click(); await p.getByText('Water Tower', { exact: true }).first().click().catch(async () => { await p.getByText('Placed assets').dblclick(); await p.getByText('Water Tower', { exact: true }).first().click(); });
    const adder = p.locator('select').filter({ has: p.locator('option', { hasText: 'a script…' }) }).last(); await adder.selectOption({ label: 'spin' }); await wait(p, 300);
    await button('Play').last().click(); await wait(p, 900); await shot(p, 'first-4-playing'); await button('Stop').last().click();
    await button('Clay menu').click(); await p.getByRole('menuitem', { name: 'Builds' }).click(); await button('Export for Web').click(); await p.getByText(/files, .* MB, in /).waitFor({ timeout: 15000 });
    console.log(await p.getByText(/files, .* MB, in /).innerText());
    if (p.errors.length) { bad++; console.log('FAIL the editor said', p.errors.slice(0, 4)); }
  },
};
try { for (const k of only ? [only] : Object.keys(parts)) await parts[k](); } catch (e) { bad++; console.log(`FAIL ${e.message}`); for (const c of clay.browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: join(ROOT, 'website/pictures/stuck.png') }).catch(() => {}); } finally { await clay.close(); }
process.exit(bad ? 1 : 0);
