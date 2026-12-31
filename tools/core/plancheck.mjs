// The frame's plan (src/core/frame/plan.ts) runs what is due and nothing else: a made-up walk, each part's runs counted against what it asked for.
import { LOW, NIGHT, PICTURE, Plan, RAIN, SUN } from '../../src/core/frame/plan.ts';
const bad = [], say = (ok, what) => { if (!ok) bad.push(what); }, plan = new Plan(), world = new Float64Array(16), proj = [1, 0, 0, 0, 0, 1.7];
const pose = (x, a) => { world[8] = -Math.sin(a); world[10] = Math.cos(a); world[5] = 1; world[12] = x; };
const rain = plan.part('rain', { needs: RAIN }), far = plan.part('far', { gone: 8 }), turn = plan.part('turn', { turned: 0.05 }), still = plan.part('still', { gone: 0, turned: 0 }), all = plan.part('all', { always: 'a test' }), map = plan.part('map', { always: 'a test', hidden: true });
const slow = [0, 1, 2, 3].map((i) => plan.part(`slow ${i}`, { every: 8 })), made = plan.part('made', { gone: 1e9 }), both = plan.part('both', { needs: SUN | LOW });
const N = new Map(), run = (p, v) => { const d = p.due(v); if (d) N.set(p, (N.get(p) ?? 0) + 1); return d; }, n = (p) => N.get(p) ?? 0; let clash = 0;
for (let f = 0; f < 800; f++) {
  // 200 frames still, 200 walked at 0.1 m, 200 turned at 0.01, 200 under the map
  pose(f < 200 ? 0 : Math.min(f - 199, 200) * 0.1, f < 400 ? 0 : Math.min(f - 399, 200) * 0.01);
  plan.begin(world, proj, (f >= 600 ? 0 : PICTURE) | (f >= 100 && f < 130 ? RAIN : 0) | SUN | (f < 50 ? LOW : 0) | NIGHT);
  for (const p of [rain, far, turn, still, all, map, both]) run(p); run(made, f >> 6); let k = 0; for (const p of slow) k += run(p); if (f > 20 && k > 1) clash++;
}
say(n(rain) === 30, `rain: 30 frames of it, ran ${n(rain)}`); say(n(far) === 3, `every 8 m of 20: 3, ran ${n(far)}`); say(n(turn) >= 33 && n(turn) <= 41, `every 0.05 of 2 in steps of 0.01: 33 to 41, ran ${n(turn)}`);
say(n(still) >= 400 && n(still) <= 402, `only as the eye moves: 401, ran ${n(still)}`); say(n(all) === 600, `always: 600 shown, ran ${n(all)}`); say(n(map) === 800, `under the map too: 800, ran ${n(map)}`); say(n(both) === 50, `sun and low: 50, ran ${n(both)}`);
say(n(made) === 10, `as its version changes: 10, ran ${n(made)}`); for (const p of slow) say(n(p) >= 70 && n(p) <= 80, `every 8 of 600: 75, ran ${n(p)}`); say(!clash, `${clash} frames with two of the slow ones`);
try { plan.part('nothing', {}); say(false, 'a part that says nothing is let in'); } catch { /* right */ }
let t = performance.now(); for (let i = 0; i < 1e6; i++) still.due(); t = performance.now() - t; say(t < 60, `a million askings took ${t.toFixed(0)} ms`);
if (bad.length) { for (const b of bad) console.log(b); process.exitCode = 1; } else console.log(`ok: ${(t).toFixed(1)} ns an asking`);
