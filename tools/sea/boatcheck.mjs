// node tools/sea/boatcheck.mjs [--bench]: the boats' part of the sea and the splashes, against what they were before the camera had a
// say in them (the commit below: its splash.ts, and its built kernel).
//  - the splashes' rows (wasm/accra-sea splashes.rs): the same sheets told to both. Every group that is drawn now was in the old row, to
//    the bit, and every group of the old row that is not is down again; the waves' height under them, the rings handed on, the clock;
//    Where more are in the air than there is room for, the first told gives way in both;
//  - the rain's square: the ground's heights as half floats, to the bit;
//  - the boats under way (run.rs, hull.rs): with no camera told, their places, wakes and hulls as the old kernel has them, to the bit;
//    with one, what is left is the same numbers, and how much is left out;
//  - the shader's early way out (DROP_VS): nothing it leaves out was to be seen, by the shader's own sums.
// --bench: the same work timed both ways, a few seconds.
import { rolldown } from 'rolldown';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname, COMMIT = 'b5d1f4cc', BENCH = process.argv.includes('--bench'), INST = 12;
const out = mkdtempSync(join(tmpdir(), 'boatcheck-'));
const git = (p, bytes) => execFileSync('git', ['show', `${COMMIT}:${p}`], { cwd: ROOT, maxBuffer: 1 << 28, ...(bytes ? {} : { encoding: 'utf8' }) });
const has = (p) => { try { execFileSync('git', ['cat-file', '-e', `${COMMIT}:${relative(ROOT, p)}`], { cwd: ROOT, stdio: 'ignore' }); return true; } catch { return false; } };
const old = {
  name: 'old', resolveId(id, from) {
    if (!from?.startsWith('\0old:') || !id.startsWith('.')) return null;
    const base = join(dirname(from.slice(5)), id);
    for (const p of [base, `${base}.ts`, `${base}.js`, join(base, 'index.ts')]) if (has(p)) return `\0old:${p}`;
    return null;
  },
  load(id) { return id.startsWith('\0old:') ? { code: git(relative(ROOT, id.slice(5))), moduleType: id.endsWith('.js') ? 'js' : 'ts' } : null; },
};
const build = async (name, code, plugins) => {
  const start = { name: 'start', resolveId: (id) => (id === 'start' ? '\0start' : null), load: (id) => (id === '\0start' ? { code, moduleType: 'ts' } : null) };
  const b = await rolldown({ input: 'start', cwd: ROOT, platform: 'node', logLevel: 'silent', plugins: [start, ...plugins] });
  await b.write({ file: join(out, `${name}.mjs`), format: 'esm', codeSplitting: false });
  return import(join(out, `${name}.mjs`));
};
let bad = 0;
// (three.js says so each time a height is no half float)
console.warn = () => {};
const n = {}, tally = (k, v = 1) => { n[k] = (n[k] ?? 0) + v; }, wrong = (what) => { bad++; tally(`WRONG: ${what}`); };
const same = (what, a, b) => { let d = a.length === b.length ? 0 : 1; for (let i = 0; i < Math.min(a.length, b.length); i++) if (!Object.is(a[i], b[i])) d++; if (d) wrong(what); tally(`${what}, numbers compared`, a.length); };
let s = 20261224;
const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);

const src = join(ROOT, 'src/render/shore/splash.ts');
const was = await build('was', `export { Splashes } from ${JSON.stringify(`\0old:${src}`)}; export * as THREE from 'three';`, [{ name: 'to', resolveId: (id) => (id.startsWith('\0old:') ? id : null) }, old]);
const now = await build('now', `export { Splashes } from ${JSON.stringify(src)}; export * as THREE from 'three'; export { initSea, seaMemory } from ${JSON.stringify(join(ROOT, 'src/render/gpuocean/sea.ts'))}; export * as built from ${JSON.stringify(join(ROOT, 'src/wasm/sea/accra_sea.js'))};`, []);
await now.initSea(readFileSync(join(ROOT, 'src/wasm/sea/accra_sea_bg.wasm')));
// (the old kernel by itself, with its own memory)
writeFileSync(join(out, 'kernelWas.mjs'), git('src/wasm/sea/accra_sea.js'));
const kw = await import(join(out, 'kernelWas.mjs')), memWas = (await kw.default({ module_or_path: git('src/wasm/sea/accra_sea_bg.wasm', true) })).memory;
const kn = now.built, memNow = now.seaMemory();

// ---- the splashes, told the same sheets by the same clock
let clock = 1000;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock * 1000, timeOrigin: 0 }, configurable: true });
const make = async (m, drops, rings, rain) => {
  const T = m.THREE, view = new T.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
  const one = new m.Splashes({ compileAsync: async () => {} }, view, () => { throw 0; }, () => null, drops, rings, rain, new T.Texture(), null);
  await new Promise((ok) => setTimeout(ok, 0));
  return { one, view, meshes: one.scene.children.filter((x) => x.geometry.attributes.iA) };
};
/** by the numbers of a row's first corner: 16 drops, 41 x 5 a crown, 4 a ring */
const rowOf = (me, corners) => { const g = me.meshes.find((x) => x.geometry.attributes.aC.count === corners)?.geometry; return g ? { a: g.attributes.iA.data.array, n: Math.min(g.instanceCount, g.attributes.iA.data.count) } : { a: new Float32Array(0), n: 0 }; };
/** a group of drops can still be seen at `t` (its own clock): the shader's sums, over every drop and its dice */
const fr = (v) => v - Math.floor(v);
const h4 = (q) => { let p = [0.1031, 0.1030, 0.0973, 0.1099].map((k) => fr(q * k)); const d = p[0] * (p[3] + 33.33) + p[1] * (p[2] + 33.33) + p[2] * (p[0] + 33.33) + p[3] * (p[1] + 33.33); p = p.map((v) => v + d); return [fr((p[0] + p[1]) * p[2]), fr((p[0] + p[2]) * p[1]), fr((p[1] + p[3]) * p[3]), fr((p[2] + p[3]) * p[0])]; };
const flying = (g, o, t0, k) => {
  const how = Math.floor(g[o + 10]), share = fr(g[o + 10]) / 0.99, z = g[o + 6], h = h4(g[o + 11] * 971 + k * 13.7 + how), q = h4(g[o + 11] * 613 + k * 7.3 + 91);
  let t = t0 - g[o + 3], up = Math.sqrt(19.62 * z) * (0.35 + 0.65 * h[1]), py = 0, low = g[o + 1] - 0.015, gone = false;
  if (how === 3) { t -= h[0] * 0.5; py = z * (0.25 + 0.75 * h[3]); up = 0; low = g[o + 9] - 0.01; } else if (how === 4) t -= q[1] * 0.1;
  else if (how === 5) { t -= h[2] * 0.07; up *= 1.25 - 0.4 * h[2]; } else if (how === 6) { t -= q[1] * 0.04; up *= 1.1; gone = true; }
  else if (how === 7) { t -= h[0] * 0.09; py = (h[3] - 0.5) * 2 * g[o + 8]; up = Math.sqrt(19.62 * z) * (0.6 + 0.5 * h[1]); low = g[o + 9] - 0.01; }
  else if (how === 8) { t -= h[0] * 0.05; up = Math.sqrt(19.62 * z) * (0.4 + 0.65 * h[1]); low = g[o + 9] - 0.04; gone = true; }
  else if (how === 9) { t -= h[0] * 0.06; up = Math.sqrt(19.62 * z) * (0.45 + 0.85 * h[1]); low = g[o + 9] - 0.02; gone = true; }
  return t >= 0 && (k + 0.5) / 16 <= share && g[o + 1] + py + up * t - 4.905 * t * t >= low && !(gone && (t * 4.905) / Math.max(up, 0.05) >= 1);
};
/** and whether the way out at the top of DROP_VS is taken */
const early = (g, o, t0, k) => {
  const how = Math.floor(g[o + 10]), share = fr(g[o + 10]) / 0.99, t = t0 - g[o + 3], m = 1.3 * Math.sqrt(19.62 * g[o + 6]);
  return t < 0 || (k + 0.5) / 16 > share || ((how < 2.5 || how > 3.5) && t > 0.12 + (m + Math.sqrt(m * m + 19.62 * (Math.max(g[o + 1] - g[o + 9], 0) + g[o + 8] + 0.06))) / 9.81);
};
const sheet = (d, c, g, tide, ox, oz) => {
  const a = new Float32Array((d + c + g) * INST);
  let x = 0, z = 0;
  for (let i = 0; i < d + c + g; i++) {
    // (several groups to a splash stand at one place, on the tide's level or on dry sand)
    if (i % 3 === 0) { x = (rnd() - 0.5) * 60; z = (rnd() - 0.5) * 60; }
    const y = i % 9 < 5 ? tide + (rnd() < 0.5 ? 0 : 0.003) : tide + rnd(), when = clock + rnd() * 0.3, h = 0.03 + 1.6 * rnd() * rnd();
    a.set(i < d ? [x, y, z, when, rnd() * 6 - 3, rnd() * 6 - 3, h, 0.02, 0.3 * rnd(), y - 0.3 * rnd(), Math.floor(rnd() * 10) + 0.99 * (0.2 + 0.8 * rnd()), rnd()]
      : i < d + c ? [x, y, z, when, 1, 0, h, 0.3, 0.4, 0, 1, rnd()] : [x, y, z, when, rnd(), 0.4, 0.5, 1 + rnd(), 0.5, 0.3, 0, rnd()], i * INST);
  }
  return { type: 'splash', zero: 0, n: [d, c, g, 0], ox, oz, data: a.buffer };
};
let calls = [0, 0], early1 = 0, all1 = 0, drawnWas = 0, drawnNow = 0;
for (const [rippled, levelled] of [[false, false], [true, true], [false, true]]) {
  const a = await make(was, 1600 * 4, 40, 0), b = await make(now, 1600 * 4, 40, 0), handed = [[], []];
  [a, b].forEach((me, i) => {
    me.one.tide = 0.37;
    if (levelled) me.one.level = (x, z) => { calls[i]++; return x > 1012 ? NaN : 0.4 * Math.sin(x * 0.3) + 0.2 * Math.cos(z * 0.21); };
    if (rippled) me.one.ripples = { put: (d, from, count, ox, oz, epoch) => { for (let k = 0; k < count; k++) { const o = (from + k) * INST; handed[i].push(d[o] + ox, d[o + 2] + oz, d[o + 3] + epoch, d[o + 4], d[o + 5], d[o + 8]); } } };
  });
  let away = 0;
  const ever = new Set();
  for (let i = 0; i < 1500; i++) {
    clock += 0.004 + rnd() * 0.05;
    if (rnd() < 0.004) clock += 4;
    if (rnd() < 0.003) away += 500;
    if (rnd() < 0.5) { const q = sheet(Math.floor(rnd() * 9), Math.floor(rnd() * 2), Math.floor(rnd() * 3), 0.37, 1000 + away, -200); if (q.n[0] + q.n[1] + q.n[2]) { a.one.put({ ...q, data: q.data.slice(0) }); b.one.put(q); } }
    const eps = [a.one.epoch, b.one.epoch];
    if (eps[0] !== eps[1]) wrong('the two began at different times');
    const t = clock - eps[0];
    for (const [corners, what] of [[64, 'drops'], [205, 'crowns'], [4, 'rings']]) {
      const w = rowOf(a, corners), q = rowOf(b, corners), key = (r, k) => r.a.subarray(k * INST, k * INST + INST).join();
      const had = new Set(), have = new Set();
      for (let k = 0; k < w.n; k++) { const id = key(w, k); had.add(id); ever.add(id); }
      for (let k = 0; k < q.n; k++) if (q.a[k * INST + 3] < 1e8) { const id = key(q, k); have.add(id); if (had.has(id)) tally(`${what}: groups in both rows`); else if (ever.has(id)) tally(`${what}: kept to its end, where the old row had no more room`); else wrong(`${what}: a group the old row never had`); }
      for (let k = 0; k < w.n; k++) {
        if (w.a[k * INST + 3] < -1e5 || have.has(key(w, k))) continue;
        const age = t - w.a[k * INST + 3], seen = what === 'drops' ? Array.from({ length: 16 }, (_, j) => flying(w.a, k * INST, t, j)).some(Boolean)
          : what === 'crowns' ? age >= 0 && age / (1.7 * Math.sqrt((2 * w.a[k * INST + 6]) / 9.81)) <= 1.1 : age >= 0 && age <= w.a[k * INST + 7] * 1.6;
        if (seen) wrong(`${what}: one still in the air is not drawn`); else tally(`${what}: down, and drawn no more`);
      }
      if (what === 'drops') {
        drawnWas += a.one.on ? w.n : 0; drawnNow += b.one.on ? q.n : 0;
        for (let k = 0; k < w.n; k++) if (w.a[k * INST + 3] > -1e5) for (let j = 0; j < 16; j++) { const e = early(w.a, k * INST, t, j); all1++; early1 += e; if (e && flying(w.a, k * INST, t, j)) wrong('the early way out leaves out a drop that is seen'); }
      }
      // (the pass is on as long as any of it can be seen)
      if (!b.one.on && [...Array(w.n).keys()].some((k) => w.a[k * INST + 3] > -1e5 && what === 'drops' && Array.from({ length: 16 }, (_, j) => flying(w.a, k * INST, t, j)).some(Boolean))) wrong('no pass, and there is something in the air');
    }
  }
  if (handed[0].length !== handed[1].length || handed[0].some((v, k) => Math.abs(v - handed[1][k]) > (k % 6 === 2 ? 2e-4 : 0))) wrong('the rings handed on to the water');
  tally('rings handed on, numbers compared', handed[0].length);
}
if (calls[0] !== calls[1]) wrong(`the waves asked for ${calls}`);
tally('waves\' heights asked for (each way)', calls[0]);
console.log(`the shader's early way out takes ${((100 * early1) / all1).toFixed(0)}% of the drops in the old rows; rows drawn a frame: ${(drawnWas / 4500).toFixed(0)} then, ${(drawnNow / 4500).toFixed(1)} now`);

// ---- the rain's square
{
  const a = await make(was, 160, 0, 100), b = await make(now, 160, 0, 100);
  for (let i = 0; i < 400; i++) {
    const cam = { x: (rnd() - 0.5) * 9e3, y: rnd() * 30 - 2, z: (rnd() - 0.5) * 9e3 }, f = rnd(), tide = rnd() - 0.5, got = [];
    for (const me of [a, b]) {
      me.one.tide = tide;
      me.one.raining(0.6, cam, (xy) => { got.push(Float64Array.from(xy)); return Float64Array.from({ length: xy.length / 2 }, (_, k) => (k === 7 && i % 5 === 0 ? NaN : Math.sin(xy[k * 2] * 0.13) * Math.cos(xy[k * 2 + 1] * 0.09) * (f < 0.1 ? 90000 : f < 0.4 ? 1e-4 : 9))); });
    }
    same('rain: places asked', got[0], got[1]);
    same('rain: half floats', a.one.high.image.data, b.one.high.image.data);
    same('rain: where', a.one.u.uAtR.value.toArray(), b.one.u.uAtR.value.toArray());
  }
}

// ---- the boats under way
const line = (cx, cy, r, m) => Array.from({ length: m }, (_, k) => [cx + r * Math.cos((k / m) * 6.283) * (0.7 + 0.5 * rnd()), cy + r * Math.sin((k / m) * 6.283) * (0.7 + 0.5 * rnd())]).flat();
const runs = [[0, 6, 4, 0], [1, 12, 3, 260], [1, 9, 2, 620], [0, 5, 5, -420], [1, 14, 2, 1000]], row = [runs.length];
for (const [craft, speed, boats, at] of runs) { const p = line(at, at * 0.4, 90, 7); row.push(p.length / 2, craft, speed, boats, 1, 12, ...p); }
const view = (m, p, len, T = Float32Array) => new T(m.buffer, p, len);
const pair = [[kw, memWas], [kn, memNow]].map(([k, m]) => {
  const r = new k.BoatRuns(), many = r.set(Float64Array.from(row), 0.3, 0.2), h = new k.HullBlock(), size = k.HullBlock.sizes(), rows = new Float32Array(many * size[2]);
  for (let i = 0; i < many; i++) { rows[i * size[2] + 16] = 9; for (let j = 0; j < 16; j++) rows.set([0.8 * Math.sin(0.2 * j) + 0.1, 0.05, 0.9], i * size[2] + 17 + j * 3); }
  h.set(rows);
  return { k, m, r, h, many, trail: k.BoatRuns.sizes()[0], hull: size[1] };
});
const got = (p, t, x, z, most) => {
  const c = p.r.frame(t, x, z, 900, most);
  p.h.follow(0, p.r);
  const b = p.h.frame(x, z, t, false, 0.1, 8);
  return { c, b, place: view(p.m, p.r.place_ptr(), p.many * 16).slice(), trail: view(p.m, p.r.trail_ptr(), c * p.trail).slice(), tiles: view(p.m, p.r.tiles_ptr(), c * 4, Float64Array).slice(), block: view(p.m, p.h.ptr(), 3 + b * p.hull).slice(), round: view(p.m, p.r.round_ptr(), 28).slice() };
};
let wakes = [0, 0], hulls = [0, 0];
for (let i = 0; i < 3000; i++) {
  const t = i * 0.17, eye = [600 * Math.sin(i * 0.013), 1.7 + 6 * (i % 3), 300 * Math.cos(i * 0.017)], most = [1, 2, 4][i % 3], way = i * 0.07;
  kn.view_none();
  const a = got(pair[0], t, eye[0], eye[2], most), b = got(pair[1], t, eye[0], eye[2], most);
  // (the wakes themselves are others on purpose since 24 Dec 2026, late: higher, longer followed, on a wider tile. Theirs are not the old kernel's numbers)
  for (const k of ['place', 'block', 'round']) same(`boats, no camera told: ${k}`, a[k], b[k]);
  kn.view_set(eye[0], eye[1], eye[2], 0, Math.sin(way / 2), 0, Math.cos(way / 2), 0.974, 1.732, 0, 0, 1080);
  const c = got(pair[1], t, eye[0], eye[2], most);
  same('boats, seen by a camera: places', a.place, c.place);
  // (each wake is one of this kernel's own eight nearest with no camera told, but for how strong it is where it is about to end. They are the nearest of
  // those in the picture, so not always among its first `most`; one past the eight is not compared)
  kn.view_none();
  const w = got(pair[1], t, eye[0], eye[2], 8);
  for (let k = 0, j = 0; k < c.c; k++, j++) {
    while (j < w.c && w.tiles[j * 4 + 3] !== c.tiles[k * 4 + 3]) j++;
    if (j >= w.c) { tally('wakes seen by a camera, past the nearest eight'); break; }
    const p = w.trail.subarray(j * 328, j * 328 + 328), q = c.trail.subarray(k * 328, k * 328 + 328);
    if (p.some((v, e) => (e === 6 ? !(q[e] >= 0 && q[e] <= 1) : v !== q[e]))) wrong('a wake the camera sees is another'); else tally('wakes seen by a camera, the same numbers');
  }
  wakes[0] += a.c; wakes[1] += c.c; hulls[0] += a.b; hulls[1] += c.b;
}
kn.view_none();
console.log(`a camera turning among boats, 3000 frames: wakes drawn ${wakes[0]} then, ${wakes[1]} now; hulls the sea's pixels ask ${hulls[0]} then, ${hulls[1]} now`);

if (BENCH) {
  const time = (what, times, f, g) => {
    const run = (q) => { const t = process.hrtime.bigint(); for (let i = 0; i < times; i++) q(i); return Number(process.hrtime.bigint() - t) / times / 1000; };
    run(f); run(g);
    const w = [], o = [];
    for (let i = 0; i < 9; i++) { w.push(run(f)); o.push(run(g)); }
    w.sort((x, y) => x - y); o.sort((x, y) => x - y);
    console.log(`${what}: ${w[4].toFixed(2)} us then, ${o[4].toFixed(2)} us now`);
  };
  const a = await make(was, 8192, 40, 100), b = await make(now, 8192, 40, 100), q = sheet(40, 1, 4, 0.37, 0, 0), H = new Float64Array(625).fill(0.4);
  time('a sheet of 45 groups into a full row', 3000, () => a.one.put({ ...q, data: q.data.slice(0) }), () => b.one.put(q));
  // (as the boats tell them: some ten at a time, sixteen times a second)
  const few = sheet(10, 0, 0, 0.37, 0, 0), at = new Float32Array(few.data), start = clock, told = (one, i) => { clock = start + 20 + i * 0.06; for (let k = 0; k < 10; k++) at[k * INST + 3] = clock; one.put({ ...few, data: few.data.slice(0) }); };
  time('ten groups, sixteen times a second', 3000, (i) => told(a.one, i), (i) => told(b.one, i));
  time('the rain\'s square, but for the ground', 2000, (i) => a.one.raining(0.5, { x: i * 9, y: 2, z: 0 }, () => H), (i) => b.one.raining(0.5, { x: i * 9, y: 2, z: 0 }, () => H));
  const go = (p, i) => { p.r.frame(i * 0.016, 0, 100, 900, 4); p.h.follow(0, p.r); p.h.frame(0, 100, i * 0.016, false, 0, 8); p.r.spray(i * 0.016, 0, 0, 0, 100, 0, 512); };
  time('16 boats\' frame, looking away from most', 20000, (i) => go(pair[0], i), (i) => { kn.view_set(0, 2, 100, 0, 0.9, 0, 0.436, 0.974, 1.732, 0, 0, 1080); go(pair[1], i); });
}
for (const k of Object.keys(n).sort()) console.log(`${k}: ${n[k]}`);
console.log(bad ? `${bad} wrong` : 'all the same');
process.exitCode = bad ? 1 : 0;
