// Where a train stands and how it is drawn, in Rust (wasm/accra-train stand.rs), against the TypeScript it replaced (src/rail/pesa.ts until 29 Dec 2026, its maths
// kept here with three's own classes): random trains, eyes, doors and lamps, every number the GPU is given compared as the GPU holds it; then both timed.
//   node tools/train/standcheck.mjs
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import init, * as K from '../../src/wasm/train/accra_train.js';
const mem = (await init({ module_or_path: readFileSync(new URL('../../src/wasm/train/accra_train_bg.wasm', import.meta.url)) })).memory;
const BOGIE = 16.82, NOSE = 21.87, WHEEL = 0.39, V = () => new THREE.Vector3(), _f = V(), _r = V(), _u = V(), _p = V(), _m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), near = [18, 55, 220, 3500];
const frame = (pos, to) => { _f.subVectors(to, pos).normalize(); _r.crossVectors(_f, up).normalize(); _u.crossVectors(_r, _f); return _m.makeBasis(_f, _u, _r).setPosition(pos); };
const off = (a, b, c) => { _f.subVectors(b, a); const l = _f.length(), u = Math.min(NOSE, Math.max(0, _p.subVectors(c, a).dot(_f) / l)); return _p.copy(a).addScaledVector(_f, u / l).distanceTo(c); };
const level = (d) => (d < near[0] ? 0 : d < near[1] ? 1 : d < near[2] ? 2 : d < near[3] ? 3 : -1), out = new Float32Array(124), W = 32;
function was(q, P, e) {
  const joint = P[1], turn = (q.s / WHEEL) % (Math.PI * 2);
  for (let k = 0; k < 2; k++) {
    const sign = k ? -1 : 1, b = P[1 + sign], far = off(joint, b, e); let l = level(far); if (l > 1 && q.modelled && off(joint, P[1 - sign], e) < 4.5) l = 1;
    const leads = sign === q.way, D = q.doors, o = k * 8, a = D[o + 6], c = D[o + 7], mode = k + (q.lamps ? (leads ? 2 : 4) : 0) + (q.saloon ? 8 : 0) + (a === 1 ? 16 : a === 2 ? 64 : 0) + (c === 1 ? 32 : c === 2 ? 128 : 0);
    out.set(frame(joint, b).elements, k * W); out.set([l, far, D[o], D[o + 1], q.cab === k && q.wipe ? 0.5 - 0.5 * Math.cos(q.wipe * Math.PI * 2) : 0, mode + 256 * Math.round(D[o + 2] * 127) + 32768 * Math.round(D[o + 3] * 127), mode, Math.round(D[o + 4] * 127) + 128 * Math.round(D[o + 5] * 127), _p.set(19.4, 2.4, 0).applyMatrix4(_m).distanceTo(e), D[o + 2], D[o + 3], D[o + 4], q.lamps ? (leads ? (q.high ? 2 : 1) : 3) : 0], k * W + 16);
  }
  for (let k = 0; k < 3; k++) { const l = level(P[k].distanceTo(e)); out.set(frame(P[k], P[3 + k]).elements, 64 + 20 * k); out[80 + 20 * k] = l; out[81 + 20 * k] = turn; }
}
const S = new K.TrainStand(...near), R = Math.random, got = new Float32Array(124); let numbers = 0;
const make = () => { const x = 3e4 * (R() - 0.5), z = 3e4 * (R() - 0.5), y = 60 * R(), h = 7 * R(), at = (s) => new THREE.Vector3(x + s * Math.cos(h) + 0.0006 * s * s, y + 0.01 * s, z + s * Math.sin(h)), P = [-BOGIE, 0, BOGIE, 1.2 - BOGIE, 1.2, BOGIE + 1.2].map(at), r = [2, 20, 100, 4000][(4 * R()) | 0];
  return [{ s: 5000 * (R() - 0.5), way: R() < 0.5 ? 1 : -1, cab: (3 * R() | 0) - 1, wipe: R() < 0.3 ? 0 : R(), lamps: R() < 0.7, high: R() < 0.5, saloon: R() < 0.5, modelled: R() < 0.8, doors: Float32Array.from({ length: 16 }, (_, i) => (i % 8 > 5 ? (3 * R()) | 0 : R() < 0.3 ? 0 : R() < 0.5 ? 1 : R())) }, P, new THREE.Vector3(x + r * (R() - 0.5), y + 0.3 * r * R(), z + r * (R() - 0.5))]; };
function is(q, P, e) { const i = new Float64Array(mem.buffer, S.input(), 74); i.fill(0, 42); for (let k = 0; k < 6; k++) { const p = P[k]; i[3 * k] = p.x; i[3 * k + 1] = p.y; i[3 * k + 2] = p.z; } i[18] = e.x; i[19] = e.y; i[20] = e.z; i[21] = q.s; i[22] = q.way; i[23] = q.cab; i[24] = q.wipe; i[25] = (q.lamps ? 1 : 0) + (q.high ? 2 : 0) + (q.saloon ? 4 : 0) + (q.modelled ? 8 : 0); i.set(q.doors, 26); S.step(); }
for (let n = 0; n < 20000; n++) { const a = make(); was(...a); is(...a); got.set(new Float32Array(mem.buffer, S.cars(), 64)); got.set(new Float32Array(mem.buffer, S.bogies(), 60), 64); for (let i = 0; i < 124; i++) { if (i < 64 ? i % 32 > 28 : (i - 64) % 20 > 17) continue; numbers++; if (out[i] !== got[i]) throw new Error(`train ${n}, number ${i}: ${out[i]} was, ${got[i]} is`); } }
console.log(`the same, bit for bit: 20,000 trains, ${numbers.toLocaleString()} numbers`);
const set = Array.from({ length: 256 }, make), time = (f) => { const t = performance.now(); for (let n = 0; n < 200000; n++) f(...set[n & 255]); return (performance.now() - t) / 200; }, t = [[], []]; for (let k = 0; k < 7; k++) { t[0].push(time(was)); t[1].push(time(is)); }
console.log(`a train a frame: ${t.map((a) => a.sort((x, y) => x - y)[3].toFixed(3)).join(' -> ')} us`);
