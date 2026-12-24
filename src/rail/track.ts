// The railway's track modelled round the camera (Quality.track, trackNear, trackMid, trackFar; docs/research/railways
// README D3, D4). Kobina, 10 Dec 2026: "our railways tracks and sleepers look basic ... great for mid maybe. but not
// high and ultra. AAA is the goal."
//
// What is drawn, by the line's kind (pipeline/accra_pipeline/rail_track.py decides it once, per stretch):
//   - new (the standard-gauge line, 1,435 mm): 60E1 rail welded end to end; prestressed concrete sleepers 2.6 m long,
//     0.6 m apart, each with its rubber pads, cast shoulders and four e-clips; the heads polished where the trains run;
//   - old (Cape gauge, 1,067 mm), open and buried alike for now: 80 lb (BS 80A) rail in 60 ft (18.288 m) lengths joined
//     by four-bolt fishplates over a gap; steel trough and hardwood sleepers 1.98 m long, 26 to a rail length, mixed and
//     some gone as the line has them, a little out of square, keys on the steel ones and spikes on the hardwood.
// The ballast stays the road worker's (src/gen/roads.ts ballastOn); with this on, its merged sleepers and box rails are
// left out (setTrackModelled).
//
// How: the track's samples (one every 2 m along each line: x, y and the ground's or the formation's height) sit in a
// float texture, one row a stretch of 240 samples (480 m) with its own origin, so the vertex shader works in small
// numbers. A piece of track (9.6 m of the new line, one 18.288 m rail length of the old) is one model in the piece's own
// frame (along, up, across); an instance is a piece's place on its line, and the vertex shader bends the model along the
// line (a Catmull-Rom spline through the samples: smooth rails on the curves). Three levels by the piece's distance:
// the detailed model (clips, pads, keys, spikes, fishplates and bolts) within trackNear; simple sleepers and rails within
// trackMid; the rails alone within trackFar. A row's heights are taken from the ground (drawnAt, the triangles the
// ballast lies on) the first time a piece of it comes into range, and again when a road chunk's ground laid flat
// changes under it.
//
// Where: the file read, the pieces picked and the heights taken in a worker of its own (src/workers/track.worker.ts,
// src/rail/trackPick.ts); this side swaps the worker's instance arrays into the attributes (sent back for the next pick,
// so none is made after the first) and hands rows' bytes to texSubImage. Main thread a frame: a comparison, and when
// the camera has moved 4 m, one message out and one in with six sub-uploads.
//
// Cost: loaded after the city is flyable, only with `track` > 0 (track.json, about 15 kB gzipped). Drawn: one instanced
// draw a model in range (six at most), one program. Not a shadow caster (the rails' shadows are thin; to be measured).
import * as THREE from 'three';
import { DATA_ROOT } from '../data/manifest';
import type { TerrainData } from '../gen/terrainSampler';
import { BATCHES, CAP, NEW, OLD, ROW, type TrackIn, type TrackOut } from './trackPick';
import { memory } from '../stream/memory';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from '../render/materials';
import { wearNoiseTexture } from '../render/wearNoise';

/** the rail's top over the ground or the formation the track lies on (as src/rail/trains.ts and src/gen/roads.ts) */
const RAIL_TOP = 0.51;

// ------------------------------------------------------------------------------------------------- the models
// Parts (aS.y), the look the fragment shader gives each:
const PART = { head: 0, rust: 1, concrete: 2, timber: 3, steelSl: 4, fast: 5, rubber: 6, plate: 7, iron: 8 } as const;
// Variants (aS.z): 0 always; 1 only on a steel sleeper; 2 only on a hardwood one (the old line's mix, chosen per
// sleeper in the shader from its hash; a sleeper that is gone takes neither). 3 the old line's sleeper-bound parts
// that turn with a sleeper set out of square but are on either (none yet).
type P3 = [number, number, number];

class Geo {
  readonly p: number[] = []; readonly n: number[] = []; readonly c: number[] = []; readonly s: number[] = []; readonly i: number[] = [];
  private readonly col = new THREE.Color();
  /** a flat quad (u along, w up, v across, each corner), facing `out` (its winding turned to suit); `e` per corner */
  quad(a: P3, b: P3, c: P3, d: P3, out: P3, hex: number, uc: number, part: number, variant: number, e: [number, number, number, number] = [0, 0, 0, 0]): void {
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    let q = [a, b, c, d], ee = e;
    if (nx * out[0] + ny * out[1] + nz * out[2] < 0) { q = [a, d, c, b]; ee = [e[0], e[3], e[2], e[1]]; nx = -nx; ny = -ny; nz = -nz; }
    this.col.setHex(hex);
    const base = this.p.length / 3;
    for (let k = 0; k < 4; k++) {
      this.p.push(q[k][0], q[k][1], q[k][2]); this.n.push(nx, ny, nz);
      this.c.push(this.col.r, this.col.g, this.col.b); this.s.push(uc, part, variant, ee[k]);
    }
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  /** a box from (u0, w0, v0) to (u1, w1, v1), its bottom left open (it stands in the ballast or on something) */
  box(ua: number, wa: number, va: number, ub: number, wb: number, vb: number, hex: number, uc: number, part: number, variant: number, bottom = false): void {
    // (corners in either order: the faces' outsides are worked out from the sorted ones)
    const u0 = Math.min(ua, ub), u1 = Math.max(ua, ub), w0 = Math.min(wa, wb), w1 = Math.max(wa, wb), v0 = Math.min(va, vb), v1 = Math.max(va, vb);
    this.quad([u0, w1, v0], [u1, w1, v0], [u1, w1, v1], [u0, w1, v1], [0, 1, 0], hex, uc, part, variant);
    this.quad([u0, w0, v0], [u1, w0, v0], [u1, w1, v0], [u0, w1, v0], [0, 0, -1], hex, uc, part, variant);
    this.quad([u0, w0, v1], [u1, w0, v1], [u1, w1, v1], [u0, w1, v1], [0, 0, 1], hex, uc, part, variant);
    this.quad([u0, w0, v0], [u0, w0, v1], [u0, w1, v1], [u0, w1, v0], [-1, 0, 0], hex, uc, part, variant);
    this.quad([u1, w0, v0], [u1, w0, v1], [u1, w1, v1], [u1, w1, v0], [1, 0, 0], hex, uc, part, variant);
    if (bottom) this.quad([u0, w0, v0], [u1, w0, v0], [u1, w0, v1], [u0, w0, v1], [0, -1, 0], hex, uc, part, variant);
  }
  /** a hexagonal bolt head or nut on the face across the track (v), centred at (u, w), standing out `len` towards `dir` */
  hex(u: number, w: number, v: number, r: number, len: number, dir: number, hex: number, uc: number, variant: number): void {
    const ring: [number, number][] = [];
    for (let k = 0; k < 6; k++) { const t = (k / 6) * Math.PI * 2 + Math.PI / 6; ring.push([u + Math.cos(t) * r, w + Math.sin(t) * r]); }
    const v1 = v + dir * len;
    for (let k = 0; k < 6; k++) {
      const [ua, wa] = ring[k], [ub, wb] = ring[(k + 1) % 6];
      const om = [((ua + ub) / 2 - u), ((wa + wb) / 2 - w)];
      this.quad([ua, wa, v], [ub, wb, v], [ub, wb, v1], [ua, wa, v1], [om[0], om[1], 0], hex, uc, PART.fast, variant);
    }
    for (let k = 1; k < 5; k++) {
      const a = ring[0], b = ring[k], c = ring[k + 1];
      this.quad([a[0], a[1], v1], [b[0], b[1], v1], [c[0], c[1], v1], [c[0], c[1], v1], [0, 0, dir], hex, uc, PART.fast, variant);
    }
  }
  /** a round bar along a path of points (an e-clip), `sides` round, open ends */
  bar(path: P3[], r: number, sides: number, hex: number, uc: number, variant: number): void {
    const rings: P3[][] = [];
    for (let k = 0; k < path.length; k++) {
      const a = path[Math.max(0, k - 1)], b = path[Math.min(path.length - 1, k + 1)];
      const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const ref = Math.abs(t.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const x = new THREE.Vector3().crossVectors(t, ref).normalize(), y = new THREE.Vector3().crossVectors(x, t);
      const ring: P3[] = [];
      for (let j = 0; j < sides; j++) {
        const an = (j / sides) * Math.PI * 2, cx = Math.cos(an) * r, cy = Math.sin(an) * r;
        ring.push([path[k][0] + x.x * cx + y.x * cy, path[k][1] + x.y * cx + y.y * cy, path[k][2] + x.z * cx + y.z * cy]);
      }
      rings.push(ring);
    }
    for (let k = 0; k + 1 < rings.length; k++) for (let j = 0; j < sides; j++) {
      const j2 = (j + 1) % sides, a = rings[k][j], b = rings[k][j2], c = rings[k + 1][j2], d = rings[k + 1][j];
      const m = path[k];
      this.quad(a, b, c, d, [(a[0] + c[0]) / 2 - m[0], (a[1] + c[1]) / 2 - m[1], (a[2] + c[2]) / 2 - m[2]], hex, uc, PART.fast, variant);
    }
  }
  geometry(): THREE.InstancedBufferGeometry {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aS', new THREE.Float32BufferAttribute(this.s, 4));
    g.setIndex(this.i.length / 3 < 65536 * 3 && this.p.length / 3 < 65536 ? new THREE.Uint16BufferAttribute(this.i, 1) : new THREE.Uint32BufferAttribute(this.i, 1));
    return g;
  }
  get bytes(): number { return this.p.length * 4 * 2 + this.c.length * 4 + this.s.length * 4 + this.i.length * 2; }
}

/** a rail's half profile (v from its middle, w from its foot's underside; m), from the foot's edge over the head's
 *  corner to the head's middle; mirrored for the other side */
interface Rail { h: number; head: number; band: number; web: number; foot: number; footEdge: number; footTop: number; headUnder: number; headSide: number; corner: number }
// 60E1 (EN 13674-1): 172 mm high, head 72 mm, web 16.5 mm, foot 150 mm
const R60: Rail = { h: 0.172, head: 0.036, band: 0.024, web: 0.00825, foot: 0.075, footEdge: 0.0115, footTop: 0.031, headUnder: 0.122, headSide: 0.16, corner: 0.0115 };
// BS 80A (80 lb/yd): 133.35 mm high, head 63.5 mm, web 13.9 mm, foot 117.5 mm
const R80: Rail = { h: 0.1334, head: 0.0318, band: 0.022, web: 0.007, foot: 0.0587, footEdge: 0.0095, footTop: 0.026, headUnder: 0.092, headSide: 0.122, corner: 0.01 };

/** the profile as a path from the left foot edge round to the right one, interior on its right (so each edge's left
 *  normal is its outside); each point [v, w, e] with e the band's coordinate on the head's top (-1 .. 1), and a flag for
 *  the head's top */
function profile(r: Rail, lod: number): [number, number, number, boolean][] {
  const L: [number, number, number, boolean][] = lod === 0
    ? [[-r.foot, 0, 0, false], [-r.foot, r.footEdge, 0, false], [-r.web, r.footTop + 0.012, 0, false], [-r.web, r.headUnder, 0, false],
      // (the head's underside level: sloped, as the real one is, it faced down and lit by the ground, and from 16 to 19
      // degrees above it was a sliver seen as a row of bright dashes along the rail)
      [-r.head, r.headUnder, 0, false], [-r.head, r.headSide, 0, false], [-r.head + r.corner * 0.35, r.h - r.corner * 0.35, -1, true],
      [-r.band, r.h, -r.band / r.head, true], [0, r.h, 0, true]]
    : lod === 1
      ? [[-r.foot, r.footEdge, 0, false], [-r.web, r.footTop + 0.012, 0, false], [-r.web, r.headUnder, 0, false], [-r.head, r.headUnder, 0, false],
        [-r.head, r.h, -1, true], [0, r.h, 0, true]]
      : [[-r.head, r.headUnder, 0, false], [-r.head, r.h, -1, true], [0, r.h, 0, true]];
  const R = L.slice(0, -1).reverse().map(([v, w, e, t]) => [-v, w, -e, t] as [number, number, number, boolean]);
  return [...L, ...R];
}

/** the two rails from u0 to u1, subdivided every `du` (the spline is followed between), centred at +-(gauge / 2 + head) */
function rails(g: Geo, r: Rail, gauge: number, lod: number, u0: number, u1: number, du: number): void {
  const prof = profile(r, lod), wFoot = RAIL_TOP - r.h;
  const n = Math.max(1, Math.round((u1 - u0) / du));
  for (const side of [-1, 1]) {
    const vc = side * (gauge / 2 + r.head);
    for (let k = 0; k + 1 < prof.length; k++) {
      const [va, wa, ea, ta] = prof[k], [vb, wb, eb, tb] = prof[k + 1];
      const dv = vb - va, dw = wb - wa, ln = Math.hypot(dv, dw) || 1;
      const out: P3 = [0, dv / ln, -dw / ln];                 // the left normal (-dw, dv) in (v, w) -> (u, w, v)
      const top = ta && tb;
      for (let j = 0; j < n; j++) {
        const ua = u0 + ((u1 - u0) * j) / n, ub = u0 + ((u1 - u0) * (j + 1)) / n;
        g.quad([ua, wFoot + wa, vc + va], [ub, wFoot + wa, vc + va], [ub, wFoot + wb, vc + vb], [ua, wFoot + wb, vc + vb], out,
          top ? 0x6a5446 : 0x7d5236, (ua + ub) / 2, top ? PART.head : PART.rust, 0, [ea, ea, eb, eb]);
      }
    }
  }
}

/** the new line's piece: 9.6 m of welded 60E1 on sixteen concrete sleepers */
function newPiece(lod: number): Geo {
  const g = new Geo(), r = R60, gauge = 1.435, { P, n } = NEW, sp = P / n;
  rails(g, r, gauge, lod, 0, P, lod === 0 ? sp : lod === 1 ? 2.4 : 4.8);
  if (lod === 2) return g;
  const seat = RAIL_TOP - r.h - 0.01;                       // the sleeper's top under the pad
  const CONC = 0x98948c;                                  // (pale grey: n01, n08)
  for (let j = 0; j < n; j++) {
    const uc = (j + 0.5) * sp;
    if (lod === 1) { g.box(uc - 0.11, seat - 0.07, -1.3, uc + 0.11, seat, 1.3, CONC, uc, PART.concrete, 0); continue; }
    // the sleeper: wider under the rails, waisted and a little lower in the middle (still 1.6 cm over the ballast), its
    // top edges chamfered, its ends square; down 7 cm into the ballast
    const xs = [-1.3, -0.98, -0.42, 0.42, 0.98, 1.3];
    const hw = [0.115, 0.125, 0.1, 0.1, 0.125, 0.115];
    const top = [seat - 0.004, seat, seat - 0.012, seat - 0.012, seat, seat - 0.004];
    const ch = 0.015, bot = seat - 0.075;
    for (let k = 0; k + 1 < xs.length; k++) {
      const [va, vb] = [xs[k], xs[k + 1]], [ha, hb] = [hw[k], hw[k + 1]], [ta, tb] = [top[k], top[k + 1]];
      g.quad([uc - ha + ch, ta, va], [uc + ha - ch, ta, va], [uc + hb - ch, tb, vb], [uc - hb + ch, tb, vb], [0, 1, 0], CONC, uc, PART.concrete, 0);
      for (const s of [-1, 1]) {
        // chamfer, then the side down into the ballast
        g.quad([uc + s * (ha - ch), ta, va], [uc + s * ha, ta - ch, va], [uc + s * hb, tb - ch, vb], [uc + s * (hb - ch), tb, vb], [s, 1, 0], CONC, uc, PART.concrete, 0);
        g.quad([uc + s * ha, ta - ch, va], [uc + s * ha, bot, va], [uc + s * hb, bot, vb], [uc + s * hb, tb - ch, vb], [s, 0, 0], CONC, uc, PART.concrete, 0);
      }
    }
    for (const s of [-1, 1]) {
      const v = 1.3 * s, h = hw[s < 0 ? 0 : 5], t = top[0];
      g.quad([uc - h, bot, v], [uc + h, bot, v], [uc + h, t - ch, v], [uc - h, t - ch, v], [0, 0, s], CONC, uc, PART.concrete, 0);
      g.quad([uc - h + ch, t, v - s * ch], [uc + h - ch, t, v - s * ch], [uc + h, t - ch, v], [uc - h, t - ch, v], [0, 1, s], CONC, uc, PART.concrete, 0);
    }
    // each rail seat: the pad's edge, a cast shoulder each side of the foot, an e-clip from each shoulder onto the foot
    for (const side of [-1, 1]) {
      const vc = side * (gauge / 2 + r.head);
      g.box(uc - 0.1, seat, vc - r.foot - 0.006, uc + 0.1, seat + 0.01, vc + r.foot + 0.006, 0x1e1f22, uc, PART.rubber, 0);
      for (const o of [-1, 1]) {
        const ve = vc + o * r.foot;                         // the foot's edge on this side
        // the shoulder: cast into the sleeper, 3.5 cm over it, weathered grey iron
        g.box(uc - 0.05, seat - 0.01, ve + o * 0.004, uc + 0.04, seat + 0.035, ve + o * 0.06, 0x6e6a64, uc, PART.iron, 0);
        // the e-clip (a 19 mm rod bent into an "e" lying on its side; n03, n08): its centre leg driven into the shoulder
        // along the rail, the front arch up and over, the toe on the foot (on an insulator), the heel arm back over
        // the shoulder; points as (along, in over the foot from its edge, up)
        const W = seat + 0.01 + r.footEdge;
        const e: P3[] = [[-0.06, -0.035, seat + 0.022], [0.045, -0.035, seat + 0.022], [0.068, -0.03, seat + 0.038], [0.07, -0.012, seat + 0.056],
          [0.048, 0.004, W + 0.016], [0.015, 0.012, W + 0.008], [-0.012, 0.006, W + 0.013], [-0.038, -0.008, seat + 0.052], [-0.052, -0.03, seat + 0.046]];
        g.bar(e.map(([a, b, h]) => [uc + a, h, ve - o * b] as P3), 0.0095, 4, 0x3d4652, uc, 0);
        g.box(uc, W, ve + o * 0.004, uc + 0.035, W + 0.005, ve - o * 0.02, 0x2b2c2e, uc, PART.rubber, 0);
      }
    }
  }
  return g;
}

/** the old line's piece: one 60 ft length of 80 lb rail each side, jointed in its middle with fishplates (a 6 mm gap),
 *  on 26 sleepers, steel or hardwood */
function oldPiece(lod: number): Geo {
  const g = new Geo(), r = R80, gauge = 1.067, { P, n } = OLD, sp = P / n, J = P / 2, gap = 0.003;
  const du = lod === 0 ? sp : lod === 1 ? 2.4 : 4.8;
  rails(g, r, gauge, lod, 0, J - gap, du);
  rails(g, r, gauge, lod, J + gap, P, du);
  if (lod === 2) return g;
  const seat = RAIL_TOP - r.h;                              // straight on the sleeper: no base plates
  const TIMBER = 0x6b6152, STEEL = 0x4e3a2c;              // (weathered grey-brown hardwood; rust-brown steel: c03, c04)
  for (let j = 0; j < n; j++) {
    const uc = (j + 0.5) * sp;
    // hardwood: 1.98 x 0.254, 0.127 deep (5 cm of it in the ballast)
    g.box(uc - 0.127, seat - 0.127, -0.99, uc + 0.127, seat, 0.99, TIMBER, uc, PART.timber, 2);
    // steel trough: a flat top 0.2 wide sloping down to 0.26 at its feet, its ends spade-shaped (here square)
    const tw = 0.1, bw = 0.13, d = 0.1;
    g.quad([uc - tw, seat, -1.0], [uc + tw, seat, -1.0], [uc + tw, seat, 1.0], [uc - tw, seat, 1.0], [0, 1, 0], STEEL, uc, PART.steelSl, 1);
    for (const s of [-1, 1]) {
      g.quad([uc + s * tw, seat, -1.0], [uc + s * bw, seat - d, -1.0], [uc + s * bw, seat - d, 1.0], [uc + s * tw, seat, 1.0], [s, 0.4, 0], STEEL, uc, PART.steelSl, 1);
      g.quad([uc - tw, seat, s], [uc + tw, seat, s], [uc + bw, seat - d, s * 1.03], [uc - bw, seat - d, s * 1.03], [0, 0.3, s], STEEL, uc, PART.steelSl, 1);
    }
    if (lod === 1) continue;
    for (const side of [-1, 1]) {
      const vc = side * (gauge / 2 + r.head);
      for (const o of [-1, 1]) {
        const ve = vc + o * r.foot;
        // steel: a key in each jaw (a wedge of spring steel along the foot)
        g.box(uc - 0.06, seat, ve + o * 0.002, uc + 0.06, seat + r.footEdge + 0.018, ve + o * 0.032, 0x3e342c, uc, PART.fast, 1);
        // hardwood: two dog spikes each side, their heads over the foot's edge
        for (const a of [-0.05, 0.05]) g.box(uc + a - 0.012, seat, ve - o * 0.008, uc + a + 0.012, seat + r.footEdge + 0.02, ve + o * 0.02, 0x2f2924, uc, PART.fast, 2);
      }
    }
  }
  if (lod === 0) {
    // the joint: a fishplate on each side of each rail's web, four bolts through (heads inside the gauge, nuts outside)
    for (const side of [-1, 1]) {
      const vc = side * (gauge / 2 + r.head), wF = RAIL_TOP - r.h;
      for (const o of [-1, 1]) {
        const vw = vc + o * r.web;
        g.box(J - 0.23, wF + r.footTop + 0.006, vw + o * 0.001, J + 0.23, wF + r.headUnder - 0.004, vw + o * 0.021, 0x4a3a2e, J, PART.plate, 0);
        for (const a of [-0.165, -0.06, 0.06, 0.165]) g.hex(J + a, wF + (r.footTop + r.headUnder) / 2, vw + o * 0.021, 0.016, 0.018, o, 0x3a3029, J, 0);
      }
    }
  }
  return g;
}

// --------------------------------------------------------------------------------------------- the material
const VERT_PARS = /* glsl */ `
  uniform highp sampler2D uTrack;
  attribute vec4 aS;
  attribute vec4 iLine;   // the row's first texel, the piece's start along the row (m), the row's samples, the step (m)
  attribute vec4 iOrg;    // the row's origin from the mesh's (x, y in the map's axes), the line's end along the row, the piece's seed
  attribute vec4 iLook;   // kind (0 new, 1 old open, 2 old buried), the heads' polish, the steel sleepers' share, the gone ones'
  varying vec4 vTk;       // part, band coordinate, the element's random, kind
  varying vec2 vTg;       // along the element from its middle, across the track (m)
  varying vec3 vPW;
  uint tkHash(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
  vec4 tkTexel(float i) {
    int k = int(iLine.x) + int(clamp(i, 0.0, iLine.z - 1.0));
    return texelFetch(uTrack, ivec2(k & 255, k >> 8), 0);
  }
  vec3 tkAt(float i) { return tkTexel(i).xyz; }
  // how far s is into a stretch the road worker leaves out (m; negative outside one)
  float tkGap(float s) {
    float f = clamp(s / iLine.w, 0.0, iLine.z - 1.001), i = floor(f);
    return mix(tkTexel(i).w, tkTexel(i + 1.0).w, f - i);
  }
  // the line at s (m along the row): its point (map x, map y, height) and its tangent, by Catmull-Rom
  void tkSpline(float s, out vec3 P, out vec3 T) {
    float f = clamp(s / iLine.w, 0.0, iLine.z - 1.001);
    float i = floor(f), t = f - i;
    vec3 p1 = tkAt(i), p2 = tkAt(i + 1.0);
    vec3 p0 = i < 0.5 ? 2.0 * p1 - p2 : tkAt(i - 1.0);
    vec3 p3 = i + 2.0 > iLine.z - 0.5 ? 2.0 * p2 - p1 : tkAt(i + 2.0);
    vec3 a = p0 - p1, c = p2 - p1, d = p3 - p1;    // (small numbers: p1 stays out of the sums)
    vec3 k1 = 0.5 * (c - a), k2 = 0.5 * (2.0 * a + 4.0 * c - d), k3 = 0.5 * (-a - 3.0 * c + d);
    P = p1 + ((k3 * t + k2) * t + k1) * t;
    T = (3.0 * k3 * t + 2.0 * k2) * t + k1;
  }`;

const VERT_MAIN = /* glsl */ `
  vec3 tkPos, tkNrm;
  {
    float uc = aS.x;
    float part = aS.y, variant = aS.z;
    // the element's own random (a sleeper, its fastenings and keys share it: one per sleeper's middle along the line)
    uint sd = tkHash(uint(iOrg.w) * 128u + uint(floor(uc * 4.0)));     // (uc * 4 < 74: no two pieces share one)
    float r0 = float(sd & 0xffffu) / 65535.0, r1 = float(sd >> 16) / 65535.0;
    // the old line's mix: gone, steel or hardwood
    bool gone = r0 < iLook.w;
    bool steel = !gone && (r0 - iLook.w) / max(1e-3, 1.0 - iLook.w) < iLook.z;
    bool show = variant < 0.5 || (variant < 1.5 ? steel : (variant < 2.5 ? (!gone && !steel) : !gone));
    float sMid = iLine.y + uc;
    // (a sleeper and what is on it clear of the gap by its half width and a little; a rail's length by its middle)
    show = show && sMid < iOrg.z && sMid > 0.0 && tkGap(sMid) < (part < 1.5 ? 0.0 : -0.3);
    vec3 lp = position;
    // the old line's sleepers a little out of square and off their spacing (what sits on them goes with them)
    if (variant > 0.5 && iLook.x > 0.5) {
      float a = (r1 - 0.5) * 0.04, du = lp.x - uc;
      lp.x = uc + (r1 - 0.5) * 0.05 + du - a * lp.z;
      lp.z += a * du;
    }
    vec3 P, T;
    tkSpline(show ? iLine.y + lp.x : sMid, P, T);
    // the frame: along (in three's axes), right of the way (level), up
    vec3 t3 = normalize(vec3(T.x, T.z, -T.y));
    vec3 r3 = normalize(vec3(-t3.z, 0.0, t3.x));
    vec3 u3 = cross(r3, t3);
    vec3 base = vec3(P.x + iOrg.x, P.z, -(P.y + iOrg.y));
    tkPos = show ? base + u3 * lp.y + r3 * lp.z : base;
    tkNrm = t3 * normal.x + u3 * normal.y + r3 * normal.z;
    vTk = vec4(part, aS.w, r1, iLook.x + 4.0 * iLook.y);
    vTg = vec2(lp.x - uc, lp.z);
  }`;

const FRAG_PARS = /* glsl */ `
  uniform sampler2D uTkNoise;
  varying vec4 vTk;
  varying vec2 vTg;
  varying vec3 vPW;`;

// after the colour: the part's look (two noise reads at incommensurate scales, so no period shows)
const FRAG_LOOK = /* glsl */ `
  float tkPart = floor(vTk.x + 0.5);
  float tkFw = fwidth(vTg.x) * 41.4;          // (the grain's periods a pixel, taken before the branches)
  float tkKind = mod(vTk.w, 4.0), tkBand = floor(vTk.w / 4.0 + 0.001) / 255.0;
  // (tiles of 20 m and 4.8 m, cells of 31 and 7.5 cm: no finer, the texture has no mips)
  vec4 tn = textureLod(uTkNoise, vPW.xz * 0.05 + vPW.y * 0.013, 0.0);
  vec4 tm = textureLod(uTkNoise, vPW.xz * 0.21 + vec2(0.31, 0.77), 0.0);
  float tkN = tn.r * 0.6 + tm.g * 0.4;
  float tkRough = 0.85, tkMetal = 0.0;
  if (tkPart < 0.5) {
    // the head's top: the running band polished bright where the trains run, rust and dark oxide beside it
    float b = tkBand * (1.0 - smoothstep(0.55, 0.9, abs(vTk.y))) * (0.75 + 0.25 * tm.b);
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.75 + 0.5 * tkN), vec3(0.46, 0.46, 0.48), b);
    // (half metal: the environment is the sky alone, so a mirror steel reflects a sky darker than the sunlit ballast
    // round it; the photos show the band brighter than the ballast)
    tkMetal = mix(0.0, 0.6, b); tkRough = mix(0.8, 0.35, b);
  } else if (tkPart < 1.5) {
    diffuseColor.rgb *= 0.7 + 0.6 * tkN; tkRough = 0.85;
  } else if (tkPart < 2.5) {
    // concrete: its own shade a sleeper; mottling and pores at 0.5 m and 0.12 m (held until a texel is a pixel); grime
    // along its edges from the ballast, darker towards the ends; rust run off the rails and clips round each seat
    vec2 cq = vec2(vTg.x + vTk.z * 7.3, vTg.y + vTk.z * 3.1);
    float cf = 1.0 - smoothstep(0.004, 0.012, fwidth(vTg.y));
    float cm = (textureLod(uTkNoise, cq * 2.0, 0.0).b - 0.5) * 0.22 + (textureLod(uTkNoise, cq * 8.3, 0.0).a - 0.5) * 0.18 * cf;
    float edge = smoothstep(0.075, 0.125, abs(vTg.x)) * 0.18 + smoothstep(0.9, 1.3, abs(vTg.y)) * 0.12;
    float seat = exp(-pow((abs(vTg.y) - 0.79) / 0.16, 2.0)) * (0.5 + tn.a) * 0.35;
    diffuseColor.rgb *= (0.88 + 0.16 * vTk.z) * (1.0 + cm) * (1.0 - edge);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.6, 0.45), seat);
    tkRough = 0.93;
  } else if (tkPart < 3.5) {
    // weathered hardwood: grain along the sleeper, checks, its own shade
    // (the grain's waves bent by the noise along the sleeper, so no two lines run parallel; a few dark checks)
    // (the bend a few times over the sleeper's 2 m, a centimetre or two each way: wood, not a printed wave)
    float gw = textureLod(uTkNoise, vec2(vTg.y * 0.07 + vTk.z, vTk.z * 3.0), 0.0).r;
    float grain = sin(vTg.x * 260.0 + gw * 6.0 + vTk.z * 20.0) * (1.0 - smoothstep(0.25, 0.6, tkFw));
    float check = smoothstep(0.95, 0.995, sin(vTg.x * 61.0 + gw * 3.0 + vTk.z * 9.0) * 0.5 + 0.5) * (1.0 - smoothstep(0.1, 0.4, tkFw));
    diffuseColor.rgb *= (0.75 + 0.45 * vTk.z) * (0.9 + 0.1 * grain) * (0.85 + 0.3 * tkN) * (1.0 - 0.45 * check);
    tkRough = 0.9;
  } else if (tkPart < 4.5) {
    diffuseColor.rgb *= (0.7 + 0.5 * vTk.z) * (0.65 + 0.7 * tkN); tkRough = 0.85;
  } else if (tkPart < 5.5) {
    diffuseColor.rgb *= 0.8 + 0.4 * tkN; tkRough = 0.6; tkMetal = 0.15;
  } else if (tkPart < 6.5) {
    tkRough = 0.95;
  } else if (tkPart < 7.5) {
    diffuseColor.rgb *= 0.7 + 0.6 * tkN; tkRough = 0.8;
  } else {
    diffuseColor.rgb *= 0.85 + 0.3 * tkN; tkRough = 0.85;
  }`;

function trackMaterial(shared: SharedUniforms, track: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTrack: { value: track }, uTkNoise: { value: wearNoiseTexture() }, uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <beginnormal_vertex>', `${VERT_MAIN}\nvec3 objectNormal = tkNrm;\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(1.0, 0.0, 0.0);\n#endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = tkPos;\nvPW = (modelMatrix * vec4(tkPos, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uNight;\n${FRAG_PARS}\n${STREETLIGHT_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_LOOK}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = tkRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = tkMetal;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'rail-track';
  return m;
}

// --------------------------------------------------------------------------------------------- the system
/** a model drawn for the pieces at one level of one kind: its instance arrays, preallocated */
class Batch {
  readonly mesh: THREE.Mesh;
  readonly attrs: THREE.InstancedBufferAttribute[];
  count = 0;
  constructor(scene: THREE.Scene, geo: Geo, mat: THREE.Material, name: string) {
    const g = geo.geometry();
    this.attrs = [0, 1, 2].map(() => new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4));
    for (const a of this.attrs) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iLine', this.attrs[0]); g.setAttribute('iOrg', this.attrs[1]); g.setAttribute('iLook', this.attrs[2]);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;      // (the pieces spread round the camera: the vertex shader places them)
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
    memory.add('track', geo.bytes + CAP * 48);
    scene.add(this.mesh);
  }
  /** the worker's arrays (CAP x 4 each, as the attributes' own) in place of the attributes' arrays, the first `count`
   *  sent; the arrays they replace into `back`, for the worker to write the next pick into */
  take(bufs: Float32Array[], o: number, count: number, ox: number, oy: number, back: Float32Array[]): void {
    const g = this.mesh.geometry as THREE.InstancedBufferGeometry;
    for (let i = 0; i < 3; i++) {
      const a = this.attrs[i];
      back.push(a.array as Float32Array);
      a.array = bufs[o + i];
      a.clearUpdateRanges();
      if (count) { a.addUpdateRange(0, count * 4); a.needsUpdate = true; }
    }
    this.count = count;
    g.instanceCount = count;
    this.mesh.visible = count > 0;
    if (!count) return;
    this.mesh.position.set(ox, 0, -oy);
    this.mesh.updateMatrix();
    this.mesh.updateMatrixWorld();
  }
}

export class Track {
  private worker: Worker | null = null;
  private tex: THREE.DataTexture | null = null;
  /** a row's upload: a view of the worker's bytes (src/rail/trackPick.ts ROW x 4 floats) */
  private readonly stage = new THREE.DataTexture(new Float32Array(ROW * 4), ROW, 1, THREE.RGBAFormat, THREE.FloatType);
  private readonly at = new THREE.Vector2();
  private batches: Batch[] = [];       // [kind new|old][lod 0..2]
  private mat: THREE.MeshStandardMaterial | null = null;
  private lastX = 1e18; private lastY = 1e18; private lastZ = 1e18;
  /** a pick asked for and not yet in */
  private asked = false;
  /** the attributes' arrays the last pick replaced, sent back with the next camera */
  private back: Float32Array[] = [];
  private rowsIn = 0;
  private ready = false;
  /** the main thread's own time on the track (ms, summed) and the picks taken: the stats' meter */
  private mainMs = 0; private picks = 0;

  constructor(private readonly scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly renderer: THREE.WebGLRenderer,
    private readonly near: number, private readonly mid: number, private readonly far: number,
    private readonly terrain: TerrainData, private readonly crossings = false) {}

  /** the worker started, the file read and laid out there; the texture and the batches made here */
  async load(): Promise<void> {
    const w = this.worker = new Worker(new URL('../workers/track.worker.ts', import.meta.url), { type: 'module', name: 'track' });
    const rows = await new Promise<number>((resolve, reject) => {
      w.onmessage = (e: MessageEvent<TrackOut>) => {
        if (e.data.type === 'ready') resolve(e.data.rows);
        else if (e.data.type === 'error') reject(new Error(e.data.message));
      };
      w.onerror = (e) => reject(new Error(e.message));
      const init: TrackIn = { type: 'init', url: new URL(`${DATA_ROOT}rail/track.json`, location.href).href, terrain: this.terrain,
        near: this.near, mid: this.mid, far: this.far,
        ...(this.crossings ? { crossings: new URL(`${DATA_ROOT}rail/crossings.json`, location.href).href } : {}) };
      w.postMessage(init);
    });
    // the texture: a row a stretch, filled as the worker sends it
    const H = Math.max(1, rows);
    this.tex = new THREE.DataTexture(new Float32Array(ROW * H * 4), ROW, H, THREE.RGBAFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter;
    this.tex.generateMipmaps = false;
    this.tex.needsUpdate = true;
    this.stage.minFilter = this.stage.magFilter = THREE.NearestFilter;
    this.stage.generateMipmaps = false;
    memory.add('track', ROW * H * 16);
    this.mat = trackMaterial(this.shared, this.tex);
    const names = ['track_new', 'track_old'];
    for (const [kind, make] of [[0, newPiece], [1, oldPiece]] as const) {
      for (let lod = 0; lod < 3; lod++) this.batches[kind * 3 + lod] = new Batch(this.scene, make(lod), this.mat!, `${names[kind]}${lod}`);
    }
    w.onmessage = (e: MessageEvent<TrackOut>) => this.got(e.data);
    w.onerror = (e) => console.error('track worker', e.message);
    this.ready = true;
  }

  /** a road chunk's ground laid flat under its roads, as it now is (null: gone): the worker takes the rows over it again */
  bed(ci: number, cj: number, tile: Float32Array | null): void {
    this.worker?.postMessage({ type: 'bed', ci, cj, tile: tile ? tile.slice() : null } satisfies TrackIn);
  }

  /** the camera, to the worker when it has moved 4 m and the pick before is in */
  update(cam: THREE.Vector3, agl: number): void {
    if (!this.ready || this.asked) return;
    const cx = cam.x, cy = -cam.z, cz = cam.y;
    if (Math.abs(cx - this.lastX) < 4 && Math.abs(cy - this.lastY) < 4 && Math.abs(cz - this.lastZ) < 4) return;
    const t0 = performance.now();
    this.lastX = cx; this.lastY = cy; this.lastZ = cz;
    this.asked = true;
    const back = this.back;
    this.back = [];
    this.worker!.postMessage({ type: 'cam', x: cx, y: cy, z: cz, agl, back } satisfies TrackIn, back.map((b) => b.buffer));
    this.mainMs += performance.now() - t0;
  }

  private got(m: TrackOut): void {
    const t0 = performance.now();
    if (m.type === 'pick') {
      if (m.data) this.upload(m.rows, m.data);
      for (let b = 0; b < BATCHES; b++) this.batches[b].take(m.bufs, b * 3, m.counts[b], m.ox, m.oy, this.back);
      this.asked = false;
      this.picks++;
    } else if (m.type === 'rows') this.upload(m.rows, m.data);
    else if (m.type === 'error') { console.error('track worker', m.message); this.asked = false; }
    this.mainMs += performance.now() - t0;
  }

  /** rows' bytes into the texture's rows, one sub-upload a row */
  private upload(rows: number[], data: Float32Array): void {
    const img = this.stage.image as { data: Float32Array; width: number; height: number };
    for (let k = 0; k < rows.length; k++) {
      img.data = data.subarray(k * ROW * 4, (k + 1) * ROW * 4);
      this.renderer.copyTextureToTexture(this.stage, this.tex!, null, this.at.set(0, rows[k]));
    }
    this.rowsIn += rows.length;
  }

  /** what is drawn: pieces at each level, rows sent, picks taken, the main thread's time on the track so far (ms; its
   *  WebGL calls are three's, at the next render) */
  stats(): { pieces: number[]; rowsFilled: number; picks: number; mainMs: number } {
    return { pieces: this.batches.map((b) => b.count), rowsFilled: this.rowsIn, picks: this.picks, mainMs: Math.round(this.mainMs * 1000) / 1000 };
  }
}
