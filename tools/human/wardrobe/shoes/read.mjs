// The placed shoes' reader (Kobina, 28 Nov 2026: "don't do anything to the shoe models, just import them and fit
// them"): a shoe source on the drive (sources.json) read as it was made, into one mesh of render vertices. Nothing is
// moved, welded, decimated or smoothed:
//   - OBJ (the drive's model_N.obj rips): each file's `v`, `vt` and `vn` records as they are, a corner's (v, vt, vn) a
//     render vertex; a polygon fanned from its first corner; a part's UVs in a tile past 0..1 (the Czech Cebo's
//     UDIM-style tiles) are its texture's, so the tile's offset is taken off and the part given that tile's maps
//     (sources.json `tiles`);
//   - GLB (the CC-BY ones): through the importer's reader (src/human/wardrobe/import/read.ts readGlb: the nodes'
//     transforms, the materials and the images), the corners welded back where position and UV agree, and normals made
//     from the faces (area-weighted, split past CREASE) since that reader keeps none.
// A file is data: nothing in it runs.
import '../../ts_hooks.mjs';
import { readFileSync } from 'node:fs';
import { here } from '../../../clay.mjs';

const R = await import(new URL(`file://${here('src/human/wardrobe/import/read.ts')}`).href);

export const DRIVE = '/Volumes/Arx 1T/clothing/Shoes';
/** normals made for a GLB: faces further apart than this (degrees) are not smoothed together */
export const CREASE = 50;

/** an OBJ's v / vt / vn as they are: { pos, nrm, uv, tri } of render vertices (one a distinct corner) */
export function readObjFile(text) {
  const V = [], T = [], N = [];
  const key = new Map(), pos = [], nrm = [], uv = [], tri = [];
  let line = 0;
  const idx = (s, n, what) => {
    const i = parseInt(s, 10);
    if (!Number.isFinite(i) || i === 0) throw new Error(`obj line ${line}: a bad ${what} index ${JSON.stringify(s)}`);
    const k = i < 0 ? n + i : i - 1;
    if (k < 0 || k >= n) throw new Error(`obj line ${line}: ${what} ${i} of ${n}`);
    return k;
  };
  const corner = (c) => {
    const [a, b, d] = c.split('/');
    const v = idx(a, V.length / 3, 'vertex'), t = b ? idx(b, T.length / 2, 'uv') : -1, n = d ? idx(d, N.length / 3, 'normal') : -1;
    const k = `${v}/${t}/${n}`;
    let r = key.get(k);
    if (r === undefined) {
      r = pos.length / 3;
      key.set(k, r);
      pos.push(V[3 * v], V[3 * v + 1], V[3 * v + 2]);
      nrm.push(n >= 0 ? N[3 * n] : 0, n >= 0 ? N[3 * n + 1] : 0, n >= 0 ? N[3 * n + 2] : 0);
      uv.push(t >= 0 ? T[2 * t] : 0, t >= 0 ? T[2 * t + 1] : 0);
    }
    return r;
  };
  let hasN = true, hasT = true;
  for (const raw of text.split('\n')) {
    line++;
    const s = raw.trim();
    if (!s || s[0] === '#') continue;
    const p = s.split(/\s+/);
    if (p[0] === 'v') V.push(+p[1], +p[2], +p[3]);
    else if (p[0] === 'vt') T.push(+p[1], +p[2]);
    else if (p[0] === 'vn') N.push(+p[1], +p[2], +p[3]);
    else if (p[0] === 'f') {
      const c = p.slice(1).map(corner);
      if (!p[1].split('/')[2]) hasN = false;
      if (!p[1].split('/')[1]) hasT = false;
      for (let i = 1; i + 1 < c.length; i++) tri.push(c[0], c[i], c[i + 1]);
    }
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), tri: Uint32Array.from(tri), hasNormals: hasN, hasUv: hasT };
}

/** face normals smoothed at each position within CREASE: a normal a corner, then corners welded where position, UV
 *  and normal agree */
export function withNormals(pos, tri, cornerUv) {
  const nt = tri.length / 3, fn = new Float32Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const a = tri[3 * t] * 3, b = tri[3 * t + 1] * 3, c = tri[3 * t + 2] * 3;
    const e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], e2 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    fn[3 * t] = e1[1] * e2[2] - e1[2] * e2[1]; fn[3 * t + 1] = e1[2] * e2[0] - e1[0] * e2[2]; fn[3 * t + 2] = e1[0] * e2[1] - e1[1] * e2[0];
  }
  // (the faces round each position: the same point welded by its coordinates, as a GLB splits them at its seams)
  const at = new Map(), pid = new Uint32Array(pos.length / 3);
  for (let v = 0; v < pos.length / 3; v++) {
    const k = `${pos[3 * v].toFixed(6)},${pos[3 * v + 1].toFixed(6)},${pos[3 * v + 2].toFixed(6)}`;
    let i = at.get(k);
    if (i === undefined) { i = at.size; at.set(k, i); }
    pid[v] = i;
  }
  const around = Array.from({ length: at.size }, () => []);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) around[pid[tri[3 * t + k]]].push(t);
  const cos = Math.cos((CREASE * Math.PI) / 180);
  const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  const key = new Map(), P = [], N = [], U = [], T = [];
  for (let t = 0; t < nt; t++) {
    const f = unit(fn[3 * t], fn[3 * t + 1], fn[3 * t + 2]);
    for (let k = 0; k < 3; k++) {
      const v = tri[3 * t + k];
      let s = [0, 0, 0];
      for (const o of around[pid[v]]) {
        const g = unit(fn[3 * o], fn[3 * o + 1], fn[3 * o + 2]);
        if (g[0] * f[0] + g[1] * f[1] + g[2] * f[2] >= cos) { s[0] += fn[3 * o]; s[1] += fn[3 * o + 1]; s[2] += fn[3 * o + 2]; }
      }
      s = unit(...s);
      const u = cornerUv ? [cornerUv[6 * t + 2 * k], cornerUv[6 * t + 2 * k + 1]] : [0, 0];
      const kk = `${v}|${u[0].toFixed(5)},${u[1].toFixed(5)}|${s.map((x) => x.toFixed(3)).join(',')}`;
      let r = key.get(kk);
      if (r === undefined) { r = P.length / 3; key.set(kk, r); P.push(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]); N.push(...s); U.push(...u); }
      T.push(r);
    }
  }
  return { pos: Float32Array.from(P), nrm: Float32Array.from(N), uv: Float32Array.from(U), tri: Uint32Array.from(T) };
}

/** a read GLB's corners as render vertices: one a (vertex, UV) pair, the vertex's own normal */
function asCorners(model) {
  const key = new Map(), P = [], N = [], U = [], T = [];
  for (let c = 0; c < model.tri.length; c++) {
    const v = model.tri[c], u = model.uv ? [model.uv[2 * c], model.uv[2 * c + 1]] : [0, 0];
    const k = `${v}|${u[0]}|${u[1]}`;
    let r = key.get(k);
    if (r === undefined) {
      r = P.length / 3;
      key.set(k, r);
      P.push(model.pos[3 * v], model.pos[3 * v + 1], model.pos[3 * v + 2]);
      N.push(model.nrm[3 * v], model.nrm[3 * v + 1], model.nrm[3 * v + 2]);
      U.push(u[0], u[1]);
    }
    T.push(r);
  }
  return { pos: Float32Array.from(P), nrm: Float32Array.from(N), uv: Float32Array.from(U), tri: Uint32Array.from(T) };
}

/** a material as the shoe keeps it: its maps' file names in the source's folder (or the GLB's images), its colour */
function material(name, m = {}) {
  return { name, color: m.color ?? [1, 1, 1], ...(m.map ? { map: m.map } : {}), ...(m.normalMap ? { normalMap: m.normalMap } : {}),
    ...(m.roughnessMap ? { roughnessMap: m.roughnessMap } : {}), ...(m.metalnessMap ? { metalnessMap: m.metalnessMap } : {}),
    ...(m.roughness !== undefined ? { roughness: m.roughness } : {}), ...(m.metalness !== undefined ? { metalness: m.metalness } : {}),
    ...(m.channels ? { channels: m.channels } : {}) };
}

/**
 * A source read: { pos, nrm, uv, tri, mat (a triangle's material), part (a triangle's part, the file's order),
 * materials, images: { name: bytes } (the GLB's own; an OBJ's maps are files beside it), warnings }.
 * `src`: a sources.json entry.
 */
export function readSource(src) {
  const dir = `${DRIVE}/${src.folder ?? ''}`.replace(/\/$/, '');
  const P = [], N = [], U = [], T = [], M = [], Q = [], materials = [], images = {}, warnings = [];
  const add = (m, matOf, partIndex) => {
    const base = P.length / 3;
    for (let i = 0; i < m.pos.length; i++) P.push(m.pos[i]);
    for (let i = 0; i < m.nrm.length; i++) N.push(m.nrm[i]);
    for (let i = 0; i < m.uv.length; i++) U.push(m.uv[i]);
    for (let t = 0; t < m.tri.length / 3; t++) { T.push(base + m.tri[3 * t], base + m.tri[3 * t + 1], base + m.tri[3 * t + 2]); M.push(matOf(t)); Q.push(partIndex); }
  };
  if (src.glb) {
    const model = R.readGlb(new Uint8Array(readFileSync(`${DRIVE}/${src.glb}`)));
    warnings.push(...model.warnings);
    Object.assign(images, model.textures);
    const json = glbJson(readFileSync(`${DRIVE}/${src.glb}`));
    model.materials.forEach((m, i) => {
      const j = json.materials?.[i] ?? {}, sg = j.extensions?.KHR_materials_pbrSpecularGlossiness;
      const pbr = j.pbrMetallicRoughness ?? {};
      const image = (info) => (info ? json.images?.[json.textures?.[info.index]?.source]?.name : undefined);
      materials.push(material(m.name, {
        color: m.baseColor, map: m.map ?? (sg ? texName(model, json, sg.diffuseTexture) : undefined), normalMap: m.normalMap,
        // (glTF's metallic-roughness image: roughness in G, metalness in B)
        ...(m.roughnessMap ? { roughnessMap: m.roughnessMap, metalnessMap: m.roughnessMap, channels: { roughness: 'g', metalness: 'b' } } : {}),
        roughness: sg ? 1 - (sg.glossinessFactor ?? 1) * 0.5 : pbr.roughnessFactor ?? 1, metalness: sg ? 0 : pbr.metallicFactor ?? (m.roughnessMap ? 1 : 0),
      }));
      void image;
    });
    // (each part its own: the GLB's mesh nodes)
    const partOf = new Uint16Array(model.tri.length / 3);
    model.parts.forEach((p, k) => { for (let t = p.first; t < p.first + p.count; t++) partOf[t] = k; });
    // (the file's own normals where it has them, its corners welded back where vertex and UV agree; else made from
    // the faces. Both keep the triangles' order)
    const m = model.nrm ? asCorners(model) : withNormals(model.pos, model.tri, model.uv);
    if (!model.nrm) warnings.push('no normals in the file: made from its faces');
    add(m, (t) => model.mat[t], 0);
    for (let t = 0; t < partOf.length; t++) Q[t] = partOf[t];
    return { pos: Float32Array.from(P), nrm: Float32Array.from(N), uv: Float32Array.from(U), tri: Uint32Array.from(T), mat: Uint16Array.from(M), part: Uint16Array.from(Q), materials, images, warnings, parts: model.parts.map((p) => p.name) };
  }
  // OBJ parts, each with its material: sources.json `parts` [{ file, material, tile? }], `materials` { name: {...} }
  const names = Object.keys(src.materials ?? {});
  for (const n of names) materials.push(material(n, src.materials[n]));
  src.parts.forEach((p, k) => {
    const m = readObjFile(readFileSync(`${dir}/${p.file}`, 'utf8'));
    if (!m.hasNormals) {
      const w = withNormals(m.pos, m.tri, null);
      m.pos = w.pos; m.nrm = w.nrm; m.tri = w.tri; m.uv = new Float32Array(w.pos.length / 3 * 2);
      warnings.push(`${p.file}: no normals in the file: made from its faces`);
    }
    if (!m.hasUv) warnings.push(`${p.file}: no UVs in the file: drawn in its material's colour`);
    // (a part in another UV tile: its own maps, the tile taken off)
    if (p.tile) for (let i = 0; i < m.uv.length; i += 2) { m.uv[i] -= p.tile[0]; m.uv[i + 1] -= p.tile[1]; }
    const mi = names.indexOf(p.material);
    if (mi < 0) throw new Error(`${src.id}: ${p.file}'s material ${p.material} isn't in its materials`);
    add(m, () => mi, k);
  });
  return { pos: Float32Array.from(P), nrm: Float32Array.from(N), uv: Float32Array.from(U), tri: Uint32Array.from(T), mat: Uint16Array.from(M), part: Uint16Array.from(Q), materials, images, warnings, parts: src.parts.map((p) => p.file) };
}

function glbJson(buf) {
  const len = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
}

/** a texture info's image name as the GLB reader named it */
function texName(model, json, info) {
  if (!info) return undefined;
  const src = json.textures?.[info.index]?.source;
  if (src === undefined) return undefined;
  // (as read.ts names an image held in the file: its name made safe, and its type's extension)
  const im = json.images?.[src] ?? {};
  const ext = im.mimeType === 'image/jpeg' ? '.jpg' : im.mimeType === 'image/png' ? '.png' : im.mimeType === 'image/webp' ? '.webp' : '';
  const want = `${(im.name || `image${src}`).replace(/[^\w.-]+/g, '_')}${ext}`;
  return want in model.textures ? want : `${src}_${want}` in model.textures ? `${src}_${want}` : undefined;
}
