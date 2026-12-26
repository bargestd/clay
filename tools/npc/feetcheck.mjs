// Do feet and wheels meet the ground, everywhere? The street's simulation (wasm/accra-sim, the module the game loads) run
// off the page at many places over the city, its roads' heights given as the game's worker gives them (src/workers/
// sim.worker.ts onRoad: the terrain as drawn, on which the roads lie), and everyone's height in the snapshot compared with
// that ground right under them. By kind: how many, how far off (half of them, the worst in a hundred, the worst), how many
// are more than 10 and 25 cm in it, and the worst places (to go and look at). Sidewalks stand up to 15 cm over it. Those on a
// bridge are held against its deck; those over 2.5 m off the ground (a footbridge) are counted apart. (tools/npc/groundcheck.mjs looks on the page itself.)
//   node tools/npc/feetcheck.mjs [places, 60] [seconds at each, 12] [x,y one place]   (AT_BRIDGES=1: at that many bridges instead)
import { createServer } from 'vite';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { terrainOf } from '../terrain/terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, [N = 60, SECS = 12, ONE] = process.argv.slice(2);
const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
try {
  const { terrain: T } = await terrainOf(vite, ROOT);
  const { initGround } = await vite.ssrLoadModule('/src/gen/groundKernel.ts');
  await initGround();
  const { TerrainSampler, MeshGround } = await vite.ssrLoadModule('/src/gen/terrainSampler.ts');
  const { ROAD_Y, DECK_DROP } = await vite.ssrLoadModule('/src/gen/roadKinds.ts');
  const { BridgeIndex, joined, stationsOf } = await vite.ssrLoadModule('/src/bridges/path.ts'), { extentsOf } = await vite.ssrLoadModule('/src/bridges/types.ts');
  const saved = JSON.parse(readFileSync(join(ROOT, 'public/edits/world.json'))).bridges ?? [], decks = new BridgeIndex(joined(Array.isArray(saved) ? saved : Object.values(saved)));
  const deckZ = (x, y, z, onGround) => { const b = decks.roadZ(x, y, onGround ? NaN : z, z); return b === b ? b + ROAD_Y : z; };
  const { H, TEXELS } = await vite.ssrLoadModule('/src/npc/layout.ts');
  const drawn = new MeshGround(new TerrainSampler(T, true));
  const W = await import(join(process.env.FEET_SIM ?? join(ROOT, 'src/wasm/sim'), 'accra_sim.js')), { memory } = W.initSync({ module: readFileSync(join(process.env.FEET_SIM ?? join(ROOT, 'src/wasm/sim'), 'accra_sim_bg.wasm')) });
  // (the street as wasm/accra-sim/examples/crowdcheck.rs sets it up)
  const cfg = [700, 600, 600, 300, 0, 3, 256, 48, 8, 24, 2500, 400, 0], sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2, 0.8, 0.3];
  const models = Array.from({ length: 8 }, (_, m) => [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m, 1]).flat(), clips = new Float32Array(120);
  for (let k = 0; k < 20; k++) { clips[k * 3] = k * 40; clips[k * 3 + 1] = 32; clips[k * 3 + 2] = k < 8 ? 1.15 : k === 18 ? 2.13 : k === 19 ? 1.15 : 0; }
  const variants = [0, 0, 32, 0, 1, 0, 1, 1, 33, 2, 1, 0, 0, 0, 48, 0, 1, 0, 1, 1, 32, 0, 1, 0, 1, 1, 38, 2, 1, 0, 0, 0, 96, 1, 1, 0, 1, 1, 34, 2, 1, 0, 0, 3, 8, 1, 1, 0];
  const F = (a) => Float32Array.from(a);
  const s = new W.Sim(new Uint8Array(gunzipSync(readFileSync(join(ROOT, 'public/data/v1/traffic.bin')))), F(cfg), F(models), clips, F(variants), 12345);
  if (!s.ok()) throw new Error('traffic.bin is not a lane graph this build reads');
  s.set_room(new Uint8Array(gunzipSync(readFileSync(join(ROOT, 'public/data/v1/walkroom.bin')))));
  // (where a bridge has no footway: as the worker hands it over; NO_GAPS=1 leaves it out, to see what it does)
  if (!process.env.NO_GAPS && s.bridge_side) {
    const L = joined(Array.isArray(saved) ? saved : Object.values(saved)).filter((d) => !d.hidden), t0 = performance.now();
    for (const d of L) { const t = stationsOf(d), e = t && extentsOf(d); if (t) s.bridge_side(t.x, t.y, t.z, t.z0, t.nx, t.ny, e.eL, e.eR); }
    const t1 = performance.now(), k = s.sides_begin(), X = new Float32Array(memory.buffer, s.sides_x(), k), Y = new Float32Array(memory.buffer, s.sides_y(), k), Z = new Float32Array(memory.buffer, s.sides_z(), k);
    for (let i = 0; i < k; i++) Z[i] = drawn.at(X[i], Y[i]);
    const n = s.sides_commit();
    console.log(`bridges without a footway: ${n} stretches nobody walks, worked out in ${(performance.now() - t1).toFixed(1)} ms (handing ${L.length} over ${(t1 - t0).toFixed(1)} ms with their stations made)`);
  }
  const V = (C, p, n) => new C(memory.buffer, p, n);
  for (const [n, x, y, z] of [[s.n_spots(), s.sx_ptr(), s.sy_ptr(), s.sz_ptr()], [s.n_bird_spots(), s.bx_ptr(), s.by_ptr(), s.bz_ptr()], [s.n_parking(), s.kx_ptr(), s.ky_ptr(), s.kz_ptr()], [s.n_wander(), s.wx_ptr(), s.wy_ptr(), s.wz_ptr()]]) {
    const X = V(Float32Array, x, n), Y = V(Float32Array, y, n), Z = V(Float32Array, z, n);
    for (let i = 0; i < n; i++) Z[i] = drawn.at(X[i], Y[i]);
  }
  const HITS = [];
  // the places: spread evenly over the points where people stand about, so where the city is busy
  const places = [];
  if (process.env.AT_BRIDGES) { const L = (Array.isArray(saved) ? saved : Object.values(saved)).filter((d) => !d.hidden && d.nodes?.length > 1); for (let k = 0; k < +N; k++) { const d = L[Math.floor((k + 0.5) * L.length / +N)], n = d.nodes[d.nodes.length >> 1]; places.push([n.x, n.y]); } }
  else if (ONE) places.push(ONE.split(',').map(Number));
  else { const n = s.n_spots(), X = V(Float32Array, s.sx_ptr(), n), Y = V(Float32Array, s.sy_ptr(), n); for (let k = 0; k < +N; k++) { const i = Math.floor((k + 0.5) * n / +N); places.push([X[i], Y[i]]); } }
  const kinds = { people: [], vehicles: [], 'people on a bridge': [], 'vehicles on a bridge': [] }, apart = { people: 0, vehicles: 0 };
  let t = 0, stepMs = 0, steps = 0, heights = 0, heightMs = 0;
  for (const [cx, cy] of places) {
    for (let k = 0; k < +SECS * 20; k++, t += 0.05) {
      const t0 = performance.now();
      s.step(0.05, t, cx, cy, 2, 0, 0, 0.6, 0.6, -0.1, 0.55, 2, 0);
      const t1 = performance.now(); stepMs += t1 - t0; steps++;
      const n = s.profile_begin(4000);
      if (n) {
        const X = V(Float32Array, s.qx_ptr(), n), Y = V(Float32Array, s.qy_ptr(), n), Z = V(Float32Array, s.qz_ptr(), n), high = V(Uint8Array, s.qh_ptr(), n);
        for (let i = 0; i < n; i++) { const g = Z[i] !== Z[i], h = drawn.at(X[i], Y[i], high[i] !== 0); const z = (g ? h : Math.max(Z[i] - DECK_DROP, h + 0.02)) + ROAD_Y; Z[i] = deckZ(X[i], Y[i], z, g); if (!g && i % 3 === 2 && Z[i] !== z) Z[i - 2] = Z[i - 1] = Z[i]; }
        s.profile_commit();
        heights += n;
      }
      // (and the ground right under those near the eye, where the module asks for it)
      if (s.foot_begin) { const m = s.foot_begin(); if (m) { const X = V(Float32Array, s.foot_x(), m), Y = V(Float32Array, s.foot_y(), m), Z = V(Float32Array, s.foot_z(), m), high = V(Uint8Array, s.foot_high(), m); for (let i = 0; i < m; i++) Z[i] = deckZ(X[i], Y[i], drawn.at(X[i], Y[i], high[i] !== 0) + ROAD_Y, true); s.foot_commit(); heights += m; } }
      heightMs += performance.now() - t1;
      if (k < 100 || k % 20) continue;
      const f = V(Float32Array, s.out_ptr(), s.out_len()), ox = f[H.ox], oy = f[H.oy];
      for (const [name, at, tx] of [['people', H.pedRun, TEXELS.ped], ['vehicles', H.vehRun, TEXELS.veh]]) for (let i = 0; i < f[at + 1]; i++) {
        const o = (f[at] + i * tx + 1) * 4, x = f[o] + ox, y = oy - f[o + 2], d = f[o + 1] - drawn.at(x, y);
        if (Math.hypot(x - cx, y - cy) > 200) continue;
        // (on a bridge: against its deck, the one nearest their height)
        let deck = NaN; for (const h of decks.at(x, y, 0, HITS)) if (Math.abs(h.z - f[o + 1]) < (deck === deck ? Math.abs(deck - f[o + 1]) : 1.5)) deck = h.z;
        if (deck === deck && Math.abs(deck - drawn.at(x, y)) > 0.3) { kinds[name + ' on a bridge'].push([f[o + 1] - deck, x, y, 0]); continue; }
        // (and how fast they went up or down against the ground in the last step: a kerb is walked at under 0.8 m/s, a hop is faster)
        const x0 = f[o - 4] + ox, y0 = oy - f[o - 2], hop = Math.abs(d - (f[o - 3] - drawn.at(x0, y0))) / 0.05;
        if (Math.abs(d) > 2.5) apart[name]++; else kinds[name].push([d, x, y, hop]);
      }
    }
  }
  console.log(`${places.length} places, ${SECS} s at each: a step ${(stepMs / steps).toFixed(3)} ms, the heights ${(heightMs / steps).toFixed(3)} ms (${(heights / steps).toFixed(0)} a step)`);
  for (const [name, a] of Object.entries(kinds)) {
    if (!a.length) { console.log(`${name}: none`); continue; }
    a.sort((p, q) => p[0] - q[0]);
    const n = a.length, at = (q) => a[Math.min(n - 1, Math.floor(q * n))][0].toFixed(3), c = (f) => a.filter((p) => f(p[0])).length, pc = (k) => `${k} (${(100 * k / n).toFixed(2)} %)`;
    console.log(`${name}: ${n} looks; off the ground by, the lowest ${at(0)} m, 1 in 100 ${at(0.01)}, half ${at(0.5)}, 99 in 100 ${at(0.99)}, the highest ${at(1)}`);
    console.log(`  in it by more than 10 cm ${pc(c((d) => d < -0.1))}, 25 cm ${pc(c((d) => d < -0.25))}; over it by more than 25 cm ${pc(c((d) => d > 0.25))}, 50 cm ${pc(c((d) => d > 0.5))}; far off (a footbridge) ${apart[name] ?? 0}`);
    const hops = a.filter((p) => p[3] > 0.8).length; console.log(`  up or down against the ground faster than 0.8 m/s: ${pc(hops)}, the fastest ${a.reduce((m, p) => Math.max(m, p[3]), 0).toFixed(1)} m/s`);
    const worst = (list) => { const got = []; for (const p of list) { if (got.length > 7) break; if (got.every((g) => Math.hypot(g[1] - p[1], g[2] - p[2]) > 60)) got.push(p); } const rise = (x, y) => Math.hypot(drawn.at(x + 0.5, y) - drawn.at(x - 0.5, y), drawn.at(x, y + 0.5) - drawn.at(x, y - 0.5)); return got.map((p) => `${p[0].toFixed(2)} at ${p[1].toFixed(0)},${p[2].toFixed(0)} (ground 1:${(1 / Math.max(rise(p[1], p[2]), 1e-3)).toFixed(1)})`).join('  '); };
    console.log('  lowest:', worst(a)); console.log('  highest:', worst([...a].reverse()));
  }
} finally { await vite.close(); }
