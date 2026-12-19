// The walls, fences, gates and their crash damage in Rust (wasm/accra-gen src/walls.rs, crash.rs, fence.rs) against what
// they replaced (src/gen/walls.ts and collide.ts before 19 Dec 2026), both run as the generation workers run them: every
// array of a chunk's mesh, its gates, wire, concrete, crash pieces and collision compared, bit for bit, then the jobs
// timed both ways. CLAUDE.md: "every port is proved and benched".
//   node tools/fence/portcheck.mjs <folder of the old files> [--all] [--bench]
// The folder: walls.ts, wallStyles.ts, wallDamage.ts, collide.ts, fence.ts, and the old src/wasm/pkg's accra_gen.js and
// accra_gen_bg.wasm. --all: every chunk of the city, not one in nine (edited ones always). --bench: time them, alone.
import { createServer } from 'vite';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../..', import.meta.url).pathname, OLD = resolve(process.argv[2]), ALL = process.argv.includes('--all'), BENCH = process.argv.includes('--bench');
const FILES = ['walls.ts', 'wallStyles.ts', 'wallDamage.ts', 'collide.ts', 'fence.ts'];
// (the old files' imports point at the tree's, but each other's; what its collision kept to itself let out)
const dir = mkdtempSync(join(OLD, 'run-'));
for (const f of FILES) writeFileSync(join(dir, f), readFileSync(join(OLD, f), 'utf8')
  .replace(/from '(\.\.?\/[^']+)'/g, (m, q) => (FILES.includes(`${q.slice(2)}.ts`) ? m : q.endsWith('/wasm/pkg/accra_gen.js') ? `from '${join(OLD, 'accra_gen.js')}'` : `from '${resolve(ROOT, 'src/gen', q)}'`))
  .replace(/from '(earcut)'/g, (m, q) => `from '${fileURLToPath(import.meta.resolve(q))}'`)
  .replace('\nfunction barrierPrims', '\nexport function barrierPrims'));
const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', server: { middlewareMode: true, watch: null, hmr: false, fs: { strict: false } }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
try {
  const load = (f) => vite.ssrLoadModule(f);
  const now = await load('/src/gen/walls.ts'), was = await load(join(dir, 'walls.ts')), solid = await load(join(dir, 'collide.ts'));
  (await load('/src/destruct/kernel.ts')).initFractureKernelSync(readFileSync(join(ROOT, 'src/wasm/pkg/accra_gen_bg.wasm')));
  (await load(join(OLD, 'accra_gen.js'))).initSync({ module: readFileSync(join(OLD, 'accra_gen_bg.wasm')) });
  const { Container } = await load('/src/data/container.ts'), { decodeWalls } = await load('/src/data/pack.ts'), edits = await load('/src/gen/worldEdits.ts');
  // (a ground of slopes and flats, as the terrain answers)
  const heightAt = (x, y) => (Math.sin(x / 900) > 0.4 ? 20 : 20 + 3 * Math.sin(x / 37) + 2 * Math.cos(y / 23) + 0.02 * (x % 1000));
  const ground = { heightAt };

  // ---- the jobs, as gen.worker.ts calls them: High's view, the plain walls, the fences alone, and the collision
  // (the barriers' concrete, the seventh: left out of a walls.ts that has none, off where only one of the two has it)
  const conc = (f) => /\n  concrete = false,/.test(readFileSync(f, 'utf8')), HAS = { was: conc(join(OLD, 'walls.ts')), now: conc(join(ROOT, 'src/gen/walls.ts')) };
  const fit = (v, has) => (v.length < 7 ? v : [...v.slice(0, 6), ...(has ? [HAS.was && HAS.now && v[6]] : []), ...v.slice(7)]);
  const VIEWS = { high: [true, 500, true, true, false, true, true], medium: [false, 500, false, false, false, true, false], plain: [false, 500, true, true, true, false, false], fences: [false, 500, true, true, true, true, false, true] };
  const old = { view: (a, v) => was.buildWallMesh(...a, ...fit(v, HAS.was)), solids: (a) => { const m = was.buildWallMesh(...a, false, 500); if (!m) return null; const prims = []; if (m.barriers) solid.barrierPrims(m.barriers, a[3], prims); return { meshes: solid.collideWalls(m, a[3], 500), prims }; } };
  const rust = { view: (a, v) => now.buildWallMesh(...a, ...fit(v, HAS.now)), solids: (a) => now.buildWallSolids(...a, false, 500, true, true, false, false) };
  const COLL = ['barriers', 'barrierTris', 'fenceCol', 'wallTris', 'genMs'];
  let arrays = 0, values = 0;
  const bad = new Map();
  const same = (p, q, at) => {
    if (typeof p !== 'object' || !p || !q || typeof q !== 'object') { values++; if (!Object.is(p, q) && p !== q) bad.set(at.replace(/\d+/g, 'n'), `${at}: ${p} / ${q}`); return; }
    if (ArrayBuffer.isView(p) || typeof p[0] === 'number') {
      arrays++; values += p.length;
      if (p.length !== q.length || (ArrayBuffer.isView(q) && ArrayBuffer.isView(p) && p.constructor !== q.constructor)) { bad.set(at.replace(/\d+/g, 'n'), `${at}: ${p.constructor.name} ${p.length} / ${q.constructor.name} ${q.length}`); return; }
      let n = 0, first = -1, most = 0;
      for (let i = 0; i < p.length; i++) if (p[i] !== q[i] && !(p[i] !== p[i] && q[i] !== q[i])) { if (!n++) first = i; most = Math.max(most, Math.abs(p[i] - q[i])); }
      if (n) bad.set(at.replace(/\d+/g, 'n'), `${at}: ${n} of ${p.length} differ from ${first}, most ${most}`);
      return;
    }
    const keys = new Set([...Object.keys(p), ...Object.keys(q)]);
    for (const k of keys) if (!COLL.includes(k)) same(p[k], q[k], `${at}.${k}`);
  };
  const check = (name, a, views) => {
    for (const v of views) same(old.view(a, VIEWS[v]), rust.view(a, VIEWS[v]), `${name} ${v}`);
    same(old.solids(a), rust.solids(a), `${name} collision`);
  };
  const report = (what) => { console.log(`${what}: ${arrays} arrays, ${(values / 1e6).toFixed(1)} M values, ${bad.size ? `${bad.size} kinds differ` : 'every one the same'}`); for (const b of [...bad.values()].slice(0, 25)) console.log('  ', b); if (bad.size) process.exitCode = 1; bad.clear(); arrays = values = 0; };

  // ---- made-up chunks: every type with every option, gates, cuts and crashes
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), pick = (a) => a[Math.floor(rnd() * a.length)];
  const made = [];
  for (let c = 0; c < 48; c++) {
    const added = [], damage = [], bends = [], want = [];
    for (let n = 0; n < 45; n++) {
      let x = -260 + 520 * rnd(), y = -260 + 520 * rnd(), a = 7 * rnd();
      const pts = [[x, y]], mat = n % 14;
      for (let k = 1 + Math.floor(5 * rnd()); k > 0; k--) { a += (rnd() < 0.2 ? 3 : 1.2) * (rnd() - 0.5); const l = rnd() < 0.1 ? 0.03 : 1 + 45 * rnd(); x += l * Math.cos(a); y += l * Math.sin(a); pts.push([+x.toFixed(2), +y.toFixed(2)]); }
      const w = { id: `w${c}_${n}`, pts, h: +(mat === 9 ? pick([0.81, 1.8]) : 0.7 + 2.4 * rnd()).toFixed(2), mat };
      if (rnd() < 0.3) w.colour = '#' + Math.floor(rnd() * 0xffffff).toString(16).padStart(6, '0');
      if (rnd() < 0.3) w.look = [Math.floor(rnd() * 8), Math.floor(rnd() * 30), Math.floor(rnd() * 8)];
      if (rnd() < 0.25) w.zs = pts.map(() => 24 + 2 * rnd());
      if (rnd() < 0.2 && pts.length > 3) w.gaps = [1];
      if (rnd() < 0.4) Object.assign(w, { piers: rnd() < 0.7, pierW: 0.2 + 0.6 * rnd(), pierD: 0.02 + 0.2 * rnd(), pierEvery: 1.5 + 6 * rnd(), spikes: rnd() < 0.5, stagger: 0.02 + 0.28 * rnd() });
      if (rnd() < 0.5) Object.assign(w, { faces: Math.floor(3 * rnd()), taperA: pick([0, 3.8, 8]), taperB: pick([0, 2.1]) });
      if (mat > 11) Object.assign(w, { plinth: pick([0, 0.6]), rails: rnd() < 0.5, gate: pick([0, 1.2, 4]), gateAt: 10 * rnd(), barb: pick([0, 2, 5]), barbLean: 45 * rnd(), barbGap: 0.08 + 0.2 * rnd(), barbEvery: 0.05 + 0.2 * rnd(), barbRust: rnd() });
      added.push(w);
      // (crashes on it: one, or a few close together)
      if (c % 3 === 0 && rnd() < 0.5) for (let k = pick([1, 1, 3]), s = Math.floor((pts.length - 1) * rnd()), f = rnd(); k > 0; k--, f += 0.04) {
        const [p, q] = [pts[s], pts[s + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, t = Math.min(1, f), sd = rnd() < 0.5 ? 1 : -1;
        const X = p[0] + (q[0] - p[0]) * t, Y = p[1] + (q[1] - p[1]) * t, nx = (-(q[1] - p[1]) / l) * sd, ny = ((q[0] - p[0]) / l) * sd;
        if (mat === 10) bends.push(X, Y, nx, ny, 0.2 + 0.5 * rnd(), 1 + 3 * rnd());
        else { const id = damage.length / 9 + 1; damage.push(X + 0.1 * rnd(), Y, heightAt(X, Y) + 0.2 + rnd(), nx, ny, 1 + Math.floor(3 * rnd()), mat === 9 ? 1 : 0, 5 + 150 * rnd(), id); want.push(id); }
      }
    }
    const gates = { added: Array.from({ length: 12 }, (_, n) => { const w = pick(added), p = w.pts[0], q = w.pts[1]; return { id: `g${n}`, x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, hd: 360 * rnd(), w: 1 + 4 * rnd(), h: 1.8 + rnd(), style: n % 5, piers: rnd() < 0.8, lamps: rnd() < 0.5 }; }) };
    made.push({ block: { walls: { added }, gates }, damage: Float32Array.from(damage), bends: Float32Array.from(bends), want: Float32Array.from(want), cut: c % 4 === 1 ? (x, y) => Math.hypot(x - 20, y + 30) < 90 : undefined });
  }
  const none = { chunks: [], quant: 0.1 };
  const args = (m) => [none, 0, 0, [0, 0], ground, m.cut, m.block, [m.block]];
  const crash = (m) => { was.setBarrierDamage(m.bends, m.damage, m.want); now.setBarrierDamage(m.bends, m.damage, m.want); };
  let pieces = 0;
  for (const [c, m] of made.entries()) { crash(m); pieces += now.buildWallMesh(...args(m), ...fit(VIEWS.high, HAS.now))?.fracture?.length ?? 0; check(`made ${c}`, args(m), Object.keys(VIEWS)); }
  if (!pieces) throw new Error('no crash threw a piece: the case is not tested');
  report(`made up, ${made.length} chunks, ${made.reduce((n, m) => n + m.damage.length / 9 + m.bends.length / 6, 0)} crashes (${pieces} broke in pieces)`);
  crash({ bends: new Float32Array(0), damage: new Float32Array(0), want: new Float32Array(0) });

  // ---- the city's own, with the edits as saved
  const data = join(ROOT, 'public/data/v1'), { frame } = JSON.parse(readFileSync(join(data, 'manifest.json'), 'utf8')), D = frame.detail;
  edits.setWorldEdits(JSON.parse(readFileSync(join(ROOT, 'public/edits/world.json'), 'utf8')).blocks); edits.setEditsFrame(D[0], D[1], frame.chunk);
  const city = [];
  let files = 0;
  for (const f of readdirSync(join(data, 'packs')).filter((q) => q.startsWith('w_') && q.endsWith('.bin')).sort()) {
    const raw = readFileSync(join(data, 'packs', f)), b = raw[0] === 0x1f ? gunzipSync(raw) : raw, w = decodeWalls(new Container(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), b.length);
    files++;
    for (const ch of w.chunks) {
      const block = edits.blockEditsOf(ch.ci, ch.cj);
      if (!ALL && !block?.walls && !block?.gates && (ch.ci * 7 + ch.cj) % 9) continue;
      const round = [-1, 0, 1].flatMap((di) => [-1, 0, 1].map((dj) => (di || dj ? edits.blockEditsOf(ch.ci + di, ch.cj + dj) : undefined)));
      city.push([w, ch.ci, ch.cj, [D[0] + (ch.ci + 0.5) * frame.chunk, D[1] + (ch.cj + 0.5) * frame.chunk], ground, undefined, block, round]);
    }
  }
  if (!BENCH) { for (const a of city) check(`city ${a[1]},${a[2]}`, a, a[6] ? Object.keys(VIEWS) : ['high', 'plain']); report(`the city, ${city.length} chunks of ${files} packs`); }

  // ---- timed: each job both ways in turn, so both meet the same machine
  if (BENCH) {
    const dense = city.map((a) => ({ a, n: a[0].chunks.find((c) => c.ci === a[1] && c.cj === a[2]).wl.count })).sort((p, q) => q.n - p.n);
    const sets = { 'the 12 densest chunks': dense.slice(0, 12).map((d) => [d.a]), '40 chunks of the city': dense.filter((_, i) => i % Math.ceil(dense.length / 40) === 0).map((d) => [d.a]),
      '12 made-up chunks of every type': made.filter((m) => !m.damage.length).slice(0, 12).map((m) => [args(m)]) };
    const med = (v) => v.sort((p, q) => p - q)[v.length >> 1];
    for (const [name, set] of Object.entries(sets)) for (const [job, run] of [['the view (High)', (s, a) => s.view(a, VIEWS.high)], ['the collision', (s, a) => s.solids(a)]]) {
      const t = { old: [], rust: [] };
      for (let r = 0; r < 24; r++) for (const [k, s] of r % 2 ? [['rust', rust], ['old', old]] : [['old', old], ['rust', rust]]) { const t0 = performance.now(); for (const [a] of set) run(s, a); if (r >= 8) t[k].push((performance.now() - t0) / set.length); }
      console.log(`${name}, ${job}: TypeScript ${med(t.old).toFixed(2)} ms, Rust ${med(t.rust).toFixed(2)} ms a chunk`);
    }
  }
} finally { await vite.close(); if (existsSync(dir)) rmSync(dir, { recursive: true }); }
