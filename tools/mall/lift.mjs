// The mall's lift, ridden: called, walked into, both ways, its doors and every button; and pictures of it from all sides.
//   node tools/mall/lift.mjs [--q=high] [--out=<folder>] [--base=http://localhost:5411]      (without --out: no pictures)
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, out = arg('out'), b = await launchGpuBrowser(); let bad = 0;
const ok = (c, w) => { console.log(c ? 'ok  ' : 'FAIL', w); if (!c) bad++; }; if (out) mkdirSync(out, { recursive: true });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', (e) => ok(false, `page: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error') ok(false, `console: ${m.text().slice(0, 400)}`); });
  await p.route('**/__world**', (r) => r.abort()); await p.goto(`${arg('base', 'http://localhost:5411')}/playground/mall.html?ui=0&hold=1&dpr=1&q=${arg('q', 'high')}`);
  await p.waitForFunction(() => window.__mall, null, { timeout: 60000 }); await p.evaluate(() => __mall.ready);
  // (along the cinema block: t in from the hall, v along the front; the shaft t -4.6 to -2.3, its doors at v -11.75)
  const M = -11.75, T = (t, v) => [(t - v) * Math.SQRT1_2, (t + v) * Math.SQRT1_2];
  const st = () => p.evaluate(() => { const l = __mall.mall.core.lift_state(); return { at: l[0], low: l[1], up: l[2], speed: l[3], open: !!l[4], z: __mall.state.z, t: (__mall.state.x + __mall.state.y) * Math.SQRT1_2, lit: __mall.mall.core.lift_lit() }; });
  const at = (t, v, turn, pitch, z) => p.evaluate((a) => __mall.stand(...a), [...T(t, v), (turn + 360) % 360, pitch, z]);
  const go = (s) => p.evaluate((s) => { const c = __mall.mall.core, S = __mall.state; for (let i = 0; i < s * 60; i++) { __mall.mall.fronts.move(1 / 60, new Float32Array([S.x, S.y, S.z])); S.z = c.lift_floor(S.x, S.y, S.z); } }, s);
  const step = (t, v) => p.evaluate(([x, y]) => { const S = __mall.state, r = __mall.mall.core.step(S.x, S.y, S.z, x - S.x, y - S.y, 0.3); S.x = r[0]; S.y = r[1]; S.z = r[2]; }, T(t, v));
  const press = (i) => p.evaluate((i) => __mall.mall.core.lift_press(i), i), near = () => p.evaluate(() => __mall.mall.core.lift_near(__mall.state.x, __mall.state.y, __mall.state.z));
  const seen = () => p.evaluate(() => { const c = __mall.mall.core, S = __mall.state, got = new Set(); for (let h = 0; h < 360; h += 0.5) for (let q = -40; q <= 40; q += 0.5) { const a = h * Math.PI / 180, e = q * Math.PI / 180, i = c.lift_aim(S.x, S.y, S.z + 1.65, Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)); if (i >= 0) got.add(i); } return [...got].sort().join(' '); });
  const shot = async (n) => { if (!out) return; await p.evaluate(() => { __mall.draw(2); }); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 90 }); };

  await at(-7.2, M, 45, 0, 0); await go(0.2); await shot('01-shut'); const s0 = await st();
  await at(-5.9, M, 45, 0, 0); await step(-3.4, M); ok((await st()).t < -4.8, 'shut doors stop one'); await at(-5.9, M, 45, 0, 0);
  ok(await near() === 0, 'E at the doors calls it'); ok(await seen() === '0', 'only the call button can be pressed from outside'); await press(0); await go(0.25); await shot('02-called'); await go(2.2); await shot('03-open');
  await at(-5.2, -10.9, 45, -14, 0); await shot('04-call-plate');
  // held for who stands between
  await at(-4.65, M, 45, 0, 0); await go(9); ok((await st()).open, 'the doors wait for one who stands between them');
  await at(-5.9, M, 45, 0, 0); await step(-3.4, M); ok((await st()).t > -3.6, 'one walks in');
  await at(-3.3, -11.9, 225, 0, s0.at); await go(0.1); await shot('05-out-from-inside'); ok(await near() === 3, 'E inside goes to the other floor');
  await at(-3.55, -12.1, 190, -8, s0.at); await shot('06-board'); ok(await seen() === '2 3 4 5 6', `all five buttons of the board can be looked at and pressed (${await seen()})`);
  await press(5); await go(2.5); ok(!(await st()).open, 'the close button shuts it'); await press(4); await go(0.5); ok((await st()).open, 'the open button opens it');
  await press(6); await go(0.1); ok((await st()).lit & 64, 'the alarm lights'); await press(3); await go(3.6); await shot('07-riding-board');
  let a = await st(); ok(a.z === a.at && a.at > s0.at + 0.1 && a.at < a.up, 'one is carried up with it'); ok(!a.open, 'its doors are shut on the way');
  await step(-6.2, M); ok((await st()).t > -4.7, 'one cannot walk out between floors');
  await at(-3.4, M, 225, 0, a.z); await shot('08-riding-doors'); await at(-3.6, M, 45, 5, a.z); await shot('09-riding-back'); await at(-3.4, M, 45, 70, a.z); await shot('10-ceiling'); await at(-3.4, M, 225, -50, a.z); await shot('11-floor');
  await go(6.5); a = await st(); ok(a.z === a.up && a.at === a.up, 'it stops level upstairs'); await at(-3.4, M, 225, 0, a.up); await go(1); await shot('12-upstairs-open'); await step(-6.2, M); ok((await st()).t < -5.9, 'one walks out');
  await at(-7.4, M, 45, 0, a.up); await shot('13-from-upstairs'); await go(8); await shot('14-upstairs-shut');
  // the ground floor's doors stay shut while it stands upstairs
  await at(-5.9, M, 45, 0, 0); await go(0.5); await step(-3.4, M); ok((await st()).t < -4.8, 'the empty shaft cannot be walked into from below');
  await at(-7.6, M, 45, 0, 0); await press(0); await go(3); await shot('15-coming-down'); await go(8); a = await st(); ok(a.at === a.low, 'it comes down when called');
  await at(-5.9, M, 45, 0, a.up); await go(12); await step(-3.4, M); ok((await st()).t < -4.8, 'nor from above');
  // and down again
  await press(1); for (let i = 0; i < 24 && !((a = await st()).open && a.at === a.up); i++) await go(0.5); await go(1); await step(-3.4, M); ok((await st()).t > -3.6, 'one walks in upstairs'); await press(2); await go(14); a = await st(); ok(a.z === a.low && a.at === a.low, 'and it carries one down');
  // its sides and what a rail's end looks like
  await at(-3.4, M, 135, -25, a.low); await shot('16-side'); await at(-3.4, M, 315, -25, a.low); await shot('17-other-side');
  ok(await p.evaluate(() => __mall.mall.core.lift_aim(0, 0, 0, 1, 0, 0)) === -1, 'no button far off');
} finally { await b.close(); }
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
