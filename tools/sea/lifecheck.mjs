// node tools/sea/lifecheck.mjs [walks, 24] [--bench]: what lives under the water, laid out and chosen in Rust
// (wasm/accra-sea/src/life.rs) against the TypeScript it replaced (src/gen/place/seaLife.ts, seaAmbient.ts, seaLayout.ts as
// committed before the port, with the two lines that were changed on the same day), over the game's own ground: cameras that
// stand, swim, drive and jump about the sea and the lakes, looking every way, with the editor's areas, with kinds halved,
// doubled, sized, coloured and let into other depths, with kinds hidden. Every ask's plants at every level and fish, every
// area's box and counts, the nearest of a kind and the pinned groups: to the bit, with the rules as they were (rules 0).
// Then the newer rules (seaLife.ts RULES, `floor`): that nothing is missing which the page's shaders would draw, from where the
// eye was at the ask or as far off as it goes before the next one; and what they send against what was sent.
// Then the page's side (src/render/seaLife): its buffers after each answer, against the whole of the same choice from a second kernel, as the
// camera goes about, kinds are hidden, shown and changed, areas come and go and one is held alone (the editor's Inspect).
// The fish kit's kinds (25 Dec 2026: species.ts, after the thirteen there were) are in all of it but the first part, which the TypeScript never
// had them in; a fish's last number was put another way then (`asNow`).
// --bench: the same asks timed both ways.
import { rolldown } from 'rolldown';
import { createServer } from 'vite';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { terrainOf } from '../terrain/terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, COMMIT = 'b5d1f4cc', WALKS = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a))) || 24, BENCH = process.argv.includes('--bench');
const out = mkdtempSync(join(tmpdir(), 'lifecheck-')), git = (p, encoding) => execFileSync('git', ['show', `${COMMIT}:${p}`], { cwd: ROOT, encoding, maxBuffer: 1 << 28 });
const has = (p) => { try { execFileSync('git', ['cat-file', '-e', `${COMMIT}:${relative(ROOT, p)}`], { cwd: ROOT, stdio: 'ignore' }); return true; } catch { return false; } };
/** what was changed in the TypeScript after that commit, before the port; and its time for making cells, which the checks set */
const SINCE = {
  'src/gen/place/seaAmbient.ts': [['    if (sum <= 0 || r1 > Math.min(1, sum * 1.5) * (1', '    const calm = wk === 0 && !onRock ? smooth(2.3, 3.2, depth) : 1;\n    if (sum <= 0 || r1 > Math.min(1, sum * 1.5) * calm * (1']],
  'src/gen/place/seaLayout.ts': [['const room = level - 0.8 - lo;', 'const room = Math.min(level - 0.8 - lo, 0.6 * (level - lo)) / 1.25;'],
    // (no shoal's fish swim over the water, nor with its belly in the bed: 25 Dec 2026)
    ['oy * Math.min(ext * flat, bob + 0.3)', 'Math.min(Math.max(oy * Math.min(ext * flat, bob + 0.3), bedMax + 0.02 + 0.15 + 0.2 * len + bob - cy), w.level - (w.kind ? 0.1 : 0.35) - 0.15 - 0.2 * len - bob - cy)']],
  'src/gen/place/seaLife.ts': [['r.amb, r.chases, 6, t,', 'r.amb, r.chases, globalThis.__budget ?? 6, t,']],
};
const old = {
  name: 'old', resolveId(id, from) {
    if (!from || !id.startsWith('.')) return null;
    const base = join(dirname(from.replace('\0old:', '')), id);
    for (const p of [base, `${base}.ts`, `${base}.js`, join(base, 'index.ts')]) if (p.startsWith(join(ROOT, 'src')) && has(p)) return `\0old:${p}`;
    return null;
  },
  load(id) {
    if (!id.startsWith('\0old:')) return null;
    const p = relative(ROOT, id.slice(5));
    let code = git(p, 'utf8');
    for (const [a, b] of SINCE[p] ?? []) { if (code.split(a).length !== 2) throw new Error(`${p}: ${a}`); code = code.replace(a, () => b); }
    return { code, moduleType: id.endsWith('.js') ? 'js' : 'ts' };
  },
};
const build = async (name, plugins, code = WORKER) => {
  const at = join(ROOT, 'src', 'lifecheck.ts');
  const b = await rolldown({ input: at, platform: 'node', logLevel: 'silent', transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/"', __EDITOR__: 'true' } }, plugins: [{ name: 'entry', resolveId: (id) => (id === at ? id : null), load: (id) => (id === at ? { code, moduleType: 'ts' } : null) }, ...plugins] });
  await b.write({ file: join(out, `${name}.mjs`), format: 'esm', codeSplitting: false });
  return import(join(out, `${name}.mjs`));
};
const PLACE = ['gen/place/seaLife', 'gen/place/seaAmbient', 'render/seaLife/models', 'render/seaLife/species'].map((f) => `export * from './${f}';`).join('\n') + "\nexport { default as wasm } from './wasm/sea/accra_sea.js';", WORKER = `${PLACE}\nexport { life_fish_at } from './wasm/sea/accra_sea.js';`;
/** today's code with the thirteen kinds of fish it had then */
const thirteen = { name: 'thirteen', transform(code, id) { if (!id.endsWith('/seaLife/species.ts')) return null; const at = 'export const FISH_INDEX'; if (code.split(at).length !== 2) throw new Error('species.ts: FISH_INDEX'); return code.replace(at, `FISH.length = 13;\n${at}`); } };
/** a row of fish as it was sent then, as it is now */
const asNow = (r) => { const a = r.slice(); for (let o = 15; o < a.length; o += 16) { const c = a[o]; a[o] = (c % 16) + 64 * (Math.floor(c / 16) % 4) + 256 * Math.floor(c / 64); } return a; };

let bad = 0;
const n = {}, tally = (k, v = 1) => { n[k] = (n[k] ?? 0) + v; };
const fail = (what) => { bad++; if (bad <= 12) console.log(`DIFFERS ${what}`); };
const same = (what, a, b) => {
  tally('numbers compared', a?.length ?? 1);
  if (typeof a !== 'object' || !a || !b) { if (!Object.is(a ?? null, b ?? null)) fail(`${what}: ${a} / ${b}`); return; }
  if (a.length !== b.length) { fail(`${what}: ${a.length} / ${b.length} numbers`); return; }
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) { fail(`${what}, number ${i}: ${a[i]} / ${b[i]}`); return; }
};

const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
try {
  const { terrain: T } = await terrainOf(vite, ROOT);
  await (await vite.ssrLoadModule('/src/gen/groundKernel.ts')).initGround(readFileSync(join(ROOT, 'src/wasm/ground/accra_ground_bg.wasm')));
  const { TerrainSampler } = await vite.ssrLoadModule('/src/gen/terrainSampler.ts'), ground = new TerrainSampler(T);
  const was = await build('was', [old], `${PLACE}\nexport * from './gen/place/seaLayout';`), then = await build('then', [thirteen]), full = await build('now', []);
  let now = then;
  await was.wasm({ module_or_path: git('src/wasm/sea/accra_sea_bg.wasm') });
  for (const k of [then, full]) await k.seaLifeReady(readFileSync(join(ROOT, 'src/wasm/sea/accra_sea_bg.wasm')));
  let { FISH } = then;
  const { PLANTS, SEA_INST: PI, FISH_INST: FI, FISH_ROWS: FR, LIFE_HEAD } = now;
  await then.seaModels();
  const models = await full.seaModels();
  await was.seaModels();
  for (const id of ['outcrop', 'ledge', 'boulders']) same(`the top of ${id}`, was.formationTops()[id].h, now.formationTops()[id].h);
  const plantTris = models.plants.map((l) => l.map((g) => [g.tris, g.pos.length / 3]));
  // (the kit's, from their pack: tools/fish/pack.mjs)
  const pack = readFileSync(join(ROOT, 'public/fish/fish.bin')), kit = JSON.parse(pack.subarray(8, 8 + pack.readUInt32LE(4)).toString()).kinds;
  const fishTris = full.FISH.map((f) => kit[f.id].levels.map(([, n]) => [n / 3, 0]));

  // the water: the sea wherever the ground is under it; the lakes round their own points, where the ground is under their level
  const bodies = (T.water ?? []).filter((b) => b.level !== undefined).map((b) => ({ x: b.x, y: b.y, level: b.level - 0.3 }));
  const waterAt = (x, y) => {
    const h = ground.heightAt(x, y);
    for (const b of bodies) if (Math.abs(b.x - x) < 500 && Math.abs(b.y - y) < 500 && h < b.level - 0.05) return { level: b.level, kind: 1, depth: b.level - h };
    return h < -0.15 ? { level: 0, kind: 0, depth: -h } : null;
  };
  let seed = 20261224;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), pick = (a) => a[Math.floor(rnd() * a.length)];
  // places in the sea so deep, and in the lakes
  const coast = T.coast, rows = []; for (let j = 0; j < coast.h; j++) if (coast.rows[4 * j + 1] > coast.rows[4 * j]) rows.push(j);
  const spot = (lo, hi) => {
    // (half of them the best of twenty: a reef or a meadow)
    if (rnd() < 0.5) return Array.from({ length: 20 }, () => some(lo, hi)).map((s) => { const h = was.seaHabitat(s[0], s[1]); return [Math.max(h.reef, h.meadow), s]; }).sort((a, b) => b[0] - a[0])[0][1];
    return some(lo, hi);
  };
  const some = (lo, hi) => {
    for (;;) {
      const j = pick(rows), a = coast.rows[4 * j], e = coast.rows[4 * j + 1], x = coast.bounds[0] + (a + rnd() * (e - a)) * coast.res + (rnd() - 0.5) * 6000, y = coast.bounds[3] - (j + 0.5) * coast.res - rnd() * rnd() * 9000;
      const w = waterAt(x, y);
      if (w?.kind === 0 && w.depth >= lo && w.depth <= hi) return [x, y, w];
    }
  };
  const lakes = bodies.flatMap((b) => { for (let k = 0; k < 60; k++) { const x = b.x + (rnd() - 0.5) * 300, y = b.y + (rnd() - 0.5) * 300, w = waterAt(x, y); if (w?.kind === 1 && w.depth > 0.6) return [[x, y, w]]; } return []; });
  console.log(`${bodies.length} bodies of water, ${lakes.length} with a bed under them`);

  const HIGH = { range: 60, cap: 8000, fishCap: 700, chases: 1 }, ULTRA = { range: 70, cap: 16000, fishCap: 1400, chases: 2 };
  /** the page's rows, as it keeps them from one answer to the next */
  const page = () => ({ plants: PLANTS.flatMap(() => [0, 1, 2]).map(() => new Float32Array(0)), fish: FISH.map(() => Array.from({ length: FR }, () => new Float32Array(0))), sent: 0, no: 0 });
  const put = (p, r) => {
    let at = LIFE_HEAD;
    p.sent = 0; p.no = r.no;
    p.plants.forEach((_, k) => { const c = r.rows[k]; if (c < 0) return; p.plants[k] = r.rows.subarray(at, (at += c * PI)); p.sent++; });
    if (r.fish) p.fish.forEach((levels, f) => levels.forEach((_, l) => { levels[l] = r.rows.subarray(at, (at += r.rows[p.plants.length + f * FR + l] * FI)); }));
    // (and after them those that leap, over again)
    p.leaps = r.fish ? r.rows.subarray(at, (at += r.rows[p.plants.length + p.fish.length * FR] * FI)) : p.leaps ?? new Float32Array(0);
    if (at !== r.rows.length) fail(`the block's length: ${at} / ${r.rows.length}`);
    return p;
  };
  const half = (fov, aspect) => Math.min(Math.atan(Math.tan((fov * Math.PI) / 360) * Math.hypot(1, aspect)) + 0.35, Math.PI * 0.75);
  /** a view: where it looks (its heading, how far up), its up, its cone and its sides, as src/render/seaLife asks */
  const view = (yaw, pitch, fov = 60, aspect = 16 / 9) => {
    const cp = Math.cos(pitch), fwd = [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp], up = [-Math.sin(yaw) * Math.sin(pitch), cp, Math.cos(yaw) * Math.sin(pitch)], a = half(fov, aspect);
    const tv = Math.tan((fov * Math.PI) / 360), side = (t) => { const w = Math.min(Math.PI / 2, Math.atan(t) + 0.35); return [Math.sin(w), Math.max(0, Math.cos(w))]; };
    return { fwd, up, cone: [Math.cos(a), Math.sin(a)], sides: [...side(tv * aspect), ...side(tv)], tv, th: tv * aspect };
  };
  const area = (x, y, id, r = 60) => ({
    id, name: id, seed: Math.floor(rnd() * 1e9), density: pick([30, 60, 150]), shoalSize: pick([20, 60]), chases: rnd() < 0.5 ? 1 : 0, ring: [[x - r, y - r], [x + r * 1.2, y - r * 0.7], [x + r, y + r], [x - r * 0.8, y + r * 0.9]],
    mix: Object.fromEntries(PLANTS.map((_, k) => [k, rnd() < 0.5 ? rnd() : 0])), shoals: Object.fromEntries(FISH.map((_, k) => [k, rnd() < 0.3 ? 1 : 0])),
  });
  const kindOf = (d) => pick([{ many: 0.5 }, { many: 2 }, { many: 2.7 }, { size: 1.5 }, { size: 0.6 }, { colour: '#c040c0' }, { depth: [d[0], (d[0] + d[1]) / 2] }, { depth: [Math.max(0.2, d[0] * 0.5), d[1] * 1.3], many: 1.4, size: 1.2 }, { many: 0 }]);
  const kinds = () => [Object.fromEntries(PLANTS.flatMap((p, k) => (rnd() < 0.3 ? [[k, kindOf([p.depth[0], p.depth[3]])]] : []))), Object.fromEntries(FISH.flatMap((f, k) => (rnd() < 0.3 ? [[k, kindOf(f.depth)]] : [])))];

  // ---- the same asks of both, with the rules as they were
  globalThis.__budget = 1e9;
  let p = page(), first = true;
  const tape = [];
  for (let walk = 0; walk < WALKS; walk++) {
    const lake = lakes.length > 0 && walk % 4 === 3, Q = walk % 2 ? ULTRA : HIGH, [x, y, w] = lake ? pick(lakes) : spot(...pick([[1.2, 6], [3, 12], [8, 30], [25, 60]]));
    const speed = [0, 1.5, 6, 25, 60, 0.4][walk % 6], changed = walk % 3 === 2, withAreas = walk % 5 === 1 || walk % 5 === 2;
    const [pk, fk] = changed ? kinds() : [{}, {}];
    was.seaLifeKinds(pk, fk); now.seaLifeKinds(pk, fk);
    const recs = withAreas ? [area(x + 20, y - 30, 'a'), area(x - 90, y + 40, 'b', 35)] : [];
    for (const list of withAreas ? [recs, [recs[1], { ...recs[0], seed: 5 }], recs] : [[]]) {
      // (it threw when its draw for an area's chase met no predator or bait: those areas without one)
      let a, sent = list;
      try { a = was.seaLifeSet(sent, ground, waterAt, Q.fishCap); } catch { tally('lists of areas the TypeScript threw at'); now.seaLifeSet(list, ground, waterAt, Q.fishCap); sent = list.map((r) => ({ ...r, chases: 0 })); a = was.seaLifeSet(sent, ground, waterAt, Q.fishCap); }
      const b = now.seaLifeSet(sent, ground, waterAt, Q.fishCap);
      a.areas.forEach((q, k) => same(`area ${q.id}`, [...q.box, q.plants, q.fish, q.water], [...b.areas[k].box, b.areas[k].plants, b.areas[k].fish, b.areas[k].water]));
      same('areas', a.areas.map((q) => q.id), b.areas.map((q) => q.id));
      tally('areas laid out', a.areas.length);
    }
    let cam = [x, w.level - Math.min(w.depth * 0.5, 0.4 + rnd() * 4), -y], yaw = rnd() * 6.283, pitch = -0.2, vel = [0, 0, 0];
    for (let k = 0; k < 14; k++) {
      const force = first || k === 7;
      first = false;
      const hide = walk % 7 === 4 ? { plants: Math.floor(rnd() * 4096), fish: Math.floor(rnd() * 8192), hunts: rnd() < 0.7, shoals: rnd() < 0.7 } : {};
      const q = { cam, vel, ...view(yaw, pitch), range: lake ? 20 + rnd() * 20 : Q.range, cap: walk % 6 === 5 ? 900 : Q.cap, fishCap: Q.fishCap, amb: walk % 11 === 10 ? 0 : 1, chases: Q.chases, force, water: [w.level, lake ? 1 : 0], ...hide };
      const a = was.seaLifeSelect(q, ground, waterAt), b = now.seaLifeSelect({ ...q, have: p.no, rules: 0, budget: 1e9 }, ground, waterAt);
      put(p, b);
      a.plants.forEach((row, r) => same(`walk ${walk} ask ${k}: ${PLANTS[Math.floor(r / 3)].id} ${r % 3}`, row, p.plants[r]));
      // (it sent the same fish again when their groups' order changed round them: what the page has is what counts)
      if (!!a.fish !== b.fish) tally(a.fish ? 'fish not sent again, unchanged' : 'fish sent again');
      if (a.fish) a.fish.forEach((row, f) => same(`walk ${walk} ask ${k}: ${FISH[f].id}`, asNow(row), p.fish[f][0]));
      // (where a fish is: the kernel's sums against the TypeScript's, a few of each row)
      if (a.fish) a.fish.forEach((row, f) => { for (let o = 0; o < row.length; o += FI * 37) { const t = rnd() * 900, x = was.fishPose(row.subarray(o, o + FI), t), y = now.life_fish_at(p.fish[f][0].subarray(o, o + FI), t, 0); tally('fish placed'); if ([...x.p, ...x.fwd].some((v, i) => Math.abs(v - y[i]) > 1e-9)) fail(`${FISH[f].id} at ${t}: ${[...x.p, ...x.fwd]} / ${[...y]}`); } });
      same(`walk ${walk} ask ${k}`, [a.drawn, a.groups, a.chases, a.pending], [b.drawn, b.groups, b.chases, b.pending]);
      tally('asks'); tally('plants drawn', a.plants.reduce((s, r) => s + r.length / PI, 0)); tally('fish drawn', a.drawn); tally('chases drawn', a.chases); tally('rows sent', p.sent); tally('rows not sent, unchanged', 36 - p.sent);
      if (!changed && !withAreas && !Object.keys(hide).length) tape.push({ q, floor: w.level - w.depth });
      const dt = 0.5;
      yaw += (rnd() - 0.5) * 1.2; pitch = Math.max(-1.4, Math.min(0.6, pitch + (rnd() - 0.5) * 0.5));
      vel = [Math.sin(yaw) * speed, 0, -Math.cos(yaw) * speed];
      cam = k === 10 ? [cam[0] + 900, cam[1], cam[2] + 300] : [cam[0] + vel[0] * dt, cam[1], cam[2] + vel[2] * dt];
    }
    // (the nearest of a kind, the pins)
    for (let k = 0; k < 6; k++) {
      const plants = rnd() < 0.5, one = 1 << Math.floor(rnd() * (plants ? PLANTS.length : FISH.length)), q = { cam, plants: plants ? one : 0, fish: plants ? 0 : one, hunts: rnd() < 0.5, shoals: rnd() < 0.8, amb: 1, chases: Q.chases, fishCap: Q.fishCap };
      const a = was.seaLifeNearest(q, ground, waterAt), b = now.seaLifeNearest(q, ground, waterAt);
      same('nearest', a ? [a.plant, a.fish, ...(a.fish >= 0 ? asNow(a.inst) : a.inst), ...a.at, a.size, a.level, a.bed] : null, b ? [b.plant, b.fish, ...b.inst, ...b.at, b.size, b.level, b.bed] : null);
      tally(a ? 'nearest found' : 'nearest, none');
    }
    const show = { at: [x, y], ...(rnd() < 0.5 ? { sp: Math.floor(rnd() * FISH.length), count: 20 } : { pred: now.FISH_INDEX.white, bait: 0 }) };
    { const a = was.seaLifeShow(show, ground, waterAt); same('pinned', a && asNow(a), now.seaLifeShow(show, ground, waterAt)); }
    if (walk % 3 === 0) { was.seaLifeShow({ clear: true }); now.seaLifeShow({ clear: true }); }
  }
  for (let k = 0; k < 2000; k++) { const x = rnd() * 40000 - 20000, y = rnd() * 40000 - 20000, a = was.seaHabitat(x, y), b = now.seaHabitat(x, y); same('habitat', [a.reef, a.meadow], [b.reef, b.meadow]); }
  console.log(`${bad ? `${bad} DIFFER` : 'the same to the bit'}: ${Object.entries(n).map(([k, v]) => `${v} ${k}`).join(', ')}`);

  // ---- every kind from here on
  now = full; ({ FISH } = full);

  // ---- the newer rules: against all there is (the rules as they were, looking all round), by what the shaders draw of it
  const { PLANT_LODS, PLANT_FADE, FORMATION_LODS, SIZE_LODS, SIZE_FADE, FISH_FADE, FISH_END, FISH_PX, LOOSE } = now;
  // (a window 900 high, as the view above)
  const FOCAL = 900 / (2 * Math.tan(Math.PI / 6));
  const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /** what share of a plant each level draws, `d` from the eye (plantMaterial's vertex shader) */
  const weigh = (k, size, end, d, range, sizes) => {
    let b1 = PLANT_LODS[0] * range, b2 = PLANT_LODS[1] * range, f1 = PLANT_FADE * range, f2 = f1;
    const f = f1;
    if (PLANTS[k].formation) { b1 = Math.max(b1, size * FORMATION_LODS[0]); b2 = Math.max(b2, size * FORMATION_LODS[1]); }
    else if (sizes) { const s = SIZE_LODS[LOOSE[k] ? 1 : 0]; b1 = Math.min(b1, size * s[0]); b2 = Math.min(b2, size * s[1]); f1 = Math.min(f, SIZE_FADE * b1); f2 = Math.min(f, SIZE_FADE * b2); }
    const s1 = step(b1 - f1, b1, d), s2 = step(b2 - f2, b2, d), s3 = step(end - f, end, d);
    return [1 - s1, s1 * (1 - s2), s2].map((v) => v * (1 - s3));
  };
  // (which rules cost what is counted one by one)
  const sum = {}, add = (what, tri, vert, inst, draws) => { const s = (sum[what] ??= { asks: 0, tris: 0, verts: 0, inst: 0, draws: 0, most: 0 }); s.asks++; s.most = Math.max(s.most, tri); s.tris += tri; s.verts += vert; s.inst += inst; s.draws += draws; };
  const swims = [[0, 0, 0, 0], [0, 0, 0, 0]];
  const cost = (q, split) => {
    let tri = 0, vert = 0, inst = 0, draws = 0;
    q.plants.forEach((r, k) => { const c = r.length / PI, [t, v] = plantTris[Math.floor(k / 3)][k % 3]; tri += t * c; vert += v * c; inst += c; draws += c ? 1 : 0; });
    // (not split: each at every level, as it would be sent if nothing were known of where it is)
    q.fish.forEach((r, f) => fishTris[f].forEach(([t, v], l) => { const c = r[split ? l : 0].length / FI; tri += t * c; vert += v * c; inst += c; draws += c ? 1 : 0; swims[split ? 1 : 0][l] += c; }));
    return [tri, vert, inst, draws];
  };
  for (const k of [was, then, full]) { k.seaLifeKinds({}, {}); k.seaLifeSet([], ground, waterAt, 700); }
  const { sizes: S, planes: V, split: F } = now.RULES;
  let looked = 0, missing = 0, passed = 0;
  const wholes = [0, 0], swim = [0, 0, 0];
  const shares = [];
  const most = PLANTS.map(() => [0, 0, 0]), mostFish = FISH.map(() => 0);
  const over = tape.filter((_, k) => k % 3 === 0).map(({ q }) => {
    // (the same places from over the water, looking down at the bed)
    const yaw = rnd() * 6.283, pitch = -0.15 - rnd() * 1.2;
    return { q: { ...q, cam: [q.cam[0], q.water[0] + 1.2 + rnd() * 20, q.cam[2]], ...view(yaw, pitch), vel: [0, 0, 0] }, above: true };
  });
  // (and in a meadow the editor grew, as dense as it goes by default, of every kind)
  const dense = tape.filter((_, k) => k % 30 === 0).map(({ q }) => ({ q: { ...q, vel: [0, 1.5, 0] }, grown: { ...area(q.cam[0], -q.cam[2], 'meadow', 90), density: 150, shoalSize: 60, chases: 0, mix: Object.fromEntries(PLANTS.map((p, k) => [k, p.formation ? 0.3 : 1])) } }));
  let meadow = false;
  for (const { q, above, grown } of [...tape.filter((_, k) => k % 2 === 0), ...over, ...dense]) {
    if (grown || meadow) now.seaLifeSet(grown ? [grown] : [], ground, waterAt, q.fishCap);
    meadow = !!grown;
    const floor = above ? q.water[0] - 9 : undefined, ask = (rules, extra = {}) => put(page(), now.seaLifeSelect({ ...q, force: true, budget: 1e9, rules, t: when, focal: FOCAL, ...extra }, ground, waterAt)), when = rnd() * 900;
    const base = ask(0), what = grown ? 'in a grown meadow' : above ? 'from over the water' : 'in the water';
    add(`${what}, as it was`, ...cost(base, false));
    for (const [name, rules, extra] of [['levels by size', S, {}], ['the four sides', V, {}], ['shoals split', F, {}], ...(above ? [['what the water covers', 0, { floor }]] : []), ['all of them', S | V | F, above ? { floor } : {}]]) add(`${what}, ${name}`, ...cost(ask(rules, extra), !!(rules & F)));
    const all = ask(S | V | F, above ? { floor } : {}), whole = ask(0, { cone: [-1, 0] });
    all.plants.forEach((r, k) => { const m = most[Math.floor(k / 3)]; m[k % 3] = Math.max(m[k % 3], r.length / PI / q.cap); });
    all.fish.forEach((r, f) => { mostFish[f] = Math.max(mostFish[f], r[0].length / FI / q.fishCap, ...r.map((x) => x.length / FI / q.fishCap)); });
    // (what is in the rows, by where it stands)
    const [have, had] = [all, base].map((q) => q.plants.map((r) => { const s = new Set(); for (let o = 0; o < r.length; o += PI) s.add(`${r[o]},${r[o + 2]}`); return s; }));
    const id = (r, o) => `${r[o]},${r[o + 2]},${r[o + 7]},${r[o + 9]},${r[o + 10]},${r[o + 11]}`, fishes = all.fish.map((levels) => levels.map((r) => { const m = new Set(); for (let o = 0; o < r.length; o += FI) m.add(id(r, o)); return m; }));
    for (let turn = 0; turn < 4; turn++) {
      // the eye moved and turned as far as it may before the next answer: a metre, 12 degrees, and what it does while that is made (0.05 s)
      const go = turn ? 1 + 0.05 * Math.hypot(...q.vel) : 0, a = rnd() * 6.283, e = [q.cam[0] + Math.cos(a) * go, q.cam[1], q.cam[2] + Math.sin(a) * go], yaw = Math.atan2(q.fwd[0], -q.fwd[2]) + (turn ? (rnd() - 0.5) * 0.4 : 0), pitch = Math.asin(q.fwd[1]), v = view(yaw, pitch);
      const right = [v.fwd[1] * v.up[2] - v.fwd[2] * v.up[1], v.fwd[2] * v.up[0] - v.fwd[0] * v.up[2], v.fwd[0] * v.up[1] - v.fwd[1] * v.up[0]], dot = (p, r) => p[0] * r[0] + p[1] * r[1] + p[2] * r[2];
      // (the fish, where they swim at some moment before the next answer, a third of a second and what it takes to come: each that would be
      // drawn is there, at every level that has a share in it)
      const t = when + (turn ? rnd() * 0.4 : 0);
      base.fish.forEach(([r], f) => {
        for (let o = 0; o < r.length; o += FI) {
          const w = now.life_fish_at(r.subarray(o, o + FI), t, 0), c = [w[0] - e[0], w[1] - e[1], w[2] - e[2]], z = dot(c, v.fwd), L = r[o + 7], off = Math.hypot(...c);
          if (z < -L || Math.abs(dot(c, right)) - L * Math.hypot(1, v.th) > z * v.th || Math.abs(dot(c, v.up)) - L * Math.hypot(1, v.tv) > z * v.tv || step(q.range * (1 - FISH_END), q.range, off) > 0.98) continue;
          if (above && (waterAt(w[0], -w[2])?.kind === 1 || ground.heightAt(w[0], -w[2]) < floor)) continue;
          swim[0]++;
          const last = FR - 1, end = (l) => (L * FOCAL) / FISH_PX[l], lacks = [];
          for (let l = 0; l <= last; l++) if ((l === last || off < end(l)) && (l === 0 || off > end(l - 1) * (1 - FISH_FADE)) && !fishes[f][l].has(id(r, o))) lacks.push(l);
          if (lacks.length) { if (above && w[1] < q.water[0] - 2 && e[1] - w[1] < 0.15 * off) { swim[2]++; continue; } swim[1]++; if (swim[1] < 6) console.log(`FISH ${FISH[f].id} not there at level ${lacks}: ${off.toFixed(1)} m off, ${L.toFixed(2)} m long, turn ${turn}, ${what}, ground ${ground.heightAt(w[0], -w[2]).toFixed(1)}, speed ${Math.hypot(...q.vel).toFixed(1)}`); }
        }
      });
      for (const k of PLANTS.keys()) {
        const seen = new Set();
        for (let l = 0; l < 3; l++) {
          const r = whole.plants[k * 3 + l];
          for (let o = 0; o < r.length; o += PI) {
            const id = `${r[o]},${r[o + 2]}`;
            if (seen.has(id)) continue;
            seen.add(id);
            const size = Math.floor(r[o + 4]) / 1000, d = [r[o] - e[0], r[o + 1] - e[1], r[o + 2] - e[2]], off = Math.hypot(...d), form = PLANTS[k].formation, rad = size * (form ? 0.55 : 0.3);
            // (in the picture, by a few balls up it, each as wide as it is)
            let shown = false;
            for (let h = 0; h <= 1 && !shown; h += form ? 1 : 0.25) {
              const c = [d[0], d[1] + h * size * (form ? 0.4 : 1.2), d[2]], z = dot(c, v.fwd);
              shown = z > -rad && Math.abs(dot(c, right)) - rad * Math.hypot(1, v.th) <= z * v.th && Math.abs(dot(c, v.up)) - rad * Math.hypot(1, v.tv) <= z * v.tv;
            }
            if (!shown) continue;
            // (covered by the water, from over it: over a bed too deep to show, as the terrain's own is cut there; and a lake is not seen into)
            if (above && (waterAt(r[o], -r[o + 2])?.kind === 1 || ground.heightAt(r[o], -r[o + 2]) < floor)) continue;
            const w = weigh(k, size, r[o + 3], off, q.range, true);
            const top = r[o + 1] + size * (PLANTS[k].formation ? 0.6 : 1.45), hidden = above && top < q.water[0] - 2 && e[1] - top < 0.11 * (off - size);
            // (how whole it stands there: the shares of the levels it was sent for; and by the rules before, from the same ask)
            const share = (w, rows) => w.reduce((s, v, i) => s + (rows[k * 3 + i].has(id) ? v : 0), 0), is = share(w, have), were = share(weigh(k, size, r[o + 3], off, q.range, false), had);
            looked++; wholes[0] += were; wholes[1] += is;
            if (is >= were - 0.02) continue;
            if (hidden) { passed++; continue; }
            missing++; shares.push(were - is);
            if (were - is > 0.15 && shares.filter((v) => v > 0.15).length < 12) console.log(`LESS OF ${PLANTS[k].id}: ${off.toFixed(2)} m off, ${size.toFixed(2)} m, ${were.toFixed(3)} before, ${is.toFixed(3)} now, turn ${turn}, ${what}, range ${q.range.toFixed(0)}, speed ${Math.hypot(...q.vel).toFixed(1)}`);
          }
        }
      }
    }
  }
  console.log(`the newer rules: ${looked} plants a shader would draw, ${(wholes[0] / looked).toFixed(4)} of each there before, ${(wholes[1] / looked).toFixed(4)} now; ${missing} with less than before${missing ? ` (at most ${Math.max(...shares).toFixed(3)} of one, ${shares.filter((v) => v > 0.15).length} by more than 0.15)` : ''}, ${passed} left out as seen through the water edge-on`);
  console.log(`the fish: ${swim[0]} a shader would draw, ${swim[1]} of them not there at a level they show at, ${swim[2]} left out as seen edge-on`);
  console.log(`  fish at each level, near to far, in all those asks: ${swims[1].join(', ')}`);
  if (shares.some((v) => v > 0.5) || swim[1]) bad++;
  for (const [k, s] of Object.entries(sum)) console.log(`  ${k.padEnd(44)} ${s.asks} asks: ${Math.round(s.inst / s.asks)} instances, ${Math.round(s.tris / s.asks / 1000)} k triangles, ${Math.round(s.verts / s.asks / 1000)} k vertices, ${(s.draws / s.asks).toFixed(1)} draws; the most ${Math.round(s.most / 1000)} k triangles`);
  console.log(`the most of a kind in a row, against the plants at most: ${PLANTS.map((p, k) => `${p.id} ${most[k].map((v) => v.toFixed(3)).join(' ')}`).join(', ')}`);
  console.log(`the most fish of a kind, against the fish at most: ${FISH.map((f, k) => `${f.id} ${mostFish[k].toFixed(2)}`).join(', ')}`);

  // ---- the page's side: what is in its buffers, against all of the same choice
  {
    const page = await build('page', [{ name: 'place', resolveId: (id) => (id.endsWith('/placeWorker') ? '\0place' : null), load: (id) => (id === '\0place' ? { code: 'export const place = (m) => globalThis.__place(m); export const placeClasses = () => {};', moduleType: 'js' } : null) },
      // (the kit's fish without their models and pictures; and the kernel on the page's side from its file)
      { name: 'kit', resolveId: (id, from) => (id === './kitFish' && from?.endsWith('/seaLife/index.ts') ? '\0kit' : id === '../gpuocean/sea' && from?.endsWith('/seaLife/fishAt.ts') ? '\0kernel' : null),
        load: (id) => (id === '\0kernel' ? { code: `import init from ${JSON.stringify(join(ROOT, 'src/wasm/sea/accra_sea.js'))}; let on, m; export const initSea = () => (on ??= init({ module_or_path: globalThis.__seaWasm }).then((k) => { m = k; })); export const seaMemory = () => m.memory;`, moduleType: 'js' }
          : id === '\0kit' ? { code: `import * as THREE from ${JSON.stringify(join(ROOT, 'node_modules/three/build/three.module.js'))};
            const one = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); g.instanceCount = 0; return g; };
            export const loadKitFish = async () => ({ geometry: one, tris: () => 1, uniforms: {}, bytes: 0, dispose() {} }), anotherKitGeometry = one, dropKitGeometry = () => {}, fishStandIns = () => [], kitFishMaterial = () => new THREE.MeshBasicMaterial();`, moduleType: 'js' } : null) }],
      "export { SeaLife } from './render/seaLife'; export { seaShow } from './render/water/seaParts'; export * as THREE from 'three';");
    const whole = await import(`${join(out, 'now.mjs')}?whole`), { THREE, seaShow } = page;
    globalThis.__seaWasm = readFileSync(join(ROOT, 'src/wasm/sea/accra_sea_bg.wasm'));
    await whole.seaLifeReady(readFileSync(join(ROOT, 'src/wasm/sea/accra_sea_bg.wasm')));
    await whole.seaModels();
    let last = null, asks = 0, same0 = 0, grown = 0, shoaled = 0, splashed = 0;
    const both = (f) => { f(now); f(whole); }, go = {
      sealifeModels: () => ({ ...models, plants: models.plants.map((l) => l.map((g) => ({ ...g }))) }),
      sealifeSet: (m) => { let a; both((k) => { a = k.seaLifeSet(m.recs, ground, waterAt, m.fishCap); }); return a; },
      sealifeKinds: (m) => both((k) => k.seaLifeKinds(m.plants, m.fish)),
      sealifeNearest: (m) => now.seaLifeNearest(m, ground, waterAt),
      sealifeSelect: (m) => {
        last = whole.seaLifeSelect({ ...m, force: true, budget: 1e9 }, ground, waterAt);
        const a = now.seaLifeSelect({ ...m, budget: 1e9 }, ground, waterAt);
        asks++; same0 += a.rows.length < last.rows.length ? 1 : 0;
        return a;
      },
    };
    globalThis.__place = async (m) => structuredClone(await go[m.type](m));
    const camera = new THREE.PerspectiveCamera(60, 16 / 9), scene = new THREE.Scene(), life = new page.SeaLife(scene, { compileAsync: async () => {}, domElement: { height: 900 } }, camera, null, null, { range: 60, cap: 8000, fish: 700, ambient: 1, chase: 1, plankton: 0 });
    now.seaLifeKinds({}, {}); whole.seaLifeKinds({}, {}); now.seaLifeSet([], ground, waterAt, 700);
    await life.setAmbient(undefined);
    const settle = () => new Promise((ok) => setTimeout(ok, 3)), vel = new THREE.Vector3();
    let clock = 1000;
    const look = async (what, through = false, floor = undefined) => {
      life.askedT = 0; last = null;
      for (let k = 0; k < 3; k++) { camera.updateMatrixWorld(); life.update(camera.position, (clock += 100), !through, vel, through, floor, 0.4); await settle(); }
      if (!last) { fail(`the page, ${what}: nothing asked`); return; }
      let at = LIFE_HEAD;
      life.plants.forEach((q, k) => {
        const c = last.rows[k]; if (c < 0) fail(`the whole choice left a row out`);
        const shown = seaShow.plants >>> 0 & (1 << Math.floor(k / 3));
        same(`the page, ${what}: how many of ${PLANTS[Math.floor(k / 3)].id} ${k % 3}`, q.geo.instanceCount, c);
        same(`the page, ${what}: ${PLANTS[Math.floor(k / 3)].id} ${k % 3}`, q.buf.array.subarray(0, c * PI), last.rows.subarray(at, (at += c * PI)));
        same(`the page, ${what}: ${PLANTS[Math.floor(k / 3)].id} ${k % 3} seen`, q.mesh.visible, c > 0 && !!shown);
        if (q.geo.attributes.aSeaA.data !== q.buf || q.buf.count < c || q.buf.array.length !== q.buf.count * PI) fail(`the page, ${what}: a row's buffer`);
        if (q.buf.count > 128) grown++;
      });
      life.fish.forEach((levels, f) => {
        same(`the page, ${what}: the levels of ${FISH[f].id}`, levels.length, FR);
        for (let l = 0; l < FR; l++) {
          const c = last.rows[36 + f * FR + l], q = levels[l], from = at;
          at += c * FI;
          if (!q) { same(`the page, ${what}: ${FISH[f].id} at a level it has not`, c, 0); continue; }
          same(`the page, ${what}: how many of ${FISH[f].id} ${l}`, [q.geo.instanceCount, +q.mesh.visible, q.mesh.geometry === q.geo], [c, +(c > 0 && !!(seaShow.fish >>> f & 1)), true]);
          same(`the page, ${what}: ${FISH[f].id} ${l}`, q.buf.array.subarray(0, c * FI), last.rows.subarray(from, at));
          if (q.geo.attributes.aFD.data !== q.buf || q.buf.count < c) fail(`the page, ${what}: a shoal's buffer`);
          if (q.buf.count > 256) shoaled++;
        }
      });
      const c = last.rows[36 + FISH.length * FR], q = life.splash;
      same(`the page, ${what}: those that leap`, [q.geo.instanceCount, +q.mesh.visible, at + c * FI], [c, +(c > 0), last.rows.length]);
      same(`the page, ${what}: their numbers`, q.buf.array.subarray(0, c * FI), last.rows.subarray(at));
      splashed += c;
    };
    for (let place = 0; place < 8; place++) {
      const [x, y, w] = spot(2, 12);
      camera.position.set(x, w.level - w.depth * 0.5, -y);
      // (the kit's fish are in once the eye has been in the water)
      if (!place) { camera.updateMatrixWorld(); life.update(camera.position, (clock += 100), true, vel, false); await life.kitMade; await settle(); }
      const recs = place % 2 ? [{ ...area(x, y, 'grown', 60), density: 150, mix: Object.fromEntries(PLANTS.map((q, k) => [k, q.formation ? 0.3 : 1])), chases: 0 }] : [];
      if (place) await life.set(recs);
      for (let k = 0; k < 6; k++) { camera.rotation.set(-0.3 * rnd(), rnd() * 6.283, 0, 'YXZ'); camera.position.x += rnd() * 3; await look(`place ${place} look ${k}`); }
      // (from over it, down to a bed 9 m deep)
      camera.position.y = w.level + 6; camera.rotation.set(-0.9, rnd() * 6.283, 0, 'YXZ');
      await look(`place ${place} from over the water`, true, w.level - 9.4);
      camera.position.y = w.level - w.depth * 0.5; await look(`place ${place} in it again`);
      // (one held alone, and let go)
      const n = await life.nearestOf(place % 3 ? { plants: 1 << (place % 12), fish: 0, hunts: false, shoals: true } : { plants: 0, fish: 2 ** ((place * 5) % FISH.length), hunts: false, shoals: true });
      if (n) { for (let l = 0; l < life.levels(n); l++) life.hold(n, l); life.hold(null); await look(`place ${place} after one held`); }
      // (kinds hidden, long enough that their buffers are given back, and shown again; a kind changed)
      const keep = [seaShow.plants, seaShow.fish];
      seaShow.plants = 0b101010101010; seaShow.fish = 0x55555555; seaShow.version++;
      await look(`place ${place} with some hidden`); clock += 6000; camera.position.x += 1.5; await look(`place ${place} with some hidden a while`);
      [seaShow.plants, seaShow.fish] = keep; seaShow.version++;
      await look(`place ${place} with them back`);
      if (place === 4) { await life.setKinds({}); await look('its kinds told again'); }
    }
    console.log(`${bad ? 'the page DIFFERS' : 'the page has in its buffers what was chosen'}: ${asks} asks, ${same0} of them sent less than all of it, ${grown} rows and ${shoaled} of fish seen in buffers that had grown, ${splashed} leaps, ${(life.bytes / 1048576).toFixed(2)} MB with the models (${((models.bytes) / 1048576).toFixed(2)} MB)`);
  }

  // ---- the leaps: a fish's way without a jump in it, as high as it is to go, and each one that is out of the water sent in time to an eye over it
  {
    const sea = await vite.ssrLoadModule('/src/wasm/sea/accra_sea.js');
    await sea.default({ module_or_path: readFileSync(join(ROOT, 'src/wasm/sea/accra_sea_bg.wasm')) });
    full.seaLifeKinds({}, {}); full.seaAmbientReset?.();
    const leapers = full.FISH.flatMap((f, k) => (f.leap ? [k] : []));
    let fish = 0, fast = 0, turn = 0, over = 0, asks = 0, flying = 0, unsent = 0;
    const seen = {};
    for (let n = 0; n < 60; n++) {
      const [x, y] = n % 3 === 2 && lakes.length ? pick(lakes) : spot(...pick([[1.2, 10], [3, 14], [26, 60]]));
      for (const sp of leapers) {
        const a = full.seaLifeShow({ sp, count: 6, at: [x, y] }, ground, waterAt);
        if (!a) continue;
        const own = a.slice(0, FI), W = own[12];
        if (!(own[13] > 0)) continue;
        fish++; seen[full.FISH[sp].id] = (seen[full.FISH[sp].id] ?? 0) + 1;
        let was = null, top = -1e9;
        for (let t = 500; t < 500 + Math.abs(own[14]) * 1.02; t += 1 / 60) {
          const q = sea.life_fish_at(own, t, 0);
          if (was) { fast = Math.max(fast, Math.hypot(q[0] - was[0], q[1] - was[1], q[2] - was[2]) * 60); turn = Math.max(turn, Math.acos(Math.min(1, q[3] * was[3] + q[4] * was[4] + q[5] * was[5])) * 60); }
          top = Math.max(top, q[1] - W); was = q;
        }
        over = Math.max(over, Math.abs(top - own[13]));
        // (asked as the page asks from a boat, every 0.33 s or, with nothing there, 1.32: all that fly between two answers are in the first)
        for (let t = 600; t < 640; ) {
          const r = full.seaLifeSelect({ ...HIGH, amb: 1, cam: [x, W + 4, -y], fwd: [0, -1, 0], vel: [0, 0, 0], cone: [-1, 0], floor: W - 1, water: [0, 0], t, focal: 900, force: true, budget: 1e9 }, ground, waterAt);
          const q = put({ plants: PLANTS.flatMap(() => [0, 1, 2]).map(() => new Float32Array(0)), fish: full.FISH.map(() => Array.from({ length: FR }, () => new Float32Array(0))) }, r);
          const next = t + (r.drawn > 0 ? 0.33 : 1.32), sent = new Set();
          for (let k = 0; k < q.leaps.length; k += FI) sent.add(q.leaps.subarray(k, k + FI).join());
          const all = full.seaLifeShow({ sp, count: 6, at: [x, y] }, ground, waterAt);
          if (all) for (let u = t; u < next; u += 0.05) if (sea.life_fish_at(own, u, 0)[1] > W + 0.02 && (++flying, !sent.has(own.join()))) unsent++;
          asks++; t = next;
        }
        full.seaLifeShow({ clear: true }, ground, waterAt);
      }
    }
    if (over > 0.03 || unsent) fail('the leaps');
    console.log(`the leaps: ${fish} fish (${JSON.stringify(seen)}), at most ${fast.toFixed(1)} m/s and ${turn.toFixed(1)} rad/s between two frames, ${(over * 100).toFixed(1)} cm off how high they are to go; ${asks} asks from over the water: ${flying} moments one of them is in the air, ${unsent} of those not sent`);
  }

  if (BENCH) {
    const t = {}, time = (k, f) => { const t0 = performance.now(); f(); (t[k] ??= []).push(performance.now() - t0); }, med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1], sumOf = (a) => a.reduce((s, v) => s + v, 0);
    for (let round = 0; round < 2; round++) {
      for (const k of [was, then, full]) k.seaAmbientReset();
      for (const [k, { q }] of tape.entries()) {
        const f = { ...q, force: true }, go = [() => time(round ? 'TypeScript, cells made' : 'warming a', () => was.seaLifeSelect(f, ground, waterAt)), () => time(round ? 'Rust, cells made' : 'warming b', () => then.seaLifeSelect({ ...f, rules: 0, budget: 1e9 }, ground, waterAt))];
        if (k % 2) go.reverse();
        go.forEach((g) => g());
        for (let again = 0; again < 3; again++) {
          time(round ? 'TypeScript, cells there' : 'warming c', () => was.seaLifeSelect(f, ground, waterAt));
          time(round ? 'Rust, cells there' : 'warming d', () => then.seaLifeSelect({ ...f, rules: 0, budget: 1e9 }, ground, waterAt));
          time(round ? 'Rust, newer rules, every kind of fish' : 'warming e', () => full.seaLifeSelect({ ...f, rules: S | V | F, budget: 1e9, t: k, focal: FOCAL }, ground, waterAt));
        }
      }
    }
    for (const [k, a] of Object.entries(t)) if (!k.startsWith('warming')) console.log(`  ${k.padEnd(40)} ${a.length} asks: ${(sumOf(a) / a.length).toFixed(3)} ms each, the middle one ${med(a).toFixed(3)}, the longest ${Math.max(...a).toFixed(1)}`);
  }
} finally { await vite.close(); }
process.exit(bad ? 1 : 0);
