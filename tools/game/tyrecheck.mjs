// The tyres' marks, smoke, dust, mud and the grass's wear in Rust (wasm/accra-ground tyres.rs, wear.rs; src/game/tyres.ts)
// against the TypeScript they replaced (tools/game/ts/tyres.ts): both whole, on the same drives over the city's own ground,
// their rings compared bit for bit and the wear's map to one step in 255, then each timed in turn. CLAUDE.md: "every port is
// proved and benched".
//   node tools/game/tyrecheck.mjs [--seconds=40] [--rounds=25]
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { rolldown } from 'rolldown';
import { terrainOf } from '../terrain/terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, arg = (k, d) => +(process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d);
const SECONDS = arg('seconds', 40), ROUNDS = arg('rounds', 25);
globalThis.addEventListener = () => {};
const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const { terrain } = await terrainOf(vite, ROOT);
await vite.close();
// (bundled as the game ships them)
const b = await rolldown({ input: 'both', logLevel: 'silent', transform: { define: { __EDITOR__: 'true', 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.DEV': 'false', 'import.meta.env': '({})' } },
  plugins: [{ name: 'both', resolveId: (id) => (id === 'both' ? id : null), load: (id) => (id === 'both' ? `export { Tyres as Old } from '${ROOT}tools/game/ts/tyres.ts'; export { Tyres as New } from '${ROOT}src/game/tyres.ts';
    export { initGround } from '${ROOT}src/gen/groundKernel.ts'; export { TerrainSampler } from '${ROOT}src/gen/terrainSampler.ts'; export * from '${ROOT}src/game/shared.ts'; export { Scene, Vector3, Quaternion } from 'three';` : null) }] });
const { output } = await b.generate({ format: 'esm', codeSplitting: false });
const M = await import(`data:text/javascript;base64,${Buffer.from(output[0].code).toString('base64')}`);
await M.initGround(readFileSync(new URL('../../src/wasm/ground/accra_ground_bg.wasm', import.meta.url)));
const { S, V, VEH_OFF, VEH_REC, SNAP_LEN } = M, ground = new M.TerrainSampler(terrain);

// ---- the drives: sixteen vehicles about Labadi for so many seconds, 120 snapshots a second
let seed = 11;
const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const models = Array.from({ length: 6 }, (_, k) => (k === 4 ? undefined : { axleF: 1.2 + 0.1 * k, axleR: -1.3 - 0.07 * k, r: 0.3 + 0.02 * k, track: 0.7 + 0.03 * k, wid: 1.8 }));
const cars = Array.from({ length: 16 }, (_, i) => ({ x: 6500 + 700 * rnd(), y: -1800 + 500 * rnd(), h: rnd() * 6.28, v: 4 + rnd() * 30, model: i % 6, role: i % 10, wheels: i % 5 === 3 ? 2 : 4, slot: i === 15 ? 17 : (i * 7) % 16 }));
const ox = 6400, oy = -1700, q = new M.Quaternion(), qy = new M.Quaternion(), up = new M.Vector3(0, 1, 0), side = new M.Vector3(0, 0, 1);
const snaps = [];
for (let n = 0; n < SECONDS * 120; n++) {
  const c = new Float32Array(SNAP_LEN), t = n / 120;
  c[S.time] = 5 + t; c[S.ox] = ox; c[S.oy] = oy; c[S.nVeh] = 16;
  cars.forEach((a, i) => {
    const o = VEH_OFF + i * VEH_REC, sl = Math.max(0, Math.sin(t * 0.7 + i));
    a.h += (Math.sin(t * 0.4 + i * 2) * 0.6 * a.v / 15) / 120;
    const v = a.v * (0.55 + 0.45 * Math.sin(t * 0.23 + i)) * (i === 9 ? -0.3 : 1);
    a.x += Math.cos(a.h) * v / 120; a.y += Math.sin(a.h) * v / 120;
    // (now and then put somewhere else: a reset)
    if (n % 1700 === 900 + i) a.x += 40;
    const z = ground.drawnAt(a.x, a.y) + 0.5;
    q.setFromAxisAngle(up, a.h).multiply(qy.setFromAxisAngle(side, 0.05 * Math.sin(t * 3 + i)));
    c.set([a.x - ox, z, -(a.y - oy), q.x, q.y, q.z, q.w, a.model, i === 0 ? 4 : 0], o);
    for (let w = 0; w < 4; w++) {
      c[o + V.wheelY + w] = -0.15 + 0.05 * Math.sin(t * 9 + w);
      c[o + V.tyres + w] = Math.min(1, Math.max(0, sl * 1.3 - 0.3 + 0.1 * Math.sin(t * 20 + w)));
    }
    const soft = Math.sin(a.x / 37) + Math.cos(a.y / 29) > 0.1 ? 15 : Math.sin(a.x / 5) > 0.8 ? 5 : 0;
    c[o + V.tyres + 4] = soft | ((n + i * 31) % 260 < 12 ? 3 : 15) << 4;
    c[o + V.speed] = v; c[o + V.wheels] = a.wheels; c[o + V.role] = a.role; c[o + V.slot] = a.slot;
  });
  snaps.push(c);
}
const soil = (x, y, out) => {
  const h = Math.abs(Math.sin(Math.floor(x / 10) * 12.9898 + Math.floor(y / 10) * 78.233) * 43758.5453) % 1;
  out[0] = h < 0.1 ? -1 : (h * 7.7) % 1; out[1] = h > 0.6 ? (h - 0.6) * 2.5 : h * 0.3;
};

// ---- the clock both read, and the wear's map as the TypeScript stamped it, round the player
let clock = 0;
const real = performance.now.bind(performance);
performance.now = () => clock;
const N = 256, T = 0.25, HALF = 32;
class Plain {
  map = new Uint8Array(N * N); cx = NaN; cz = NaN; any = false;
  centre(x, z) { this.cx = Math.round(x / T) * T; this.cz = Math.round(z / T) * T; }
  reset() { this.map.fill(0); this.any = false; }
  add(ax, az, bx, bz, width, strength) {
    if (!this.any) { if (!this.laying && !(Math.abs(ax - this.cx) <= 16 && Math.abs(az - this.cz) <= 16)) this.centre(ax, az); this.any = true; }
    const x0 = this.cx - HALF, z0 = this.cz - HALF, r = width / 2 + T / 2, v = Math.round(strength * 255), at = (a) => Math.floor(a / T);
    const i0 = Math.max(0, at(Math.min(ax, bx) - r - x0)), i1 = Math.min(N - 1, at(Math.max(ax, bx) + r - x0)), j0 = Math.max(0, at(Math.min(az, bz) - r - z0)), j1 = Math.min(N - 1, at(Math.max(az, bz) + r - z0));
    const dx = bx - ax, dz = bz - az, l2 = Math.max(1e-6, dx * dx + dz * dz);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x0 + (i + 0.5) * T, pz = z0 + (j + 0.5) * T, u = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / l2));
      const e = Math.sqrt((ax + dx * u - px) ** 2 + (az + dz * u - pz) ** 2) / r;
      if (e < 1) this.map[j * N + i] = Math.max(this.map[j * N + i], Math.round(v * (1 - e * e)));
    }
  }
  frame(x, z, relay) {
    if (!this.any || !(Math.abs(x - this.cx) > 16 || Math.abs(z - this.cz) > 16)) return;
    this.reset(); this.centre(x, z);
    this.laying = true; relay(this); this.laying = false;
  }
}
const make = async (cls, marks, smoke, wear, kernel, of = soil) => {
  const scene = new M.Scene(), t = cls === M.Old ? new cls(scene, 0, marks, smoke, wear, (x, y) => ground.drawnAt(x, y), of) : new cls(scene, 0, marks, smoke, wear, kernel ? ground.k : null, (x, y) => ground.drawnAt(x, y), of);
  await new Promise((r) => setTimeout(r));
  t.screech = { l: 0, level(l) { this.l = l; } };
  // (the TypeScript broke a track at each change of ground; the game's no longer does)
  t.k?.with_gaps();
  return t;
};
const bits = (a) => new Uint32Array(a.buffer, a.byteOffset, a.length);
let bad = 0;
for (const [marks, smoke, kernel] of [[4096, 256, true], [512, 48, true], [2048, 96, false]]) {
  clock = 0;
  const plain = new Plain(), old = await make(M.Old, marks, smoke, plain, true), now = await make(M.New, marks, smoke, true, kernel);
  let differ = 0, frames = 0, segs = 0, wearOff = 0, wearMost = 0, worn = 0, lastAt = 0;
  for (let n = 0; n < snaps.length; n++) {
    // (the page's frames: two in three snapshots seen, one of them twice)
    if (n % 3 === 1) continue;
    for (let again = n % 3 === 2 ? 2 : 1; again > 0; again--) {
      clock = 1000 + n * 1000 / 120 + again;
      const c = snaps[n], px = c[VEH_OFF] + ox, pz = c[VEH_OFF + 2] - oy;
      old.update(c, models, 0, px, pz); now.update(c, models, 0, px, pz);
      frames++;
      const told = again === 1 && n % 3 !== 2 && old.screech.l !== now.screech.l;
      const o = old.marks.geometry, m = now.marks.geometry;
      if (told || o.instanceCount !== m.instanceCount || old.marks.visible !== now.marks.visible || old.puffs.visible !== now.puffs.visible || old.marks.position.x !== now.marks.position.x) differ++;
    }
    segs += (old.segAt - lastAt + marks) % marks; lastAt = old.segAt;
    if (n % 90 && n < snaps.length - 3) continue;
    for (const k of ['segBuf', 'puffBuf']) { const a = bits(old[k].array), e = bits(now[k].array); for (let i = 0; i < a.length; i++) if (a[i] !== e[i]) differ++; }
    const w = now.wear.map();
    for (let i = 0; i < w.length; i++) { const e = Math.abs(w[i] - plain.map[i]); if (e) wearOff++; if (w[i]) worn++; wearMost = Math.max(wearMost, e); }
  }
  if (differ || wearMost > 1) bad++;
  console.log(`marks ${marks}, puffs ${smoke}, height ${kernel ? 'in the kernel' : 'from the page'}: ${frames} frames, ${segs} segments; ${differ} numbers differ; the wear ${wearOff} of ${worn} worn texels off, by ${wearMost} of 255 at most`);
}

// ---- the times: each snapshot once, in rounds, one after the other (the soil a look in a table, as the game's is)
const cells = Float32Array.from({ length: 4096 }, (_, i) => { const o = new Float32Array(2); soil((i % 64) * 10, (i >> 6) * 10, o); return o[i & 1]; });
const quick = (x, y, out) => { const i = (Math.floor(x / 10) & 63) | (Math.floor(y / 10) & 63) << 6; out[0] = cells[i]; out[1] = cells[i ^ 1]; };
const time = {}, kinds = [['TypeScript', M.Old, null], ['Rust', M.New, false], ['Rust with the grass worn', M.New, true]];
for (let r = 0; r < ROUNDS; r++) for (const [name, cls, wear] of kinds) {
  clock = 0;
  const t = await make(cls, 4096, 256, wear, true, quick);
  for (let n = 0; n < 4; n++) t.update(snaps[n], models, 0, 0, 0);
  const a = real();
  for (let n = 4; n < snaps.length; n += 2) { clock = 1000 + n * 1000 / 120; const c = snaps[n]; t.update(c, models, 0, c[VEH_OFF] + ox, c[VEH_OFF + 2] - oy); }
  (time[name] ??= []).push((real() - a) / ((snaps.length - 4) / 2) * 1000);
}
for (const [name, l] of Object.entries(time)) console.log(`${name}: ${l.sort((a, b) => a - b)[l.length >> 1].toFixed(2)} us a frame (${l[0].toFixed(2)} to ${l.at(-1).toFixed(2)}), sixteen vehicles`);
if (bad) { console.log('NOT the same'); process.exitCode = 1; } else console.log('the same');
process.exit();
