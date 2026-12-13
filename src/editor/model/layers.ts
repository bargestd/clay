// The Objects list's layers (Kobina, 30 Nov 2026: "there's something we have in clay where roads always sit on the face
// of the ground. when the ground is resculpted it follows, when a node on the road path or spline path is moved, it
// readjusts to the shape of the new place. to eliminate the occurrence of floating garment parts. I want to do something
// similar like that for the garments editing with layers. a layer: 1. can be a regular object. 2. can also be a group
// host that can contain a number of objects ... you can select a layer and choose to make it sit/attached on/to another
// layer below, in which case it always sticks to the surface of the layer, no matter where you move unless you detach
// it, it just moves around it").
//
// A layer is an object or a group of objects (`Doc.groups`, its members together in `order`); the list runs from the top
// layer down, as Photoshop's does. A layer sat on one below it (`Obj.sit`, `Group.sit`) keeps to that layer's surface:
// each of its points is held by the triangle of the surface nearest it, at its height over it, so when the surface is
// reshaped, moved or made again the layer goes with it; when the layer itself is moved whole it slides over the surface
// at its heights; when it is first sat, it is laid on the surface (its lowest point 1 mm over it, its own relief kept).
// Every step the editor takes is settled so (doc.ts's commit, through setBeforeCommit).
import { meshOf, setBeforeCommit, topoOf, withObj, withOps, type Doc, type Group, type Obj } from './doc';
import { OP, type CarMesh } from '../carMesh';
import type { Topo } from '../carTopo';

export const GROUP = 'group:';
export const isGroup = (k: string | null | undefined): k is string => !!k && k.startsWith(GROUP);

// ---- the layers as the list shows them

/** the group `key` is in (null: none) */
export function groupOf(doc: Doc, key: string): Group | null {
  for (const g of Object.values(doc.groups ?? {})) if (g.members.includes(key)) return g;
  return null;
}
/** a layer's objects: a group's members, or the object itself */
export function objsOf(doc: Doc, layer: string): string[] {
  if (isGroup(layer)) return (doc.groups?.[layer]?.members ?? []).filter((k) => doc.objs[k]);
  return doc.objs[layer] ? [layer] : [];
}
export const layerName = (doc: Doc, layer: string): string => (isGroup(layer) ? doc.groups?.[layer]?.name : doc.objs[layer]?.name) ?? layer;

/** one row of the list: a group, or an object (in a group: depth 1) */
export interface Row { key: string; group: boolean; depth: 0 | 1; of: string | null }
/** the list's rows from the top: each group where its first member is, its members under it */
export function rowsOf(doc: Doc): Row[] {
  const out: Row[] = [], done = new Set<string>();
  for (const k of doc.order) {
    if (done.has(k)) continue;
    const g = groupOf(doc, k);
    if (!g) { out.push({ key: k, group: false, depth: 0, of: null }); done.add(k); continue; }
    out.push({ key: g.key, group: true, depth: 0, of: null });
    for (const m of doc.order) if (g.members.includes(m) && !done.has(m)) { out.push({ key: m, group: false, depth: 1, of: g.key }); done.add(m); }
  }
  return out;
}

/** the layers the objects `keys` are: a group whose every member is among them as one layer, the rest each its own */
export function layersOfSel(doc: Doc, keys: readonly string[]): string[] {
  const set = new Set(keys.filter((k) => doc.objs[k])), out: string[] = [];
  for (const r of rowsOf(doc)) {
    if (r.group) { const ms = objsOf(doc, r.key); if (ms.length && ms.every((m) => set.has(m))) out.push(r.key); continue; }
    if (set.has(r.key) && !(r.of && out.includes(r.of))) out.push(r.key);
  }
  return out;
}

/** a row's place in the list (where `key` is, -1: none) */
const rowAt = (rows: readonly Row[], key: string) => rows.findIndex((r) => r.key === key);

/** would the objects of `layers` sitting on `on` go round in a ring (`on` sits, however far down, on one of them)? */
function rings(doc: Doc, layers: readonly string[], on: string): boolean {
  const mine = new Set(layers.flatMap((l) => objsOf(doc, l)));
  const seen = new Set<string>(), todo = objsOf(doc, on);
  while (todo.length) {
    const k = todo.pop()!;
    if (mine.has(k)) return true;
    if (seen.has(k)) continue;
    seen.add(k);
    const s = doc.objs[k]?.sit;
    if (s) todo.push(...objsOf(doc, s));
  }
  return false;
}

/** the lowest of `layers` in the list (its row) */
function lowest(rows: readonly Row[], layers: readonly string[]): number {
  let at = -1;
  for (const l of layers) at = Math.max(at, rowAt(rows, l));
  return at;
}

/** the layer straight under the lowest of `layers` (a member: the next in its group, after its group's last, the layer
 *  under the group; a group or an object of no group: the next of the list's own layers), null where there is none */
export function layerBelow(doc: Doc, layers: readonly string[]): string | null {
  const rows = rowsOf(doc), at = lowest(rows, layers);
  if (at < 0) return null;
  const r = rows[at];
  for (let i = at + 1; i < rows.length; i++) {
    const x = rows[i];
    if (r.depth === 1 && x.of === r.of) return layers.includes(x.key) || rings(doc, layers, x.key) ? null : x.key;
    if (x.depth === 0) return layers.includes(x.key) || rings(doc, layers, x.key) ? null : x.key;
  }
  return null;
}

/** every layer under the lowest of `layers` they may sit on (not one of theirs, nor one that sits on them) */
export function layersBelow(doc: Doc, layers: readonly string[]): string[] {
  const rows = rowsOf(doc), at = lowest(rows, layers);
  if (at < 0) return [];
  const mine = new Set(layers.flatMap((l) => [l, ...objsOf(doc, l)]));
  return rows.slice(at + 1).filter((x) => !mine.has(x.key) && !(x.group && objsOf(doc, x.key).some((m) => mine.has(m))) && objsOf(doc, x.key).length && !rings(doc, layers, x.key)).map((x) => x.key);
}

/** the layer `layer` sits on (a group's own, else its object's) */
export function sitOf(doc: Doc, layer: string): string | null {
  return (isGroup(layer) ? doc.groups?.[layer]?.sit : doc.objs[layer]?.sit) ?? null;
}

// ---- the edits

/** `layers` sat on `on` (each of a group's members with it), or with `on` null let go */
export function sitOn(doc: Doc, layers: readonly string[], on: string | null): Doc {
  if (on && (!objsOf(doc, on).length || rings(doc, layers, on))) return doc;
  let objs = doc.objs, groups = doc.groups;
  const setObj = (k: string, sit: string | undefined) => {
    const o = objs[k];
    if (!o || o.sit === sit) return;
    const n = { ...o };
    if (sit) n.sit = sit; else delete n.sit;
    objs = { ...objs, [k]: n };
  };
  for (const l of layers) {
    if (isGroup(l)) {
      const g = groups?.[l];
      if (!g) continue;
      const was = g.sit;
      const n: Group = { ...g };
      if (on) n.sit = on; else delete n.sit;
      groups = { ...groups, [l]: n };
      for (const m of g.members) if (on) setObj(m, on); else if (!objs[m]?.sit || objs[m].sit === was) setObj(m, undefined);
    } else setObj(l, on ?? undefined);
  }
  return objs === doc.objs && groups === doc.groups ? doc : { ...doc, objs, groups };
}

const freeGroupKey = (doc: Doc): string => { for (let i = 1; ; i++) if (!doc.groups?.[`${GROUP}${i}`]) return `${GROUP}${i}`; };
const freeGroupName = (doc: Doc): string => {
  const names = new Set(Object.values(doc.groups ?? {}).map((g) => g.name));
  for (let i = 1; ; i++) if (!names.has(`Group ${i}`)) return `Group ${i}`;
};

/** the objects `keys` made one group, where the highest of them is (out of any group they were in) */
export function makeGroup(doc: Doc, keys: readonly string[]): { doc: Doc; key: string } | null {
  const ks = doc.order.filter((k) => keys.includes(k));
  if (!ks.length) return null;
  const key = freeGroupKey(doc), at = doc.order.indexOf(ks[0]);
  const rest = doc.order.filter((k) => !ks.includes(k)), before = doc.order.slice(0, at).filter((k) => !ks.includes(k)).length;
  const order = [...rest.slice(0, before), ...ks, ...rest.slice(before)];
  const groups: Record<string, Group> = {};
  for (const [gk, g] of Object.entries(doc.groups ?? {})) { const members = g.members.filter((m) => !ks.includes(m)); if (members.length) groups[gk] = { ...g, members }; }
  groups[key] = { key, name: freeGroupName(doc), members: ks };
  return { doc: { ...doc, order, groups }, key };
}

/** the groups `gkeys` let go of (their members stay where they are, as layers of their own) */
export function ungroup(doc: Doc, gkeys: readonly string[]): Doc {
  if (!gkeys.some((g) => doc.groups?.[g])) return doc;
  const groups = { ...doc.groups };
  for (const g of gkeys) delete groups[g];
  return { ...doc, groups };
}

export function renameGroup(doc: Doc, gkey: string, name: string): Doc {
  const g = doc.groups?.[gkey], n = name.trim();
  if (!g || !n || n === g.name) return doc;
  return { ...doc, groups: { ...doc.groups, [gkey]: { ...g, name: n } } };
}
/** a group's members shown under it in the list, or folded away (the list's, not an edit) */
export function shutGroup(doc: Doc, gkey: string, shut: boolean): Doc {
  const g = doc.groups?.[gkey];
  if (!g || !!g.shut === shut) return doc;
  return { ...doc, groups: { ...doc.groups, [gkey]: { ...g, shut } } };
}

/** `layers` moved in the list: before or after the row `target`, or into the group `target` at its top. Objects put
 *  next to a group's member join that group; next to one of no group, leave theirs; a group stays a group of its own */
export function moveLayers(doc: Doc, layers: readonly string[], target: string, where: 'before' | 'after' | 'into'): Doc {
  const moving = doc.order.filter((k) => layers.some((l) => objsOf(doc, l).includes(k)));
  if (!moving.length || layers.includes(target) || moving.includes(target)) return doc;
  const movingGroups = new Set(layers.filter(isGroup));
  const loose = moving.filter((k) => !movingGroups.has(groupOf(doc, k)?.key ?? ''));
  // (where they go: next to an object, or at the top of a group, or before or after a group's members)
  let into: string | null = null, anchor: string, after: boolean;
  if (isGroup(target)) {
    const ms = objsOf(doc, target).filter((k) => !moving.includes(k));
    if (!ms.length) return doc;
    if (where === 'into') { into = target; anchor = ms[0]; after = false; }
    else { anchor = where === 'before' ? ms[0] : ms[ms.length - 1]; after = where === 'after'; }
  } else {
    const g = groupOf(doc, target);
    anchor = target; after = where !== 'before';
    if (g && !movingGroups.size) into = g.key;
    else if (g) { const ms = objsOf(doc, g.key).filter((k) => !moving.includes(k)); anchor = after ? ms[ms.length - 1] : ms[0]; }
  }
  const rest = doc.order.filter((k) => !moving.includes(k)), i = rest.indexOf(anchor) + (after ? 1 : 0);
  const order = [...rest.slice(0, i), ...moving, ...rest.slice(i)];
  const groups: Record<string, Group> = {};
  for (const [gk, g] of Object.entries(doc.groups ?? {})) {
    let members = movingGroups.has(gk) ? [...g.members] : g.members.filter((m) => !loose.includes(m));
    if (gk === into) members = [...members, ...loose];
    members = order.filter((k) => members.includes(k));
    if (members.length) groups[gk] = { ...g, members };
  }
  return { ...doc, order, groups };
}

/** the document kept whole: groups of objects there are, each object in one at most, a group's members together in the
 *  order (where its first is); a layer sat on one there is, else let go */
export function tidy(doc: Doc): Doc {
  if (!doc.groups && !doc.order.some((k) => doc.objs[k].sit)) return doc;
  let changed = false;
  const groups: Record<string, Group> = {}, taken = new Set<string>();
  for (const [gk, g] of Object.entries(doc.groups ?? {})) {
    const members = g.members.filter((m) => doc.objs[m] && !taken.has(m));
    members.forEach((m) => taken.add(m));
    if (members.length !== g.members.length) changed = true;
    if (members.length) groups[gk] = members.length === g.members.length ? g : { ...g, members }; else changed = true;
  }
  const order: string[] = [], done = new Set<string>();
  for (const k of doc.order) {
    if (done.has(k)) continue;
    const g = Object.values(groups).find((x) => x.members.includes(k));
    if (!g) { order.push(k); done.add(k); continue; }
    for (const m of doc.order) if (g.members.includes(m) && !done.has(m)) { order.push(m); done.add(m); }
  }
  if (order.some((k, i) => k !== doc.order[i])) changed = true;
  const there = (l: string | undefined) => !!l && (isGroup(l) ? !!groups[l] : !!doc.objs[l]);
  let objs = doc.objs;
  for (const k of order) { const o = objs[k]; if (o.sit && !there(o.sit)) { const n = { ...o }; delete n.sit; objs = { ...objs, [k]: n }; changed = true; } }
  for (const [gk, g] of Object.entries(groups)) if (g.sit && !there(g.sit)) { const n = { ...g }; delete n.sit; groups[gk] = n; changed = true; }
  if (!changed) return doc;
  const out: Doc = { ...doc, order, objs };
  if (Object.keys(groups).length) out.groups = groups; else delete (out as { groups?: unknown }).groups;
  return out;
}

// ---- a surface's nearest point: a grid of its triangles

/** the nearest point found: the surface (of a layer's objects), its triangle, the point's weights on the triangle's
 *  corners, the point, the triangle's way out, the distance */
interface Hit { si: number; k: number; u: number; v: number; w: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; d: number }
const hit0 = (): Hit => ({ si: -1, k: -1, u: 0, v: 0, w: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, d: Infinity });
/** a triangle facing the other way than the one wanted counts this much further off (a cloth's two faces) */
const AWAY = 0.008;

class Surf {
  private readonly h: number;
  private readonly lo: [number, number, number];
  private readonly n: [number, number, number];
  private readonly start: Int32Array;
  private readonly list: Int32Array;
  private readonly fn: Float32Array;
  private readonly stamp: Uint32Array;
  private q = 0;
  private readonly cp = [0, 0, 0, 0, 0, 0];

  constructor(readonly m: CarMesh) {
    const P = m.pos, I = m.idx, nt = I.length / 3, tris: number[] = [];
    const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    let edge = 0;
    this.fn = new Float32Array(nt * 3);
    for (let k = 0; k < nt; k++) {
      if (m.id[k] < 0) continue;
      const a = I[k * 3] * 3, b = I[k * 3 + 1] * 3, c = I[k * 3 + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-14) continue;
      nx /= l; ny /= l; nz /= l;
      this.fn[k * 3] = nx; this.fn[k * 3 + 1] = ny; this.fn[k * 3 + 2] = nz;
      tris.push(k);
      edge += Math.hypot(ux, uy, uz);
      for (const i of [a, b, c]) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], P[i + q]); hi[q] = Math.max(hi[q], P[i + q]); }
    }
    const size = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]].map((s) => (Number.isFinite(s) ? s : 0));
    let h = Math.max((edge / Math.max(1, tris.length)) * 2, 1e-3);
    // (no more than about two million cells)
    while ((size[0] / h + 1) * (size[1] / h + 1) * (size[2] / h + 1) > 2e6) h *= 1.5;
    this.h = h;
    this.lo = [Number.isFinite(lo[0]) ? lo[0] : 0, Number.isFinite(lo[1]) ? lo[1] : 0, Number.isFinite(lo[2]) ? lo[2] : 0];
    this.n = [Math.floor(size[0] / h) + 1, Math.floor(size[1] / h) + 1, Math.floor(size[2] / h) + 1];
    const [nx, ny, nz] = this.n, cells = nx * ny * nz, count = new Int32Array(cells + 1);
    const span = (k: number, f: (cell: number) => void) => {
      const r = [0, 1, 2].map((q) => {
        const a = P[I[k * 3] * 3 + q], b = P[I[k * 3 + 1] * 3 + q], c = P[I[k * 3 + 2] * 3 + q];
        return [this.cell(Math.min(a, b, c), q), this.cell(Math.max(a, b, c), q)];
      });
      for (let x = r[0][0]; x <= r[0][1]; x++) for (let y = r[1][0]; y <= r[1][1]; y++) for (let z = r[2][0]; z <= r[2][1]; z++) f(x + nx * (y + ny * z));
    };
    for (const k of tris) span(k, (c) => count[c + 1]++);
    for (let c = 0; c < cells; c++) count[c + 1] += count[c];
    this.start = count;
    this.list = new Int32Array(count[cells]);
    const fill = count.slice(0, cells);
    for (const k of tris) span(k, (c) => { this.list[fill[c]++] = k; });
    this.stamp = new Uint32Array(nt);
  }

  private cell(v: number, q: number): number { return Math.min(this.n[q] - 1, Math.max(0, Math.floor((v - this.lo[q]) / this.h))); }

  /** the point of the surface nearest (px, py, pz), into `out` where nearer than what `out` holds (`ref`: the way the
   *  triangle should face; one facing away counts AWAY further off) */
  nearest(si: number, px: number, py: number, pz: number, ref: [number, number, number] | null, out: Hit): void {
    const [nx, ny, nz] = this.n, h = this.h, P = this.m.pos, I = this.m.idx, fn = this.fn, cp = this.cp;
    const ix = Math.floor((px - this.lo[0]) / h), iy = Math.floor((py - this.lo[1]) / h), iz = Math.floor((pz - this.lo[2]) / h);
    const q = ++this.q;
    if (q === 0xffffffff) { this.stamp.fill(0); this.q = 1; }
    const rMax = Math.max(ix, nx - 1 - ix, iy, ny - 1 - iy, iz, nz - 1 - iz, 0);
    for (let r = 0; r <= rMax; r++) {
      const x0 = Math.max(0, ix - r), x1 = Math.min(nx - 1, ix + r), y0 = Math.max(0, iy - r), y1 = Math.min(ny - 1, iy + r), z0 = Math.max(0, iz - r), z1 = Math.min(nz - 1, iz + r);
      const visit = (c: number) => {
          for (let j = this.start[c]; j < this.start[c + 1]; j++) {
            const k = this.list[j];
            if (this.stamp[k] === q) continue;
            this.stamp[k] = q;
            const a = I[k * 3] * 3, b = I[k * 3 + 1] * 3, cc = I[k * 3 + 2] * 3;
            nearestOnTri(px, py, pz, P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[cc], P[cc + 1], P[cc + 2], cp);
            let d = Math.hypot(px - cp[0], py - cp[1], pz - cp[2]);
            if (ref && fn[k * 3] * ref[0] + fn[k * 3 + 1] * ref[1] + fn[k * 3 + 2] * ref[2] < 0) d += AWAY;
            if (d >= out.d) continue;
            out.si = si; out.k = k; out.d = d; out.x = cp[0]; out.y = cp[1]; out.z = cp[2]; out.u = cp[3]; out.v = cp[4]; out.w = cp[5];
            out.nx = fn[k * 3]; out.ny = fn[k * 3 + 1]; out.nz = fn[k * 3 + 2];
          }
      };
      // (the shell of cells r round the pointer's: on its sides every z, else only the two ends)
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        if (Math.abs(x - ix) === r || Math.abs(y - iy) === r) { for (let z = z0; z <= z1; z++) visit(x + nx * (y + ny * z)); continue; }
        if (iz - r >= 0 && iz - r < nz) visit(x + nx * (y + ny * (iz - r)));
        if (r > 0 && iz + r >= 0 && iz + r < nz) visit(x + nx * (y + ny * (iz + r)));
      }
      if (out.d <= r * h) return;
    }
  }

  /** triangle `k`'s frame: its point at weights (u, v, w), its way out, the way along its first side */
  frame(k: number, u: number, v: number, w: number, o: number[]): boolean {
    const P = this.m.pos, I = this.m.idx, a = I[k * 3] * 3, b = I[k * 3 + 1] * 3, c = I[k * 3 + 2] * 3;
    for (let q = 0; q < 3; q++) o[q] = u * P[a + q] + v * P[b + q] + w * P[c + q];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz), lu = Math.hypot(ux, uy, uz);
    if (l < 1e-14 || lu < 1e-12) return false;
    nx /= l; ny /= l; nz /= l;
    const ex = ux / lu, ey = uy / lu, ez = uz / lu;
    o[3] = nx; o[4] = ny; o[5] = nz; o[6] = ex; o[7] = ey; o[8] = ez;
    // (the third way: out × along)
    o[9] = ny * ez - nz * ey; o[10] = nz * ex - nx * ez; o[11] = nx * ey - ny * ex;
    return true;
  }
}

/** the point of triangle abc nearest p, and its weights on the corners (Ericson's, Real-Time Collision Detection 5.1.5) */
function nearestOnTri(px: number, py: number, pz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, o: number[]): void {
  const set = (u: number, v: number, w: number) => { o[0] = u * ax + v * bx + w * cx; o[1] = u * ay + v * by + w * cy; o[2] = u * az + v * bz + w * cz; o[3] = u; o[4] = v; o[5] = w; };
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) { set(1, 0, 0); return; }
  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) { set(0, 1, 0); return; }
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); set(1 - v, v, 0); return; }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) { set(0, 0, 1); return; }
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); set(1 - w, 0, w); return; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); set(0, 1 - w, w); return; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  set(1 - v - w, v, w);
}

const surfs = new WeakMap<CarMesh, Surf>();
const surfOf = (o: Obj): Surf => { const m = meshOf(o); let s = surfs.get(m); if (!s) surfs.set(m, s = new Surf(m)); return s; };
/** the nearest point of any of `S` */
function nearest(S: readonly Surf[], px: number, py: number, pz: number, ref: [number, number, number] | null): Hit {
  const out = hit0();
  S.forEach((s, i) => s.nearest(i, px, py, pz, ref, out));
  return out;
}
/** the same triangles, each where it was in the mesh (only the places of their corners may differ: a move writes a
 *  moved corner as a point of its own, so the points' list is not the same) */
function sameTris(a: CarMesh, b: CarMesh): boolean {
  if (a === b) return true;
  if (a.idx.length !== b.idx.length || a.id.length !== b.id.length) return false;
  for (let i = 0; i < a.id.length; i++) if (a.id[i] !== b.id[i]) return false;
  return true;
}

// ---- settling a layer on its surface

/** `o` with its points `P` (its vertices' places; `moved`, those that moved): every corner of each triangle a moved
 *  point is on written (a triangle two of whose corners are one point too), its normal from the triangles round it
 *  smooth with it as it was drawn, at their new places, by their areas */
function placed(o: Obj, T: Topo, P: Float64Array, moved: Uint8Array): Obj {
  const m = meshOf(o), tris = new Set<number>();
  for (let v = 0; v < T.nV; v++) if (moved[v]) for (const k of T.vTris[v]) tris.add(k);
  if (!tris.size) return o;
  const V = T.vp, face = (Q: ArrayLike<number>, k: number, out: number[]) => {
    const a = T.vOf[k * 3] * 3, b = T.vOf[k * 3 + 1] * 3, c = T.vOf[k * 3 + 2] * 3;
    const ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2], vx = Q[c] - Q[a], vy = Q[c + 1] - Q[a + 1], vz = Q[c + 2] - Q[a + 2];
    out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx;
  };
  const corners: number[] = [], vals: number[] = [], f0 = [0, 0, 0], f1 = [0, 0, 0];
  for (const k of tris) {
    if (m.id[k] < 0) continue;
    for (let c = 0; c < 3; c++) {
      const v = T.vOf[k * 3 + c];
      if (v < 0) continue;
      const mv = m.idx[k * 3 + c] * 3, ox = m.nrm[mv], oy = m.nrm[mv + 1], oz = m.nrm[mv + 2], ol = Math.hypot(ox, oy, oz) || 1;
      let nx = 0, ny = 0, nz = 0;
      for (const j of T.vTris[v]) {
        if (j !== k) { face(V, j, f0); const fl = Math.hypot(f0[0], f0[1], f0[2]); if (fl < 1e-20 || (f0[0] * ox + f0[1] * oy + f0[2] * oz) / (fl * ol) < 0.5) continue; }
        face(P, j, f1);
        nx += f1[0]; ny += f1[1]; nz += f1[2];
      }
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-20) { nx = ox / ol; ny = oy / ol; nz = oz / ol; } else { nx /= l; ny /= l; nz /= l; }
      corners.push(m.id[k], c);
      vals.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127));
    }
  }
  return corners.length ? withOps(o, [{ op: OP.VPUT, ids: [], corners, m: vals }]) : o;
}

/** how far a layer first sat is laid over the surface (m) */
export const GAP = 0.001;
/** how far round a point a layer first sat finds the lowest of its own points (what is higher than that is its relief,
 *  kept: a button's dome, a buckle's thickness) */
const RELIEF = 0.012;
/** a move of nearly every point of a layer is a move of the layer (it slides over its surface at its heights) */
const WHOLE = 0.9;
/** moves smaller than this are none (m) */
const STILL = 1e-6;

/** the objects a layer sits on, as they are in `doc` */
const hostOf = (doc: Doc, layer: string | undefined): Obj[] => (layer ? objsOf(doc, layer).map((k) => doc.objs[k]).filter((o) => !o.inst) : []);

/** `os` laid on `H` as first sat, together (one laid on another keeps over it): each point at its height over the
 *  surface less the lowest of theirs round it, 1 mm more */
function settle(os: readonly Obj[], H: readonly Obj[]): Obj[] {
  const S = H.map(surfOf), all = os.map((o) => { const T = topoOf(o); return { o, T, P: T.vp, Q: Float64Array.from(T.vp), moved: new Uint8Array(T.nV), hits: new Array<Hit | null>(T.nV).fill(null), d: new Float64Array(T.nV) }; });
  let sum = 0;
  for (const a of all) for (let v = 0; v < a.T.nV; v++) {
    if (!a.T.vTris[v].length) continue;
    const x = a.P[v * 3], y = a.P[v * 3 + 1], z = a.P[v * 3 + 2], h = nearest(S, x, y, z, null);
    if (h.k < 0) continue;
    a.hits[v] = h;
    a.d[v] = (x - h.x) * h.nx + (y - h.y) * h.ny + (z - h.z) * h.nz;
    sum += a.d[v];
  }
  // (the side of the surface they are on, by most of them)
  const side = sum < 0 ? -1 : 1;
  for (const a of all) for (let v = 0; v < a.T.nV; v++) a.d[v] *= side;
  // (the lowest of their points round each: a grid of RELIEF cells)
  const cell = new Map<string, [number, number][]>(), key = (x: number, y: number, z: number) => `${x},${y},${z}`, at = (q: number) => Math.floor(q / RELIEF);
  all.forEach((a, i) => { for (let v = 0; v < a.T.nV; v++) if (a.hits[v]) { const k = key(at(a.P[v * 3]), at(a.P[v * 3 + 1]), at(a.P[v * 3 + 2])); let l = cell.get(k); if (!l) cell.set(k, l = []); l.push([i, v]); } });
  return all.map((a) => {
    const P = a.P;
    for (let v = 0; v < a.T.nV; v++) {
      const h = a.hits[v];
      if (!h) continue;
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], cx = at(x), cy = at(y), cz = at(z);
      let floor = a.d[v];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        for (const [bi, u] of cell.get(key(cx + i, cy + j, cz + k)) ?? []) {
          const b = all[bi], Q = b.P;
          if (b.d[u] < floor && (Q[u * 3] - x) ** 2 + (Q[u * 3 + 1] - y) ** 2 + (Q[u * 3 + 2] - z) ** 2 <= RELIEF * RELIEF) floor = b.d[u];
        }
      }
      const t = GAP + (a.d[v] - floor);
      const nx = h.x + side * h.nx * t, ny = h.y + side * h.ny * t, nz = h.z + side * h.nz * t;
      if (Math.abs(nx - x) + Math.abs(ny - y) + Math.abs(nz - z) > STILL) { a.Q[v * 3] = nx; a.Q[v * 3 + 1] = ny; a.Q[v * 3 + 2] = nz; a.moved[v] = 1; }
    }
    return placed(a.o, a.T, a.Q, a.moved);
  });
}

/** `o` kept to its surface after a step: `o0` and `H0` as they were before it, `o` and `H` as it left them */
function follow(o0: Obj, o: Obj, H0: readonly Obj[], H: readonly Obj[], self: boolean, host: boolean): Obj {
  const T0 = topoOf(o0), T = topoOf(o), nV = T.nV;
  // (made again with other points: it stays as it was made)
  if (T0.nV !== nV) return o;
  const P0 = T0.vp, P = T.vp, S0 = H0.map(surfOf), S = H.map(surfOf);
  const same = host && H0.length === H.length && H.every((h, i) => h.key === H0[i].key && sameTris(meshOf(H0[i]), meshOf(h)));
  const moved = new Uint8Array(nV), Q = Float64Array.from(P), put = new Uint8Array(nV);
  let nMoved = 0, nUsed = 0;
  for (let v = 0; v < nV; v++) {
    if (!T.vTris[v].length) continue;
    nUsed++;
    if (Math.abs(P[v * 3] - P0[v * 3]) + Math.abs(P[v * 3 + 1] - P0[v * 3 + 1]) + Math.abs(P[v * 3 + 2] - P0[v * 3 + 2]) > 1e-7) { moved[v] = 1; nMoved++; }
  }
  const whole = self && nMoved >= WHOLE * nUsed;
  if (self && !whole && !host) return o;
  const f0 = new Array<number>(12), f1 = new Array<number>(12);
  // (moved whole: the layer carried to the surface where its middle now is, turned as the surface turns from where it
  // was to there, so it lies along it before each point is put on it: not squeezed onto a curve)
  let turn: ((x: number, y: number, z: number, out: number[]) => void) | null = null, spin: ((x: number, y: number, z: number, out: number[]) => void) | null = null;
  if (whole) {
    const c0 = [0, 0, 0], c1 = [0, 0, 0];
    for (let v = 0; v < nV; v++) if (T.vTris[v].length) for (let q = 0; q < 3; q++) { c0[q] += P0[v * 3 + q] / nUsed; c1[q] += P[v * 3 + q] / nUsed; }
    const a = nearest(S0, c0[0], c0[1], c0[2], null);
    if (a.k >= 0) {
      const side = (c0[0] - a.x) * a.nx + (c0[1] - a.y) * a.ny + (c0[2] - a.z) * a.nz < 0 ? -1 : 1, n0 = [a.nx * side, a.ny * side, a.nz * side];
      const A = [a.x + c1[0] - c0[0], a.y + c1[1] - c0[1], a.z + c1[2] - c0[2]];
      // (where its middle went: the surface itself moved too, the surface's point nearest it; else walked over the
      // surface from where it was, the move's length along it, in steps of 5 mm)
      let b = nearest(S, c1[0], c1[1], c1[2], n0 as [number, number, number]);
      if (!host) {
        const d = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]], dn = d[0] * n0[0] + d[1] * n0[1] + d[2] * n0[2];
        const dir = [d[0] - dn * n0[0], d[1] - dn * n0[1], d[2] - dn * n0[2]];
        let rem = Math.hypot(dir[0], dir[1], dir[2]), w = a, n = n0.slice();
        for (let i = 0; i < 400 && rem > 1e-6; i++) {
          const dd = dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2];
          dir[0] -= dd * n[0]; dir[1] -= dd * n[1]; dir[2] -= dd * n[2];
          const l = Math.hypot(dir[0], dir[1], dir[2]);
          if (l < 1e-12) break;
          dir[0] /= l; dir[1] /= l; dir[2] /= l;
          const step = Math.min(rem, 0.005), h = nearest(S, w.x + dir[0] * step, w.y + dir[1] * step, w.z + dir[2] * step, n as [number, number, number]);
          if (h.k < 0) break;
          const f = h.nx * n[0] + h.ny * n[1] + h.nz * n[2] < 0 ? -1 : 1;
          w = h; n = [h.nx * f, h.ny * f, h.nz * f];
          rem -= step;
        }
        if (w !== a) b = w;
      }
      if (b.k >= 0) {
        const fl = b.nx * n0[0] + b.ny * n0[1] + b.nz * n0[2] < 0 ? -1 : 1, n1 = [b.nx * fl, b.ny * fl, b.nz * fl];
        let kx = n0[1] * n1[2] - n0[2] * n1[1], ky = n0[2] * n1[0] - n0[0] * n1[2], kz = n0[0] * n1[1] - n0[1] * n1[0];
        const sn = Math.hypot(kx, ky, kz), cs = n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2];
        if (sn > 1e-9) { kx /= sn; ky /= sn; kz /= sn; }
        spin = (x, y, z, out) => {
          if (sn <= 1e-9) { out[0] = x; out[1] = y; out[2] = z; return; }
          const d = kx * x + ky * y + kz * z;
          out[0] = x * cs + (ky * z - kz * y) * sn + kx * d * (1 - cs);
          out[1] = y * cs + (kz * x - kx * z) * sn + ky * d * (1 - cs);
          out[2] = z * cs + (kx * y - ky * x) * sn + kz * d * (1 - cs);
        };
        const sp = spin;
        turn = (x, y, z, out) => { sp(x - A[0], y - A[1], z - A[2], out); out[0] += b.x; out[1] += b.y; out[2] += b.z; };
      }
    }
  }
  const t = [0, 0, 0], r = [0, 0, 0];
  for (let v = 0; v < nV; v++) {
    if (!T.vTris[v].length || (!whole && moved[v])) continue;
    // (where it was held: its triangle, its place over it in the triangle's own frame)
    const x0 = P0[v * 3], y0 = P0[v * 3 + 1], z0 = P0[v * 3 + 2], b = nearest(S0, x0, y0, z0, null);
    if (b.k < 0 || !S0[b.si].frame(b.k, b.u, b.v, b.w, f0)) continue;
    const dx = x0 - f0[0], dy = y0 - f0[1], dz = z0 - f0[2];
    const on = dx * f0[3] + dy * f0[4] + dz * f0[5], al = dx * f0[6] + dy * f0[7] + dz * f0[8], ac = dx * f0[9] + dy * f0[10] + dz * f0[11];
    let nx: number, ny: number, nz: number;
    if (whole) {
      // (moved whole: to the surface's point nearest where it was put (carried along the surface), at the height it had)
      if (turn && spin) { turn(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], t); spin(f0[3], f0[4], f0[5], r); } else { t[0] = P[v * 3]; t[1] = P[v * 3 + 1]; t[2] = P[v * 3 + 2]; r[0] = f0[3]; r[1] = f0[4]; r[2] = f0[5]; }
      const ref: [number, number, number] = [r[0], r[1], r[2]], h = nearest(S, t[0], t[1], t[2], ref);
      if (h.k < 0) continue;
      const flip = h.nx * ref[0] + h.ny * ref[1] + h.nz * ref[2] < 0 ? -1 : 1;
      nx = h.x + flip * h.nx * on; ny = h.y + flip * h.ny * on; nz = h.z + flip * h.nz * on;
    } else if (same) {
      // (the surface reshaped or moved: with the triangle that held it)
      if (!S[b.si].frame(b.k, b.u, b.v, b.w, f1)) continue;
      nx = f1[0] + on * f1[3] + al * f1[6] + ac * f1[9]; ny = f1[1] + on * f1[4] + al * f1[7] + ac * f1[10]; nz = f1[2] + on * f1[5] + al * f1[8] + ac * f1[11];
    } else {
      // (the surface made again: the nearest point of the new one, at the height it had)
      const ref: [number, number, number] = [f0[3], f0[4], f0[5]], h = nearest(S, x0, y0, z0, ref);
      if (h.k < 0) continue;
      const flip = h.nx * ref[0] + h.ny * ref[1] + h.nz * ref[2] < 0 ? -1 : 1;
      nx = h.x + flip * h.nx * on; ny = h.y + flip * h.ny * on; nz = h.z + flip * h.nz * on;
    }
    if (Math.abs(nx - P[v * 3]) + Math.abs(ny - P[v * 3 + 1]) + Math.abs(nz - P[v * 3 + 2]) > STILL) { Q[v * 3] = nx; Q[v * 3 + 1] = ny; Q[v * 3 + 2] = nz; put[v] = 1; }
  }
  return placed(o, T, Q, put);
}

const changed = (a: Obj | undefined, b: Obj | undefined) => !a || !b || a.ops !== b.ops || a.base !== b.base;

/** `next` with every layer that sits settled on its surface again, from the bottom up (what sits on a layer that sits
 *  goes with it); `prev`: the document before the step */
export function settleAll(prev: Doc, next0: Doc): Doc {
  const next = tidy(next0);
  const sat = next.order.filter((k) => next.objs[k].sit && !next.objs[k].inst);
  if (!sat.length) return next;
  // (what holds a layer before the layer: its surface's objects first)
  const list: string[] = [], seen = new Set<string>();
  const visit = (k: string, depth: number) => {
    if (seen.has(k) || depth > 64) return;
    seen.add(k);
    const o = next.objs[k];
    if (!o?.sit) return;
    for (const h of objsOf(next, o.sit)) visit(h, depth + 1);
    list.push(k);
  };
  for (const k of sat) visit(k, 0);
  let doc = next;
  const isFresh = (k: string) => { const o = next.objs[k], o0 = prev.objs[k]; return !o0 || o0.sit !== o.sit || !hostOf(prev, o.sit).length; };
  const laid = new Set<string>();
  for (const k of list) {
    if (laid.has(k)) continue;
    const o = doc.objs[k], o0 = prev.objs[k];
    const H = hostOf(doc, o.sit);
    if (!H.length) continue;
    try {
      if (isFresh(k)) {
        // (first sat: with every other first sat on the same layer in this step, together)
        const with_ = list.filter((x) => !laid.has(x) && next.objs[x].sit === o.sit && isFresh(x));
        const out = settle(with_.map((x) => doc.objs[x]), H);
        with_.forEach((x, i) => { laid.add(x); if (out[i] !== doc.objs[x]) doc = withObj(doc, x, () => out[i]); });
        continue;
      }
      const H0 = hostOf(prev, o.sit);
      const self = changed(o0, o), host = H.length !== H0.length || H.some((h, i) => h.key !== H0[i].key || changed(H0[i], h));
      if (!self && !host) continue;
      const n = follow(o0, o, H0, H, self, host);
      if (n !== o) doc = withObj(doc, k, () => n);
    } catch (e) { console.warn(`layers: ${o.name} not settled on its surface`, e); }
  }
  return doc;
}

setBeforeCommit(settleAll);
