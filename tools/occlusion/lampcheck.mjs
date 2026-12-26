// The vehicles' lamps at night in Rust (which: wasm/accra-sim/src/lamps.rs; where and how bright: wasm/accra-lights/src/lamps.rs; found in the
// models: wasm/accra-cars), against the TypeScript that did it until 26 Dec 2026: src/npc/headlights.ts and the local lights
// (src/render/lights) run whole out of a copy of src/ as it was and out of src/ now, on the same recorded snapshots, with the real models and what
// each preset has. The same vehicles in the same order, the night light pass's block, and the block the shaders read the lights
// from: all the same bits.
//   gunzip -c public/data/v1/traffic.bin > traffic.raw
//   (cd wasm/accra-sim && for q in medium high ultra; do LAMPS=$q.raw cargo run --release --example cullcheck -- traffic.raw 8 $q; done)
//   git archive <the commit before this went in> src | tar -x -C <folder>; ln -s "$PWD/node_modules" "$PWD/public" <folder>
//   node tools/occlusion/lampcheck.mjs <folder> medium.raw high.raw ultra.raw [--new=<folder>]
import { createServer } from 'vite';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import * as THREE from 'three';

const ROOT = new URL('../..', import.meta.url).pathname, args = process.argv.slice(2).filter((a) => !a.startsWith('--')), arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const roots = { '/old/': resolve(args[0]), '/new/': resolve(arg('new', ROOT)) }, files = args.slice(1);
globalThis.location = { search: '', href: 'http://game/' };
globalThis.fetch = async (u) => {
  const p = String(u).split('?')[0].replace(/^file:\/\//, '').replace('http://game', ''), base = Object.keys(roots).find((b) => p.startsWith(b)), at = base ? p.slice(base.length) : p;
  const file = at.includes('/@fs/') ? at.slice(at.indexOf('@fs') + 3) : base ? join(roots[base], at) : existsSync(p) ? p : join(ROOT, 'public', p);
  if (!existsSync(file)) return new Response(null, { status: 404 });
  return new Response(readFileSync(file), { headers: { 'content-type': file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } });
};
let load2, scope = null;
globalThis.Worker = class {
  constructor(url) { this.up = (async () => { if (!scope) { scope = globalThis.self = {}; await load2(new URL(url).pathname); } return scope; })(); }
  postMessage(m) { this.up.then((s) => { s.postMessage = (d) => this.onmessage?.({ data: d }); s.onmessage({ data: m }); }).catch((e) => this.onerror?.({ message: String(e) })); }
  terminate() {}
};
const servers = [];
async function tree(base) {
  const vite = await createServer({ root: roots[base], base, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false, ws: false, fs: { strict: false } }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  servers.push(vite);
  return (f) => vite.ssrLoadModule(f);
}
/** a renderer that draws nothing: what the lights ask of theirs */
const renderer = () => ({ getContext: () => new Proxy({}, { get: (_, k) => (/^[A-Z]/.test(String(k)) ? 1 : () => ({})) }), getDrawingBufferSize: (v) => v.set(1512, 982), render() {}, compile() {} });

let bad = 0;
const bits = (what, a, b) => {
  const p = new Uint32Array(Float32Array.from(a).buffer), q = new Uint32Array(Float32Array.from(b).buffer);
  return words(what, p, q);
};
const words = (what, p, q) => {
  if (p.length !== q.length) { if (bad++ < 20) console.log(`${what}: ${p.length} / ${q.length} long`); return; }
  for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) { if (bad++ < 20) { const f = (x) => new Float32Array(Uint32Array.of(x).buffer)[0]; console.log(`${what}, number ${i}: ${f(p[i])} was, ${f(q[i])} now`); } }
};
const quiet = console.warn;
try {
  const was = await tree('/old/'), now = await tree('/new/');
  load2 = now;
  console.warn = () => {};
  const [A, B] = await Promise.all([was, now].map(async (t) => ({ ...(await t('/src/npc/assets.ts')), ...(await t('/src/npc/headlights.ts')), ...(await t('/src/render/lights/index.ts')) })));
  if (B.Headlights.prototype.vehicles || A.Headlights.prototype.snap.length !== 2) throw new Error('the first folder is not from before the choice was moved');
  const { getQuality } = await now('/src/core/quality.ts');
  for (const file of files) {
    const name = ['low', 'medium', 'high', 'ultra'].find((n) => basename(file).includes(n)), q = getQuality(new URLSearchParams(`q=${name}`));
    const b = readFileSync(file), a = new Float32Array(b.buffer, b.byteOffset, b.byteLength >> 2);
    // (what the recording's simulation was asked for: the vehicles lit at most, the beams at most, how far)
    const [, most1, beams1, reach1] = a, had = [q.lifeHeadlightMax, q.lifeBeams, q.lifeHeadlights];
    if (had.join() !== [most1, beams1, reach1].join()) console.log(`${name}: recorded with ${[most1, beams1, reach1]} (vehicles, beams, metres), the preset has ${had}`);
    Object.assign(q, { lifeHeadlightMax: most1, lifeBeams: beams1, lifeHeadlights: reach1 });
    const ask = ['/data/v1/npc/', q.lifeDetail, false, q.lifeGlass > 0 && q.lifeGloss > 0 && q.lifeDetail >= 2, q.lifeCars, false, q.lifePolice, q.lifeMotos, false, q.beachRides > 0];
    const veh = [await A.loadVehicles(...ask), await B.loadVehicles(...ask)];
    // as the preset has it; then with no local lights, where the pass lights the street alone
    for (const alone of name === 'medium' ? [false] : [false, true]) {
      const blocks = [], commits = [[], []], lights = alone ? [null, null] : [A, B].map((T) => T.LocalLights.install(renderer(), q));
      while (lights.some((l) => l && !l.core)) await new Promise((r) => setTimeout(r, 5));
      const h = [];
      for (const i of [0, 1]) {
        const sink = name === 'medium' ? null : { enabled: true, surf: { value: -1 }, reserveDynamic: (n) => (blocks[i] = new Float32Array(n * 16)), commitDynamic: (n) => commits[i].push(n) };
        h.push(await [A, B][i].Headlights.create(veh[i], { ...q, lightsMergeAt: q.lightsMergeAt || 25 }, sink, lights[i]));
      }
      const cam = new THREE.PerspectiveCamera(62, 1512 / 982, 0.3, 40000);
      let o = 0, snaps = 0, lamps = 0, most = 0, full = 0, lit = 0, kept = 0, frames = 0, merged = 0;
      while (o < a.length) {
        const [len, cap, , , x, y, z] = a.subarray(o, o + 8), f = a.subarray(o + 8, o + 8 + len), at = { x, y: z, z: -y };
        o += 8 + len; snaps++;
        if (alone && snaps % 5) continue;
        // (three's axes: x, up, south)
        if (snaps === 1) h.forEach((k) => k.frame(0, true));   // (it is night: a snapshot is looked at from the next on)
        h[0].snap(f, at); h[1].snap(f);
        const n = f[15], tag = `${name} ${snaps}`;
        lamps += n; most = Math.max(most, n); full += n === cap;
        if (h[0].n !== h[1].n) { bad++; console.log(`${tag}: ${h[1].n} chosen, ${h[0].n} before`); continue; }
        bits(`${tag} chosen`, h[0].sel.slice(0, n * 14), h[1].sel.slice(0, n * 14));
        for (let i = 0; i < n; i++) merged += h[0].sel[i * 14 + 13] >= 25;
        for (const alpha of [0, 0.37, 1]) {
          cam.position.set(at.x, at.y, at.z); cam.rotation.set(0, snaps * 0.7 + alpha * 2, 0, 'YXZ');
          h.forEach((k) => k.frame(alpha, true)); frames++;
          words(`${tag} the pass's`, commits[0].splice(0), commits[1].splice(0));
          if (blocks[0]) bits(`${tag} the pass's block`, blocks[0], blocks[1]);
          words(`${tag} stats`, Object.values(h[0].stats()), Object.values(h[1].stats()));
          lit += h[1].stats().lights;
          if (alone) continue;
          lights.forEach((l) => l.frame(cam, true, 1.5, 3));
          words(`${tag} the lights' block at ${alpha}`, lights[0].block, lights[1].block);
          kept += lights[1].kept;
        }
      }
      console.log(`${name}${alone ? ', the pass alone' : ''}: ${snaps} snapshots, ${lamps} vehicles chosen (${most} at most, at the cap ${full} times, ${merged} far enough for one light), ${frames} frames${alone ? '' : `, ${lit} lights written, ${kept} of them in view`}`);
    }
  }
} finally { console.warn = quiet; for (const s of servers) await s.close(); }
console.log(bad ? `${bad} numbers differ` : 'the same bits');
process.exit(bad ? 1 : 0);
