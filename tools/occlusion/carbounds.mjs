// The room Quality.lifeCull gives a vehicle (wasm/accra-sim/src/cull.rs `sizes`: its packed length, width and height and a little), against the
// real thing: every vertex of every level of every model. One that stands out farther could be left undrawn while a bit of it shows.
//   node tools/occlusion/carbounds.mjs [--all]          exit 1: a model needs more room than it is given
import { readFileSync } from 'node:fs';

const DIR = new URL('../../public/data/v1/npc/', import.meta.url), P = JSON.parse(readFileSync(new URL('vehicles.json', DIR), 'utf8'));
const files = {}, file = (n) => (files[n] ??= readFileSync(new URL(n, DIR)));
/** how far the vertices of a level reach: ahead or behind, to a side, up, and under the ground */
const reach = (b, L, size) => {
  const r = [0, 0, -1e9, 0];
  for (let i = 0, o = L.v; i < L.nv; i++, o += size) {
    r[0] = Math.max(r[0], Math.abs(b.readFloatLE(o))); r[1] = Math.max(r[1], Math.abs(b.readFloatLE(o + 8)));
    r[2] = Math.max(r[2], b.readFloatLE(o + 4)); r[3] = Math.max(r[3], -b.readFloatLE(o + 4));
  }
  return r;
};
const near = P.vertex0 ?? P.vertex, most = [0, 0, 0, 0], WHAT = ['long', 'wide', 'high', 'deep'];
let short = 0, levels = 0;
for (const m of P.models) {
  const moto = !['sedan', 'hatch', 'suv', 'pickup', 'trotro', 'truck', 'bus'].includes(m.role), all = [['near', file(m.lods[0].f ? P.near_c : 'vehicles0.bin'), m.lods[0], near]];
  if (m.g) all.push(["the game's near", file(P.near_g), m.g, near]);
  m.lods.slice(1).forEach((L, k) => all.push([k ? 'far' : 'middle', file('vehicles.bin'), L, P.vertex]));
  // (as src/npc/assets.ts hands the sizes on: a car's width without its mirrors, a motorbike's whole; cull.rs undoes the one for both)
  const room = [m.len / 2 + 0.2, (moto ? m.wid / 0.84 : m.wid) / 2 + 0.1, m.hgt + (moto ? 0.65 : 0.3), 0.1], bare = [m.len / 2, m.wid / 2, m.hgt, 0];
  for (const [name, b, L, size] of all) {
    const r = reach(b, L, size), out = r.map((v, k) => v - room[k]);
    levels++;
    r.forEach((v, k) => { most[k] = Math.max(most[k], v - bare[k] - (moto && k === 2 ? 0.35 : 0)); });
    const bad = out.map((v, k) => (v > 0 ? `${v.toFixed(3)} m too ${WHAT[k]}` : null)).filter(Boolean);
    short += bad.length > 0;
    if (bad.length || process.argv.includes('--all')) console.log(`${m.name.padEnd(28)} ${name.padEnd(16)} ${bad.length ? bad.join(', ') : r.map((v, k) => `${WHAT[k]} ${v.toFixed(2)} of ${room[k].toFixed(2)}`).join('  ')}`);
  }
}
/** Who rides the beaches' quads sits up over them, and is none of the quad's own model (src/npc/rider.ts): every vertex of both, at every level, and of the
 *  light cards of their hair, as the shader seats them (src/npc/driver.ts lDrvSkinM: seven turns of the bars, the head turned about), at the largest
 *  they are drawn. In the quad's frame: ahead, up, to the side */
const quad = P.models.find((m) => m.quad), RIDDEN = 0.3;             // (cull.rs `ridden`: so much on top of a motorbike's)
if (quad) {
  const H = JSON.parse(readFileSync(new URL('humans/index.json', DIR), 'utf8')), poses = file('riders.bin'), hair = JSON.parse(readFileSync(new URL('hair2.json', DIR), 'utf8'));
  // (src/npc/rider.ts RIDERS, STYLE; the tallest a man and a woman are: driver.ts D.z)
  const WHO = [['man-1.w.unisex-tee-crew.men-shorts-baggy', 3, 1.07], ['woman.w.unisex-vest.women-shorts-denim', 9, 1.01]];
  const [sx, sy, sz] = quad.quad.saddle, room = [quad.len / 2 + 0.2, quad.hgt + 0.65 + RIDDEN, quad.wid / 0.84 / 2 + 0.1], out = [0, 0, 0];
  const row = (k, t, b, r) => { const o = ((k * 7 + t) * 55 + b * 3 + r) * 16; return [0, 4, 8, 12].map((d) => poses.readFloatLE(o + d)); };
  WHO.forEach(([name, style, tall], k) => {
    const o = H.outfits.find((x) => x.file === name), parts = [];
    for (const l of [0, 1, 2]) {
      const b = file(`humans/${name}${l ? '' : '.0'}.bin`), L = o.lods[l], at = L.v + L.nv * 17;       // (assets.ts HUMAN_PLANES: place 12, hair 2, normal 3, then bones 4, weights 4)
      parts.push([L.nv, (i) => [0, 4, 8].map((d) => b.readFloatLE(L.v + i * 12 + d)), (i, j) => [b[at + i * 4 + j], b[at + L.nv * 4 + i * 4 + j] / 255]]);
    }
    const s = hair.slots.find((x) => x.slot === style), hb = file('hair2.bin');
    parts.push([s.vertices, (i) => [0, 4, 8].map((d) => hb.readFloatLE(s.vbyte + i * 12 + d)), (i, j) => (j ? [0, 0] : [4, 1])]);
    const joint = [0, 1, 2, 3, 4, 5, 6].map((t) => row(k, t, 18, 0));
    for (let t = 0; t < 7; t++) {
      const M = Array.from({ length: 18 }, (_, b) => [0, 1, 2].map((r) => row(k, t, b, r)));
      for (const [n, pos, bone] of parts) for (let i = 0; i < n; i++) {
        const v = pos(i), w = [0, 0, 0];
        for (let j = 0; j < 4; j++) {
          const [b, a] = bone(i, j);
          if (a > 0) { const m = M[b < 18 ? b : b < 33 ? 7 : 10]; for (let r = 0; r < 3; r++) w[r] += a * (m[r][0] * v[0] + m[r][1] * v[1] + m[r][2] * v[2] + m[r][3]); }
        }
        // (the head's idle turn: at most 0.07 rad of a nod about its joint, and round: a circle about it)
        const q = joint[t], up = w[1] > q[1] ? Math.hypot(w[0] - q[0], w[2] - q[2]) : 0, high = w[1] + 0.07 * up;
        out[0] = Math.max(out[0], Math.abs(sx + Math.max(w[2], up ? q[2] + up : -9) * tall), Math.abs(sx + w[2] * tall));
        out[1] = Math.max(out[1], sy + high * tall);
        out[2] = Math.max(out[2], Math.abs(sz) + Math.max(Math.abs(w[0]), up ? Math.abs(q[0]) + up : 0) * tall);
      }
    }
  });
  const bad = out.some((v, c) => v > room[c]);
  short += bad;
  levels += 6;
  console.log(`who rides a quad: ${['ahead', 'up', 'to a side'].map((w, c) => `${out[c].toFixed(2)} of ${room[c].toFixed(2)} m ${w}`).join(', ')}${bad ? ': NOT inside its room' : ''}`);
}
console.log(`${P.models.length} models, ${levels} levels: ${short ? `${short} need more room` : 'each inside its room'}; past the packed size at most ${most.map((v, k) => `${v.toFixed(2)} m ${WHAT[k]}`).join(', ')} (a motorbike's height less 0.35 m)`);
process.exit(short ? 1 : 0);
