// Drains drawn in the editor (Kobina, 16 Oct 2026; src/gen/lines.ts cuts them by chunk). A drain is its cross-section
// swept along the ground: an open U channel (concrete walls and floor, a lip on each side), an open V (concrete, or
// flat stones pitched in mortar, with an edge beam each side), a storm drain (sloped concrete panels down to a flat
// floor, as on the Odaw's newer stretches; or upright walls with a coping, as on its older ones), and a covered drain
// (precast slabs, their joints and a grate every third drawn by the shader). Each side stands on its own ground, the
// floor follows the lower side down the line.
// An open drain is under the ground, so the terrain is cut over it as the city's open drains cut it (src/gen/roads.ts
// channel): its opening is a mask that writes the stencil after the opaque detail, and the terrain and road surfaces
// skip those pixels (src/render/roadMaterial.ts stencilCut). Water stands in it at its level; the shader makes it
// flow, and floats rubbish on it.
// Sections: one at each corner and chunk edge, one every 8 m between, every 2 m where the ground bends more than 3 cm
// from a straight line. About 14 to 30 vertices a section.
import type { DrainLine } from '../data/worldEdits';
import type { TerrainSampler } from './terrainSampler';
import type { MaskMesh } from './roads';
import { boundsOf, f32, groundSplit, runsIn, u8, type Indexed, type Station } from './lines';

/** the ground a section stands on: the terrain's height at (x, y) */
type Ground = Pick<TerrainSampler, 'heightAt'>;

/** the surfaces the drain shader tells apart (src/render/lines.ts) */
export const DS = { concrete: 0, stone: 1, water: 2, slab: 3, coping: 4 } as const;

export interface DrainMesh { positions: Float32Array; uvs: Float32Array; surf: Uint8Array; indices: Uint16Array | Uint32Array; bounds: Float32Array }
/** a chunk's drains as built, before they are cut into meshes (src/gen/drainConc.ts): each vertex's line (its index in
 *  the list), metres along the line and metres to its left, and the triangles */
export interface DrainBuilt { positions: Float32Array; uvs: Float32Array; surf: Uint8Array; line: Float32Array; along: Float32Array; across: Float32Array;
  /** the floor of the section under each vertex (m): the concrete's weather is measured from it, as a road drain's */
  floor: Float32Array;
  /** the centre of each vertex's section (local m: where along the line it is, on its way at a corner) */
  cx: Float32Array; cy: Float32Array; indices: number[] }

/** one edge of a cross-section: from (o0, z0) to (o1, z1) (o metres to the line's left, z metres up), the way it faces
 *  (no, nz), its surface, its texture coordinate across (v0, v1) and the shader's extra number (`k`: a concrete
 *  surface's joint spacing in decimetres, a slab's half-width in centimetres) */
interface Edge { o0: number; z0: number; o1: number; z1: number; no: number; nz: number; s: number; v0: number; v1: number; k: number }

/** a section: its edges, the inside of the channel from its left top to its right top (for the ends and the water),
 *  its floor and the ground beside it, and the opening the terrain is cut over (null: covered) */
interface Section { edges: Edge[]; inner: [number, number][]; floor: number; top: number; open: [number, number, number, number] | null }

const DROP = 0.08;   // outer faces go this far into the ground (the terrain's chords never show a gap under them)

/** the edge p -> q facing up (its normal the one of the two with z up) */
function upEdge(o0: number, z0: number, o1: number, z1: number, s: number, v0: number, k = 0): Edge {
  const dO = o1 - o0, dZ = z1 - z0, l = Math.hypot(dO, dZ) || 1;
  let no = -dZ / l, nz = dO / l;
  if (nz < 0) { no = -no; nz = -nz; }
  return { o0, z0, o1, z1, no, nz, s, v0, v1: v0 + l, k };
}
/** an upright edge facing `side` (+1 the line's left, -1 its right) */
function wallEdge(o: number, z0: number, z1: number, side: number, s: number, v0: number, k = 0): Edge {
  return { o0: o, z0, o1: o, z1, no: side, nz: 0, s, v0, v1: v0 + Math.abs(z1 - z0), k };
}

/** the inside of an inner profile as edges (each facing into the channel), its texture running on from `v` */
function innerEdges(inner: [number, number][], s: number, k: number, out: Edge[]): void {
  let v = 0;
  for (let i = 0; i + 1 < inner.length; i++) {
    const [o0, z0] = inner[i], [o1, z1] = inner[i + 1];
    const e = Math.abs(o1 - o0) < 1e-4 ? wallEdge(o0, z0, z1, o0 > 0 ? -1 : 1, s, v, k) : upEdge(o0, z0, o1, z1, s, v, k);
    out.push(e);
    v = e.v1;
  }
}

/** `f`: how far along the line the station is (0 .. 1): a drain laid in pieces tapers from `w`, `base` to `w1`, `base1` */
function section(l: DrainLine, st: Station, terrain: Ground, f: number): Section {
  const g = (o: number) => terrain.heightAt(st.x + st.nx * st.m * o, st.y + st.ny * st.m * o);
  const w = l.w1 ? l.w + (l.w1 - l.w) * f : l.w;
  const a = Math.max(0.15, w / 2), d = Math.max(0.1, l.d), h = Math.max(0, l.h);
  // (a storm drain where the terrain holds the real channel's hollow (its line more than a metre under the lower bank,
  // within 16 m along it): the banks' samples fall into the hollow and pulled the floor metres down, in steps section
  // to section, the Odaw at the Caprice culvert 6-7 m under the road where it is 4 (10 Nov 2026). There the floor is
  // `d` under the higher bank found within 16 m along the line, kept 0.3 m under the lower; elsewhere `d` under the
  // lower bank as before (a road's embankment beside the drain, as at Alajo, is a higher bank that is not its own)
  const gl = g(a), gr = g(-a), top = Math.max(gl, gr), lo = Math.min(gl, gr);
  let floor = lo - d;
  if (l.kind === 'storm') {
    let hi = top, hollow = false;
    for (const s of [-16, -8, 0, 8, 16]) {
      const x = st.x + st.ny * s, y = st.y - st.nx * s;
      if (terrain.heightAt(x, y) < lo - 1.0) hollow = true;
      if (s !== 0) hi = Math.max(hi, terrain.heightAt(x + st.nx * a, y + st.ny * a), terrain.heightAt(x - st.nx * a, y - st.ny * a));
    }
    if (hollow) floor = Math.min(hi - d, lo - 0.3);
  }
  const edges: Edge[] = [];
  if (l.kind === 'closed') {
    // slabs bearing on the walls, 10 cm past them each side; their edges into the ground
    const s = a + 0.1, tl = gl + Math.max(0.03, h), tr = gr + Math.max(0.03, h);
    edges.push(upEdge(s, tl, -s, tr, DS.slab, -s, Math.round(s * 100)));
    edges.push(wallEdge(s, tl, g(s) - DROP, 1, DS.concrete, 0), wallEdge(-s, tr, g(-s) - DROP, -1, DS.concrete, 0));
    return { edges, inner: [[s, tl], [s, g(s) - DROP], [-s, g(-s) - DROP], [-s, tr]], floor, top, open: null };
  }
  let inner: [number, number][], rimL: number, rimR: number, t: number, joint: number, beam: boolean;
  if (l.kind === 'v') {
    // a narrow flat invert; an edge beam each side at the ground
    const b = Math.min(0.1, a * 0.1), lip = Math.max(0.03, h);
    rimL = gl + lip; rimR = gr + lip;
    inner = [[a, rimL], [b, floor], [-b, floor], [-a, rimR]];
    t = 0.15; joint = l.stone ? 0 : 20; beam = true;
  } else if (l.kind === 'storm' && l.taper) {
    // sloped panels from the ground to the floor; a parapet above the ground when it has one
    const base = l.base1 && l.base ? l.base + (l.base1 - l.base) * f : l.base;
    const b = Math.min(a - 0.2, Math.max(0.3, (base ?? a) / 2));
    rimL = gl + h; rimR = gr + h;
    inner = h > 0.02 ? [[a, rimL], [a, gl], [b, floor], [-b, floor], [-a, gr], [-a, rimR]] : [[a, gl + 0.03], [b, floor], [-b, floor], [-a, gr + 0.03]];
    if (h <= 0.02) { rimL = gl + 0.03; rimR = gr + 0.03; }
    t = h > 0.02 ? 0.25 : 0.4; joint = 30; beam = h <= 0.02;
  } else {
    // upright walls: a U channel, or a storm drain's walls with their coping
    const storm = l.kind === 'storm';
    rimL = gl + h; rimR = gr + h;
    inner = [[a, rimL], [a, floor], [-a, floor], [-a, rimR]];
    t = storm ? 0.3 : 0.12; joint = storm ? 40 : 10; beam = false;
  }
  innerEdges(inner, l.kind === 'v' && l.stone ? DS.stone : DS.concrete, joint, edges);
  // the tops of the walls (a coping, or an edge beam lying on the ground) and their outer faces into the ground
  for (const side of [1, -1]) {
    const rim = side > 0 ? rimL : rimR, go = g(side * (a + t));
    const outTop = beam ? Math.max(go + 0.03, rim - 0.02) : rim;
    edges.push(upEdge(side * a, rim, side * (a + t), outTop, DS.coping, 0));
    edges.push(wallEdge(side * (a + t), outTop, go - DROP, side, DS.concrete, 0));
  }
  // water at its level, from wall to wall
  const wd = Math.min(l.water ?? 0, Math.min(rimL, rimR) - floor - 0.05);
  if (wd > 0.01) {
    const lv = floor + wd;
    let oL = 0, oR = 0;
    for (let i = 0; i + 1 < inner.length; i++) {
      const [o0, z0] = inner[i], [o1, z1] = inner[i + 1];
      if (z0 >= lv && z1 <= lv && oL === 0) oL = o0 + (o1 - o0) * ((z0 - lv) / ((z0 - z1) || 1));
      if (z0 <= lv && z1 >= lv) oR = o0 + (o1 - o0) * ((lv - z0) / ((z1 - z0) || 1));
    }
    // (its half-width in decimetres for the shader: rubbish gathers along the walls)
    edges.push({ o0: oL, z0: lv, o1: oR, z1: lv, no: 0, nz: 1, s: DS.water, v0: oL, v1: oR, k: Math.round(Math.max(Math.abs(oL), Math.abs(oR)) * 10) });
  }
  // the opening's mask wall to wall, halfway between the ground and the walls' tops (Kobina, 10 Dec 2026: the ground
  // seen through a drain's top at a slant). A mask over the ground is seen shifted from it at a slant, and it was 4 cm
  // up: the ground hung over the near side of the channel and was cut away past the far wall. Under the tops, the far
  // wall hides what is cut behind it and the near coping hides the ground left over the near side
  return { edges, inner, floor, top, open: [a, (gl + rimL) / 2, -a, (gr + rimR) / 2] };
}

/** a drain's water as a line of stations (src/data/drainRivers.ts: a storm drain's water drawn as the rivers' is): at
 *  its corners and every 8 m between (every 2 m where the ground bends), as its sections are laid; at each, where its
 *  water stands (m), how far that reaches to the line's left and right at that level (m from the centre line), how far
 *  along the line it is (m), the lower of its two rims (m) and the inside of its section (o m to the left, z m up: the
 *  water's reach at another level). Its water exactly as section() lays it; none where it holds none */
export interface DrainWaterStation { x: number; y: number; at: number; level: number; wl: number; wr: number; lip: number; inner: [number, number][] }
export function drainWaterLine(l: Indexed<DrainLine>, terrain: Ground): DrainWaterStation[] {
  const out: DrainWaterStation[] = [], len = l.at[l.at.length - 1] || 1;
  const split = groundSplit(terrain as TerrainSampler, 8, 2, 0.03);
  for (const run of runsIn(l, [-1e9, -1e9, 1e9, 1e9], split)) for (const st of run) {
    const sec = section(l.line, st, terrain, Math.min(1, Math.max(0, st.u / len))), e = sec.edges.find((e) => e.s === DS.water);
    if (e) out.push({ x: st.x, y: st.y, at: st.u, level: e.z0, wl: e.o0, wr: -e.o1, lip: Math.min(sec.inner[0][1], sec.inner[sec.inner.length - 1][1]), inner: sec.inner });
  }
  return out;
}
/** how far the inside of a section reaches to the line's left and right at `level` (m from the centre line; null: the
 *  section holds nothing there) */
export function drainReach(inner: readonly [number, number][], level: number): [number, number] | null {
  let oL: number | null = null, oR: number | null = null;
  for (let i = 0; i + 1 < inner.length; i++) {
    const [o0, z0] = inner[i], [o1, z1] = inner[i + 1];
    if (z0 >= level && z1 <= level && oL === null) oL = o0 + (o1 - o0) * ((z0 - level) / ((z0 - z1) || 1));
    if (z0 <= level && z1 >= level) oR = o0 + (o1 - o0) * ((level - z0) / ((z1 - z0) || 1));
  }
  return oL === null || oR === null ? null : [oL, -oR];
}

/** the drains' pieces inside `rect`: their surfaces, and the openings the terrain is cut over */
export function buildDrains(list: Indexed<DrainLine>[], rect: readonly [number, number, number, number], terrain: TerrainSampler,
  cut?: ((b: DrainBuilt) => DrainMesh | null) | null): { mesh: DrainMesh | null; mask: MaskMesh | null; lines: number } {
  const pos = f32(), uv = f32(), surf = u8(), idx: number[] = [];
  // (each vertex's line, along it, to its left: for `cut` only)
  const vl = f32(), va = f32(), vo = f32(), vf = f32(), vx = f32(), vy = f32();
  const mpos = f32(), midx: number[] = [];
  let nv = 0, nm = 0, lines = 0;
  const split = groundSplit(terrain, 8, 2, 0.03);

  const quad = (a: number, b: number, c: number, d: number, out: readonly number[]): void => {
    const p = pos.a;
    const e1x = p[b * 3] - p[a * 3], e1y = p[b * 3 + 1] - p[a * 3 + 1], e1z = p[b * 3 + 2] - p[a * 3 + 2];
    const e2x = p[c * 3] - p[a * 3], e2y = p[c * 3 + 1] - p[a * 3 + 1], e2z = p[c * 3 + 2] - p[a * 3 + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    if (nx * out[0] + ny * out[1] + nz * out[2] >= 0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
  };

  for (let li = 0; li < list.length; li++) {
    const il = list[li], l = il.line, runs = runsIn(il, rect, split), len = il.at[il.at.length - 1] || 1;
    if (!runs.length) continue;
    lines++;
    const litter = Math.round(Math.min(1, Math.max(0, l.litter ?? 0)) * 255), u0 = (il.seed % 997) * 0.731;
    // how shut in its inside is (a narrow deep U is dark at the bottom, a broad storm drain's floor is in the open)
    const occl = Math.round(Math.min(1, Math.max(0, l.d / (l.w + 0.3))) * 255);
    for (const run of runs) {
      let prev: number[] | null = null, prevM: [number, number] | null = null, prevSt: Station | null = null;
      for (const st of run) {
        const sec = section(l, st, terrain, Math.min(1, Math.max(0, st.u / len))), u = st.u + u0;
        const at = (o: number, z: number) => [st.x + st.nx * st.m * o, z, -(st.y + st.ny * st.m * o)];
        const depth = (z: number) => Math.round(Math.min(1, Math.max(0, (sec.top - z) / Math.max(0.05, sec.top - sec.floor))) * 255);
        const cur: number[] = [];
        for (const e of sec.edges) {
          for (const [o, z, v] of [[e.o0, e.z0, e.v0], [e.o1, e.z1, e.v1]] as const) {
            pos.push(...at(o, z)); uv.push(u, v); surf.push(e.s, depth(z), e.s === DS.water ? litter : occl, Math.min(255, e.k));
            if (cut) { vl.push(li); va.push(st.u); vo.push(o); vf.push(sec.floor); vx.push(st.x); vy.push(st.y); }
            cur.push(nv++);
          }
        }
        if (prev && prevSt) {
          for (let k = 0; k < sec.edges.length; k++) {
            const e = sec.edges[k], out = [prevSt.nx * e.no, e.nz, -prevSt.ny * e.no];
            quad(prev[2 * k], prev[2 * k + 1], cur[2 * k + 1], cur[2 * k], out);
          }
        }
        // the opening, both ways up (the mask draws no colour: only where it is seen matters)
        if (sec.open) {
          const [oa, za, ob, zb] = sec.open, m: [number, number] = [nm, nm + 1];
          mpos.push(...at(oa, za), ...at(ob, zb));
          nm += 2;
          if (prevM) midx.push(prevM[0], m[0], m[1], prevM[0], m[1], prevM[1], prevM[0], m[1], m[0], prevM[0], prevM[1], m[1]);
          prevM = m;
        }
        // the line's ends: the channel closed, facing into it (a covered drain's slab ends face out); a piece's end where
        // the next piece goes on is left open, and a culvert's mouth is a dark opening in the wall
        const endKind = st.end !== 0 ? l.ends?.[st.end < 0 ? 0 : 1] ?? 'wall' : 'wall';
        if (st.end !== 0 && endKind !== 'open') {
          const tx = st.ny, ty = -st.nx, inward = st.end < 0 ? 1 : -1;
          const out = sec.open ? [tx * inward, 0, -ty * inward] : [-tx * inward, 0, ty * inward];
          const fan = (ring: readonly (readonly [number, number])[], face: readonly number[]): void => {
            const base = nv;
            for (const [o, z] of ring) { pos.push(...at(o, z)); uv.push(u, z); surf.push(DS.concrete, depth(z), 0, 0); if (cut) { vl.push(li); va.push(st.u); vo.push(o); vf.push(sec.floor); vx.push(st.x); vy.push(st.y); } nv++; }
            for (let k = 1; k + 1 < ring.length; k++) {
              const a = base, b = base + k, c = base + k + 1, p = pos.a;
              const e1 = [p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]], e2 = [p[c * 3] - p[a * 3], p[c * 3 + 1] - p[a * 3 + 1], p[c * 3 + 2] - p[a * 3 + 2]];
              const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
              if (n[0] * face[0] + n[1] * face[1] + n[2] * face[2] >= 0) idx.push(a, b, c); else idx.push(a, c, b);
            }
          };
          fan(sec.inner, out);
          if (endKind === 'culvert' && sec.open) {
            // the opening: across the floor, three quarters of the depth up, 2 cm proud of the wall, darkest
            const fl = sec.inner[Math.floor(sec.inner.length / 2) - 1], fr = sec.inner[Math.floor(sec.inner.length / 2)];
            const half = Math.min(Math.abs(fl[0]), Math.abs(fr[0])) * 0.9, zt = sec.floor + Math.min(3, 0.75 * (sec.top - sec.floor));
            const k = nv, sh = 0.02 * (st.end < 0 ? 1 : -1), dx = st.ny * sh, dy = -st.nx * sh;
            for (const [o, z] of [[half, sec.floor + 0.02], [-half, sec.floor + 0.02], [-half, zt], [half, zt]] as const) {
              const p = at(o, z);
              pos.push(p[0] + dx, p[1], p[2] - dy); uv.push(u, z); surf.push(DS.concrete, 255, 255, 0); if (cut) { vl.push(li); va.push(st.u); vo.push(o); vf.push(sec.floor); vx.push(st.x); vy.push(st.y); } nv++;
            }
            quad(k, k + 1, k + 2, k + 3, out);
          }
          // (and the ends of walls that stand above the ground, facing out of the line)
          if (sec.open && l.h > 0.05) for (const e of sec.edges) {
            if (e.s !== DS.coping) continue;
            const below = Math.min(e.z0, e.z1) - l.h - DROP;
            fan([[e.o0, e.z0], [e.o1, e.z1], [e.o1, below], [e.o0, below]], [-tx * inward, 0, ty * inward]);
          }
        }
        prev = cur; prevSt = st;
      }
    }
  }
  const mesh: DrainMesh | null = nv && cut ? cut({ positions: pos.out(), uvs: uv.out(), surf: surf.out(), line: vl.out(), along: va.out(), across: vo.out(), floor: vf.out(), cx: vx.out(), cy: vy.out(), indices: idx })
    : nv ? (() => {
    const positions = pos.out();
    return { positions, uvs: uv.out(), surf: surf.out(), indices: nv < 65536 ? new Uint16Array(idx) : new Uint32Array(idx), bounds: boundsOf(positions) };
  })() : null;
  const mask: MaskMesh | null = nm ? (() => { const positions = mpos.out(); return { positions, indices: new Uint32Array(midx), bounds: boundsOf(positions) }; })() : null;
  return { mesh, mask, lines };
}
