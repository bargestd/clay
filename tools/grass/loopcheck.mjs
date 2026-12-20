// The grass worker's Rust (a frame's culling and plants, the ground classes, meshes, the turf map) against an earlier
// build of it: the same inputs to both, the answers compared number for number, then each timed in turn. Nothing of the
// game runs: the module alone, in Node.
//   node tools/grass/loopcheck.mjs <folder of the earlier src/wasm/grass> [--rounds=5]
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import * as THREE from 'three';
const OLD = resolve(process.argv[2]), NEW = new URL('../../src/wasm/grass', import.meta.url).pathname, ROUNDS = +(process.argv.find((a) => a.startsWith('--rounds='))?.slice(9) ?? 5);
const load = async (d) => { const m = await import(pathToFileURL(`${d}/accra_grass.js`)); const w = await m.default({ module_or_path: readFileSync(`${d}/accra_grass_bg.wasm`) }); return { ...m, memory: w.memory }; };
const A = await load(OLD), B = await load(NEW), med = (l) => l.sort((x, y) => x - y)[l.length >> 1];
let bad = 0;
const same = (name, a, b) => { let n = a.length === b.length ? 0 : 1; for (let i = 0; !n && i < a.length; i++) if (!Object.is(a[i], b[i])) n++; if (n) { bad++; console.log(`  DIFFERENT ${name}: ${a.length} / ${b.length}`); } };
let seed = 7; const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
// ground: 12 km in 10 m cells, in lumps; forty road strips of grass; three mown patches
const W = 1200, H = 1200, cls = new Uint8Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = Math.sin(i / 9) * Math.sin(j / 7) + Math.sin((i + j) / 23); cls[j * W + i] = v > 0.5 ? 2 : v > 0.1 ? 4 : v > -0.4 ? 3 : 1; }
const meshes = Array.from({ length: 40 }, () => { const x = rnd() * 600 - 300, z = rnd() * 600 - 300, n = 300, pos = new Float32Array(n * 9), a = rnd() * 6; for (let t = 0; t < n; t++) { const u = t * 1.5, p = [[u, 0], [u + 3, 0], [u, 4]]; p.forEach(([k, l], c) => pos.set([x + k * Math.cos(a) - l * Math.sin(a), 0, z + k * Math.sin(a) + l * Math.cos(a)], (t * 3 + c) * 3)); } return pos; });
const I = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const ring = (x, z, r, n) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832, k = r * (0.8 + 0.2 * Math.sin(3 * a)); return [x + k * Math.cos(a), z + k * Math.sin(a)]; });
const R = [ring(0, 0, 60, 48), ring(90, 40, 25, 24), ring(-80, -90, 40, 64)], pts = Float32Array.from(R.flat(2)), start = Uint32Array.from([0, 48, 72, 136]);
const ga = new A.Grass(), gb = new B.Grass(), one = (g) => { g.set_classes(cls, W, H, -6000, 6000, 0b11100, 0b10100); meshes.forEach((p, k) => g.add_mesh(k + 1, p, new Uint32Array(0), new Uint8Array(p.length / 3).fill(11), new Uint8Array(0), I)); g.set_mown(pts, start); };
one(ga); one(gb);
// the rings as the game lays them at 350 m, High: wild, new growth, mown
const rings = []; let inner = -1; const add = (t, to, from, mown) => { rings.push([t, Math.ceil((to + t * 0.71) / t) * t, inner, from > 0 ? from * Math.SQRT2 : to / 2, to, mown]); inner = rings.length - 1; };
for (let a = 0, z = 8, t = 1; a < 350; a = z, z *= 2, t = Math.min(16, t * 2)) add(t, Math.min(z, 350), a, 0);
inner = -1; add(1, 4, 0, 0); inner = -1; add(0.5, 8, 0, 1); add(0.5, 9.2, 8, 1);
const RG = Float32Array.from(rings.flat()), nr = rings.length, cap = Math.max(...rings.map((r) => Math.round((2 * r[1]) / r[0]) ** 2));
const kinds = Float32Array.from([[0.03, 6, 0.35], [0.02, 8, 0.3], [0.013, 10, 1.1], [0.015, 14, 1.6], [0.013, 8, 0.9], [0.018, 9, 0.8], [0.012, 7, 0.14], [0.005, 30, 1.2]].flatMap((k) => [...k, 0.55])), nk = 8, pcap = 2048;
const bufs = { t: new Uint16Array(nr * 6 * cap * 2), i: new Float32Array(nr * 8), p: new Float32Array(nk * 2 * pcap * 4), c: new Uint32Array(nk * 2) };
const oldFrame = (cam, vp) => { ga.cull(cam, vp, RG, cap, bufs.t, bufs.i); ga.plants(cam, vp, kinds, pcap, bufs.p, bufs.c); const t = [], p = []; for (let r = 0; r < nr; r++) for (let q = 0; q < 6; q++) { const o = (r * 6 + q) * cap * 2; t.push(bufs.t.slice(o, o + bufs.i[r * 8 + q] * 2)); } for (let s = 0; s < nk * 2; s++) p.push(bufs.p.slice(s * pcap * 4, s * pcap * 4 + bufs.c[s] * 4)); return { t, i: bufs.i, p, c: bufs.c }; };
const ni = new Float32Array(nr * 8), nc = new Uint32Array(nk * 2);
const newFrame = (cam, vp) => { gb.cull(cam, vp, RG, ni); gb.plants(cam, vp, kinds, pcap, nc); return { t: new Uint16Array(B.memory.buffer, gb.tiles_ptr(), gb.tiles_len()).slice(), i: ni, p: new Float32Array(B.memory.buffer, gb.plants_ptr(), gb.plants_len()).slice(), c: nc }; };
const C = new THREE.PerspectiveCamera(), V = new THREE.Matrix4();
const at = (x, y, z, h, pitch, near = 10) => { C.fov = 76; C.aspect = 2.2; C.near = 0.05; C.far = 370; C.position.set(x, y, z); C.rotation.set((pitch * Math.PI) / 180, (h * Math.PI) / 180, 0, 'YXZ'); C.updateProjectionMatrix(); C.updateMatrixWorld(true); return [new Float32Array([x, y, z, 0, 350, near, 45, 32]), new Float32Array(V.multiplyMatrices(C.projectionMatrix, C.matrixWorld.clone().invert()).elements)]; };
const flat = (l) => { const n = l.reduce((a, b) => a + b.length, 0), o = new l[0].constructor(n); let k = 0; for (const b of l) { o.set(b, k); k += b.length; } return o; };
// 600 cameras: standing, walking, driving, from above, at every heading and pitch
const cams = []; for (let k = 0; k < 300; k++) cams.push(at(k * 0.7 - 100, 1.7, Math.sin(k / 20) * 60, k * 3, -8)); for (let k = 0; k < 300; k++) cams.push(at(rnd() * 900 - 450, 0.3 + rnd() ** 3 * 200, rnd() * 900 - 450, rnd() * 360, rnd() * 130 - 90));
let drawn = 0, stood = 0;
cams.forEach(([c, v], k) => { const a = oldFrame(c, v), b = newFrame(c, v); same(`tiles ${k}`, flat(a.t), b.t); same(`counts ${k}`, a.i, b.i); same(`plants ${k}`, flat(a.p), b.p); same(`plant counts ${k}`, a.c, b.c); drawn += b.t.length / 2; stood += b.p.length / 4; });
console.log(`frames compared: ${cams.length}, ${(drawn / cams.length).toFixed(0)} tiles and ${(stood / cams.length).toFixed(0)} plants each; different: ${bad}`);
// a mesh goes, another comes, the ground is painted
ga.remove_mesh(3); gb.remove_mesh(3); cls.fill(0, 600 * W, 640 * W); ga.set_classes(cls, W, H, -6000, 6000, 0b11100, 0b10100); gb.set_classes(cls, W, H, -6000, 6000, 0b11100, 0b10100);
for (const [c, v] of cams.slice(250, 350)) { const a = oldFrame(c, v), b = newFrame(c, v); same('tiles after a change', flat(a.t), b.t); same('plants after a change', flat(a.p), b.p); }
const ta = new A.TurfMap(), tb = new B.TurfMap(), sharp = Float32Array.from({ length: 136 }, (_, i) => (i % 5) / 4), slots = new Uint8Array([1, 2, 3]); ta.set(pts, start, sharp, slots); tb.set(pts, start, sharp, slots);
for (const [s, b] of [[0.25, 4], [1.5, 24], [10, 80]]) same(`turf map ${s}`, ta.draw(-64, -64, s, 512, b), tb.draw(-64, -64, s, 512, b));
const time = (name, f, g, per = 1) => { const a = [], b = []; for (let r = 0; r < ROUNDS; r++) for (const [l, h] of r % 2 ? [[a, f], [b, g]] : [[b, g], [a, f]]) { const t = performance.now(); h(); l.push((performance.now() - t) / per); } console.log(`${name.padEnd(44)} ${med(a).toFixed(3)} -> ${med(b).toFixed(3)} ms  (${(med(a) / med(b)).toFixed(1)}x)`); };
const walk = cams.slice(0, 300), jump = cams.slice(300);
for (let k = 0; k < 2; k++) for (const [c, v] of walk) { oldFrame(c, v); newFrame(c, v); }
time('a frame, walking 0.7 m a frame and turning', () => walk.forEach(([c, v]) => oldFrame(c, v)), () => walk.forEach(([c, v]) => newFrame(c, v)), 300);
time('a frame, each somewhere else (nothing kept)', () => jump.forEach(([c, v]) => oldFrame(c, v)), () => jump.forEach(([c, v]) => newFrame(c, v)), 300);
time('the ground classes, 1.4 M cells', () => ga.set_classes(cls, W, H, -6000, 6000, 0b11100, 0b10100), () => gb.set_classes(cls, W, H, -6000, 6000, 0b11100, 0b10100));
time('forty meshes in and out', () => meshes.forEach((p, k) => ga.add_mesh(k + 1, p, new Uint32Array(0), new Uint8Array(p.length / 3).fill(11), new Uint8Array(0), I)), () => meshes.forEach((p, k) => gb.add_mesh(k + 1, p, new Uint32Array(0), new Uint8Array(p.length / 3).fill(11), new Uint8Array(0), I)));
time('the turf map, its three squares', () => { for (const [s, b] of [[0.25, 4], [1.5, 24], [10, 80]]) ta.draw(-64, -64, s, 512, b); }, () => { for (const [s, b] of [[0.25, 4], [1.5, 24], [10, 80]]) tb.draw(-64, -64, s, 512, b); });
console.log(`copied into and out of the module a frame: ${((2 * (bufs.t.byteLength + bufs.p.byteLength)) / 1024).toFixed(0)} KB -> ${((drawn * 4 + stood * 16) / cams.length / 1024).toFixed(1)} KB`);
console.log(bad ? `${bad} DIFFERENT` : 'every answer the same');
process.exit(bad ? 1 : 0);
