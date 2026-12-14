// The jewellery's importer (Kobina, 28 Nov 2026: "let's add jewellery c tab to wardrobe d tab. there are some in
// '/Volumes/Arx 1T/clothing/Accesories'"). Each piece in sources.json is cut out of its pack as it was made (the
// shoes' reader: each model_N.obj's corners as they are), its triangles those of its parts whose middle is in its box
// (less the strips' joins: triangles with two corners on one point, and the long ones that join pieces in some rips),
// turned and scaled into its place's frame (src/human/wardrobe/jewellery/jewel.ts), its hole found (a ring's, a
// bracelet's) and where it goes through the skin made its origin; the heaviest are made lighter (meshoptimizer's
// simplifier, each material's triangles apart). It is packed into public/data/v1/npc/jewellery/<id>/:
//   - piece.json (jewel.ts JewelManifest): its kind and spots, its materials (metal, stone, or the pack's maps as
//     made), its triangles by material and offsets in mesh.bin, its box and its hole;
//   - mesh.bin: positions, normals, UVs (float32), triangles (uint32);
//   - thumb.png, the Jewellery tab's picture;
// the packs' maps made smaller (macOS's sips, at most 1024) into jewellery/maps/<pack>/, the list
// (jewellery/index.json), the lines in ATTRIBUTION.md and the pictures (docs/adam/wardrobe/jewellery/).
//
//   node tools/human/wardrobe/jewellery/import.mjs [id,id...]
import '../../ts_hooks.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import { here } from '../../../clay.mjs';
import { readObjFile } from '../shoes/read.mjs';
import * as L from '../lib.mjs';

export const DRIVE = '/Volumes/Arx 1T/clothing/Accesories';
export const OUT = here('public/data/v1/npc/jewellery');
export const SOURCES = here('tools/human/wardrobe/jewellery/sources.json');
/** Kobina's fits of the pieces (jewel.ts JewelFits; the window's Jewellery tab saves them here and in the pack through
 *  tools/sandbox-server.mjs /__jewelfit) */
export const FITS = here('tools/human/wardrobe/jewellery/fits.json');
const DOCS = here('docs/adam/wardrobe/jewellery');
const HEADING = '## Jewellery (`public/data/v1/npc/jewellery/`)';
/** the spots each kind is worn at, unless a piece lists its own */
const WEAR = { ring: ['finger'], bracelet: ['wrist'], earring: ['lobe'], stud: ['lobe', 'helix'], chain: ['neck'], piercing: ['lobe'] };
/** a material's look by its role (the made's are its maps) */
const LOOK = { metal: { color: [1.0, 0.766, 0.336], roughness: 0.22, metalness: 1 }, stone: { color: [0.92, 0.95, 1.0], roughness: 0.04, metalness: 0.35 }, made: { color: [1, 1, 1], roughness: 0.4, metalness: 1 } };
/** a chain's loop as made, m (an 20-inch chain) */
const CHAIN_LOOP = 0.5;

const RAD = Math.PI / 180;
/** R = Rz · Ry · Rx (degrees), by rows */
function euler([ax, ay, az]) {
  const cx = Math.cos(ax * RAD), sx = Math.sin(ax * RAD), cy = Math.cos(ay * RAD), sy = Math.sin(ay * RAD), cz = Math.cos(az * RAD), sz = Math.sin(az * RAD);
  return [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, -sy, cy * sx, cy * cx];
}
const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const dir = (s) => { const v = AX[s.replace(/^[+-]/, '')]; return s[0] === '-' ? v.map((x) => -x) : v; };
/** a ring's turn: its axis to +y, its top to +z (by rows) */
function ringTurn(axis, top) {
  const y = dir(axis), z = dir(top), x = L.cross(y, z);
  return [...x, ...y, ...z];
}
const rot = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];

const objs = new Map();
function obj(pack, model) {
  const k = `${pack}/${model}`;
  if (!objs.has(k)) objs.set(k, readObjFile(readFileSync(`${DRIVE}/${pack}/model_${model}.obj`, 'utf8')));
  return objs.get(k);
}

/** the piece's triangles out of its parts, by material: { pos, nrm, uv, groups: [{ role, tri: [] }] } */
function cut(src, pack) {
  const pos = [], nrm = [], uv = [], groups = [];
  for (const part of src.parts) {
    const m = obj(pack.folder, part.model), P = m.pos;
    // (the corners on one point: the same welded at a millionth of the model's size)
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < P.length / 3; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[3 * v + k]); hi[k] = Math.max(hi[k], P[3 * v + k]); }
    const q = Math.max(...hi.map((h, k) => h - lo[k])) * 1e-6, key = new Map(), pid = new Uint32Array(P.length / 3);
    for (let v = 0; v < P.length / 3; v++) { const s = `${Math.round(P[3 * v] / q)},${Math.round(P[3 * v + 1] / q)},${Math.round(P[3 * v + 2] / q)}`; let i = key.get(s); if (i === undefined) { i = key.size; key.set(s, i); } pid[v] = i; }
    const map = new Map(), tri = [];
    const vert = (v) => {
      let r = map.get(v);
      if (r === undefined) { r = pos.length / 3; map.set(v, r); pos.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]); nrm.push(m.nrm[3 * v], m.nrm[3 * v + 1], m.nrm[3 * v + 2]); uv.push(m.uv[2 * v], m.uv[2 * v + 1]); }
      return r;
    };
    const T = m.tri;
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], c = T[t + 2];
      if (pid[a] === pid[b] || pid[b] === pid[c] || pid[a] === pid[c]) continue;
      if (src.box) {
        const mid = [0, 1, 2].map((k) => (P[3 * a + k] + P[3 * b + k] + P[3 * c + k]) / 3);
        if (!mid.every((x, k) => x >= src.box.lo[k] && x <= src.box.hi[k])) continue;
      }
      if (src.maxEdge) {
        const e = (i, j) => Math.hypot(P[3 * i] - P[3 * j], P[3 * i + 1] - P[3 * j + 1], P[3 * i + 2] - P[3 * j + 2]);
        if (Math.max(e(a, b), e(b, c), e(c, a)) > src.maxEdge) continue;
      }
      tri.push(vert(a), vert(b), vert(c));
    }
    if (!tri.length) throw new Error(`${src.id}: model_${part.model} has no triangles in its box`);
    const g = groups.find((x) => x.role === part.role);
    if (g) for (const v of tri) g.tri.push(v); else groups.push({ role: part.role, tri });
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), groups };
}

/** the largest circle empty of the band's points about y (x, z), and the band's width: a ring's hole */
function hole(pos) {
  const n = pos.length / 3;
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[3 * v + k]); hi[k] = Math.max(hi[k], pos[3 * v + k]); }
  const r2 = (cx, cz) => { let m = Infinity; for (let v = 0; v < n; v++) { const dx = pos[3 * v] - cx, dz = pos[3 * v + 2] - cz; m = Math.min(m, dx * dx + dz * dz); } return m; };
  // (a grid over the box's middle, then finer about the best)
  let c = [(lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2], best = r2(c[0], c[1]), step = Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 10;
  for (let it = 0; it < 30; it++) {
    let moved = false;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const v = r2(c[0] + dx * step, c[1] + dz * step);
      if (v > best) { best = v; c = [c[0] + dx * step, c[1] + dz * step]; moved = true; }
    }
    if (!moved) step /= 2;
  }
  const inner = Math.sqrt(best);
  // (the band's width: the points within a fifth of the hole of its rim, along y)
  let y0 = Infinity, y1 = -Infinity;
  for (let v = 0; v < n; v++) { const d = Math.hypot(pos[3 * v] - c[0], pos[3 * v + 2] - c[1]); if (d < inner * 1.2) { y0 = Math.min(y0, pos[3 * v + 1]); y1 = Math.max(y1, pos[3 * v + 1]); } }
  return { cx: c[0], cz: c[1], inner, width: y1 - y0, mid: (y0 + y1) / 2 };
}

/** a chain's loop length (m in its units): the perimeter of the ellipse its box makes across (x) and in its tilted plane */
function loopOf(pos) {
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < pos.length / 3; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[3 * v + k]); hi[k] = Math.max(hi[k], pos[3 * v + k]); }
  const a = (hi[0] - lo[0]) / 2, b = Math.hypot(hi[1] - lo[1], hi[2] - lo[2]) / 2;
  return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
}

/** each group's triangles made fewer, the whole at most `target` (each group its share); unused corners dropped */
async function lighten(piece, target) {
  const total = piece.groups.reduce((s, g) => s + g.tri.length / 3, 0);
  if (!target || total <= target) return piece;
  await MeshoptSimplifier.ready;
  const groups = piece.groups.map((g) => {
    const want = Math.max(36, Math.round((target * g.tri.length) / 3 / total) * 3);
    const [idx] = MeshoptSimplifier.simplify(Uint32Array.from(g.tri), piece.pos, 3, want, 0.01);
    return { role: g.role, tri: Array.from(idx) };
  });
  const map = new Map(), pos = [], nrm = [], uv = [];
  for (const g of groups) g.tri = g.tri.map((v) => {
    let r = map.get(v);
    if (r === undefined) { r = pos.length / 3; map.set(v, r); pos.push(...piece.pos.subarray(3 * v, 3 * v + 3)); nrm.push(...piece.nrm.subarray(3 * v, 3 * v + 3)); uv.push(...piece.uv.subarray(2 * v, 2 * v + 2)); }
    return r;
  });
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), groups };
}

/** the piece stood in its frame: turned, scaled, its origin where it goes through the skin; its hole */
function stand(src, piece) {
  const R = src.kind === 'ring' || src.kind === 'bracelet' ? ringTurn(src.axis, src.top) : euler(src.turn ?? [0, 0, 0]);
  const P = piece.pos, N = piece.nrm, n = P.length / 3;
  let unit = src.unit;
  if (!unit && src.kind === 'chain') unit = CHAIN_LOOP / loopOf(P);
  for (let v = 0; v < n; v++) {
    const p = rot(R, P.subarray(3 * v, 3 * v + 3)), q = rot(R, N.subarray(3 * v, 3 * v + 3));
    P.set(p.map((x) => x * unit), 3 * v); N.set(L.unit(q), 3 * v);
  }
  // (a mirroring turn would turn the faces inside out: the turns are all proper)
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[3 * v + k]); hi[k] = Math.max(hi[k], P[3 * v + k]); }
  let o = [0, 0, 0], h = null;
  if (src.kind === 'ring' || src.kind === 'bracelet') {
    h = hole(P);
    o = [h.cx, h.mid, h.cz];
  } else if (src.hang === 'top' || src.hang === 'face') {
    // (the highest point, or the outermost: its neighbours within a millimetre, their middle across)
    const k = src.hang === 'top' ? 1 : 2, top = hi[k], near = [];
    for (let v = 0; v < n; v++) if (P[3 * v + k] > top - 0.001) near.push(v);
    const mid = [0, 1, 2].map((j) => near.reduce((s, v) => s + P[3 * v + j], 0) / near.length);
    o = mid; o[k] = top - (src.wire ?? 0);
  } else if (src.hang === 'post') {
    // (the back of the setting: from the front, down the points wider than the post about its axis, to the first
    // gap along z of half a millimetre; the post and its back left behind)
    const cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, wide = [];
    for (let v = 0; v < n; v++) if (Math.hypot(P[3 * v] - cx, P[3 * v + 1] - cy) > 0.001) wide.push(P[3 * v + 2]);
    wide.sort((a, b) => b - a);
    let z = wide[0];
    for (const w of wide) { if (z - w > 0.0005) break; z = w; }
    o = [cx, cy, z];
  } else if (src.hang === 'centre') o = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
  else if (src.hang === 'loop') o = [(lo[0] + hi[0]) / 2, hi[1], (lo[2] + hi[2]) / 2];
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) P[3 * v + k] -= o[k];
  for (let k = 0; k < 3; k++) { lo[k] -= o[k]; hi[k] -= o[k]; }
  return { box: { lo: lo.map(r6), hi: hi.map(r6) }, hole: h ? { inner: r6(h.inner), width: r6(h.width) } : undefined, unit };
}
const r6 = (x) => Math.round(x * 1e6) / 1e6;

/** a pack's maps, smaller, once: their names in the pack's maps folder */
function packMaps(id, pack) {
  if (!pack.maps) return null;
  const dirOut = `${OUT}/maps/${id}`;
  mkdirSync(dirOut, { recursive: true });
  const out = {};
  for (const [slot, file] of Object.entries(pack.maps)) {
    const to = `${dirOut}/${file}`;
    if (!existsSync(to)) execFileSync('sips', ['-Z', '1024', `${DRIVE}/${pack.folder}/${file}`, '--out', to], { stdio: 'ignore' });
    out[slot] = `../maps/${id}/${file}`;
  }
  return out;
}

const COLOUR = { metal: [214, 178, 96], stone: [190, 214, 236], made: [205, 182, 120] };
/** the piece drawn flat: { pos, tri, color per triangle } */
function drawn(piece) {
  const tri = [], col = [];
  for (const g of piece.groups) for (let t = 0; t < g.tri.length; t += 3) { tri.push(g.tri[t], g.tri[t + 1], g.tri[t + 2]); col.push(...COLOUR[g.role]); }
  return { pos: piece.pos, tri: Uint32Array.from(tri), color: Uint8Array.from(col) };
}
function frameOf(piece, margin = 1.15) {
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < piece.pos.length / 3; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], piece.pos[3 * v + k]); hi[k] = Math.max(hi[k], piece.pos[3 * v + k]); }
  return { cx: (lo[0] + hi[0]) / 2, cy: (lo[1] + hi[1]) / 2, cz: (lo[2] + hi[2]) / 2, h: Math.max(...hi.map((x, k) => x - lo[k])) * margin };
}

export async function importAll(only) {
  const S = JSON.parse(readFileSync(SOURCES, 'utf8'));
  const pieces = S.pieces.filter((p) => !only || only.includes(p.id));
  const done = [];
  for (const src of pieces) {
    const pack = S.packs[src.pack];
    let piece = cut(src, pack);
    const cutTris = piece.groups.reduce((s, g) => s + g.tri.length / 3, 0);
    piece = await lighten(piece, src.simplify);
    const stood = stand(src, piece);
    const maps = packMaps(src.pack, pack);
    const roles = [...new Set(piece.groups.map((g) => g.role))];
    const materials = roles.map((role) => ({
      name: role, role, ...LOOK[role],
      ...(role === 'made' && maps ? maps : {}),
      ...(role === 'made' && pack.directx ? { normalY: -1 } : {}),
    }));
    // (the triangles in their materials' order, their groups' offsets)
    const index = [], groups = [];
    for (const [mi, role] of roles.entries()) {
      const first = index.length / 3;
      for (const g of piece.groups.filter((x) => x.role === role)) for (const v of g.tri) index.push(v);
      groups.push({ material: mi, first, count: index.length / 3 - first });
    }
    const nv = piece.pos.length / 3, nt = index.length / 3;
    const at = { pos: 0, nrm: 12 * nv, uv: 24 * nv, index: 32 * nv };
    const bin = Buffer.alloc(32 * nv + 12 * nt);
    Buffer.from(piece.pos.buffer, piece.pos.byteOffset, 12 * nv).copy(bin, at.pos);
    Buffer.from(piece.nrm.buffer, piece.nrm.byteOffset, 12 * nv).copy(bin, at.nrm);
    Buffer.from(piece.uv.buffer, piece.uv.byteOffset, 8 * nv).copy(bin, at.uv);
    Buffer.from(Uint32Array.from(index).buffer).copy(bin, at.index);
    const manifest = {
      version: 1, id: src.id, name: src.name, kind: src.kind, wear: src.wear ?? WEAR[src.kind],
      source: `${pack.name} (Kobina's drive)`, licence: 'as bought (Kobina\'s drive)',
      materials, groups, vertices: nv, triangles: nt, at, box: stood.box, ...(stood.hole ? { hole: stood.hole } : {}),
      ...(src.hang === 'post' ? { sit: 'surface' } : {}),
    };
    const dirOut = `${OUT}/${src.id}`;
    rmSync(dirOut, { recursive: true, force: true });
    mkdirSync(dirOut, { recursive: true });
    writeFileSync(`${dirOut}/piece.json`, `${JSON.stringify(manifest, null, 1)}\n`);
    writeFileSync(`${dirOut}/mesh.bin`, bin);
    const look = { ...piece, groups: groups.map((g, i) => ({ role: roles[g.material], tri: index.slice(3 * g.first, 3 * (g.first + g.count)) })) };
    L.png(`${dirOut}/thumb.png`, L.render([drawn(look)], { w: 96, h: 96, yaw: 35, pitch: 25, frame: frameOf(look, 1.1), ss: 3 }));
    done.push({ src, manifest, look, cutTris });
    console.log(`${src.id.padEnd(18)} ${src.kind.padEnd(8)} ${String(cutTris).padStart(7)} → ${String(nt).padStart(6)} triangles, box ${stood.box.lo.map((x, k) => ((stood.box.hi[k] - x) * 1000).toFixed(1)).join(' × ')} mm${stood.hole ? `, hole ${(stood.hole.inner * 2000).toFixed(1)} mm` : ''}${src.kind === 'chain' ? `, unit ${stood.unit.toExponential(3)}` : ''}`);
  }
  return done;
}

/** the list the editor reads (every piece packed, not only those made now) */
export function writeIndex() {
  const S = JSON.parse(readFileSync(SOURCES, 'utf8'));
  const pieces = S.pieces.filter((p) => existsSync(`${OUT}/${p.id}/piece.json`)).map((p) => {
    const m = JSON.parse(readFileSync(`${OUT}/${p.id}/piece.json`, 'utf8'));
    return { id: m.id, name: m.name, kind: m.kind, wear: m.wear, thumb: `${m.id}/thumb.png`, triangles: m.triangles, metal: m.materials.some((x) => x.role === 'metal'), stone: m.materials.some((x) => x.role === 'stone') };
  });
  writeFileSync(`${OUT}/index.json`, `${JSON.stringify({ version: 1, pieces }, null, 1)}\n`);
  // (Kobina's fits, as saved in the Jewellery tab: the source's copy put in the pack with the list)
  if (existsSync(FITS)) writeFileSync(`${OUT}/fits.json`, readFileSync(FITS, 'utf8'));
  return pieces;
}

/** the jewellery's section of ATTRIBUTION.md, made again (after the shoes') */
export function attribute() {
  const S = JSON.parse(readFileSync(SOURCES, 'utf8'));
  const file = here('ATTRIBUTION.md');
  let s = readFileSync(file, 'utf8');
  const byPack = new Map();
  for (const p of S.pieces) { if (!byPack.has(p.pack)) byPack.set(p.pack, []); byPack.get(p.pack).push(p); }
  const rows = [...byPack].map(([id, ps]) => `| ${ps.map((p) => `\`jewellery/${p.id}\``).join(', ')} | ${S.packs[id].name} (Kobina's drive) | the seller | as bought (Kobina's drive) |`);
  const section = `${HEADING}\n\nThe jewellery on Kobina's drive (\`clothing/Accesories\`), cut out of its packs by \`tools/human/wardrobe/jewellery/import.mjs\` `
    + '(each piece\'s triangles out of the pack\'s models, turned and scaled into its place on the body, the heaviest made lighter: their '
    + 'shapes and the packs\' maps as made). The models were bought (catalogue.md).\n\n| Pieces | Source | Author | Licence |\n|---|---|---|---|\n'
    + `${rows.join('\n')}\n\n`;
  const a = s.indexOf(HEADING);
  if (a >= 0) {
    const b = s.indexOf('\n## ', a + HEADING.length);
    s = s.slice(0, a) + section + (b >= 0 ? s.slice(b + 1) : '');
  } else {
    const g = s.indexOf('## Garments (');
    s = g >= 0 ? s.slice(0, g) + section + s.slice(g) : `${s.trimEnd()}\n\n${section}`;
  }
  writeFileSync(file, s);
}

/** every piece in its frame from the front, the side and above, a row a piece (the frame's origin a red cross) */
export function sheet(done) {
  const cross = (f) => {
    const d = f.h * 0.04, pos = [], tri = [];
    for (const [a, b] of [[[-d, 0, 0], [d, 0, 0]], [[0, -d, 0], [0, d, 0]], [[0, 0, -d], [0, 0, d]]]) {
      const w = d * 0.12, o = pos.length / 3;
      const e = [0, 1, 2].findIndex((k) => a[k] !== b[k]), u = (e + 1) % 3, v = (e + 2) % 3;
      for (const [s, t] of [[-w, -w], [w, -w], [w, w], [-w, w]]) for (const end of [a, b]) { const p = [...end]; p[u] += s; p[v] += t; pos.push(...p); }
      for (const [i, j, k] of [[0, 1, 3], [1, 2, 3], [2, 3, 5], [3, 4, 5], [4, 5, 7], [5, 6, 7], [6, 7, 1], [7, 0, 1]]) tri.push(o + i, o + j, o + k);
    }
    return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri), color: [220, 40, 40] };
  };
  const rows = done.map(({ src, manifest: m, look }) => {
    const f = frameOf(look), mesh = drawn(look);
    return [['front', 0, 0], ['side', 90, 0], ['above', 0, 89]].map(([v, yaw, pitch], i) => ({
      img: L.render([mesh, cross(f)], { w: 200, h: 200, yaw, pitch, frame: f, ss: 2 }),
      label: i ? v : `${src.id} ${m.triangles}`,
    }));
  });
  mkdirSync(DOCS, { recursive: true });
  for (let i = 0; i < rows.length; i += 12) L.png(`${DOCS}/pieces-${i / 12 + 1}.png`, L.sheet(rows.slice(i, i + 12), `Jewellery in their frames ${i / 12 + 1}`));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv[2] ? process.argv[2].split(',') : null;
  const done = await importAll(only);
  const list = writeIndex();
  attribute();
  sheet(done);
  console.log(`${done.length} packed, ${list.length} listed in ${OUT}/index.json`);
}
