// The importer's readers (ADR-0017), the first of them: OBJ as text. Phase G's footwear check reads the drive's shoes
// with it, and Phase H's importer builds on it.
//
// A file is data, never code: it is parsed, nothing in it is run, and an index out of range is an error, not a guess.
// The vertices are OBJ's own `v` records, so the topology is the file's (the openings, the components and the welding
// need it); a polygon is fanned into triangles from its first corner. Texture coordinates are kept per corner, since a
// seam gives one `v` several of them.

/** OBJ text → { pos (Float32Array, 3 a vertex), tri (Uint32Array, 3 a triangle), uv (Float32Array, 2 a triangle
 *  corner, or null), objects: [{ name, first, count }] over the triangles, materials: [{ name, first, count }] } */
export function readObj(text) {
  const pos = [], vt = [], tri = [], cornerUv = [], objects = [], materials = [];
  let anyUv = false;
  const open = (list, name) => {
    const last = list.at(-1);
    if (last && last.count === 0) last.name = name;
    else list.push({ name, first: tri.length / 3, count: 0 });
  };
  const close = () => {
    for (const list of [objects, materials]) { const last = list.at(-1); if (last) last.count = tri.length / 3 - last.first; }
  };
  const index = (s, n, what, line) => {
    const i = parseInt(s, 10);
    if (!Number.isFinite(i) || i === 0) throw new Error(`obj line ${line}: a bad ${what} index ${JSON.stringify(s)}`);
    const k = i < 0 ? n + i : i - 1;
    if (k < 0 || k >= n) throw new Error(`obj line ${line}: ${what} ${i} of ${n}`);
    return k;
  };
  let line = 0;
  for (const raw of text.split('\n')) {
    line++;
    const s = raw.trim();
    if (s === '' || s[0] === '#') continue;
    const p = s.split(/\s+/);
    switch (p[0]) {
      case 'v': {
        const x = +p[1], y = +p[2], z = +p[3];
        if (![x, y, z].every(Number.isFinite)) throw new Error(`obj line ${line}: a vertex that isn't 3 numbers`);
        pos.push(x, y, z);
        break;
      }
      case 'vt': vt.push(+p[1] || 0, +p[2] || 0); break;
      case 'o': case 'g': close(); open(objects, p.slice(1).join(' ') || 'default'); break;
      case 'usemtl': close(); open(materials, p.slice(1).join(' ') || 'default'); break;
      case 'f': {
        const nv = pos.length / 3, nt = vt.length / 2, c = [];
        for (const corner of p.slice(1)) {
          const [a, b] = corner.split('/');
          c.push({ v: index(a, nv, 'vertex', line), t: b ? index(b, nt, 'texture', line) : -1 });
        }
        if (c.length < 3) throw new Error(`obj line ${line}: a face of ${c.length} corners`);
        for (let k = 1; k + 1 < c.length; k++) {
          for (const x of [c[0], c[k], c[k + 1]]) {
            tri.push(x.v);
            if (x.t >= 0) { anyUv = true; cornerUv.push(vt[2 * x.t], vt[2 * x.t + 1]); } else cornerUv.push(0, 0);
          }
        }
        break;
      }
      default: break; // vn, s, mtllib, l, p: not needed (normals are made again; lines and points aren't cloth)
    }
  }
  close();
  if (!objects.length) objects.push({ name: 'default', first: 0, count: tri.length / 3 });
  return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri), uv: anyUv ? Float32Array.from(cornerUv) : null, objects, materials };
}

/** the vertices a mesh's triangles use, renumbered in order of first use: { pos, tri, map (old → new, or -1) } */
export function compact(pos, tri) {
  const map = new Int32Array(pos.length / 3).fill(-1), out = [];
  let n = 0;
  const t = new Uint32Array(tri.length);
  for (let i = 0; i < tri.length; i++) {
    const v = tri[i];
    if (map[v] < 0) { map[v] = n++; out.push(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]); }
    t[i] = map[v];
  }
  return { pos: Float32Array.from(out), tri: t, map };
}

/** the connected components of a mesh's vertices (by its triangles' edges): a label a vertex, and the count */
export function components(n, tri) {
  const up = new Int32Array(n).map((_, i) => i);
  const find = (x) => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = find(tri[t + k]), b = find(tri[t + (k + 1) % 3]);
    if (a !== b) up[Math.max(a, b)] = Math.min(a, b);
  }
  const label = new Int32Array(n), id = new Map();
  for (let v = 0; v < n; v++) { const r = find(v); if (!id.has(r)) id.set(r, id.size); label[v] = id.get(r); }
  return { label, count: id.size };
}
