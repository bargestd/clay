// The camera shaken and set by areas (src/camera/shake.ts, src/game/kit/cameras.ts; docs/game/kit.md), on its own test page
// (/playground/camera.html), with the game's real physics worker:
//   a crash at speed and coming down off a ramp are felt; driving along does not; a knock does, and with the player's switch off
//   the picture stands while the gamepad is still told; held, nothing moves and the motors stop; a jump down is felt; the areas: in one the
//   camera stands where it was put and turns after the car, out of it it is behind again, in another it is farther back and sees wider;
//   and what it costs a frame.
//   node tools/game/cameracheck.mjs --base=http://localhost:5173/ [--shots=dir] [--q=high]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://localhost:5173/').replace(/\/$/, ''), shots = opt('shots', ''), q = opt('q', 'high');
if (shots) mkdirSync(shots, { recursive: true });
let bad = 0;
const ok = (what, yes, got = '') => { console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}${got === '' ? '' : `: ${got}`}`); if (!yes) bad++; };
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  page.on('pageerror', (e) => ok('no error on the page', false, e.message));
  // (a gamepad of the check's own: what its motors are told)
  await page.addInitScript(() => {
    const told = (window.__motors = []), pad = { connected: true, index: 0, axes: [0, 0, 0, 0], buttons: [], mapping: 'standard', get timestamp() { return performance.now(); },
      vibrationActuator: { playEffect: (_, o) => { told.push(o.strongMagnitude); return Promise.resolve('complete'); }, reset: () => { told.push(-1); return Promise.resolve('complete'); } } };
    navigator.getGamepads = () => [pad];
  });
  await page.goto(`${base}/playground/camera.html?q=${q}`);
  await page.waitForFunction(() => window.__pg?.game.pg.last?.name === 'drive', null, { timeout: 120000, polling: 300 });
  await page.waitForTimeout(2500);
  const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/camera-${n}.png` }); };
  /** how hard it shakes and how far the picture is turned by it, over `secs` */
  const watch = (secs) => page.evaluate(async (secs) => {
    const { shaking, camera } = window.__pg, t0 = performance.now(); let most = 0, turned = 0; const f = shaking.frame.bind(shaking), was = camera.quaternion.clone();
    shaking.frame = (c, dt) => { was.copy(c.quaternion); f(c, dt); turned = Math.max(turned, was.angleTo(c.quaternion)); };
    while (performance.now() - t0 < secs * 1000) { most = Math.max(most, shaking.level); await new Promise(requestAnimationFrame); }
    shaking.frame = f; return { most, turned: (turned * 180) / Math.PI, now: shaking.level };
  }, secs);
  const scene = (name, a = {}) => page.evaluate(([n, a]) => { window.__pg.game.pg.scene(n, a); window.__pg.view.follow(true); }, [name, a]);
  const where = () => page.evaluate(() => { const { camera, game } = window.__pg, v = game.pg.status?.drive, c = camera.position; return { x: c.x, y: c.y, z: c.z, fov: camera.fov, kmh: v ? v.speed * 3.6 : 0 }; });

  let r = await watch(1);
  ok('standing in the car, nothing shakes', r.most === 0 && r.turned < 1e-4, r.most);
  await page.evaluate(() => window.__pg.game.input.keys.add('KeyW'));
  r = await watch(1.2);
  ok('driving along, nothing shakes', r.most === 0, r.most);
  await page.evaluate(() => window.__pg.game.input.keys.clear());

  await page.evaluate(() => { window.__motors.length = 0; window.__pg.shaking.add(1); });
  r = await watch(0.5); await shot('shaken');
  ok('a hard knock turns the picture by a degree or two', r.turned > 0.5 && r.turned < 4, `${r.turned.toFixed(2)} degrees`);
  const motors = await page.evaluate(() => window.__motors.slice());
  ok('and shakes the gamepad', motors.length > 1 && Math.max(...motors) > 0.4, `${motors.length} times, at most ${Math.max(...motors).toFixed(2)}`);
  r = await watch(2);
  ok('and is over', r.now === 0, r.now);
  await page.evaluate(() => window.__pg.shaking.add(1, 60, 19));
  r = await watch(0.3);
  ok('a blast 60 m off is faint', r.most > 0 && r.most < 0.15, r.most.toFixed(3));

  // (the player's own switch)
  await page.evaluate(async () => { const s = await import('/src/game/kit/settings.ts'); s.setSetting('camera.shake', 0); window.__motors.length = 0; window.__pg.shaking.add(1); });
  r = await watch(0.5);
  ok('with the player\'s switch off the picture stands', r.turned < 1e-4 && r.most > 0.5, `${r.turned.toFixed(4)} degrees`);
  ok('and the gamepad still shakes', (await page.evaluate(() => window.__motors.length)) > 1);
  await page.evaluate(async () => { const s = await import('/src/game/kit/settings.ts'); s.setSetting('camera.shake', 1); window.__pg.shaking.add(1); });
  await page.evaluate(() => window.__pg.game.pg.time(1, true));
  await page.waitForTimeout(300);
  r = await watch(0.3);
  ok('held, nothing moves and the motors are still', r.turned < 1e-4 && (await page.evaluate(() => window.__motors.at(-1))) === -1);
  await page.evaluate(() => window.__pg.game.pg.time(1, false));
  await watch(2);

  // felt by the player: flat out into the side of the ramp, then over the ramp and down
  const drive = async (at, secs) => { await scene('drive', { model: 'sedan', ...at }); await page.waitForTimeout(1200); await page.evaluate(() => window.__pg.game.input.keys.add('KeyW')); const o = await watch(secs); await page.evaluate(() => window.__pg.game.input.keys.clear()); return o; };
  r = await drive({ x: -30, z: 12, heading: 90 }, 7);
  ok('a crash at speed is felt', r.most > 0.3 && r.turned > 0.1, `${r.most.toFixed(2)}, ${r.turned.toFixed(2)} degrees`);
  r = await drive({ x: 23, z: -60, heading: 180 }, 9);
  ok('and coming down off a ramp', r.most > 0.05, `${r.most.toFixed(2)}, ${r.turned.toFixed(2)} degrees`);

  // the areas
  await scene('drive', { x: -100, z: 2.5, heading: 90, model: 'sedan' });
  await page.waitForTimeout(1500);
  let a = await where(); await shot('fixed');
  ok('in the area the camera stands where it was put', Math.hypot(a.x + 90, a.y - 5, a.z + 14) < 0.5, `${a.x.toFixed(1)}, ${a.y.toFixed(1)}, ${a.z.toFixed(1)}`);
  ok('and shakes a little all the while', (await watch(0.5)).most > 0.2);
  await page.evaluate(() => window.__pg.game.input.keys.add('KeyW'));
  await page.waitForTimeout(6000);
  await page.evaluate(() => window.__pg.game.input.keys.clear());
  a = await where(); await shot('behind');
  ok('out of it, it is behind the car again', Math.hypot(a.x + 90, a.z + 14) > 20 && Math.abs(a.z - 2.5) < 3, `${a.x.toFixed(1)}, ${a.y.toFixed(1)}, ${a.z.toFixed(1)}`);
  await scene('player', { x: -200, z: 40, heading: 0 });
  await page.waitForTimeout(1500);
  const near = await where();
  await scene('player', { x: 20, z: 20, heading: 0 });
  await page.waitForTimeout(3500);
  const far = await where(); await shot('far');
  ok('the other is farther back and sees wider', far.fov - near.fov > 8 && Math.hypot(far.x - 20, far.z - 20) > 1.6 * Math.hypot(near.x + 200, near.z - 40), `${far.fov.toFixed(0)} degrees against ${near.fov.toFixed(0)}, ${Math.hypot(far.x - 20, far.z - 20).toFixed(1)} m against ${Math.hypot(near.x + 200, near.z - 40).toFixed(1)}`);

  const cost = await page.evaluate(() => {
    const { shaking, camera } = window.__pg, keep = camera.quaternion.clone(), N = 20000, time = (hold) => { shaking.hold(hold); const t = performance.now(); for (let i = 0; i < N; i++) shaking.frame(camera, 1 / 120); return ((performance.now() - t) / N) * 1000; };
    time(0.5); const still = (time(0), time(0)), on = time(1); shaking.hold(0); camera.quaternion.copy(keep); return { still, on };
  });
  ok('a frame of it costs next to nothing', cost.still < 2 && cost.on < 10, `${cost.still.toFixed(2)} us with nothing shaking, ${cost.on.toFixed(2)} us while it does`);
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
