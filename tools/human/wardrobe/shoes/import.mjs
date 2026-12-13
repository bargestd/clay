// The placed shoes' importer (Kobina, 28 Nov 2026: "don't do anything to the shoe models, just import them and fit
// them"). Each source in sources.json is read as it was made (read.mjs), stood in the shoe's own frame (frame.mjs:
// turned, its unit to metres, each shoe of a pair apart, the single ones mirrored for the other foot) and packed
// unchanged into public/data/v1/npc/shoes/<model>/:
//   - shoe.json (src/human/wardrobe/shoes/shoe.ts ShoeManifest): its materials and looks, each side's counts and
//     offsets, the measures the auto fit reads (the insole's height along it, the inside of its back and of its toe
//     box, the inside's width) and its licence;
//   - mesh.bin: each side's positions, normals, UVs, triangles (by material) and its hide maps (shoe.ts inside: the
//     shoe's lowest, highest and outermost surfaces on a grid, what hides the foot's skin inside it);
//   - its textures, the files as they are (an OBJ's beside it on the drive; a GLB's images out of it);
//   - fits.json, its fits at the age stops (tools/human/wardrobe/shoes/fits/<model>.json, fit.mjs and the editor's);
// and the library's list (shoes/index.json: a look a garment, the editor's Wardrobe lists them with the garments),
// the shoes' lines in ATTRIBUTION.md and their picture (docs/adam/wardrobe/shoes/sources.png).
//
//   node tools/human/wardrobe/shoes/import.mjs [model,model...]
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import { DRIVE, readSource } from './read.mjs';
import { standShoes } from './frame.mjs';
import * as L from '../lib.mjs';

const S = await import(new URL(`file://${here('src/human/wardrobe/shoes/shoe.ts')}`).href);
const { STATIONS, HIDE_N, HIDE_MAPS } = S;

export const SHOES = here('public/data/v1/npc/shoes');
export const FITS = here('tools/human/wardrobe/shoes/fits');
const SOURCES = here('tools/human/wardrobe/shoes/sources.json');
const DOCS = here('docs/adam/wardrobe/shoes');

// ---- rays against the mesh (Möller–Trumbore, both faces): each hit's distance and its face's normal
function boxes(pos, tri) {
  const nt = tri.length / 3, lo = new Float32Array(3 * nt), hi = new Float32Array(3 * nt);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = pos[3 * tri[3 * t] + k], b = pos[3 * tri[3 * t + 1] + k], c = pos[3 * tri[3 * t + 2] + k];
    lo[3 * t + k] = Math.min(a, b, c); hi[3 * t + k] = Math.max(a, b, c);
  }
  return { lo, hi };
}
/** the hits along an axis-parallel ray from `o` toward `dir` (axis 0..2, sign ±1): [{ d, n }] by distance */
function hits(mesh, o, axis, sign) {
  const { pos, tri, box } = mesh, nt = tri.length / 3, out = [];
  const u = (axis + 1) % 3, v = (axis + 2) % 3, dir = [0, 0, 0];
  dir[axis] = sign;
  for (let t = 0; t < nt; t++) {
    if (box.lo[3 * t + u] > o[u] || box.hi[3 * t + u] < o[u] || box.lo[3 * t + v] > o[v] || box.hi[3 * t + v] < o[v]) continue;
    const a = 3 * tri[3 * t], b = 3 * tri[3 * t + 1], c = 3 * tri[3 * t + 2];
    const e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], e2 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    const p = L.cross(dir, e2), det = L.dot(e1, p);
    if (Math.abs(det) < 1e-14) continue;
    const s = [o[0] - pos[a], o[1] - pos[a + 1], o[2] - pos[a + 2]], f = 1 / det;
    const bu = L.dot(s, p) * f;
    if (bu < 0 || bu > 1) continue;
    const q = L.cross(s, e1), bv = L.dot(dir, q) * f;
    if (bv < 0 || bu + bv > 1) continue;
    const d = L.dot(e2, q) * f;
    if (d <= 0) continue;
    out.push({ d, n: L.unit(L.cross(e1, e2)) });
  }
  return out.sort((x, y) => x.d - y.d);
}

/** the shoe's measures in its frame (shoe.ts ShoeMeasures), on its left; `given` sources.json `measure` */
export function measure(shoe, given = {}) {
  const [W, H, Ls] = shoe.size, mesh = { pos: shoe.pos, tri: shoe.tri, box: boxes(shoe.pos, shoe.tri) };
  const P = shoe.pos, nv = P.length / 3;
  // (each station's span across, low on the shoe: where the rays are cast)
  const span = (z) => {
    let lo = Infinity, hi = -Infinity;
    for (let v = 0; v < nv; v++) if (Math.abs(P[3 * v + 2] - z) < Ls / STATIONS && P[3 * v + 1] < 0.3 * H) { lo = Math.min(lo, P[3 * v]); hi = Math.max(hi, P[3 * v]); }
    return hi > lo ? [lo, hi] : null;
  };
  const zOf = (i) => ((i + 0.5) / STATIONS) * Ls;
  // the insole: from below, through the sole's underside (the lowest face, looking down) to the next face over it
  // (a sole's top, a heel's seat, a shank's: whichever way it faces, some models' insoles look down); a sole of one
  // sheet (its lowest face looking up) is its own. Three rays across the station; a height in the front 60 % over
  // 0.35 of the shoe's (0.75 behind) is the upper's top over a sole with no inside drawn there, and is not one; the
  // middle of those left, the stations with none filled between the found ones
  const insoleUp = (x, z) => {
    const hs = hits(mesh, [x, -0.01, z], 1, 1);
    if (!hs.length) return null;
    if (hs[0].n[1] > 0.2) return hs[0].d - 0.01;
    // (faces within 1.5 mm over the underside are its own: a tread's)
    const above = hs.find((h) => h.d > hs[0].d + 0.0015);
    return above ? above.d - 0.01 : null;
  };
  let insole = [];
  for (let i = 0; i < STATIONS; i++) {
    const z = zOf(i), sp = span(z);
    if (!sp) { insole.push(-1); continue; }
    const mid = (sp[0] + sp[1]) / 2, w = sp[1] - sp[0], top = (z < 0.4 * Ls ? 0.75 : 0.35) * H;
    const ys = [mid, mid - 0.25 * w, mid + 0.25 * w].map((x) => insoleUp(x, z)).filter((y) => y !== null && y <= top).sort((a, b) => a - b);
    insole.push(ys.length ? +ys[Math.floor(ys.length / 2)].toFixed(5) : -1);
  }
  const found = insole.map((y, i) => [i, y]).filter(([, y]) => y >= 0);
  if (found.length) insole = insole.map((y, i) => {
    if (y >= 0) return y;
    const a = [...found].reverse().find(([j]) => j < i), b = found.find(([j]) => j > i);
    if (!a) return b[1];
    if (!b) return a[1];
    return +(a[1] + ((b[1] - a[1]) * (i - a[0])) / (b[0] - a[0])).toFixed(5);
  });
  // (a sole given, the heel's height to the ball's as shares of the shoe's length: a closed shell's, a model whose
  // insole the rays do not find)
  const closed = !!given.closed;
  if (given.sole) {
    const [hz, bz] = given.sole;
    insole = Array.from({ length: STATIONS }, (_, i) => {
      const f = (i + 0.5) / STATIONS, t = Math.min(1, Math.max(0, (f - 0.2) / 0.45));
      return +((hz + (bz - hz) * t) * Ls).toFixed(5);
    });
  }
  const ins = (z) => S.insoleAt({ size: shoe.size, insole }, z) ?? 0;
  const midAt = (z) => { const sp = span(z); return sp ? (sp[0] + sp[1]) / 2 : 0; };
  const wall = closed ? 0.004 : 0;
  // the inside of the back: from the heel's middle, 2.2 cm over the insole, back to the first face
  let back = null;
  if (!given.open?.includes('back')) {
    const z = 0.3 * Ls, h = hits(mesh, [midAt(0.15 * Ls), ins(0.15 * Ls) + 0.08 * Ls, z], 2, -1)[0];
    if (h) back = +(z - h.d + wall).toFixed(5);
  }
  // the inside of the toe box: from the ball's middle, 1.2 cm over the insole, forward
  let front = null;
  if (!given.open?.includes('toe')) {
    const z = 0.7 * Ls, h = hits(mesh, [midAt(0.72 * Ls), ins(0.72 * Ls) + 0.045 * Ls, z], 2, 1)[0];
    if (h) front = +(z + h.d - wall).toFixed(5);
  }
  // (a toe box's inside given, a share of the shoe's length: one with no inside drawn, where that ray meets the wall at
  // the throat and the insole found past it is the upper's top; the insole goes on as it was there)
  if (given.toe) {
    const past = insole.findIndex((_, i) => zOf(i) > front);
    if (past > 0) insole = insole.map((y, i) => (i >= past ? insole[past - 1] : y));
    front = +(given.toe * Ls).toFixed(5);
  }
  // the inside's width and middle at each station, 1 cm over the insole (where a foot is widest: its ball's sides,
  // under a toe box's curve)
  const innerWidth = [], innerMid = [];
  for (let i = 0; i < STATIONS; i++) {
    const z = zOf(i), x = midAt(z), y = ins(z) + 0.035 * Ls;
    const a = hits(mesh, [x, y, z], 0, 1)[0], b = hits(mesh, [x, y, z], 0, -1)[0];
    if (!a || !b || given.open?.includes('toe') && z > 0.6 * Ls) { innerWidth.push(-1); innerMid.push(+x.toFixed(5)); continue; }
    innerWidth.push(+(a.d + b.d).toFixed(5));
    innerMid.push(+(x + (a.d - b.d) / 2).toFixed(5));
  }
  // the inside's top at each station over its middle, from 15 % in front of the inside of its back (a collar rolled
  // in over the heel is not a top) to the inside of its toe box: from 3 mm over the insole up to the first face (a
  // vamp's, a strap's); −1 open over it, or a face within 1.2 cm of the insole (a thong's post, a toe box's tip)
  const innerTop = [];
  for (let i = 0; i < STATIONS; i++) {
    const z = zOf(i), y0 = ins(z) + 0.003;
    if (z < (back ?? 0) + 0.15 * Ls || (front !== null && z > front)) { innerTop.push(-1); continue; }
    const h = hits(mesh, [midAt(z), y0, z], 1, 1)[0];
    innerTop.push(h && h.d + 0.003 - wall > 0.012 ? +(y0 + h.d - wall).toFixed(5) : -1);
  }
  return { size: shoe.size, insole, closed, back, front, innerWidth, innerMid, innerTop };
}

/** the hide maps (shoe.ts inside) of one side, in its box */
export function hideMaps(shoe) {
  const P = shoe.pos, T = shoe.tri, N = HIDE_N, NN = N * N;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < P.length / 3; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[3 * v + k]); hi[k] = Math.max(hi[k], P[3 * v + k]); }
  for (let k = 0; k < 3; k++) { const m = Math.max(0.002, 0.02 * (hi[k] - lo[k])); lo[k] -= m; hi[k] += m; }
  const maps = new Float32Array(HIDE_MAPS.length * NN);
  // (by map: down the least y, up the most; px the most x, nx the least; pz the most z, nz the least)
  const keep = [(a, b) => Math.min(a, b), (a, b) => Math.max(a, b), (a, b) => Math.max(a, b), (a, b) => Math.min(a, b), (a, b) => Math.max(a, b), (a, b) => Math.min(a, b)];
  maps.fill(Infinity, 0, NN); maps.fill(-Infinity, NN, 2 * NN); maps.fill(-Infinity, 2 * NN, 3 * NN); maps.fill(Infinity, 3 * NN, 4 * NN); maps.fill(-Infinity, 4 * NN, 5 * NN); maps.fill(Infinity, 5 * NN, 6 * NN);
  const cell = (u, k) => Math.min(N - 1, Math.max(0, Math.floor(((u - lo[k]) / (hi[k] - lo[k])) * N)));
  const cs = Math.min(...[0, 1, 2].map((k) => (hi[k] - lo[k]) / N));
  for (let t = 0; t < T.length; t += 3) {
    const a = [P[3 * T[t]], P[3 * T[t] + 1], P[3 * T[t] + 2]], b = [P[3 * T[t + 1]], P[3 * T[t + 1] + 1], P[3 * T[t + 1] + 2]], c = [P[3 * T[t + 2]], P[3 * T[t + 2] + 1], P[3 * T[t + 2] + 2]];
    const e = Math.max(L.len(L.sub(b, a)), L.len(L.sub(c, b)), L.len(L.sub(a, c)));
    const n = Math.max(1, Math.ceil(e / (0.5 * cs)));
    // (a triangle with no area, two of its corners in one place, is not seen; the striped heels' scan has 6,000 from wall
    // to wall across its throat)
    if (n > 2 && L.len(L.cross(L.sub(b, a), L.sub(c, a))) < 1e-6 * e) continue;
    for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) {
      const u = i / n, v = j / n, w = 1 - u - v;
      const x = a[0] * w + b[0] * u + c[0] * v, y = a[1] * w + b[1] * u + c[1] * v, z = a[2] * w + b[2] * u + c[2] * v;
      const ix = cell(x, 0), iy = cell(y, 1), iz = cell(z, 2);
      const put = (m, at, val) => { const o = m * NN + at; maps[o] = keep[m](maps[o], val); };
      put(0, ix * N + iz, y); put(1, ix * N + iz, y);
      put(2, iy * N + iz, x); put(3, iy * N + iz, x);
      put(4, ix * N + iy, z); put(5, ix * N + iy, z);
    }
  }
  return { maps, box: { lo: lo.map((x) => +x.toFixed(5)), hi: hi.map((x) => +x.toFixed(5)) } };
}

/** one side's triangles by material (stable), the groups */
function byMaterial(shoe) {
  const nt = shoe.tri.length / 3, order = Array.from({ length: nt }, (_, t) => t).sort((a, b) => shoe.mat[a] - shoe.mat[b] || a - b);
  const index = new Uint32Array(3 * nt), groups = [];
  order.forEach((t, k) => {
    index.set(shoe.tri.subarray(3 * t, 3 * t + 3), 3 * k);
    const m = shoe.mat[t];
    if (!groups.length || groups.at(-1).material !== m) groups.push({ material: m, first: k, count: 0 });
    groups.at(-1).count++;
  });
  return { index, groups };
}

/** what the stood shoes' shapes say against their sides (frame.mjs readShoe): a shoe that reads as the other foot's
 *  (sources.json frame.swap, or mirrorOf the other side), or whose toes may be at its back (frame.toes) */
function readings(shoes) {
  const out = [];
  for (const s of shoes) {
    if ((s.side === 'L' && s.hand < -0.03) || (s.side === 'R' && s.hand > 0.03)) out.push(`the ${s.side} shoe reads as the other foot's (its toe tip and waist: ${s.hand})`);
    if (s.front < 1) out.push(`the ${s.side} shoe is wider at its back than its front (${s.front}): its toes may be at its back`);
  }
  return out;
}

/** the shoes' sources as sources.json lists them */
export function sources() { return JSON.parse(readFileSync(SOURCES, 'utf8')).sources; }

/** one source packed; its manifest */
export function pack(src) {
  const m = readSource(src);
  const st = standShoes(m, src.frame ?? {});
  const out = `${SHOES}/${src.id}`;
  mkdirSync(out, { recursive: true });
  const chunks = [];
  let at = 0;
  const add = (arr) => { const o = at; const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); chunks.push(b); at += b.length; return o; };
  const sides = st.shoes.map((s) => {
    const { index, groups } = byMaterial(s), hide = hideMaps(s);
    const o = { pos: add(s.pos), nrm: add(s.nrm), uv: add(s.uv), index: add(index), hide: add(hide.maps) };
    return { side: s.side, mirrored: s.mirrored, vertices: s.pos.length / 3, triangles: s.tri.length / 3, groups, at: o, size: s.size, hide: hide.box };
  });
  writeFileSync(`${out}/mesh.bin`, Buffer.concat(chunks));
  const left = st.shoes.find((s) => s.side === 'L');
  const measures = measure(left, src.measure ?? {});
  // (the textures, as they are: an OBJ's maps beside it on the drive, a GLB's images out of it)
  const files = new Set();
  for (const mt of m.materials) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (mt[k]) files.add(mt[k]);
  for (const lk of src.looks ?? []) for (const f of Object.values(lk.maps)) files.add(f);
  for (const f of files) {
    if (m.images[f]) writeFileSync(`${out}/${f}`, m.images[f]);
    else {
      const from = `${DRIVE}/${src.folder ?? ''}/${f}`;
      if (!existsSync(from)) throw new Error(`${src.id}: no ${from}`);
      copyFileSync(from, `${out}/${f}`);
    }
  }
  const names = Object.keys(src.materials ?? {});
  const looks = (src.looks ?? [{ id: '', name: src.name, maps: {} }]).map((lk) => ({ id: lk.id, name: lk.name, maps: Object.fromEntries(Object.entries(lk.maps).map(([k, f]) => [String(names.length ? names.indexOf(k) : 0), f])) }));
  const manifest = {
    version: 1, model: src.id, name: src.name, kind: src.kind, cut: src.cut, licence: src.licence, author: src.author, source: src.source, ...(src.url ? { url: src.url } : {}),
    unit: st.unit, up: st.up, pair: st.pair,
    materials: m.materials.map((x) => ({ ...x, color: x.color.map((c) => +c.toFixed(4)) })).map(({ channels, ...x }) => (void channels, x)),
    looks, sides, measures, warnings: [...m.warnings, ...readings(st.shoes)],
  };
  writeFileSync(`${out}/shoe.json`, `${JSON.stringify(manifest, null, 1)}\n`);
  const fits = `${FITS}/${src.id}.json`;
  if (existsSync(fits)) copyFileSync(fits, `${out}/fits.json`);
  return { manifest, stood: st };
}

/** the library's list of the shoes: a look a garment (the editor's Wardrobe lists them with the garments) */
export function writeIndex(all) {
  const shoes = [];
  for (const { manifest: m } of all) for (const lk of m.looks) {
    shoes.push({
      id: `shoes/${m.model}${lk.id ? `-${lk.id}` : ''}`, name: lk.id ? `${m.name} ${lk.name}` : m.name, category: 'footwear', layer: 'feet',
      ageBands: ['teen', 'adult'], fitTemplate: 'fitted', options: {}, tintSlots: [], qa: 'unchecked', licence: m.licence, source: m.source,
      placed: { model: m.model, look: lk.id || null, kind: m.kind, cut: m.cut },
    });
  }
  writeFileSync(`${SHOES}/index.json`, `${JSON.stringify({ version: 1, shoes }, null, 1)}\n`);
  return shoes;
}

const HEADING = '## Placed shoes (`public/data/v1/npc/shoes/`)';
/** the shoes' section of ATTRIBUTION.md, made again (before the garments') */
export function attribute(all) {
  const file = here('ATTRIBUTION.md');
  let s = readFileSync(file, 'utf8');
  const cell = (x) => String(x).replace(/\|/g, '\\|');
  const rows = all.map(({ manifest: m }) => `| \`shoes/${m.model}\` (${cell(m.name)}${m.looks.length > 1 ? `, ${m.looks.length} looks` : ''}) | ${m.url ? `[${cell(m.source)}](${m.url})` : cell(m.source)} | ${cell(m.author)} | ${cell(m.licence)} |`);
  const section = `${HEADING}\n\nThe shoe models on Kobina's drive (\`clothing/Shoes\`), imported unchanged by \`tools/human/wardrobe/shoes/import.mjs\` (turned, `
    + 'scaled to metres and placed on the feet: their shapes and textures as made). The OBJ rips were bought (catalogue.md); the GLBs are '
    + 'CC-BY-4.0, credited here. Brand shoes lose their branding before release.\n\n| Shoe | Source | Author | Licence |\n|---|---|---|---|\n'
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

/** the sources stood, a row each: from the toes, from the left, from above; L red, R blue */
export function sheet(all) {
  const rows = all.map(({ manifest: m, stood }) => {
    const meshes = stood.shoes.map((s) => {
      const pos = s.pos.slice(), dx = s.side === 'L' ? 0.09 : -0.09;
      for (let i = 0; i < pos.length; i += 3) pos[i] += dx;
      return { pos, tri: s.tri, color: s.side === 'L' ? [210, 110, 95] : [95, 135, 210] };
    });
    const top = meshes.map((x) => { const p = new Float32Array(x.pos.length); for (let i = 0; i < p.length; i += 3) { p[i] = x.pos[i]; p[i + 1] = x.pos[i + 2]; p[i + 2] = x.pos[i + 1]; } return { ...x, pos: p }; });
    const ms = m.measures, f = (x) => (x === null ? 'open' : `${(x * 1000).toFixed(0)}`);
    return [
      { img: L.render(meshes, { w: 200, h: 170, yaw: 0, frame: { cx: 0, cy: 0.08, cz: 0, h: 0.34 } }), label: `${m.model} (${m.unit}, up ${m.up})` },
      { img: L.render(meshes, { w: 260, h: 170, yaw: 90, frame: { cx: 0, cy: 0.08, cz: 0.14, h: 0.34 } }), label: `back ${f(ms.back)} toe ${f(ms.front)} mm${ms.closed ? ' shell' : ''}` },
      { img: L.render(top, { w: 200, h: 170, yaw: 180, frame: { cx: 0, cy: 0.14, cz: 0, h: 0.34 } }), label: `${m.sides[0].triangles}+${m.sides[1].triangles} tris` },
    ];
  });
  mkdirSync(DOCS, { recursive: true });
  L.png(`${DOCS}/sources.png`, L.sheet(rows, 'The placed shoes as imported: each pair stood (L red, R blue); from the toes, the left, above'));
}

/** each shoe's measures over its cut down the middle and its plan (the left): the insole green, the inside of the back
 *  and of the toe box red, where the toes can reach orange, the inside's width at each station blue */
export function measureSheet(all) {
  const rows = all.map(({ manifest: m, stood }) => {
    const s = stood.shoes.find((x) => x.side === 'L'), ms = m.measures, [W, H, Ls] = ms.size, P = s.pos, T = s.tri;
    const canvas = (w, h, sx, sy) => {
      const img = L.image(w, h, [250, 250, 248]), k = Math.min((w - 12) / sx, (h - 12) / sy);
      const put = (u, v, c) => { const X = Math.round(6 + u * k), Y = Math.round(h - 6 - v * k); if (X >= 0 && Y >= 0 && X < w && Y < h) img.px.set(c, (Y * w + X) * 3); };
      const line = (a, b, c) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * k) + 1; for (let i = 0; i <= n; i++) put(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, c); };
      return { img, put, line };
    };
    // the cut at x = 0 (z right, y up)
    const side = canvas(320, 200, Ls, Math.max(H, 0.3 * Ls));
    for (let t = 0; t < T.length; t += 3) {
      const v = [0, 1, 2].map((k) => [P[3 * T[t + k]], P[3 * T[t + k] + 1], P[3 * T[t + k] + 2]]), pts = [];
      for (const [a, b] of [[v[0], v[1]], [v[1], v[2]], [v[2], v[0]]]) if ((a[0] < 0) !== (b[0] < 0)) { const f = a[0] / (a[0] - b[0]); pts.push([a[2] + f * (b[2] - a[2]), a[1] + f * (b[1] - a[1])]); }
      if (pts.length === 2) side.line(pts[0], pts[1], [150, 150, 150]);
    }
    for (let i = 0; i < STATIONS; i++) {
      const z = ((i + 0.5) / STATIONS) * Ls;
      for (let d = -1; d <= 1; d++) side.put(z, ms.insole[i] + d * 0.0006, [30, 160, 60]);
      if (ms.innerTop[i] >= 0) for (let d = -1; d <= 1; d++) side.put(z, ms.innerTop[i] + d * 0.0006, [200, 40, 200]);
    }
    const tick = (c, z, col) => { if (z !== null) side.line([z, 0], [z, 0.5 * H], col); };
    tick(side, ms.back, [210, 40, 40]); tick(side, ms.front, [210, 40, 40]); tick(side, S.toeRoom(ms), [235, 140, 20]);
    // the plan (z right, x up) with the inside's widths
    const plan = canvas(320, 140, Ls, W);
    for (let v = 0; v < P.length / 3; v += 2) plan.put(P[3 * v + 2], P[3 * v] + W / 2, [185, 185, 185]);
    for (let i = 0; i < STATIONS; i++) {
      if (ms.innerWidth[i] < 0) continue;
      const z = ((i + 0.5) / STATIONS) * Ls, c = ms.innerMid[i], h = ms.innerWidth[i] / 2;
      plan.line([z, c - h + W / 2], [z, c + h + W / 2], [40, 80, 210]);
    }
    const ins = (f) => (ms.insole[Math.floor(f * STATIONS)] * 1000).toFixed(0);
    return [{ img: side.img, label: `${m.model}: insole ${ins(0.1)}/${ins(0.45)}/${ins(0.72)}/${ins(0.9)} mm` }, { img: plan.img, label: `inside ${(Math.max(...ms.innerWidth) * 1000).toFixed(0)} mm at its widest` }];
  });
  L.png(`${DOCS}/measures.png`, L.sheet(rows, 'The shoes\' measures (the left): insole green, the inside\'s top magenta, back and toe box red, toe room orange, inside widths blue'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv[2]?.split(',');
  const all = [];
  for (const src of sources()) {
    if (only && !only.includes(src.id)) continue;
    const t0 = performance.now();
    const r = pack(src);
    all.push(r);
    const ms = r.manifest.measures, mm = (x) => (x === null ? 'open' : (x * 1000).toFixed(0));
    const ins = (f) => { const v = ms.insole[Math.floor(f * STATIONS)]; return v < 0 ? '-' : (v * 1000).toFixed(0); };
    const widest = Math.max(...ms.innerWidth);
    console.log(`${src.id}: ${r.manifest.sides.map((s) => `${s.side}${s.mirrored ? 'm' : ''} ${s.vertices}v ${s.triangles}t`).join(', ')}; size ${ms.size.map((x) => (x * 1000).toFixed(0)).join('×')} mm; insole heel ${ins(0.12)} arch ${ins(0.45)} ball ${ins(0.72)} toe ${ins(0.9)}; back ${mm(ms.back)} toe ${mm(ms.front)} room ${mm(S.toeRoom(ms))}; inner widest ${(widest * 1000).toFixed(0)}${ms.closed ? ' (shell)' : ''}; reads ${r.stood.shoes.map((s) => `${s.side} hand ${s.hand} front ${s.front}`).join(', ')}; ${(performance.now() - t0).toFixed(0)} ms${r.manifest.warnings.length ? ` [${r.manifest.warnings.join('; ')}]` : ''}`);
  }
  if (!only) {
    const list = writeIndex(all);
    attribute(all);
    sheet(all);
    measureSheet(all);
    console.log(`${list.length} shoes listed in ${SHOES}/index.json`);
  }
}
