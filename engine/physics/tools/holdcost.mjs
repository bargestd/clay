// The engine's wasm in Node: holding on (walls, rails, ledges) on against off on one build (hold.on and teeter.on through
// creature_set), steps timed back to back, five runs each interleaved (the fastest run's mean), after V8 warms.
//   node engine/physics/tools/holdcost.mjs [--steps=1200] [--runs=5] [--only=mode,...]
// standing, walking: one person (the senses look for holds only while it falls, staggers or teeters).
// wall: a wall 0.8 m ahead, 150 N s at the chest towards it every 4 s; the 3 s after each shove timed.
// rail: a rail 0.6 m to its left, 150 N s towards it every 4 s. ledge: toes 0.1 m from a 2 m ledge's edge, 90 N s every 4 s.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const W = ROOT + 'engine/physics/src/wasm/';
const mod = await import(W + 'engine_physics.js');
const wasm = await mod.default({ module_or_path: readFileSync(W + 'engine_physics_bg.wasm') });
const arg = (k, d) => Number((process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=')[1]);
const STEPS = arg('steps', 1200), RUNS = arg('runs', 5);
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7);
const meta = JSON.parse(readFileSync(ROOT + 'public/data/v1/engine/clips.json', 'utf8'));
const bin = readFileSync(ROOT + 'public/data/v1/engine/clips.bin');
const all = new Float32Array(bin.buffer, bin.byteOffset, bin.length / 4);
const USE = { back: 0, front: 1, prone: 2, walk: 3, run: 4 };
const DEFS = JSON.parse(new mod.Physics(16).creature_params());
const KEY = (k) => DEFS.findIndex((d) => d.key === k);
function box(p, half, pos, rot = [0, 0, 0, 1], shape = 0) {
  const a = new Float32Array(wasm.memory.buffer, p.params_ptr(), 64);
  a.fill(0);
  a.set([1, 1, 1, 0, 0, 0, ...pos, ...rot, 0, 0, 0, 0, 0, 0, 0.05]);
  a.set([shape, ...half, 0, 0, 0, 0, 0, 0, 0, 1, 0], 21);
  return p.spawn();
}
function world(mode, on) {
  const p = new mod.Physics(256);
  p.clear();
  p.ground(100, 1);
  const per = Math.floor(4096 / meta.rec);
  for (const c of meta.clips) {
    const k = p.clip_add(USE[c.use] ?? 255, meta.parts, meta.fps, c.len);
    for (let f = 0; f < c.len; f += per) {
      const n = Math.min(per, c.len - f);
      new Float32Array(wasm.memory.buffer, p.params_ptr(), n * meta.rec).set(all.subarray((c.row + f) * meta.rec, (c.row + f + n) * meta.rec));
      p.clip_frames(k, f, n);
    }
    if (c.loop) p.clip_loop(k, c.tx ?? 0, c.tz ?? 0);
  }
  const s = Math.SQRT1_2;
  if (mode === 'wall') box(p, [2, 1.25, 0.1], [0, 1.25, 0.9]);
  if (mode === 'rail') { box(p, [2, 0.025, 0, 0], [0.6, 1, 0], [s, 0, 0, s], 2); box(p, [0.03, 0.5, 0.03], [0.6, 0.5, -1.9]); box(p, [0.03, 0.5, 0.03], [0.6, 0.5, 1.9]); }
  if (mode === 'ledge') box(p, [3, 1, 3], [0, 1, 0.2 + 0.1 - 3]);
  const id = p.creature_human(0, 0, 0, 1.75, 75, 0, 1);
  if (mode === 'walking' && !p.creature_move(id, 3, 0)) throw new Error('no walk clip');
  p.creature_set(id, KEY('hold.on'), on ? 1 : 0);
  p.creature_set(id, KEY('teeter.on'), on ? 1 : 0);
  return p;
}
const stats = (t) => { const s = [...t].sort((a, b) => a - b); return { mean: t.reduce((a, b) => a + b, 0) / t.length * 1000, p50: s[s.length >> 1] * 1000, p95: s[Math.floor(s.length * 0.95)] * 1000 }; };
{ const p = world('walking', true); for (let i = 0; i < 3000; i++) p.step(1); p.free(); }
const MODES = ['standing', 'walking', 'wall', 'rail', 'ledge'].filter((m) => !ONLY || ONLY.split(',').includes(m));
const out = {};
for (let r = 0; r < RUNS; r++) {
  for (const m of MODES) {
    for (const on of [true, false]) {
      const k = `${m} ${on ? 'on' : 'off'}`;
      const p = world(m, on);
      for (let i = 0; i < 360; i++) p.step(1);
      const t = new Float64Array(STEPS);
      let n = 0, since = 1e9;
      for (let i = 0; i < STEPS; i++) {
        if (['wall', 'rail', 'ledge'].includes(m) && i % 480 === 0) {
          const o = new Float32Array(wasm.memory.buffer, p.out_ptr(), p.creature_report(0));
          const ns = m === 'ledge' ? 90 : 150;
          const d = m === 'rail' ? [ns, 0, 0] : [0, 0, ns];
          p.creature_push(0, 2, ...d, o[13], o[14] + 0.35, o[15]);
          since = 0;
        }
        const t0 = performance.now(); p.step(1); const dt = performance.now() - t0;
        since++;
        if (m === 'standing' || m === 'walking' || since <= 360) t[n++] = dt;
      }
      (out[k] ??= []).push(stats(t.subarray(0, n)));
      p.free();
    }
  }
}
for (const [k, runs] of Object.entries(out)) {
  const best = runs.reduce((a, b) => (b.mean < a.mean ? b : a));
  console.log(`${k.padEnd(13)} fastest run: mean ${best.mean.toFixed(1)} us, p50 ${best.p50.toFixed(1)}, p95 ${best.p95.toFixed(1)}   all runs' means: ${runs.map((x) => x.mean.toFixed(0)).join(' ')}`);
}
