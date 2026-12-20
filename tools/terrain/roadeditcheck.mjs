// The road chunks' Rust (wasm/accra-gen/src/roads) where the saved city does not take it: every kind of edit the editor
// can make on roads, made up from a seed on real blocks (kerbs, drains, markings, surfaces, dropped kerbs, street
// furniture, speed ramps' looks, looks set on roads), the roads drawn in the editor with their speed ramps, and the level
// crossings' answers at points all round them (src/rail/crossings.ts). From a copy of src/ as it was and from src/ now,
// every array bit for bit.
//   node tools/terrain/roadeditcheck.mjs <folder with the old src/> [--new=<folder with the new src/>] [--every=N] [--rounds=N] [--low]
import { createServer } from 'vite';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { serveFiles, terrainOf, workerOf } from './terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const roots = { '/old/': resolve(process.argv[2]), '/new/': resolve(arg('new', ROOT)) }, EVERY = +arg('every', 60), ROUNDS = +arg('rounds', 3), LOW = process.argv.includes('--low');
serveFiles(ROOT, roots);
const TIMES = new Set(['genMs', 'ms', 'buildMs', 'fetchMs', 'fetchBytes', 'id']);
let arrays = 0, values = 0, failed = 0;
const bad = new Map();
function same(p, q, at) {
  const note = (s) => { const k = at.replace(/\d+/g, 'n'); bad.has(k) ? bad.get(k).n++ : bad.set(k, { n: 1, s: `${at}: ${s}` }); };
  if (ArrayBuffer.isView(p) && ArrayBuffer.isView(q)) {
    arrays++; values += p.length;
    if (p.constructor.name !== q.constructor.name || p.length !== q.length) return note(`${p.constructor.name} ${p.length} / ${q.constructor.name} ${q.length}`);
    for (let i = 0; i < p.length; i++) if (!Object.is(p[i], q[i])) return note(`from ${i} of ${p.length}: ${p[i]} / ${q[i]}`);
    return;
  }
  if (typeof p !== 'object' || !p || !q || typeof q !== 'object') { values++; if (!Object.is(p, q)) note(`${p} / ${q}`); return; }
  for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) if (!TIMES.has(k)) same(p[k], q[k], `${at}.${k}`);
}
function tell(what) {
  if (!arrays && !values) throw new Error(`${what}: nothing compared`);
  console.log(`${what}: ${arrays} arrays, ${(values / 1e6).toFixed(2)} M values, ${bad.size ? `${bad.size} kinds differ` : 'every one the same'}`);
  for (const b of [...bad.values()].slice(0, 12)) console.log('  ', b.n, b.s);
  if (bad.size) failed++;
  bad.clear(); arrays = values = 0;
}

// ---- made-up edits
let st = 1;
const rnd = () => { st = (st + 0x6d2b79f5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const of = (l) => l[Math.floor(rnd() * l.length)], yes = (p) => rnd() < p, by = (a, b) => a + (b - a) * rnd(), or = (p, f) => (yes(p) ? f() : undefined);
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
/** a line moved: to a side, reshaped, turned round, cut short or drawn out past its block */
const moved = (p) => {
  let q = p.map((a) => [...a]);
  const i = Math.max(1, Math.floor(rnd() * q.length)), [a, b] = [q[i - 1] ?? q[0], q[i] ?? q[0]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = by(-4, 4), n = [-(b[1] - a[1]) / l * d, (b[0] - a[0]) / l * d];
  q = q.map(([x, y]) => [x + n[0], y + n[1]]);
  if (yes(0.4)) q = q.map(([x, y]) => [x + by(-1, 1), y + by(-1, 1)]);
  if (yes(0.2)) q.reverse();
  if (yes(0.2) && q.length > 3) q = q.slice(1, -1);
  if (yes(0.15)) { const e = q[q.length - 1], f = q[q.length - 2] ?? e; q.push([e[0] + (e[0] - f[0]) * 8, e[1] + (e[1] - f[1]) * 8]); }
  return q;
};
const STYLES = ['solid', 'dash', 'laneDash', 'customDash', 'double', 'dashSolid', 'solidDash', 'edge', 'stop', 'zebra', 'giveWay', 'hatch', 'arrow'];
const MATS = [0, 1, 2, 3, 4, 8, 5, 6, 13, 7, 11], pave = () => clean({ pattern: Math.floor(rnd() * 7), scheme: Math.floor(rnd() * 10), tone: rnd(), angle: or(0.5, () => by(0, 360)) });
const mark = () => ({ style: or(0.7, () => of(STYLES)), colour: or(0.5, () => of([0, 1])), width: or(0.5, () => by(0.05, 2)), wear: or(0.5, rnd), dash: or(0.5, () => by(0.3, 9)), gap: or(0.5, () => by(0, 12)), arrow: or(0.5, () => 1 + Math.floor(rnd() * 6)) });
const gaps = (n) => or(0.4, () => [...new Set([Math.floor(rnd() * n), Math.floor(rnd() * n)])].sort((a, b) => a - b));
const ring = (x, y, r) => { const n = 3 + Math.floor(rnd() * 8), a0 = rnd() * 6; return Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * Math.PI * 2, d = r * by(0.5, 1); return [x + Math.cos(a) * d, y + Math.sin(a) * d]; }); };

/** a block's edits, of its own lines, surfaces and furniture (`rd`: its pack's roads, `s` its place in them) */
function madeUp(rd, s, c, q, K, ads) {
  const line = (k) => Array.from({ length: rd.lnLen[k] }, (_, i) => [c[0] + rd.lnVerts[2 * (rd.lnVert[k] + i)] * q, c[1] + rd.lnVerts[2 * (rd.lnVert[k] + i) + 1] * q]);
  const e = { kerbs: { edits: {}, added: [] }, drains: { edits: {}, added: [] }, markings: { edits: {}, added: [] }, surfaces: { edits: {}, added: [] }, drops: [], furniture: {} };
  let n = 0;
  const id = () => `made_${s.ci}_${s.cj}_${n++}`, nodes = (p) => or(0.3, () => [Math.floor(rnd() * p.length), Math.floor(rnd() * p.length)]);
  for (let j = 0; j < s.line.count; j++) {
    const k = s.line.first + j, kind = rd.lnKind[k];
    if (rd.lnLen[k] < 2) continue;
    const p = line(k);
    if (kind === K.kerb || kind === K.kerbPainted) {
      if (yes(0.12)) e.kerbs.edits[j] = clean({ hidden: or(0.15, () => true), pts: or(0.8, () => moved(p)), paint: or(0.4, () => of([0, 1, 2])), inlets: nodes(p) });
      if (yes(0.03)) { const g = moved(p); e.kerbs.added.push(clean({ id: id(), pts: g, gaps: gaps(g.length), paint: or(0.5, () => of([0, 1, 2])), inlets: nodes(g), hidden: or(0.05, () => true) })); }
      if (yes(0.06)) { const i = 1 + Math.floor(rnd() * (p.length - 1)), [a, b] = [p[i - 1], p[i]]; e.drops.push(clean({ id: id(), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, hd: (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI,
        len: by(0.8, 4), slope: by(0.5, 2), depth: by(0.8, 3), ends: or(0.3, () => of([1, 2])), level: or(0.2, () => true), tactile: of([0, 1, 2]), tw: 0.8 })); }
    } else if (kind === K.drainOpen || kind === K.drainSlab || kind === K.ditch) {
      const cover = () => or(0.5, () => p.map(() => of([0, 1, 2, 3])));
      if (yes(0.15)) e.drains.edits[j] = clean({ hidden: or(0.15, () => true), pts: or(0.6, () => moved(p)), kind: or(0.5, () => of([0, 1, 2])), w: or(0.5, () => by(0.3, 1.6)), cover: cover() });
      if (yes(0.05)) { const g = moved(p); e.drains.added.push(clean({ id: id(), pts: g, gaps: gaps(g.length), kind: of([0, 1, 2]), w: by(0.3, 1.6), cover: cover() })); }
    } else if (kind !== 40 && yes(0.12)) {
      e.markings.edits[j] = clean({ hidden: or(0.1, () => true), pts: or(0.6, () => moved(p)), ...mark() });
      if (yes(0.3)) { const g = moved(p); e.markings.added.push(clean({ id: id(), pts: g, gaps: gaps(g.length), closed: or(0.2, () => true), ...mark(), style: of(STYLES) })); }
    }
  }
  for (let j = 0; j < s.surf.count; j++) {
    const k = s.surf.first + j, r0 = rd.rsRingFirst[k], rings = Array.from({ length: rd.rsRings[k] }, (_, r) => Array.from({ length: rd.rsRingLen[r0 + r] }, (_, i) => [c[0] + rd.rsVerts[2 * (rd.rsRingVert[r0 + r] + i)] * q, c[1] + rd.rsVerts[2 * (rd.rsRingVert[r0 + r] + i) + 1] * q]));
    if (yes(0.08)) { const dx = by(-2, 2), dy = by(-2, 2); e.surfaces.edits[j] = clean({ hidden: or(0.1, () => true), rings: or(0.3, () => rings.map((r) => r.map(([x, y]) => [x + dx, y + dy]))), mat: or(0.6, () => of(MATS)), pave: or(0.4, pave) }); }
    if (yes(0.04) && rings[0]) { const [x, y] = of(rings[0]), o = ring(x, y, by(3, 30)); e.surfaces.added.push(clean({ id: id(), rings: yes(0.2) ? [o, ring(x, y, 1).reverse()] : [o], mat: of(MATS), raised: or(0.4, () => true), pave: or(0.4, pave), keep: or(0.2, () => true), sk: or(0.3, () => of([2, 4])) })); }
  }
  for (let j = 0; j < s.furn.count; j++) {
    if (!yes(0.12)) continue;
    const k = s.furn.first + j, x = c[0] + rd.fxQ[2 * k] * q, y = c[1] + rd.fxQ[2 * k + 1] * q, at = yes(0.5);
    e.furniture[j] = clean({ hidden: or(0.2, () => true), x: at ? x + by(-9, 9) : undefined, y: at ? y + by(-9, 9) : undefined, hd: or(0.5, () => by(0, 360)), style: or(0.4, () => of(['curved', 'angled'])), heads: or(0.4, () => of([1, 2])),
      solar: or(0.3, () => yes(0.5)), colour: or(0.4, () => of(['orange', 'white'])), sign: or(0.4, () => clean({ ad: of(ads), w: or(0.5, () => by(0.4, 2)), h: or(0.5, () => by(0.5, 3)) })) });
  }
  return e;
}

const servers = [];
try {
  const trees = [];
  for (const base of ['/old/', '/new/']) {
    const v = await createServer({ root: roots[base], base, configFile: false, logLevel: 'error', resolve: { alias: { '@sculptor': join(roots[base], 'src/editor/vendor/sculptor') } }, define: { __EDITOR__: 'true' }, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, hmr: false, ws: false, fs: { strict: false } } });
    servers.push(v); trees.push(v);
  }
  const { terrain: T, world, manifest } = await terrainOf(trees[0], ROOT, '/old/'), { frame } = manifest, D = frame.detail, size = frame.chunk;
  const gens = [];
  for (const v of trees) {
    const w = await workerOf(() => v.ssrLoadModule('/src/workers/gen.worker.ts')), on = !LOW;
    w.send({ type: 'init', dataRoot: '/data/v1/', detail: D, chunk: size, workerIndex: 0, m5: true, hero: true, fuel: true, wear: on, weathered: on, concrete: on, drainCover: on, track: on, medians: true, crossings: true, gates: true, roofKit: 1, terrain: structuredClone(T) });
    gens.push(w);
  }
  let id = 1;
  const both = async (m, key) => Promise.all(gens.map((w) => w.ask(structuredClone(m), key)));
  const { decodePack } = await trees[0].ssrLoadModule('/src/data/pack.ts'), { fetchContainer } = await trees[0].ssrLoadModule('/src/data/container.ts');
  // (the pack's line kinds: src/gen/roads.ts LK)
  const LK = { kerb: 0, kerbPainted: 1, drainOpen: 10, drainSlab: 11, ditch: 12 }, ads = (await trees[0].ssrLoadModule('/src/render/ads/catalogue.ts')).ADS.map((a) => a.id);
  const look = await trees[0].ssrLoadModule('/src/roads/look.ts'), sides = await trees[0].ssrLoadModule('/src/roads/sides.ts');

  // ---- the blocks: some through the city, every one with a speed ramp or a level crossing
  const X0 = JSON.parse(readFileSync(join(ROOT, 'public/data/v1/rail/crossings.json'), 'utf8'));
  const todo = [];
  for (let i = 0; i < frame.chunkGrid[0] >> 2; i++) for (let j = 0; j < frame.chunkGrid[1] >> 2; j++) {
    const f = `/data/v1/packs/r_${i}_${j}.bin`;
    if (!existsSync(join(ROOT, 'public', f))) continue;
    const { container, bytes } = await fetchContainer(f), p = decodePack(container, bytes);
    for (const s of p.chunks) {
      let ramp = false;
      for (let k = s.furn.first; k < s.furn.first + s.furn.count; k++) ramp ||= p.roads.fxType[k] === 17 || p.roads.fxType[k] === 33;
      const rail = X0.crossings.some((x) => Math.floor((x.x0 - D[0]) / size) === s.ci && Math.floor((x.y0 - D[1]) / size) === s.cj);
      if (rail || (s.ci * 31 + s.cj * 7) % (ramp ? Math.ceil(EVERY / 4) : EVERY) === 0) todo.push({ p, s, file: `packs/r_${i}_${j}.bin`, ramp, rail });
    }
  }
  console.log(`${todo.length} blocks: ${todo.filter((t) => t.ramp).length} with speed ramps, ${todo.filter((t) => t.rail).length} with level crossings; ${ROUNDS} rounds${LOW ? ', as on Low' : ''}`);
  for (let round = 0; round < ROUNDS; round++) {
    st = 1000 + round;
    const blocks = structuredClone(world.blocks), ramps = [], looks = { lines: [], starts: [0], hw: [], looks: [] };
    for (const { p, s } of todo) {
      const c = [D[0] + (s.ci + 0.5) * size, D[1] + (s.cj + 0.5) * size], rd = p.roads;
      blocks[`${s.ci},${s.cj}`] = { ...blocks[`${s.ci},${s.cj}`], ...madeUp(rd, s, c, p.quant, LK, ads) };
      for (let k = s.furn.first; k < s.furn.first + s.furn.count; k++) if ((rd.fxType[k] === 17 || rd.fxType[k] === 33) && yes(0.5)) ramps.push(c[0] + rd.fxQ[2 * k] * p.quant, c[1] + rd.fxQ[2 * k + 1] * p.quant, of([0, 0.05, 0.12]), of([0, 1.5, 5]), of([0, 0.04, 0.2]), of([0, 2, 5]));
      // (looks on some of its roads)
      for (let k = s.line.first; k < s.line.first + s.line.count; k++) {
        if (!rd.lnAx || rd.lnAx[k] < 0 || !yes(0.15) || looks.looks.length > 900) continue;
        for (let i = 0; i < rd.lnLen[k]; i++) looks.lines.push(c[0] + rd.lnVerts[2 * (rd.lnVert[k] + i)] * p.quant, c[1] + rd.lnVerts[2 * (rd.lnVert[k] + i) + 1] * p.quant);
        looks.starts.push(looks.lines.length / 2); looks.hw.push(Math.max(1, rd.lnW[k] / 20));
        const pavers = () => ({ pattern: of(look.PAVER_PATTERNS), scheme: of(look.PAVER_SCHEMES), tone: rnd() });
        const side = () => clean({ paint: or(0.5, () => of(sides.CURB_PAINTS)), style: or(0.5, () => of(sides.CURB_STYLES)), pave: or(0.5, () => of(look.ROAD_MATERIALS)), pavers: or(0.3, pavers) });
        looks.looks.push(clean({ shoulder: or(0.3, () => of(['same', ...look.ROAD_MATERIALS])), wear: or(0.5, rnd), traffic: or(0.5, rnd), paint: or(0.5, rnd), lines: or(0.4, () => of(['class', 'white'])), seed: or(0.4, () => Math.floor(rnd() * 256)),
          grates: or(0.3, () => yes(0.5)), manholes: or(0.3, () => yes(0.5)), dust: or(0.3, () => yes(0.5)), ruts: or(0.3, () => yes(0.5)), dustAmount: or(0.3, () => by(0, 2)), median: or(0.4, () => of(look.MEDIAN_FILLS)), pavers: or(0.2, pavers), l: or(0.4, side), r: or(0.4, side) }));
      }
    }
    for (const w of gens) {
      w.send({ type: 'edits', blocks: structuredClone(blocks), fuel: world.fuel ?? undefined });
      w.send({ type: 'ramps', ramps: Float32Array.from(ramps) });
      // (the last round without looks, so the paths taken with none near meet the edits too)
      w.send({ type: 'roadLooks', looks: round === ROUNDS - 1 && ROUNDS > 1 ? { lines: new Float64Array(0), starts: Uint32Array.of(0), hw: new Float64Array(0), looks: [] }
        : { lines: Float64Array.from(looks.lines), starts: Uint32Array.from(looks.starts), hw: Float64Array.from(looks.hw), looks: structuredClone(looks.looks) } });
    }
    for (const { s, file } of todo) for (const [kind, f] of [['roads', file], ['detail', file], ['collide', `r|${file}`], ['collide', `d|${file}`]]) {
      const [o, n] = await both({ type: 'chunk', id: ++id, ci: s.ci, cj: s.cj, file: f, kind }, id);
      same(o, n, `${kind} ${s.ci},${s.cj}`);
    }
    tell(`round ${round + 1}: ${looks.looks.length} looks, ${ramps.length / 6} ramps' looks, edits on every block`);
  }

  // ---- roads drawn in the editor, with speed ramps of their own
  const at = [-2400, -7600], list = [];
  for (let i = 0; i < 24; i++) {
    st = 5000 + i;
    const x = at[0] + (i % 6) * 130, y = at[1] + Math.floor(i / 6) * 260, n = 3 + (i % 4), pts = Array.from({ length: n }, (_, k) => [by(-12, 12), 0, k * 55 + by(-5, 5)]), wide = i % 3 === 0;
    list.push({ id: `road_${i}`, name: `r${i}`, kind: 'road', parentId: null, visible: true, locked: false, position: [x, 0, -y], rotation: [0, 0, 0], scale: [1, 1, 1],
      data: { primitive: 'road', oneWay: false, closed: false, class: wide ? 'primary' : 'residential', type: wide ? 'primary' : 'residential', lanes: wide ? 4 : 2, width: wide ? 18 : 6.8, points: pts,
        furniture: { curbs: 'both', sidewalks: 'both', sidewalkWidth: 2.4, median: wide, speedRamps: pts.slice(1, -1).map((_, k) => clean({ node: k + 1, high: or(0.5, () => by(0.03, 0.2)), top: or(0.5, () => by(1, 6)), slope: or(0.5, () => by(0.03, 0.3)), across: or(0.3, () => by(2, 8)) })) } } });
  }
  for (const look of [{ city: true, wear: true }, { city: true, wear: false }]) {
    const [o, n] = await both({ type: 'drawnRoads', id: ++id, entities: list, look }, id);
    if (!o.result?.rampSigns?.length || !n.result) throw new Error(`the drawn roads: ${o.message ?? 'no ramps'} / ${n.message ?? ''}`);
    // (a ramp's end comes down to nothing at its foot, and the TypeScript asked a face of no width there which way it
    // looks: the triangle beside it came out facing into the ramp. The Rust turns it out; nothing else may differ)
    const I = o.result.city.raised.indices, J = n.result.city.raised.indices, P = n.result.city.raised.positions;
    let turned = 0, out = 0;
    for (let t = 0; t < I.length; t += 3) {
      if (I[t] === J[t] && I[t + 1] === J[t + 2] && I[t + 2] === J[t + 1]) {
        const v = (k, a) => P[3 * J[t + k] + a] - P[3 * J[t] + a], lie = Math.hypot(v(1, 1) * v(2, 2) - v(1, 2) * v(2, 1), v(1, 2) * v(2, 0) - v(1, 0) * v(2, 2), v(1, 0) * v(2, 1) - v(1, 1) * v(2, 0)) / 2;
        // (what is beside it: the next of the same end, which the TypeScript had right)
        turned++; out = Math.max(out, lie); J[t + 1] = I[t + 1]; J[t + 2] = I[t + 2];
      }
    }
    console.log(`  ${turned} triangles turned round of ${I.length / 3}, the largest ${out.toFixed(3)} m2; ${o.result.rampSigns.length / 4} ramp signs`);
    same(o, n, 'drawn roads');
  }
  tell('drawn roads with speed ramps');

  // ---- the level crossings' answers
  const [A, B] = await Promise.all(trees.map(async (v) => new (await v.ssrLoadModule('/src/rail/crossings.ts')).Crossings(X0)));
  for (const k of ['n', 'a', 'b', 'k', 'D', 'cx', 'cy', 'kind', 'box', 'route', 'rs', 'warn', 'half']) same(A[k], B[k], `crossings.${k}`);
  st = 9000;
  for (let i = 0; i < A.n; i++) {
    const p = [0, 0], q = [0, 0], u = [0, 0, 0], w = [0, 0, 0];
    A.strip(i, u); B.strip(i, w); same(u, w, 'strip');
    for (let k = 0; k < 400; k++) {
      const s = by(-10, 80), d = by(-9, 9), x = A.cx[i] + by(-35, 35) * of([0.1, 0.3, 1]), y = A.cy[i] + by(-35, 35) * of([0.1, 0.3, 1]);
      A.point(i, s, d, p); B.point(i, s, d, q); same(p, q, 'point');
      A.dir(i, s, p); B.dir(i, s, q); same(p, q, 'dir');
      same(A.liftAt(x, y), B.liftAt(x, y), 'liftAt'); same(A.dropAt(x, y), B.dropAt(x, y), 'dropAt'); same(A.onTrack(x, y, 0.4), B.onTrack(x, y, 0.4), 'onTrack');
    }
  }
  tell(`${A.n} level crossings`);
} finally { for (const s of servers) await s.close(); }
process.exit(failed ? 1 : 0);
