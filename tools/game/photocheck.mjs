// Photo mode (src/camera/photo.ts; docs/game/kit.md), on a playground with a car: node tools/game/photocheck.mjs [--base=http://localhost:5173] [--shots=DIR]
// From the pause menu: the view does not jump, everything but its bar goes, the game stands still, the camera flies and is held by its leash and by
// the ground, lens and tilt, the picture saved is the one on the screen; and out of it all is as it was.
import { launchGpuBrowser } from '../lib.mjs';
const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, base = arg('base', 'http://localhost:5173'), shots = arg('shots', '');
let bad = 0;
const ok = (what, yes, note = '') => { console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}${note === '' ? '' : `: ${note}`}`); if (!yes) bad++; };
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => ok('no error', false, e.message));
  await page.addInitScript(() => {
    const pad = (window.__pad = { connected: false, id: 'Xbox pad', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), mapping: 'standard', get timestamp() { return performance.now(); } });
    navigator.getGamepads = () => (pad.connected ? [pad] : [null]);
  });
  await page.goto(`${base}/playground/camera.html?q=low`); await page.waitForFunction(() => window.__pg?.game.pg.last?.name === 'drive', null, { timeout: 60000, polling: 300 }); await page.waitForTimeout(1500);
  const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/photo-${n}.png` }); };
  const pose = () => page.evaluate(() => { const c = window.__pg.camera; return { p: c.position.toArray(), q: c.quaternion.toArray(), fov: c.fov }; });
  const far = (a, b) => Math.hypot(...a.p.map((v, i) => v - b.p[i])), turned = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.q.reduce((s, v, i) => s + v * b.q[i], 0))));
  const hold = async (k, ms) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); await page.waitForTimeout(60); };
  const open = async () => { await page.evaluate(() => window.__pg.game.kit.show('pause')); await page.waitForTimeout(150); const a = await pose(); await page.getByRole('button', { name: 'Photo mode' }).click(); await page.locator('.gs-photo').waitFor(); await page.waitForTimeout(150); return a; };

  const was = await open(), at = await pose(); await shot('open');
  ok('the view does not jump', far(was, at) < 0.01 && turned(was, at) < 0.002 && was.fov === at.fov, `${far(was, at).toFixed(3)} m`);
  ok('only the picture and its bar are seen', await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => getComputedStyle(e).visibility === 'visible' && !e.closest('.gs-photo') && e.id !== 'pg-view').length) === 0);
  ok('the game stands still', await page.evaluate(() => window.__pg.game.pg.paused));
  await hold('w', 400); const on = await pose(); ok('it flies', far(at, on) > 0.8 && far(at, on) < 4, `${far(at, on).toFixed(1)} m in 0.4 s`);
  await page.keyboard.down('Shift'); await hold('s', 4000); await page.keyboard.up('Shift'); const end = await pose(); ok('no farther than its leash', Math.abs(far(at, end) - 30) < 0.2, `${far(at, end).toFixed(1)} m`);
  await page.keyboard.down('Shift'); await hold('q', 2500); await page.keyboard.up('Shift'); const low = await pose(); ok('nor into the ground', low.p[1] > 0.25 && low.p[1] < 1.5, `${low.p[1].toFixed(2)} m up`);
  await page.mouse.move(500, 300); await page.mouse.down(); await page.mouse.move(620, 300, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(80); ok('a drag looks round', turned(low, await pose()) > 0.1 && far(low, await pose()) < 0.01);
  await page.mouse.wheel(0, -400); await page.waitForTimeout(80); ok('the wheel is the lens', (await pose()).fov < at.fov - 5, (await pose()).fov.toFixed(0));
  await page.locator('.gs-photo input').nth(1).focus(); for (let k = 0; k < 10; k++) await page.keyboard.press('ArrowRight'); await page.waitForTimeout(80); ok('the slider tilts it', await page.evaluate(() => Math.abs(Math.abs(window.__pg.camera.rotation.z) - Math.PI / 18) < 0.01)); await shot('tilted');
  await page.evaluate(() => document.activeElement.blur());
  const saved = page.waitForEvent('download'); await page.keyboard.press('Enter'); const name = (await saved).suggestedFilename(); ok('Enter saves it', /^Playground \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\.png$/.test(name), name);
  // (the same picture as the screen's, away from the bar)
  await page.waitForTimeout(500);   // (the flash over)
  const shown = (await page.screenshot({ clip: { x: 0, y: 0, width: await page.evaluate(() => document.getElementById('pg-view').clientWidth), height: 600 } })).toString('base64');
  const off = await page.evaluate(async (b64) => {
    const last = window.__pg.game.kit.shooting.last, a = await createImageBitmap(last.blob), b = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const px = (i, h) => { const c = new OffscreenCanvas(160, 75).getContext('2d'); c.drawImage(i, 0, 0, i.width, h, 0, 0, 160, 75); return c.getImageData(0, 0, 160, 75).data; }, p = px(a, a.height * 600 / 800), q = px(b, b.height);
    let d = 0; for (let i = 0; i < p.length; i++) d += Math.abs(p[i] - q[i]); return { d: d / p.length, size: `${last.w} x ${last.h}`, kinds: new Set(p).size };
  }, shown);
  ok('and it is what was on the screen', off.d < 4 && off.kinds > 20, `${off.d.toFixed(2)} of 255 apart, ${off.size}`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  ok('Esc: paused again', await page.locator('.gs-hold').count() === 1 && await page.locator('.gs-photo').count() === 0 && await page.evaluate(() => window.__pg.game.pg.paused && !document.body.classList.contains('photo')));
  // (this page's Esc is not joined to the menus)
  await page.evaluate(() => window.__pg.game.kit.closeMenus()); await page.waitForTimeout(400); const back = await pose();
  ok('and the view and the game as they were', far(was, back) < 0.3 && turned(was, back) < 0.03 && Math.abs(back.fov - was.fov) < 0.5 && await page.evaluate(() => !window.__pg.game.pg.paused && window.__pg.game.follows), `${far(was, back).toFixed(2)} m, ${turned(was, back).toFixed(3)}, lens ${was.fov} ${back.fov}, ${await page.evaluate(() => `${window.__pg.game.pg.paused} ${window.__pg.game.follows}`)}`);

  // a gamepad: its stick flies, A saves, B leaves, and the B that left does not leave the menu too
  await open(); await page.evaluate(() => { window.__pad.connected = true; dispatchEvent(new Event('gamepadconnected')); window.__pad.axes[0] = 1; }); await page.waitForTimeout(300); const g = await pose(); await page.evaluate(() => { window.__pad.axes[0] = 0; });
  ok('a stick flies it', far(was, g) > 0.3, `${far(was, g).toFixed(1)} m`);
  const two = page.waitForEvent('download'); await page.evaluate(() => { window.__pad.buttons[0].pressed = true; }); await two; await page.evaluate(() => { window.__pad.buttons[0].pressed = false; }); ok('A saves', true);
  await page.waitForTimeout(100); await page.evaluate(() => { window.__pad.buttons[1] = { pressed: true, value: 1 }; }); await page.waitForTimeout(400);
  ok('B leaves it, and not the menu', await page.locator('.gs-photo').count() === 0 && await page.locator('.gs-hold').count() === 1);
} catch (e) { ok('the check ran to its end', false, e.message); } finally { await browser.close(); }
console.log(bad ? `${bad} wrong` : 'all right'); process.exit(bad ? 1 : 0);
