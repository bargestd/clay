// The player's own keys and gamepad buttons (src/game/kit/keys.ts, src/ui/keys.ts; docs/game/kit.md), changed the way a player does it, in
// the keys panel of a page with the game's real input:
//   a key is given to something and does it, and its old one does not; a clash is said and can be swapped or left; the browser's own are
//   refused; Esc leaves it, Delete takes it away; the gamepad's buttons the same, and the menu does not hear the one waited for; a prompt
//   names the key as it is, and the button once a gamepad is played with; it is kept over a reload; and all go back to how they came.
//   node tools/game/keyscheck.mjs --base=http://localhost:5173/ [--shots=dir]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://localhost:5173/').replace(/\/$/, ''), shots = opt('shots', '');
if (shots) mkdirSync(shots, { recursive: true });
let bad = 0;
const ok = (what, yes, got = '') => { console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}${got === '' ? '' : `: ${got}`}`); if (!yes) bad++; };
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => ok('no error on the page', false, e.message));
  await page.addInitScript(() => {
    const pad = (window.__pad = { connected: false, id: 'Xbox pad', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), mapping: 'standard', get timestamp() { return performance.now(); } });
    navigator.getGamepads = () => (pad.connected ? [pad] : [null]);
  });
  const ready = async () => {
    await page.waitForFunction(() => window.__pg?.game.pg.last?.name === 'drive', null, { timeout: 120000, polling: 300 });
    // (the module the page itself has, not a second one: an edited file is served with a ?t= of its own)
    await page.evaluate(async () => { window.__keys = await import(performance.getEntriesByType('resource').find((r) => r.name.includes('/src/game/kit/keys.ts'))?.name ?? '/src/game/kit/keys.ts'); window.__in = window.__pg.game.input; });
  };
  await page.goto(`${base}/playground/camera.html?q=low`); await ready();
  const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/keys-${n}.png` }); };
  const key = (id, slot = 0) => page.locator(`[data-key="${id}:${slot}"]`), note = () => page.locator('.gs-keynote').innerText();
  const open = async () => { await page.evaluate(() => window.__pg.game.kit.show('keys')); await page.locator('.gs-keys').waitFor(); };
  const shut = () => page.evaluate(() => window.__pg.game.kit.closeMenus());
  const text = (t) => page.evaluate((t) => window.__keys.keyText(t), t);

  const thr = await page.evaluate(async () => { const m = await import('/src/game/shared.ts'); return m.IN?.throttle ?? 2; });
  /** how hard it drives with this key held */
  const pull = async (k) => { await page.evaluate(() => { window.__in.enabled = true; }); await page.locator('#pg-view').focus(); await page.keyboard.down(k); await page.waitForTimeout(120); const v = await page.evaluate((i) => { window.__in.poll(0.016); return window.__in.axes[i]; }, thr); await page.keyboard.up(k); return v; };
  ok('W drives to begin with', (await pull('w')) === 1); ok('and U does not', (await pull('u')) === 0);

  await open(); await shot('list');
  await key('drive.go').click(); ok('it says what it waits for', /Drive: press the new key/.test(await note()), await note()); await shot('waits');
  await page.keyboard.press('u');
  ok('the new key is shown', (await key('drive.go').innerText()) === 'U', await key('drive.go').innerText());
  await shut();
  ok('U drives', (await pull('u')) === 1); ok('and W does not', (await pull('w')) === 0);
  ok('on foot W still walks', await page.evaluate(() => window.__keys.bound('foot.forward')[0] === 'KeyW'));

  await open(); await key('horn').click(); await page.keyboard.press('h');
  ok('a clash is said', /H is .Lights. already/.test(await note()), await note()); await shot('clash');
  await page.getByRole('button', { name: 'Leave it' }).click();
  ok('and can be left', (await key('horn').innerText()) === 'E');
  await key('horn').click(); await page.keyboard.press('h'); await page.getByRole('button', { name: 'Swap them' }).click();
  ok('or swapped', (await key('horn').innerText()) === 'H' && (await key('lights').innerText()) === 'E');
  await key('jump').click(); await page.keyboard.press('h');
  ok('what is never done at the same time is no clash', (await key('jump').innerText()) === 'H');
  await key('jump').click(); await page.keyboard.press('F5').catch(() => {});
  ok('the browser\'s own is refused', /browser's own/.test(await note()), await note());
  await key('jump').click(); await page.keyboard.press('Escape');
  ok('Esc leaves it as it was, and the menu stays', (await key('jump').innerText()) === 'H' && (await page.locator('.gs-keys').count()) === 1);
  await key('crouch').click(); await page.keyboard.press('Delete');
  ok('Delete takes it away', (await key('crouch').innerText()) === '·');
  await key('hit').click(); await page.mouse.click(640, 400, { button: 'middle' });
  ok('a button of the mouse can be one', (await key('hit').innerText()) === 'Middle mouse', await key('hit').innerText());

  // the gamepad, with a button held from before: not that one
  await page.evaluate(() => { window.__pad.connected = true; dispatchEvent(new Event('gamepadconnected')); });
  const press = async (i, on) => { await page.evaluate(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: +on }; }, [i, on]); await page.waitForTimeout(260); };
  await key('jump', 'pad').click(); await press(1, true);
  ok('a button of the gamepad is taken', (await key('jump', 'pad').innerText()) !== 'A' || /already/.test(await note()), await note());
  ok('and the menu did not go back on it', (await page.locator('.gs-keys').count()) === 1); await press(1, false);
  await page.getByRole('button', { name: 'Swap them' }).click();
  ok('swapped with what had it', (await key('jump', 'pad').innerText()) === 'B' && (await key('use', 'pad').innerText()) === 'A');
  await shut(); await page.evaluate(() => { window.__in.enabled = true; }); await page.keyboard.press('q');
  ok('a prompt names the key', (await text('{key:use}: get in')) === 'F: get in', await text('{key:use}: get in'));
  await page.evaluate(() => { window.__in.enabled = true; window.__pad.buttons[7] = { pressed: true, value: 1 }; window.__in.poll(0.016); });
  ok('and the button, once a gamepad is played with', (await text('{key:use}: get in')) === 'A: get in', await text('{key:use}: get in'));
  await page.evaluate(() => { window.__pad.buttons[7] = { pressed: false, value: 0 }; }); await page.keyboard.press('q');
  ok('and the key again after a key', (await text('{key:use}')) === 'F', await text('{key:use}'));

  await page.reload(); await ready();
  ok('kept over a reload', (await pull('u')) === 1 && (await pull('w')) === 0);
  await open(); await page.getByRole('button', { name: 'Back to how they came' }).click();
  ok('and back to how they came', (await key('drive.go').innerText()) === 'W' && (await key('crouch').innerText()) === 'Z' && (await key('jump', 'pad').innerText()) === 'A' && (await page.evaluate(() => localStorage.getItem('clay.keys'))) === '{}');
  await shut(); ok('W drives again', (await pull('w')) === 1);
} catch (e) { ok('the check ran to its end', false, e.message); } finally { await browser.close(); }
console.log(bad ? `${bad} wrong` : 'all right');
process.exit(bad ? 1 : 0);
