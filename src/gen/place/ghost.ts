// The road edits' ghosts (src/editor/roadGhost.ts) as vertex arrays, made in the place worker: for each edit waiting
// for the bake, the stretch as it will be (a ribbon of its new width along its new line, its lanes marked), hatched
// where it is taken out, tinted with a new surface, and dashed edges where it is now; its sides as set (footway,
// kerb, drain, shoulder bands), and a mark where each street light, palm, bus stop and speed bump will stand; every
// road a moved, added or removed node changes, along its new line. Draped on the ground.
import type { TerrainSampler } from '../terrainSampler';
import type { NodeEdit, RoadEdit, RoadSideEdit, SurfaceKind } from '../../roads/types';
import { editedNodes } from '../../roads/nodeEdits';
import { lineLength, type RoadIndex } from '../../editor/roadIndex';

export const KIND = { changed: 0, hidden: 1, surface: 2, was: 3, baking: 4 } as const;
/** a ribbon's join is mitred up to this many half widths out from the node, bevelled past it */
const MITRE_LIMIT = 3;
const SURFACE_RGB: Record<SurfaceKind, [number, number, number]> = {
  asphalt: [0.16, 0.17, 0.19], dirt: [0.62, 0.33, 0.19], concrete: [0.72, 0.71, 0.68], gravel: [0.55, 0.52, 0.47], pavers: [0.58, 0.5, 0.44],
  asphaltNew: [0.1, 0.1, 0.11], asphaltDusty: [0.34, 0.31, 0.28], concreteOld: [0.58, 0.57, 0.54],
};

export interface GhostItem { edit: RoadEdit; baking: boolean; selected: boolean }
export interface GhostArrays { pos: Float32Array; g: Float32Array; c: Float32Array; index: Uint32Array; count: number }

/** the marks' colours: street lights, palms, bus stops, speed bumps; the sides' bands */
const MARK_RGB = { light: [1.0, 0.86, 0.25], palm: [0.3, 0.78, 0.32], stop: [0.25, 0.55, 1.0], bump: [1.0, 0.55, 0.15] } as const;
const BAND_RGB = { kerb: [0.95, 0.95, 0.92], painted: [0.12, 0.12, 0.12], pavers: [0.62, 0.5, 0.42], concrete: [0.74, 0.73, 0.7], drain: [0.3, 0.28, 0.24], shoulder: [0.42, 0.43, 0.45] } as const;

/** a stretch of a line (its points, local metres) from distance a to b along it */
function cut(q: readonly [number, number][], a: number, b: number): [number, number][] {
  const out: [number, number][] = [];
  let s = 0;
  for (let i = 0; i + 1 < q.length; i++) {
    const l = Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]);
    const at = (d: number): [number, number] => { const f = l > 0 ? (d - s) / l : 0; return [q[i][0] + (q[i + 1][0] - q[i][0]) * f, q[i][1] + (q[i + 1][1] - q[i][1]) * f]; };
    if (s + l >= a && s <= b) {
      if (!out.length) out.push(at(Math.max(a, s)));
      out.push(at(Math.min(b, s + l)));
    }
    s += l;
  }
  return out;
}

/** points every `step` metres along a line (from step/2), with the line's direction there */
function along(q: readonly [number, number][], step: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  let s = 0, next = step / 2;
  for (let i = 0; i + 1 < q.length && step > 0.5; i++) {
    const dx = q[i + 1][0] - q[i][0], dy = q[i + 1][1] - q[i][1], l = Math.hypot(dx, dy);
    while (l > 0 && next <= s + l) { const f = (next - s) / l; out.push([q[i][0] + dx * f, q[i][1] + dy * f, dx / l, dy / l]); next += step; }
    s += l;
  }
  return out;
}

export function ghostGeometry(items: GhostItem[], index: RoadIndex, terrain: TerrainSampler, nodes: readonly NodeEdit[] = []): GhostArrays {
    // (the bodies' triangles go after everything drawn over them: the marks, the sides' bands, the dashed edges where a
    // road is now. Each pixel is blended once (src/editor/roadGhost.ts, the stencil), so the first drawn there shows)
    const pos: number[] = [], g: number[] = [], c: number[] = [], idx: number[] = [], over: number[] = [];
    let count = 0;
    // A ribbon along a line, its joins mitred (Kobina, 14 Nov 2026: at a junction the ribbons pinched and folded where a
    // road turns sharply): at a node the edges meet on the bisector, hw / cos(half the turn) out; past MITRE_LIMIT times
    // the half width, or where the inner corner would reach back past half a segment, the join is bevelled (the two
    // segments' ends side by side at the node). Points every <= 3 m between nodes for the drape (none inside a mitre's
    // inner corner, where the inner edge would fold back); the along-distance for the dashes.
    const ribbon = (q: [number, number][], hw: number, lanes: number, rgb: readonly number[], kind: number, lift: number, body = false) => {
      const tri = body ? idx : over;
      const p: [number, number][] = [];
      for (const v of q) if (!p.length || Math.hypot(v[0] - p[p.length - 1][0], v[1] - p[p.length - 1][1]) > 1e-3) p.push(v);
      if (p.length < 2) return;
      const m = p.length - 1, nx = new Float64Array(m), ny = new Float64Array(m), len = new Float64Array(m);
      for (let i = 0; i < m; i++) {
        const dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1], l = Math.hypot(dx, dy);
        len[i] = l; nx[i] = -dy / l; ny[i] = dx / l;              // (the left of the line's direction)
      }
      // each inner node's join: its mitre (offset per metre of half width, and how far back its inner corner sits), or a
      // bevel (mx = NaN)
      const mx = new Float64Array(p.length).fill(NaN), my = new Float64Array(p.length), back = new Float64Array(p.length);
      for (let i = 1; i < m; i++) {
        let bx = nx[i - 1] + nx[i], by = ny[i - 1] + ny[i];
        const bl = Math.hypot(bx, by);
        if (bl < 1e-6) continue;                                   // (turning right back)
        bx /= bl; by /= bl;
        const cos = bx * nx[i - 1] + by * ny[i - 1];
        if (cos < 1 / MITRE_LIMIT) continue;
        const t = hw * Math.sqrt(Math.max(0, 1 - cos * cos)) / cos;
        if (t > 0.5 * Math.min(len[i - 1], len[i])) continue;
        mx[i] = bx / cos; my[i] = by / cos; back[i] = t;
      }
      let prev = -1, s = 0, lx = p[0][0], ly = p[0][1];
      const put = (x: number, y: number, ox: number, oy: number) => {
        s += Math.hypot(x - lx, y - ly); lx = x; ly = y;
        const base = pos.length / 3, hc = terrain.heightAt(x, y);
        for (const sd of [-1, 1]) {
          const ex = x + ox * hw * sd, ey = y + oy * hw * sd;
          pos.push(ex, Math.max(terrain.heightAt(ex, ey), hc) + lift, -ey);
          g.push(sd, s, hw, lanes);
          c.push(rgb[0], rgb[1], rgb[2], kind);
        }
        if (prev >= 0) tri.push(prev, prev + 1, base + 1, prev, base + 1, base);
        prev = base;
      };
      put(p[0][0], p[0][1], nx[0], ny[0]);
      for (let i = 0; i < m; i++) {
        const a = p[i], b = p[i + 1], l = len[i], n = Math.max(1, Math.ceil(l / 3));
        const s0 = back[i], s1 = l - back[i + 1];
        for (let k = 1; k < n; k++) {
          const d = (l * k) / n;
          if (d > s0 && d < s1) put(a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l, nx[i], ny[i]);
        }
        if (i + 1 === m) put(b[0], b[1], nx[i], ny[i]);
        else if (Number.isNaN(mx[i + 1])) { put(b[0], b[1], nx[i], ny[i]); put(b[0], b[1], nx[i + 1], ny[i + 1]); }
        else put(b[0], b[1], mx[i + 1], my[i + 1]);
      }
    };
    /** a small square mark on the ground */
    const mark = (x: number, y: number, tx: number, ty: number, size: number, rgb: readonly number[], lift: number) =>
      ribbon([[x - tx * size / 2, y - ty * size / 2], [x + tx * size / 2, y + ty * size / 2]], size / 2, 0, rgb, KIND.surface, lift + 0.03);
    // every road a node edit changes: its new line (cyan, its lanes marked), and dashed edges where it is now
    const nodeWays = new Set<number>(), at = (nid: number) => index.nodeAt(nid);
    for (const n of nodes) {
      if (n.way !== undefined) nodeWays.add(n.way);
      else for (const w of index.waysOf(n.id)) nodeWays.add(w);
    }
    const lineOf = new Map<number, [number, number][]>();
    for (const way of nodeWays) {
      const base = index.wayNodes(way), now = editedNodes(base, way, nodes, at);
      const row = index.byId.get(way)?.[0];
      if (!row || now.length < 2) continue;
      const q = now.map((n) => [n.x, n.y] as [number, number]), was = base.map((n) => [n.x, n.y] as [number, number]);
      lineOf.set(way, q);
      count++;
      for (const sd of [-1, 1]) ribbon(offsetLine(was, sd * (row.width / 2)), 0.18, 0, [1.0, 0.55, 0.15], KIND.was, 0.3);
      ribbon(q, row.width / 2, row.lanes, [0.15, 0.75, 0.95], KIND.changed, 0.32, true);
    }
    for (const { edit: e, baking, selected } of items) {
      const was = index.stretch(e.way, e.t0, e.t1);
      if (was.length < 2) continue;
      const row = index.byId.get(e.way)?.find((w) => w.t0 <= e.t0 + 1e-6 && w.t1 >= e.t1 - 1e-6) ?? index.byId.get(e.way)?.[0];
      const w0 = row?.width ?? 6, lanes0 = row?.lanes ?? 2;
      // the stretch along the way as its nodes now are (from node n0 to n1, else the same fractions of its length)
      let line = e.line && e.line.length >= 2 ? e.line : was;
      const nowWay = lineOf.get(e.way);
      if (!(e.line && e.line.length >= 2) && (nowWay || e.n0 !== undefined)) {
        const ns = editedNodes(index.wayNodes(e.way), e.way, nodes, at), q = ns.map((n) => [n.x, n.y] as [number, number]), L = lineLength(q);
        const sAt = (nid: number | undefined, t: number) => {
          const k = nid === undefined ? -1 : ns.findIndex((n) => n.id === nid);
          return k < 0 ? t * L : lineLength(q.slice(0, k + 1));
        };
        const a = sAt(e.n0, e.t0), b = sAt(e.n1, e.t1);
        const part = cut(q, Math.min(a, b), Math.max(a, b));
        if (part.length >= 2) line = part;
      }
      const width = e.width ?? (e.lanes && e.lanes !== lanes0 && row ? e.lanes * (w0 / Math.max(1, lanes0)) : w0);
      const lanes = e.lanes ?? lanes0;
      const lift = selected ? 0.42 : 0.32;
      count++;
      if (e.hidden) { ribbon(was, w0 / 2 + 0.2, 0, [0.95, 0.22, 0.18], KIND.hidden, lift, true); continue; }
      const moved = !!e.line || Math.abs(width - w0) > 0.05;
      if (moved) {
        // dashed edges where it is now
        for (const sd of [-1, 1]) ribbon(offsetLine(was, sd * (w0 / 2)), 0.18, 0, [1.0, 0.55, 0.15], KIND.was, lift - 0.02);
      }
      const geom = moved || e.lanes !== undefined;
      const rgb = geom ? (selected ? [0.35, 0.92, 1.0] : [0.15, 0.75, 0.95]) : e.surface ? SURFACE_RGB[e.surface] : [0.15, 0.75, 0.95];
      ribbon(line, width / 2, geom ? lanes : 0, rgb, baking ? KIND.baking : geom ? KIND.changed : e.surface ? KIND.surface : KIND.changed, lift, true);
      // its sides as set: kerb, footway, drain, shoulder outwards from the carriageway (left: side 1, offset positive)
      const hw = width / 2, sides = row?.sides;
      const off = (sd: 1 | -1, side: RoadSideEdit | undefined) => {
        const was0 = sd === 1 ? sides?.[0] : sides?.[1];
        const kerb = side?.kerb ?? was0?.kerb ?? 0, walk = side?.walk ?? was0?.walk ?? 0;
        return { kerb, walk, kw: kerb ? 0.18 : 0 };
      };
      for (const [sd, side] of [[1, e.sides?.l], [-1, e.sides?.r]] as const) {
        if (!side) continue;
        const { kerb, walk, kw } = off(sd, side);
        let o = hw;
        if (side.shoulder) { ribbon(offsetLine(line, sd * (hw + side.shoulder / 2)), side.shoulder / 2, 0, BAND_RGB.shoulder, KIND.surface, lift); o += side.shoulder; }
        if (side.kerb !== undefined && kerb) ribbon(offsetLine(line, sd * (o + 0.09)), 0.12, 0, kerb === 2 ? BAND_RGB.painted : BAND_RGB.kerb, KIND.surface, lift + 0.01);
        o += kw;
        if (side.walk !== undefined && walk > 0) ribbon(offsetLine(line, sd * (o + walk / 2)), walk / 2, 0, side.walkMat === 'concrete' ? BAND_RGB.concrete : BAND_RGB.pavers, KIND.surface, lift);
        o += walk;
        if (side.drain && side.drain !== 'none') { const dw = side.drainW ?? 0.7; ribbon(offsetLine(line, sd * (o + dw / 2)), dw / 2, 0, BAND_RGB.drain, KIND.surface, lift); }
      }
      // where the street lights, palms, bus stops and bumps will stand
      const sidesOf = (sel: string, k: number): (1 | -1)[] => sel === 'l' ? [1] : sel === 'r' ? [-1] : sel === 'both' ? [1, -1] : sel === 'alt' ? [k % 2 === 0 ? 1 : -1] : [];
      if (e.lights && e.lights.kind !== 'none') {
        along(line, Math.max(8, e.lights.spacing)).forEach(([x, y, tx, ty], k) => {
          for (const sd of sidesOf(e.lights!.side, k)) {
            const { walk, kw } = off(sd, sd === 1 ? e.sides?.l : e.sides?.r), o = hw + kw + Math.max(0.6, walk - 0.4);
            mark(x - ty * o * sd, y + tx * o * sd, tx, ty, 1.4, MARK_RGB.light, lift);
          }
        });
      }
      if (e.trees && e.trees.side !== 'none') {
        along(line, Math.max(4, e.trees.spacing)).forEach(([x, y, tx, ty], k) => {
          for (const sd of sidesOf(e.trees!.side, k)) {
            const { walk, kw } = off(sd, sd === 1 ? e.sides?.l : e.sides?.r), o = hw + kw + (walk > 0 ? Math.max(0.6, walk - 0.5) : 1.2);
            mark(x - ty * o * sd, y + tx * o * sd, tx, ty, 1.8 * (e.trees!.size ?? 1), MARK_RGB.palm, lift);
          }
        });
      }
      const nearest = (x: number, y: number) => {
        let best: [number, number, number, number] = [x, y, 1, 0], bd = Infinity;
        for (let i = 0; i + 1 < line.length; i++) {
          const ax = line[i][0], ay = line[i][1], ex = line[i + 1][0] - ax, ey = line[i + 1][1] - ay, l2 = ex * ex + ey * ey || 1e-9, l = Math.sqrt(l2);
          const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)), px = ax + ex * t, py = ay + ey * t, d = Math.hypot(px - x, py - y);
          if (d < bd) { bd = d; best = [px, py, ex / l, ey / l]; }
        }
        return best;
      };
      for (const st of e.stops ?? []) {
        const [x, y, tx, ty] = nearest(st.x, st.y), sd = st.side === 'l' ? 1 : -1;
        const { walk, kw } = off(sd, sd === 1 ? e.sides?.l : e.sides?.r), o = hw + kw + Math.max(0.9, walk - 0.6) + (st.shelter ? 0.8 : 0);
        mark(x - ty * o * sd, y + tx * o * sd, tx, ty, st.shelter ? 3.2 : 1.6, MARK_RGB.stop, lift);
      }
      for (const b of e.bumps ?? []) {
        const [x, y, tx, ty] = nearest(b.x, b.y);
        ribbon([[x - tx * 0.4, y - ty * 0.4], [x + tx * 0.4, y + ty * 0.4]], hw - 0.3, 0, MARK_RGB.bump, KIND.surface, lift + 0.03);
      }
    }
    const tris = new Uint32Array(over.length + idx.length);
    tris.set(over); tris.set(idx, over.length);
    return { pos: new Float32Array(pos), g: new Float32Array(g), c: new Float32Array(c), index: tris, count };
}


/** a polyline moved sideways by d metres (left of travel positive) */
export function offsetLine(q: [number, number][], d: number): [number, number][] {
  return q.map((p, i) => {
    const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    tx /= l; ty /= l;
    return [p[0] - ty * d, p[1] + tx * d];
  });
}

/** a line's points thinned to about one every `step` metres (its ends kept): the handles of a realigned stretch */
export function handlePoints(q: [number, number][], step: number): [number, number][] {
  const len = lineLength(q), n = Math.max(1, Math.round(len / step));
  const out: [number, number][] = [];
  let i = 0, acc = 0;
  for (let k = 0; k <= n; k++) {
    const s = (len * k) / n;
    while (i < q.length - 2 && acc + Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]) < s) { acc += Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]); i++; }
    const sl = Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]) || 1, f = Math.max(0, Math.min(1, (s - acc) / sl));
    out.push([+(q[i][0] + (q[i + 1][0] - q[i][0]) * f).toFixed(2), +(q[i][1] + (q[i + 1][1] - q[i][1]) * f).toFixed(2)]);
  }
  return out;
}
