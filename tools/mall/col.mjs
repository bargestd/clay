// The mall for the game's physics: its floors, walls, fittings and rails as the core makes them (wasm/accra-mall src/solid.rs), written as the collision of the
// doors' landmark (public/data/v1/landmarks/accra-mall-doors-col.glb, src/gen/collide.ts).
//   node tools/mall/col.mjs      after any change to the mall's plan or what stands in its shops; needs the playground's server (--base=)
import fs from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://localhost:5411', b = await launchGpuBrowser();
let floors, walls;
try {
  const p = await b.newPage(); await p.route('**/__world**', (r) => r.abort());
  await p.goto(`${base}/playground/mall.html?ui=0&hold=1&q=low`); await p.waitForFunction(() => window.__mall?.mall, null, { timeout: 60000 }); await p.evaluate(() => window.__mall.ready);
  [floors, walls] = await p.evaluate(() => [Array.from(__mall.mall.core.collide_floors()), Array.from(__mall.mall.core.collide_walls())]);
} finally { await b.close(); }
// (a corner once: the physics welds nothing)
const parts = [['op_render_00ff00', floors], ['op_render_ff0000', walls]].map(([name, v]) => {
  const ids = new Map(), pos = [], nrm = [], idx = [];
  for (let t = 0; t < v.length; t += 9) {
    const q = [0, 3, 6].map((o) => [0, 1, 2].map((k) => Math.round(v[t + o + k] * 1000) / 1000)), [a, c, d] = q, u = c.map((x, k) => x - a[k]), w = d.map((x, k) => x - a[k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); if (l < 1e-6) continue;
    for (const r of q) { const key = `${r},${n.map((x) => Math.round(x / l * 20))}`; let i = ids.get(key); if (i === undefined) { i = pos.length / 3; ids.set(key, i); pos.push(...r); nrm.push(...n.map((x) => x / l)); } idx.push(i); }
  }
  return { name, pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx) };
});
const bin = [], views = [], accessors = []; let at = 0;
const add = (a, type, target, extra = {}) => { const buf = Buffer.from(a.buffer, a.byteOffset, a.byteLength); views.push({ buffer: 0, byteOffset: at, byteLength: buf.length, target }); accessors.push({ bufferView: views.length - 1, componentType: a instanceof Uint32Array ? 5125 : 5126, count: a.length / (type === 'VEC3' ? 3 : 1), type, ...extra }); bin.push(buf); at += buf.length; return accessors.length - 1; };
const ends = (p, f) => [0, 1, 2].map((k) => { let m = p[k]; for (let i = k; i < p.length; i += 3) m = f(m, p[i]); return m; });
const primitives = parts.map((p, i) => ({ attributes: { POSITION: add(p.pos, 'VEC3', 34962, { min: ends(p.pos, Math.min), max: ends(p.pos, Math.max) }), NORMAL: add(p.nrm, 'VEC3', 34962) }, indices: add(p.idx, 'SCALAR', 34963), material: i }));
let json = JSON.stringify({ asset: { version: '2.0', generator: 'tools/mall/col.mjs' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'col_mall' }], meshes: [{ primitives }], materials: parts.map((p) => ({ name: p.name })), buffers: [{ byteLength: at }], bufferViews: views, accessors });
json += ' '.repeat((4 - (json.length % 4)) % 4);
const head = Buffer.alloc(20); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + at, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16);
const two = Buffer.alloc(8); two.writeUInt32LE(at, 0); two.write('BIN\0', 4);
fs.writeFileSync('public/data/v1/landmarks/accra-mall-doors-col.glb', Buffer.concat([head, Buffer.from(json), two, ...bin]));
console.log(parts.map((p) => `${p.name}: ${p.idx.length / 3} triangles`).join(', '), `${Math.round(at / 1024)} KB`);
