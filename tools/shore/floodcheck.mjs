// Each kind of open boat holed, in numbers (wasm/accra-shore boats.rs with the hulls of wasm/accra-sea craft_table.rs `floods`): that she
// floats as she is drawn when nothing is wrong, what a hole does to her loaded and light, and that her holes' edges lie on her side.
//   node tools/shore/floodcheck.mjs
import fs from 'node:fs';
const root = new URL('../../', import.meta.url), at = (p) => new URL(p, root);
const sea = await import(at('src/wasm/sea/accra_sea.js')), shore = await import(at('src/wasm/shore/accra_shore.js'));
sea.initSync({ module: fs.readFileSync(at('src/wasm/sea/accra_sea_bg.wasm')) });
const mem = shore.initSync({ module: fs.readFileSync(at('src/wasm/shore/accra_shore_bg.wasm')) }).memory;
const KINDS = { 'dugout': [5, 40], '14 m canoe': [0, 400], 'large canoe': [6, 900], 'purse-seiner': [7, 1600], 'fishing boat': [8, 500] }, HOW = ['whole', 'filling', 'wallows', 'going down', 'sunk'];
const pack = new sea.CraftPack(new Uint8Array(fs.readFileSync(at('public/textures/craft.bin'))));
let bad = 0;
for (const [name, [kind, usual]] of Object.entries(KINDS)) {
  const hull = sea.craftFloods(kind, usual, 29), moored = sea.craftNumbers(kind)[2];
  const run = (load, holes, most = 400, age = 0.4) => {
    const b = new shore.Boats();
    b.hull(kind, hull);
    b.set(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 100, -moored, 50, 1, kind, 1, load, age, 1, 0, 0, 8, moored]), new Float32Array(holes), false);
    let t = 0;
    for (; t < most; t += 1 / 30) { b.step(1 / 30, t, 100, 50, 0, 1); if (b.how(0)[0] === 4) break; }
    return { b, t, how: b.how(0) };
  };
  const say = ({ t, how }) => `${HOW[how[0]]}, ${how[1].toFixed(2)} m3 (${Math.round(how[3] * 100)}%) in her, ${how[4].toFixed(2)} m lower${how[0] === 4 ? `, after ${t.toFixed(0)} s` : ''}`;
  const whole = run(usual, [], 40);
  console.log(`${name}: ${say(whole)}`);
  if (whole.how[0] || Math.abs(whole.how[4]) > 0.02) { bad++; console.log('  NOT as she is drawn'); }
  const hole = [0, 0.4, 0.9, 0.12, 1.6, 1, 3];
  for (const [what, load, age] of [['light', 0, 0.2], ['as usual', usual, 0.4], ['heavy and old', usual * 4, 1]]) console.log(`  ${what}, an axe's hole: ${say(run(load, hole, 900, age))}`);
  // the edges of holes all round her against her near model: how far off the nearest of her triangles their outer corners are
  const m = pack.make(kind, 0, 0, false, false), p = m.places(), kit = m.kit(), ix = m.indices(), near = (q) => {
    let d = 9;
    for (let i = 0; i < ix.length; i += 3) {
      const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]].map((k) => [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]]);
      if (Math.min(a[0], b[0], c[0]) > q[0] + d || Math.max(a[0], b[0], c[0]) < q[0] - d) continue;
      const u = b.map((v, e) => v - a[e]), w = c.map((v, e) => v - a[e]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
      if (l < 1e-9) continue;
      const r = q.map((v, e) => v - a[e]), h = r.reduce((s, v, e) => s + v * n[e], 0) / l;
      if (Math.abs(h) >= d) continue;
      const uu = u.reduce((s, v) => s + v * v, 0), ww = w.reduce((s, v) => s + v * v, 0), uw = u.reduce((s, v, e) => s + v * w[e], 0), ru = r.reduce((s, v, e) => s + v * u[e], 0), rw = r.reduce((s, v, e) => s + v * w[e], 0), k = uu * ww - uw * uw, s = (ww * ru - uw * rw) / k, t = (uu * rw - uw * ru) / k;
      if (s < -0.05 || t < -0.05 || s + t > 1.05) continue;
      d = Math.abs(h);
    }
    return d;
  };
  let most = 0, sum = 0, count = 0, where = '';
  for (const along of [0.12, 0.3, 0.5, 0.7, 0.9]) for (const a of [0.35, 0.8, 1.2, 2.2]) {
    const { b } = run(usual, [0, along, a, 0.12, 1.6, 1, 3], 0.05), n = b.rims(0), F = new Float32Array(mem.buffer, b.read(), n * 3);
    // (the outer corners are at the first of each first triangle, a quarter of the way to her inside outside of her: the edge itself is asked by `spot`)
    const s = b.spot(kind, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), along, a), d = near(s.slice(0, 3));
    if (!n || !F.every(Number.isFinite)) { bad++; console.log('  no edge', along, a); }
    if (d > most) { most = d; where = `${along} along, ${a} round`; }
    sum += d; count++;
  }
  console.log(`  her side as the holes know it against her model: ${(sum / count * 100).toFixed(1)} cm off, at most ${(most * 100).toFixed(1)} (${where})`);
  if (most > 0.08) bad++;
}
console.log(bad ? `${bad} wrong` : 'all well');
process.exitCode = bad ? 1 : 0;
