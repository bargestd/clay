// The street playground's walkers offline (apps/sandbox/street-life.ts; Kobina, 14 Dec 2026: "also people walk
// through other people"): the crowd ?people=N makes (every third person standing, in pairs at the pair spots, the rest
// walking their circles at their gait's pace), stepped at 60 fps (or at a jittered rate), with the clip's travel as
// the rig gives it (the root linear in the clip's time, the clip's speed scaling it, an idle's root still).
//
//   node --no-turbo-fast-api-calls tools/human/walk_sim.mjs [secs=600] [--jitter] [--kernel=ts|rust] [--before]
//     the after (apps/sandbox/crowdWalk.ts, its TypeScript twin or the Rust): pair-frames closer than 0.6 m and 0.5 m,
//     the closest, each walker's seconds stood (mean, most, longest at once), stops and give-ways a minute, pace (share
//     of its clip's), frames its travel was cut short, turns over 20° a frame; --before: the playground's walk() as at
//     01b92ac, its overlaps
//   node --no-turbo-fast-api-calls tools/human/walk_sim.mjs --prove [secs=120]
//     the TypeScript and the Rust stepped side by side on the same rows, every output number of every walker compared
//     bit for bit each frame, at 19, 40 and 60 people, two seeds, 60 fps and jittered; then a run with one walker's
//     travel a billionth longer in one frame, which must differ (the proof can see a difference)
//   node --no-turbo-fast-api-calls tools/human/walk_sim.mjs --bench [rounds=5]
//     (a timing: only through the measurement queue) the step's time a frame, TypeScript and Rust alternated, on the
//     same recorded rows at 40 and 60 people
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { makeWalkKernel, ROW, OUT, WALKER, OTHER, CLIP_STAND, CLIP_GO } from '../../apps/sandbox/crowdWalk.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const WASM = readFileSync(join(ROOT, 'src/wasm/crowd/accra_crowd_bg.wasm'));
const CLEAR = 0.85;

// ---- the crowd (street-life.ts's PAIR_SPOTS, its gaits' pace: stride / length × 30, at people.json's strides)
const PAIR_SPOTS = [
  [[-2.2, 3.2], [-1.3, 2.6]], [[2.6, -3], [3.3, -2.2]], [[-5, -4], [-4.2, -4.8]],
  [[5.6, 3.0], [6.3, 3.7]], [[-6.4, 1.6], [-6.5, 2.6]], [[0.6, -6.6], [1.5, -6.9]],
];
const GAIT_V = { walk: 1.380, walkStroll: 0.934, walkBrisk: 1.345, walkF: 1.123, walkFQuick: 1.256 };
function rng(s) { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function crowd(n, seed) {
  let standing = 0;
  for (let i = 0; i < n; i++) if (i % 3 === 2) standing++;
  const P = Math.min(PAIR_SPOTS.length, Math.floor(standing / 2)), W = n - P * 2;
  const rnd = rng(seed), between = (a, b) => a + (b - a) * rnd();
  const people = [];
  let w = 0, pr = 0;
  while (w < W || pr < P) {
    const pair = pr < P && (w >= W || w >= 2 * (pr + 1));
    if (pair) {
      for (const [x, z] of PAIR_SPOTS[pr]) people.push({ kind: 'stand', x, z });
      pr++;
    } else {
      const a = between(0, Math.PI * 2), dir = rnd() < 0.5 ? 1 : -1, r = between(3, 9 + Math.max(0, W - 30) * 0.12), gaitAt = rnd();
      const man = rnd() < 0.5, gaits = man ? ['walk', 'walkStroll', 'walkBrisk'] : ['walkF', 'walkFQuick', 'walkStroll'];
      const gait = gaits[Math.min(2, Math.floor(gaitAt * 3))], k = between(0.9, 1.08);
      people.push({ kind: 'walk', r, a, dir, off: 0, latV: 0, heading: Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), lastZ: 0, rootZ: 0, v: GAIT_V[gait] * k, x: Math.cos(a) * r, z: Math.sin(a) * r });
      w++;
    }
  }
  return people;
}
function count(people, acc) {
  const n = people.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const dx = people[i].x - people[j].x, dz = people[i].z - people[j].z, d2 = dx * dx + dz * dz;
    if (d2 < acc.min2) acc.min2 = d2;
    if (d2 < 0.36) acc.o6++;
    if (d2 < 0.25) acc.o5++;
    acc.pairs++;
  }
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);

// ---- before: the playground's walk() as at 01b92ac, verbatim but for the person's fields
const OLD = { AHEAD: 3, SIDE_SPEED: 0.8, TURN_RATE: 6, INNER: 1.5, OUTER: 2.5, SIDE_ACCEL: 4, AHEAD_MEET: 4, BEHIND: 0.6 };
const blocked = [];
function laneFree(x, lo, hi) {
  if (x < lo || x > hi) return false;
  for (let k = 0; k < blocked.length; k += 2) if (x > blocked[k] && x < blocked[k + 1]) return false;
  return true;
}
function laneCrossed(off, to) {
  const l = Math.min(off, to), h = Math.max(off, to);
  for (let k = 0; k < blocked.length; k += 2) if (blocked[k] < h && blocked[k + 1] > l && !(off > blocked[k] && off < blocked[k + 1])) return true;
  return false;
}
function oldWalk(p, people, dt, S) {
  const z = p.rootZ, d = z - p.lastZ;
  p.lastZ = z;
  const ca = Math.cos(p.a), sa = Math.sin(p.a);
  const tx = -sa * p.dir, tz = ca * p.dir;
  const CL = S.clear, R = p.r + p.off, lo = OLD.INNER - p.r, hi = OLD.OUTER;
  let want = 0;
  if (S.steer) {
    blocked.length = 0;
    for (const q of people) {
      if (q === p) continue;
      const da = Math.atan2(q.z, q.x) - p.a;
      const ahead = Math.atan2(Math.sin(da), Math.cos(da)) * p.dir * R;
      if (ahead <= -OLD.BEHIND || ahead >= (q.kind === 'walk' && q.dir !== p.dir ? OLD.AHEAD_MEET : OLD.AHEAD)) continue;
      const at = p.off + Math.hypot(q.x, q.z) - R;
      blocked.push(at - CL, at + CL);
    }
    if (laneFree(0, lo, hi) && !laneCrossed(p.off, 0)) want = 0;
    else if (laneFree(p.off, lo, hi)) want = p.off;
    else {
      let best = p.off, far = Infinity;
      for (let k = 0; k <= blocked.length + 1; k++) {
        const x = k < blocked.length ? blocked[k] + (k % 2 ? 1e-3 : -1e-3) : k === blocked.length ? lo : hi;
        if (!laneFree(x, lo, hi)) continue;
        const dist = Math.abs(x - p.off) + (Math.sign(x - p.off) === p.dir ? 0 : 0.05);
        if (dist < far) { far = dist; best = x; }
      }
      want = best;
    }
  }
  want = Math.max(lo, Math.min(hi, want));
  const gap = want - p.off, to = Math.sign(gap) * Math.min(OLD.SIDE_SPEED, Math.abs(gap) / Math.max(dt, 1e-3), Math.sqrt(2 * OLD.SIDE_ACCEL * Math.abs(gap)));
  p.latV += Math.max(-OLD.SIDE_ACCEL * dt, Math.min(OLD.SIDE_ACCEL * dt, to - p.latV));
  const lat = p.latV * dt;
  p.off += lat;
  const fwd = d > 0 && d < 1 ? d : 0;
  p.a += (fwd / (p.r + p.off)) * p.dir;
  if (fwd > 1e-4) {
    const h = Math.atan2(tx * fwd + ca * lat, tz * fwd + sa * lat);
    const e = Math.atan2(Math.sin(h - p.heading), Math.cos(h - p.heading));
    p.heading += e * Math.min(1, OLD.TURN_RATE * dt);
  }
  const R2 = p.r + p.off;
  p.x = Math.cos(p.a) * R2; p.z = Math.sin(p.a) * R2;
}
export function before(n, seed, secs) {
  const people = crowd(n, seed), acc = { o5: 0, o6: 0, min2: Infinity, pairs: 0 }, dt = 1 / 60;
  for (let f = 0; f < Math.round(secs * 60); f++) {
    for (const p of people) if (p.kind === 'walk') { p.rootZ += p.v * dt; oldWalk(p, people, dt, { clear: CLEAR, steer: true }); }
    count(people, acc);
  }
  return { n, seed, secs, pairFrames: acc.pairs, under06: acc.o6, under05: acc.o5, closest: Math.sqrt(acc.min2) };
}

// ---- after: the kernel, the page's hand-over modelled (rows filled in the people's order, the clip switched as asked)
/** a crowd and its kernel, stepped a frame at a time; `B` a second kernel fed the same rows (the proof) */
export function session(n, seed, K, o = {}) {
  const people = crowd(n, seed), rnd = rng(seed * 7919 + 1), walkers = people.filter((p) => p.kind === 'walk');
  const fill = (rows) => {
    let k = 0;
    for (const p of people) {
      const b = k * ROW;
      if (p.kind === 'stand') { rows[b] = OTHER; rows[b + 1] = p.x; rows[b + 2] = p.z; rows[b + 3] = 0; }
      else { rows[b] = WALKER; rows[b + 1] = p.slot; rows[b + 2] = p.d; rows[b + 3] = 0; }
      k++;
    }
    return k;
  };
  // (the standers first, then each walker added, as the page does: the rows of the last frame seen)
  const Ks = o.B ? [K, o.B] : [K];
  for (const X of Ks) {
    const rows = X.rows();
    let m = 0;
    for (const p of people) if (p.kind === 'stand') { rows[m * ROW] = OTHER; rows[m * ROW + 1] = p.x; rows[m * ROW + 2] = p.z; rows[m * ROW + 3] = 0; m++; }
    X.step(m, 0, CLEAR, true);
  }
  for (const p of walkers) {
    p.slot = K.add(p.r, p.a, p.dir, p.v);
    if (o.B && o.B.add(p.r, p.a, p.dir, p.v) !== p.slot) throw new Error('slots differ');
    p.clip = 'gait'; p.t = 0; p.speed = 1; p.lastZ = 0; p.d = 0; p.standRun = 0; p.maxStand = 0; p.dist = 0; p.turn20 = 0; p.maxTurn = 0; p.mode = 0;
    p.stopsW = 0; p.yields = 0; p.restands = 0;
    const out = K.out(); p.x = out[p.slot * OUT]; p.z = out[p.slot * OUT + 1]; p.heading = out[p.slot * OUT + 2];
  }
  const S = { people, walkers, K, frame: 0, acc: { o5: 0, o6: 0, min2: Infinity, pairs: 0 } };
  /** one frame: returns its dt */
  S.step = (perturb) => {
    const dt = o.jitter ? 1 / 120 + rnd() * (1 / 30 - 1 / 120) : 1 / 60;
    for (const p of walkers) {
      p.t += dt * p.speed;
      const z = p.clip === 'gait' ? p.v * p.t : 0;
      p.d = z - p.lastZ; p.lastZ = z;
    }
    const k = fill(K.rows());
    if (o.B) { const rb = o.B.rows(); fill(rb); if (perturb) perturb(rb); o.B.step(k, dt, CLEAR, o.steer ?? true); }
    K.step(k, dt, CLEAR, o.steer ?? true);
    const out = K.out();
    for (const p of walkers) {
      const q = p.slot * OUT, x = out[q], z = out[q + 1], h = out[q + 2], clip = out[q + 4];
      p.dist += Math.hypot(x - p.x, z - p.z);
      let dh = Math.abs(h - p.heading); if (dh > Math.PI) dh = 2 * Math.PI - dh;
      if (dh > p.maxTurn) p.maxTurn = dh;
      if (dh > (20 * Math.PI) / 180) p.turn20++;
      p.x = x; p.z = z; p.heading = h;
      if (clip === CLIP_STAND) { p.clip = 'idle'; p.t = 0; }
      else if (clip === CLIP_GO) { p.clip = 'gait'; p.t = 0; }
      p.speed = out[q + 3];
      const m = out[q + 5];
      if (m === 1 && p.mode === 0) p.stopsW++;
      if (m === 2 && p.mode !== 2) p.yields++;
      if (m === 1 && p.mode === 2) p.restands++;
      p.mode = m;
      if (m === 1) { p.standRun += dt; if (p.standRun > p.maxStand) p.maxStand = p.standRun; } else p.standRun = 0;
    }
    S.frame++;
    return dt;
  };
  return S;
}

export function after(n, seed, K, o = {}) {
  const secs = o.secs ?? 600, S = session(n, seed, K, o), frames = Math.round(secs * 60);
  // (the time stepped: secs × 60 frames, each 1/60 s, or a jittered frame's own, 1/48 s on average)
  let T = 0;
  for (let f = 0; f < frames; f++) { T += S.step(); count(S.people, S.acc); }
  const out = K.out(), W = S.walkers, acc = S.acc;
  const stood = W.map((p) => out[p.slot * OUT + 6]), back = W.map((p) => out[p.slot * OUT + 7]);
  return {
    n, seed, walkers: W.length, secs: +T.toFixed(1), pairFrames: acc.pairs, under06: acc.o6, under05: acc.o5, closest: +Math.sqrt(acc.min2).toFixed(3),
    stoodMean: +mean(stood).toFixed(1), stoodMost: +Math.max(...stood).toFixed(1), longestStand: +Math.max(...W.map((p) => p.maxStand)).toFixed(1),
    stopsPerMin: +(mean(W.map((p) => p.stopsW)) / (T / 60)).toFixed(2), yieldsPerMin: +(mean(W.map((p) => p.yields)) / (T / 60)).toFixed(2),
    pace: +mean(W.map((p) => p.dist / T / p.v)).toFixed(3), cutFrames: +(back.reduce((a, b) => a + b, 0) / (W.length * frames)).toFixed(4),
    turnsOver20: W.reduce((a, p) => a + p.turn20, 0), worstTurnDeg: +(Math.max(...W.map((p) => p.maxTurn)) * 180 / Math.PI).toFixed(1),
    stoodEach: stood.map((s) => +s.toFixed(1)),
  };
}

/** the TypeScript and the Rust side by side: numbers compared, numbers that differ (bit for bit), the first */
async function prove(n, seed, secs, jitter, perturbAt = -1) {
  const A = await makeWalkKernel('ts', 256), B = await makeWalkKernel('rust', 256, WASM);
  const S = session(n, seed, A, { B, jitter });
  const fa = new Float64Array(1), fb = new Float64Array(1), ua = new BigUint64Array(fa.buffer), ub = new BigUint64Array(fb.buffer);
  let compared = 0, differ = 0, first = null;
  const check = () => {
    const oa = A.out(), ob = B.out();
    for (const p of S.walkers) for (let j = 0; j < OUT; j++) {
      fa[0] = oa[p.slot * OUT + j]; fb[0] = ob[p.slot * OUT + j];
      compared++;
      if (ua[0] !== ub[0]) { differ++; first ??= { frame: S.frame, slot: p.slot, field: j, ts: fa[0], rust: fb[0] }; }
    }
  };
  check();
  const frames = Math.round(secs * 60);
  for (let f = 0; f < frames; f++) {
    // (one walker's travel a billionth longer, in B's rows only, once: a one-ulp change vanishes in its angle)
    S.step(f === perturbAt ? (rb) => { for (let k = 0; ; k++) if (rb[k * ROW] === WALKER && rb[k * ROW + 2] > 0) { rb[k * ROW + 2] *= 1 + 1e-9; break; } } : undefined);
    check();
  }
  return { n, seed, jitter, secs, compared, differ, first };
}

async function bench(rounds) {
  // (the rows of a run recorded once, then each kernel stepped over them alone; its own outputs not fed back, so only
  // the first frames are the crowd's own: a cost, not a behaviour)
  const res = [];
  for (const n of [40, 60]) {
    const rec = await makeWalkKernel('ts', 256), S = session(n, 7, rec), frames = 1800, tape = [];
    for (let f = 0; f < frames; f++) { const dt = S.step(); tape.push({ rows: rec.rows().slice(0, S.people.length * ROW), dt }); }
    const t = { ts: [], rust: [] };
    for (let r = 0; r < rounds; r++) for (const kind of r % 2 ? ['rust', 'ts'] : ['ts', 'rust']) {
      const K = await makeWalkKernel(kind, 256, WASM), s2 = session(n, 7, K);
      const t0 = performance.now();
      for (const { rows, dt } of tape) { K.rows().set(rows); K.step(S.people.length, dt, CLEAR, true); }
      t[kind].push((performance.now() - t0) / frames);
      void s2;
    }
    const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
    res.push({ n, walkers: S.walkers.length, rounds, tsMsAFrame: +med(t.ts).toFixed(4), rustMsAFrame: +med(t.rust).toFixed(4), all: t });
  }
  return res;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), num = args.find((a) => /^\d+$/.test(a));
  if (args.includes('--prove')) {
    const secs = Number(num ?? 120);
    let bad = 0;
    for (const jitter of [false, true]) for (const n of [19, 40, 60]) for (const seed of [7, 11]) {
      const r = await prove(n, seed, secs, jitter);
      bad += r.differ;
      console.log(JSON.stringify(r));
    }
    const broken = await prove(40, 7, 20, false, 100);
    console.log(JSON.stringify({ broken: true, ...broken }));
    console.log(bad === 0 && broken.differ > 0 ? 'PROVED: TypeScript and Rust identical bit for bit; the run a billionth off differs' : 'NOT PROVED');
    process.exitCode = bad === 0 && broken.differ > 0 ? 0 : 1;
  } else if (args.includes('--bench')) {
    console.log(JSON.stringify(await bench(Number(num ?? 5))));
  } else {
    const secs = Number(num ?? 600), jitter = args.includes('--jitter');
    const kind = (args.find((a) => a.startsWith('--kernel=')) ?? '--kernel=ts').slice(9);
    for (const n of [19, 40, 60]) for (const seed of [7, 11]) {
      if (args.includes('--before')) console.log(JSON.stringify(before(n, seed, secs)));
      else console.log(JSON.stringify(after(n, seed, await makeWalkKernel(kind, 256, WASM), { secs, jitter })));
    }
  }
}
