// Every authored building as it is drawn on High (the street specs of src/hero, the hand-built landmark models, the fuel
// stations), with the shipped footprints it stands on, on flat ground: what wasm/accra-solids
// (survey, plans, pick) reads. Nothing live is touched.
//
//   node tools/solids/dump.mjs [--data=v1]      ->  pipeline/cache/solids/<kind>.bin, <kind>.json: spec, landmark, fuel
//
// The three kinds are made side by side, a process each (--kind=<one> makes one alone).
// <kind>.bin: triangles, nine floats each (east, north, up; metres from the item's origin, up from its ground datum).
// <kind>.rgb: three bytes a triangle, its colour (sRGB, a street spec's baked occlusion worked in; glass as the plain
// shells' windows). landmark.grp: a byte a triangle, the ground it stands on (0 the anchor's, n the item's nth ground group,
// 255 draped).
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { rolldown } from 'rolldown';

const ROOT = new URL('../..', import.meta.url).pathname;
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const V1 = join(ROOT, 'public/data', opt('data', 'v1')), OUT = join(ROOT, 'pipeline/cache/solids');
mkdirSync(OUT, { recursive: true });
const kind = opt('kind', '');
if (!kind) {
  const codes = await Promise.all(['spec', 'landmark', 'fuel'].map((k) => new Promise((done) => spawn(process.execPath, [process.argv[1], `--kind=${k}`, `--data=${opt('data', 'v1')}`], { stdio: 'inherit' }).on('exit', done))));
  process.exit(codes.some((c) => c) ? 1 : 0);
}

// the game's own TypeScript: the packs' reader, the specs, the builders
const dir = mkdtempSync(join(tmpdir(), 'solids-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
writeFileSync(join(dir, 'in.ts'), [
  `export { Container } from '${ROOT}src/data/container.ts';`, `export { decodePack } from '${ROOT}src/data/pack.ts';`,
  `export { HERO_AREAS, heroSpecsIn } from '${ROOT}src/hero/index.ts';`, `export { LANDMARKS } from '${ROOT}src/hero/landmarks.gen.ts';`,
  `export { buildHero, setShopRooms } from '${ROOT}src/gen/hero/build.ts';`, `export { Stream } from '${ROOT}src/gen/hero/out.ts';`,
  `export { centroid } from '${ROOT}src/gen/hero/outline.ts';`, `export { underCanopy } from '${ROOT}src/gen/hero/chunk.ts';`,
  `export { buildLandmark, landmarkScene } from '${ROOT}src/gen/landmark.ts';`, `export { setFuel, stationsIn, fuelSkips } from '${ROOT}src/fuel/index.ts';`].join('\n'));
const b = await rolldown({ input: join(dir, 'in.ts'), platform: 'node', logLevel: 'silent' });
await b.write({ file: join(dir, 'in.mjs'), format: 'esm', codeSplitting: false });
const G = await import(join(dir, 'in.mjs'));

const unz = (f) => { const r = readFileSync(f), u = r[0] === 0x1f && r[1] === 0x8b ? gunzipSync(r) : r; return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength); };
const { frame, packs } = JSON.parse(readFileSync(join(V1, 'manifest.json'), 'utf8'));
const FLAT = { heightAt: () => 0 }, PREFIX = ['w', 'r', 'ob', 'p'], CH = frame.chunk;
G.setFuel(true);
// (an open shop's inside is a picture on a pane in its opening on High and Ultra, Quality.shopRoom: nothing to walk into)
G.setShopRooms(true);

// ---- the shipped footprints near an authored area, by id and by place
// (specs: a 32 m square round each `ob@` place, and OSM ids by number; a landmark: its bounds; a station: 60 m round it)
const specs = new Map(), want = new Set(), spots = new Set(), B = 32, spot = (x, y) => Math.floor(x / B) * 65536 + Math.floor(y / B);
const wantId = (id) => { if (!id.startsWith('ob@')) { want.add(id); return; } const [x, y] = id.slice(3).split(',').map(Number); wantBox(x - 4, y - 4, x + 4, y + 4); };
const wantBox = (x0, y0, x1, y1) => { for (let x = Math.floor(x0 / B); x <= Math.floor(x1 / B); x++) for (let y = Math.floor(y0 / B); y <= Math.floor(y1 / B); y++) spots.add(x * 65536 + y); };
const boxes = [];
if (kind === 'spec') for (const a of G.HERO_AREAS) if (!a.id.startsWith('landmark:')) { boxes.push(a.bounds); for (const s of (await a.load()).specs) { specs.set(s.id, { s, area: a.id }); if (!s.skip) wantId(s.id); } }
if (kind === 'landmark') for (const l of G.LANDMARKS) { boxes.push(l.bounds); l.replace.forEach(wantId); }
const stations = kind === 'fuel' ? G.stationsIn(-1e6, -1e6, 1e6, 1e6) : [];
for (const s of stations) { boxes.push([s.x - 60, s.y - 60, s.x + 60, s.y + 60]); wantBox(s.x - 42, s.y - 42, s.x + 42, s.y + 42); for (const id of s.fp ? [s.fp, ...(s.fx ?? [])] : s.fx ?? []) wantId(id); }
const near = (x0, y0, x1, y1) => boxes.some(([a, b2, c, d]) => c > x0 && a < x1 && d > y0 && b2 < y1);
/** a footprint's first corner within a square or two of a wanted place (64 m: wider than any footprint an `ob@` names) */
const isNear = (x, y) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (spots.has(spot(x + i * B, y + j * B))) return true; return false; };
const all = [], byId = new Map(), obs = new Map(), cell = (x, y) => `${Math.floor(x / 10)},${Math.floor(y / 10)}`;
for (const pk of packs) {
  const x0 = frame.detail[0] + pk.i * frame.pack, y0 = frame.detail[1] + pk.j * frame.pack;
  if (!pk.file || !near(x0 - 200, y0 - 200, x0 + frame.pack + 200, y0 + frame.pack + 200)) continue;
  const p = G.decodePack(new G.Container(unz(join(V1, pk.file))), 0), q = p.quant;
  for (const s of p.chunks) {
    const ox = frame.detail[0] + (s.ci + 0.5) * CH, oy = frame.detail[1] + (s.cj + 0.5) * CH;
    for (let i = s.first; i < s.first + s.count; i++) {
      const src = p.flags[i] & 3, vf = p.ringVert[p.ringFirst[i]];
      if (!(src !== 2 && want.has(PREFIX[src] + p.key[i])) && !(spots.size && isNear(ox + p.verts[vf * 2] * q, oy + p.verts[vf * 2 + 1] * q))) continue;
      const rings = [];
      for (let r = p.ringFirst[i]; r < p.ringFirst[i] + p.rings[i]; r++) {
        const v0 = p.ringVert[r], ring = [];
        for (let k = 0; k < p.ringLen[r]; k++) ring.push([ox + p.verts[(v0 + k) * 2] * q, oy + p.verts[(v0 + k) * 2 + 1] * q]);
        rings.push(ring);
      }
      if (rings[0].length < 3) continue;
      const [cx, cy] = G.centroid(rings[0]), h = Math.max(p.h[i] / 10, 2.5), minh = p.minh[i] / 10, top = Math.max(h, minh + 0.5);
      const f = { id: src === 2 ? `ob@${cx.toFixed(1)},${cy.toFixed(1)}` : PREFIX[src] + p.key[i], src, cx, cy, rings, top, base: p.type[i] === 13 ? top - 0.6 : minh > 0 ? minh : -0.6, type: p.type[i], ci: s.ci, cj: s.cj };
      all.push(f);
      if (src === 2) { const k = cell(cx, cy); (obs.get(k) ?? obs.set(k, []).get(k)).push(f); } else byId.set(f.id, f);
    }
  }
}
console.log(`${kind}: ${all.length} footprints kept`);
const find = (id) => {
  if (!id.startsWith('ob@')) return byId.get(id) ?? null;
  const [x, y] = id.slice(3).split(',').map(Number);
  let best = null, bd = 3;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const f of obs.get(cell(x + i * 10, y + j * 10)) ?? []) { const d = Math.hypot(f.cx - x, f.cy - y); if (d < bd) { bd = d; best = f; } }
  return best;
};

// ---- the items
const items = [], chunksOut = [], rgbOut = [], grp = [];
let at = 0;
/** a pane as the plain shells' windows are drawn (src/render/materials.ts: linear 0.045, 0.06, 0.075) */
const PANE = [60, 69, 77];
/** the triangles' colours from their first corners' (four bytes each), `ao`: the third byte of `extra` darkens them */
function rgbOf(col, extra, corners, ao, glass) {
  const o = new Uint8Array(corners.length), lin = (v) => (v / 255) ** 2.2, srgb = (v) => Math.round(255 * v ** (1 / 2.2));
  for (let k = 0; k < corners.length; k += 3) {
    const a = ao ? (extra[corners[k] * 4 + 2] + extra[corners[k + 1] * 4 + 2] + extra[corners[k + 2] * 4 + 2]) / 765 : 1;
    for (let c = 0; c < 3; c++) o[k + c] = glass ? PANE[c] : a === 1 ? col[corners[k] * 4 + c] : srgb(lin(col[corners[k] * 4 + c]) * a);
  }
  return o;
}
/** triangles in three.js axes (x east, y up, z south; world) as east, north, up from (ox, oy), and their colours */
function push(tri, ox, oy, rgb) {
  const o = new Float32Array(tri.length);
  if (rgb.length !== tri.length / 3) throw new Error(`${rgb.length} colour bytes for ${tri.length / 9} triangles`);
  rgbOut.push(Buffer.from(rgb));
  for (let k = 0; k < tri.length; k += 3) { o[k] = tri[k] - ox; o[k + 1] = -tri[k + 2] - oy; o[k + 2] = tri[k + 1]; }
  chunksOut.push(Buffer.from(o.buffer));
  const r = [at, o.length / 9];
  at += o.length / 9;
  return r;
}
const feet = (fs, ox, oy) => fs.map((f) => ({ id: f.id, top: f.top, base: f.base, type: f.type, at: [f.cx, f.cy, f.ci, f.cj], rings: f.rings.map((r) => r.map(([x, y]) => [+(x - ox).toFixed(3), +(y - oy).toFixed(3)])) }));
/** a stream's faces as plain triangles, put away */
function stream(st, glass, ox, oy) {
  const m = st.part(glass);
  if (!m) return push(new Float32Array(0), ox, oy, new Uint8Array(0));
  const out = new Float32Array(m.indices.length * 3);
  m.indices.forEach((i, k) => out.set(m.positions.subarray(i * 3, i * 3 + 3), k * 3));
  return push(out, ox, oy, rgbOf(m.colors, m.extra, m.indices, true, glass));
}
const each = (n) => Uint32Array.from({ length: n }, (_, k) => k);

let missing = 0, kernel = 0, skipped = 0;
for (const [id, { s, area }] of specs) {
  if (s.skip) { skipped++; continue; }
  if (s.procedural && !s.procedural.roofOnly) { kernel++; continue; }
  const f = find(id);
  if (!f) { missing++; continue; }
  const ox = f.cx, oy = f.cy, op = new G.Stream(0, 0), dt = new G.Stream(0, 0), gl = new G.Stream(0, 0);
  G.buildHero(s, { ring: f.rings[0].map(([x, y]) => [x - ox, y - oy]), g: 0, gmin: 0, seed: 7, shops: { out: [] } }, op, dt, gl);
  const T = (st, g) => stream(st, !!g, 0, 0);
  items.push({ kind: 'spec', id, name: s.name ?? '', area, x: ox, y: oy, ci: f.ci, cj: f.cj, parts: { op: T(op), dt: T(dt), gl: T(gl, true) }, feet: feet([f], ox, oy) });
}
if (kind === 'spec') console.log(`specs: ${items.length} built, ${skipped} skip, ${kernel} drawn by the roof kernel, ${missing} with no footprint found`);

for (const l of kind === 'landmark' ? G.LANDMARKS : []) {
  const fs = l.replace.map(find).filter(Boolean), [ox, oy] = l.anchor;
  const m = G.buildLandmark(unz(join(V1, l.file)), l.anchor, l.ground ?? [0, 0], FLAT);
  const P = {};
  for (const [k, p] of [['op', m.opaque], ['gl', m.glass], ['cl', m.clear]]) if (p) P[k] = push(p.positions, ox, oy, rgbOf(p.colors, p.extra, each(p.positions.length / 3), false, k !== 'op'));
  const ins = [], insAt = [], insRgb = [];
  for (const i of m.instanced) {
    const v = i.shape.positions, rgb = rgbOf(i.shape.colors, i.shape.extra, each(v.length / 3), false, i.glass);
    for (let c = 0; c < i.count; c++) {
      const e = i.matrices.subarray(c * 16, c * 16 + 16);
      insAt.push([v.length / 9, ox + e[12], oy - e[14]]);
      insRgb.push(rgb);
      for (let k = 0; k < v.length; k += 3) ins.push(e[0] * v[k] + e[4] * v[k + 1] + e[8] * v[k + 2] + e[12], e[1] * v[k] + e[5] * v[k + 1] + e[9] * v[k + 2] + e[13], e[2] * v[k] + e[6] * v[k + 1] + e[10] * v[k + 2] + e[14]);
    }
  }
  // (instances stand in the model's own frame: at the anchor)
  if (ins.length) P.dt = push(Float32Array.from(ins), 0, 0, Buffer.concat(insRgb));
  // which ground each triangle stands on (src/gen/landmark.ts: a group's own, by its box; else the anchor's; 255: it lies
  // on the terrain, vertex by vertex), the parts in the order the builder lays them
  const glb = unz(join(V1, l.file)), sc = G.landmarkScene(glb), groups = [], no = new Map();
  for (const [k, on] of [['op', (q) => !q.look.glass && !q.look.clear], ['gl', (q) => q.look.glass], ['cl', (q) => q.look.clear]]) {
    if (!P[k]) continue;
    let n = 0;
    const src = k === 'op' ? m.opaque : k === 'gl' ? m.glass : m.clear;
    for (const q of sc.parts) {
      if (!on(q)) continue;
      const c = sc.corners(q.def) / 3;
      let g = q.drape ? 255 : 0;
      if (q.group && !q.drape) {
        if (!no.has(q.group)) { no.set(q.group, groups.length + 1); groups.push({ name: q.group, mid: q.group.startsWith('mid'), box: [1e9, 1e9, -1e9, -1e9] }); }
        g = no.get(q.group);
        const B4 = groups[g - 1].box, v = src.positions;
        for (let i = n * 9; i < (n + c) * 9; i += 3) { B4[0] = Math.min(B4[0], v[i]); B4[2] = Math.max(B4[2], v[i]); B4[1] = Math.min(B4[1], -v[i + 2]); B4[3] = Math.max(B4[3], -v[i + 2]); }
      }
      grp.push(Buffer.alloc(c, g));
      n += c;
    }
    if (n !== P[k][1]) throw new Error(`${l.id} ${k}: ${n} triangles in the scene, ${P[k][1]} built`);
  }
  // (a copy stands on the group whose box holds it, the one whose middle is nearest)
  for (const [n, x, y] of insAt) {
    let g = 0, bd = Infinity;
    groups.forEach(({ box: b }, k) => { const d = Math.hypot(x - (b[0] + b[2]) / 2, y - (b[1] + b[3]) / 2); if (x > b[0] - 0.5 && x < b[2] + 0.5 && y > b[1] - 0.5 && y < b[3] + 0.5 && d < bd) { bd = d; g = k + 1; } });
    grp.push(Buffer.alloc(n, g));
  }
  items.push({ kind: 'landmark', id: l.id, ground: [l.anchor[0] + (l.ground?.[0] ?? 0), l.anchor[1] + (l.ground?.[1] ?? 0)], groups, name: l.name, x: ox, y: oy, low: !!l.low, col: l.col ?? null, lost: l.replace.length - fs.length, parts: P, feet: feet(fs, ox, oy) });
}
for (const st of stations) {
  const own = (st.fp ? [st.fp, ...(st.fx ?? [])] : st.fx ?? []).map(find).filter(Boolean), fs = new Set(own);
  for (const f of all) if (Math.abs(f.cx - st.x) < 40 && Math.abs(f.cy - st.y) < 40 && G.underCanopy(f.cx, f.cy, [st])) fs.add(f);
  // (what it is solid as, and where it reaches, is its own layout's: wasm/accra-fuel, src/fuel/sites.gen.ts; here only the footprints it stands for)
  const op = new G.Stream(0, 0), dt = new G.Stream(0, 0);
  items.push({ kind: 'fuel', id: st.id, name: st.b, x: st.x, y: st.y, parts: { op: stream(op, false, st.x, st.y), dt: stream(dt, false, st.x, st.y) }, feet: feet([...fs], st.x, st.y) });
}
console.log(`${kind}: ${items.length} items, ${at} triangles`);
writeFileSync(join(OUT, `${kind}.bin`), Buffer.concat(chunksOut));
writeFileSync(join(OUT, `${kind}.rgb`), Buffer.concat(rgbOut));
writeFileSync(join(OUT, `${kind}.json`), JSON.stringify(items));
if (grp.length) writeFileSync(join(OUT, `${kind}.grp`), Buffer.concat(grp));
