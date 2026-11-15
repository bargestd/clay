// Compound gates' models (Kobina, 24 Oct 2026: "the gates you made are crap (they look like walls) ... let's make gate
// variations too"; 6 Nov 2026, fifteen of Accra's gates from Street View: "the container style corrugation, the bevel
// plates, the double and single gable tops, arch tops, the single gate option (stand alone or inset), also gate width
// settings, and color ways. sliding or hinge options"). A gate's look (src/render/kit/gateLook.ts: body, top, crest,
// leaves, door, sliding) is built at the gate's own width and height, so plates, ribs and points are counted to fit
// rather than stretched, at three levels:
//   0 near: the street face's relief (raised plates, corrugation both sides), the frame, crest, hinges, locks, handles,
//     wheels and track
//   1 mid:  the relief on the street face only, a simpler crest, no small hardware, no ornament under ~2 px
//   2 far:  each leaf's outline in its paint, the bands' rails in the trim, nothing else
// Built in a generation worker (src/workers/gen.worker.ts `gateModel`) and drawn by src/render/gates.ts in one batched
// draw. The piers are the walls job's, in their wall's render (src/gen/walls.ts); a globe lamp on top of some is a model
// of its own here. Metres, Y up, the gate's street face towards -Z, its opening's middle at x = 0, standing on y = 0;
// the painted parts carry PAINTED in the metal byte (the instance's paint), the trim TRIM (its second colour).
import * as THREE from 'three';
import { Kit, L, at, type Surf } from './build';
import { BESIDE_W, PIER_W, besideSide, leafSpan, topRise, unpackLook, type GateLook } from './gateLook';

export { PIER_W, PIER_TOP } from './gateLook';
/** the metal byte of the surfaces in the gate's own colour, and in its trim colour */
export const PAINTED = 245, TRIM = 244;

// (flat sheet in smooth paint, the kit's moulded plastic wholly painted: the painted steel's scan is chipped all over,
// white scratches across a whole leaf; the frames, bars and the corrugation in the painted sheet's scan, its chips
// specks)
const SHEET: Surf = { layer: L.plastic, paint: 1, tint: 0xffffff, metal: PAINTED / 255 };
const STEEL: Surf = { layer: L.sheetPainted, paint: 1, tint: 0xffffff, metal: PAINTED / 255 };
const TRIMS: Surf = { layer: L.sheetPainted, paint: 1, tint: 0xffffff, metal: TRIM / 255 };
const TRIMFLAT: Surf = { layer: L.plastic, paint: 1, tint: 0xffffff, metal: TRIM / 255 };
const GALV: Surf = { layer: L.galvanised, metal: 0.85 };
const BLACK: Surf = { layer: L.steelPaint, paint: 1, tint: 0x1a1a1c, metal: 0.6 };
const TIMBER: Surf = { layer: L.timber, paint: 0, tint: 0xffd2a8 };
const LAMP: Surf = { layer: L.plastic, paint: 0, tint: 0xfff3d8, glow: 1 };

type P = [number, number];
type Top = (x: number) => number;

/** what a model is being built at, shared by the pieces; `crest` the look's (bodies with strips carry it up them) */
interface Ctx { k: Kit; lod: number; near: boolean; z: number; crest: number; tris: Map<Surf, number[]> }
/** the sheet's thickness, the gap under the leaves, how far behind the wall's line a sliding leaf runs (m) */
const TH = 0.012, Y0 = 0.05;
export const SLIDE_Z = 0.27;

// ------------------------------------------------------------------ pieces
/** a square tube between two points in the gate's plane (a four-sided prism: 8 triangles, no ends), `t` across */
function sq(c: Ctx, ax: number, ay: number, bx: number, by: number, t: number, s: Surf, dz = 0): void {
  const len = Math.hypot(bx - ax, by - ay);
  if (len < 0.005) return;
  const m = new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, c.z + dz),
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(bx - ax, by - ay, 0).normalize())
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4)), new THREE.Vector3(1, 1, 1));
  c.k.add(new THREE.CylinderGeometry(t * 0.7071, t * 0.7071, len, 4, 1, true), m, s, { su: t * 4, sv: len });
}
/** a flat bar (`w` across the face, `d` deep) between two points, its middle `dz` off the gate's plane */
function flat(c: Ctx, ax: number, ay: number, bx: number, by: number, w: number, d: number, s: Surf, dz: number): void {
  const len = Math.hypot(bx - ax, by - ay);
  if (len < 0.005) return;
  c.k.boxM(at((ax + bx) / 2, (ay + by) / 2, c.z + dz, 0, 0, Math.atan2(by - ay, bx - ax) - Math.PI / 2), w, len, d, s);
}
/** a triangle into the surface's list, turned to face `want` */
function tri(c: Ctx, s: Surf, a: number[], b: number[], d: number[], want: number[]): void {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  if (nx * nx + ny * ny + nz * nz < 1e-12) return;
  let l = c.tris.get(s);
  if (!l) c.tris.set(s, (l = []));
  if (nx * want[0] + ny * want[1] + nz * want[2] >= 0) l.push(...a, ...b, ...d); else l.push(...a, ...d, ...b);
}
const quad = (c: Ctx, s: Surf, a: number[], b: number[], d: number[], e: number[], want: number[]) => { tri(c, s, a, b, d, want); tri(c, s, a, d, e, want); };

/** a convex polygon (counter-clockwise) moved in by `d` on every side */
function inset(pts: P[], d: number): P[] {
  const n = pts.length, lines: [number, number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[i], [qx, qy] = pts[(i + 1) % n], dx = qx - px, dy = qy - py, l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l;
    lines.push([px + nx * d, py + ny * d, dx, dy]);
  }
  return lines.map((a, i) => {
    const b = lines[(i + n - 1) % n], den = b[2] * a[3] - b[3] * a[2];
    if (Math.abs(den) < 1e-9) return [a[0], a[1]] as P;
    const t = ((a[0] - b[0]) * a[3] - (a[1] - b[1]) * a[2]) / den;
    return [b[0] + b[2] * t, b[1] + b[3] * t] as P;
  });
}
/** points along the top between x0 and x1 (both ends; more where it bends) */
function along(top: Top, x0: number, x1: number, shaped: boolean, step = 0.12): P[] {
  const n = shaped ? Math.max(2, Math.ceil((x1 - x0) / step)) : 1, out: P[] = [];
  for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; out.push([x, top(x)]); }
  return out;
}

/**
 * A raised (pressed) plate on the street face: `outer` on the sheet, `inner` stood `depth` proud (the same count of
 * points, counter-clockwise; points of `inner` may meet: a hip's ridge, a pyramid's point). On the back with `back`.
 */
function raised(c: Ctx, outer: P[], inner: P[], depth: number, s: Surf, back = false): void {
  for (const f of back ? [-1, 1] : [-1]) {
    const z0 = c.z + f * TH / 2, z1 = z0 + f * depth, n = outer.length;
    let cx = 0, cy = 0;
    for (const [x, y] of outer) { cx += x / n; cy += y / n; }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, o0 = outer[i], o1 = outer[j], i0 = inner[i], i1 = inner[j];
      const mx = (o0[0] + o1[0]) / 2 - cx, my = (o0[1] + o1[1]) / 2 - cy;
      quad(c, s, [o0[0], o0[1], z0], [o1[0], o1[1], z0], [i1[0], i1[1], z1], [i0[0], i0[1], z1], [mx, my, f * 0.3]);
    }
    for (let i = 1; i + 1 < n; i++) tri(c, s, [inner[0][0], inner[0][1], z1], [inner[i][0], inner[i][1], z1], [inner[i + 1][0], inner[i + 1][1], z1], [0, 0, f]);
  }
}
/** a rectangle's (or a quadrilateral under a slanted top's) plate: bevelled, a pyramid (X), or hipped */
function plate(c: Ctx, o: P[], kind: 'bevel' | 'x' | 'hip', depth: number, s: Surf): void {
  const w = Math.min(o[1][0] - o[0][0], o[2][0] - o[3][0]), h = Math.min(o[3][1] - o[0][1], o[2][1] - o[1][1]);
  if (w < 0.06 || h < 0.06) return;
  if (kind === 'bevel') { raised(c, o, inset(o, Math.min(0.045, 0.16 * Math.min(w, h))), depth, s); return; }
  const cx = (o[0][0] + o[1][0] + o[2][0] + o[3][0]) / 4, cy = (o[0][1] + o[1][1] + o[2][1] + o[3][1]) / 4;
  const half = kind === 'hip' ? Math.max(0, (w - h) / 2) : 0;
  const a: P = [cx - half, cy], b: P = [cx + half, cy];
  raised(c, o, [a, b, b, a], depth, s);
}
/** a sheet from y0 up to the top between x0 and x1 (both faces, its edges) */
function sheet(c: Ctx, x0: number, x1: number, y0: number, top: Top, shaped: boolean, s: Surf = SHEET, th = TH, dz = 0): void {
  if (x1 - x0 < 0.02) return;
  const up = along(top, x0, x1, shaped).reverse();
  if (up.every(([, y]) => y - y0 < 0.02)) return;
  c.k.extrude([[x0, y0], [x1, y0], ...up], th, at(0, 0, c.z + dz - th / 2), s);
}
/**
 * Corrugated sheet between x0 and x1, from y0 up to the top: `pitch` a rib, `depth` front to back; container profile
 * (a wide flat crest and valley, short slopes) or fine ribbing. The back face too at the near level.
 */
function corrugate(c: Ctx, x0: number, x1: number, y0: number, top: Top, pitch: number, depth: number, s: Surf): void {
  const n = Math.max(2, Math.round((x1 - x0) / pitch)), p = (x1 - x0) / n, xs: number[] = [], zs: number[] = [];
  for (let i = 0; i < n; i++) {
    const b = x0 + i * p;
    for (const [f, d] of [[0, -1], [0.35, -1], [0.5, 1], [0.85, 1]] as const) { xs.push(b + f * p); zs.push(d * depth / 2); }
  }
  xs.push(x1); zs.push(-depth / 2);
  for (const f of c.near ? [-1, 1] : [-1]) {
    const off = f > 0 ? TH * 0.5 : 0;
    for (let i = 0; i + 1 < xs.length; i++) {
      const xa = xs[i], xb = xs[i + 1], za = c.z + zs[i] + off, zb = c.z + zs[i + 1] + off;
      quad(c, s, [xa, y0, za], [xb, y0, zb], [xb, top(xb), zb], [xa, top(xa), za], [0, 0, f]);
    }
  }
  // (from behind at the mid level: a flat sheet behind the valleys)
  if (!c.near) sheet(c, x0, x1, y0, top, true, s, 0.004, depth / 2 + 0.004);
}
/** a horizontal rail across x0..x1 at y */
const rail = (c: Ctx, x0: number, x1: number, y: number, t: number, s: Surf = STEEL) => sq(c, x0, y, x1, y, t, s);
/** a ring standing in the gate's plane, its middle at (x, y), on the street face */
function ring(c: Ctx, x: number, y: number, r: number, t: number, s: Surf, dz = -0.01): void {
  c.k.add(new THREE.TorusGeometry(r, t, c.near ? 4 : 3, c.near ? 12 : 6), at(x, y, c.z + dz), s);
}
/** a C scroll of flat bar: a spiral from (x, y) turning `turns` times outwards, `r` at its end, mirrored with sx = -1 */
function scroll(c: Ctx, x: number, y: number, r: number, a0: number, sx: number, sy: number, s: Surf): void {
  if (c.lod > 1) return;
  const pts: THREE.Vector3[] = [], n = c.near ? 10 : 6;
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = a0 + u * Math.PI * 1.6, rr = r * (0.3 + 0.7 * u);
    pts.push(new THREE.Vector3(x + sx * Math.cos(a) * rr, y + sy * Math.sin(a) * rr, c.z - 0.012));
  }
  c.k.tube(pts, 0.009, 3, s, n * 2);
}
/** a hinge's knuckles on a leaf's edge at x */
function hinges(c: Ctx, x: number, h: number): void {
  if (c.near) for (const y of [0.32, h - 0.35]) c.k.cyl(x, y, c.z, 0.022, 0.022, 0.14, 6, GALV);
}
/** a lock box and its handles at x, `y` up */
function lock(c: Ctx, x: number, y = 0.98): void {
  if (c.lod > 1) return;
  c.k.box(x, y, c.z, 0.12, 0.2, 0.09, BLACK);
  if (c.near) for (const z of [-0.06, 0.06]) c.k.box(x, y + 0.04, c.z + z, 0.11, 0.022, 0.03, GALV);
}

// ------------------------------------------------------------------ crests
/** what stands on the top between x0 and x1 */
function crest(c: Ctx, kind: number, x0: number, x1: number, top: Top, s: Surf): void {
  if (!kind || c.lod > 1) return;
  const every = [0, 0.12, 0.26, 0.3, 0.1, 0.12][kind], n = Math.max(1, Math.round((x1 - x0) / every));
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) / n) * (x1 - x0), y = top(x);
    switch (kind) {
      case 1: sq(c, x, y, x, y + 0.24, 0.018, s); break;
      case 2: {
        // a spear: a rod, a collar, a barbed head (a flat arrowhead with its two side barbs, as in pictures 2 and 14)
        sq(c, x, y, x, y + 0.2, 0.018, s);
        if (c.near) c.k.extrude([[0, 0], [0.035, 0.03], [0.012, 0.02], [0.022, 0.08], [0, 0.13], [-0.022, 0.08], [-0.012, 0.02], [-0.035, 0.03]], 0.01, at(x, y + 0.17, c.z - 0.005), s);
        else c.k.add(new THREE.ConeGeometry(0.03, 0.11, 4, 1, true), at(x, y + 0.255, c.z, 0, Math.PI / 4), s);
        break;
      }
      case 3: {
        // a cross on a rod (picture 10)
        sq(c, x, y, x, y + 0.15, 0.016, s);
        c.k.box(x, y + 0.15, c.z, 0.02, 0.13, 0.016, s);
        c.k.box(x, y + 0.22, c.z, 0.1, 0.02, 0.016, s);
        break;
      }
      case 4: {
        // thin spikes close together (pictures 5 and 13)
        sq(c, x, y, x, y + 0.08, 0.01, s);
        c.k.add(new THREE.ConeGeometry(0.008, 0.06, 4, 1, true), at(x, y + 0.11, c.z), s);
        break;
      }
      default: {
        // curls: loops of flat bar on the top rail (picture 15)
        c.k.add(new THREE.TorusGeometry(0.045, 0.006, 3, c.near ? 8 : 5), at(x, y + 0.045, c.z), s);
      }
    }
  }
}

// ------------------------------------------------------------------ bodies
/** what fills a leaf's frame: x0..x1, from y0 up to the top (the frame inside), `h` the shoulder (the leaves' height
 *  at the piers, under any shaped top) */
interface Region { x0: number; x1: number; y0: number; top: Top; shaped: boolean; h: number }

/** a band of plates across a region between y0 and y1 (y1 under the top if the top comes lower) */
function plateBand(c: Ctx, r: Region, y0: number, y1: number | null, cols: number, kind: 'bevel' | 'x' | 'hip', s: Surf, gap = 0.03): void {
  const w = (r.x1 - r.x0) / cols;
  for (let i = 0; i < cols; i++) {
    const xa = r.x0 + i * w + gap / 2, xb = r.x0 + (i + 1) * w - gap / 2;
    const ta = y1 ?? r.top(xa) - gap / 2, tb = y1 ?? r.top(xb) - gap / 2;
    if (Math.min(ta, tb) - y0 < 0.1) continue;
    plate(c, [[xa, y0 + gap / 2], [xb, y0 + gap / 2], [xb, tb], [xa, ta]], kind, kind === 'bevel' ? 0.018 : 0.03, s);
  }
}

function body(c: Ctx, b: number, r: Region): void {
  const { x0, x1, y0, top, h } = r, W = x1 - x0, f = c.lod > 1;
  const sub = (a: number, z: number): Region => ({ ...r, x0: a, x1: z });
  const capped = (y: number): Top => (x) => Math.min(y, top(x));
  switch (b) {
    case 0: {
      // bevel plates in a grid of ~0.42 m, a ribbed strip between two groups (pictures 1, 2, 6); the shaped top's
      // crown a plate of its own over each group
      sheet(c, x0, x1, y0, top, r.shaped);
      if (f) return;
      const strip = W > 1.25 ? 0.3 : 0, C = Math.max(1, Math.round((W - strip) / 0.42)), a = Math.floor(C / 2), cw = (W - strip) / C;
      const R = Math.max(2, Math.round((h - y0 - 0.06) / 0.42)), rh = (h - y0 - 0.06) / R;
      const groups: [number, number, number][] = strip && a > 0 ? [[x0, x0 + a * cw, a], [x0 + a * cw + strip, x1, C - a]] : [[x0, x1, C]];
      for (const [ga, gb, n] of groups) {
        for (let row = 0; row < R; row++) plateBand(c, sub(ga, gb), y0 + row * rh, y0 + (row + 1) * rh, n, 'bevel', SHEET);
        if (r.shaped) plateBand(c, sub(ga, gb), h - 0.06, null, 1, 'bevel', SHEET);
      }
      if (strip && a > 0) {
        // the strip: upright channels standing proud (pictures 1, 2, 6), their bars going on up past the top as rods
        // when the gate has a crest
        const sa = x0 + a * cw, ribs = c.near ? 5 : 3;
        for (let i = 0; i < ribs; i++) {
          const x = sa + ((i + 0.5) / ribs) * strip;
          flat(c, x, y0, x, top(x), 0.03, 0.036, STEEL, -TH / 2 - 0.018);
          if (c.crest) sq(c, x, top(x), x, top(x) + 0.34, 0.02, STEEL, -TH / 2 - 0.018);
        }
      }
      return;
    }
    case 1: case 2: {
      // container corrugation between bands of pyramid (X) or hipped plates, rails in the trim (pictures 3, 5, 13)
      const bb = 0.2 * h, tb = h - 0.2 * h, kind = b === 1 ? 'x' : 'hip';
      const cols = Math.max(1, Math.round(W / (b === 1 ? 0.5 : 0.62)));
      sheet(c, x0, x1, y0, capped(y0 + bb), false);
      sheet(c, x0, x1, tb, top, r.shaped);
      if (!f) {
        corrugate(c, x0, x1, y0 + bb, capped(tb), 0.13, 0.026, STEEL);
        plateBand(c, r, y0, y0 + bb, cols, kind, SHEET);
        plateBand(c, r, tb, null, cols, kind, SHEET);
      } else sheet(c, x0, x1, y0 + bb, capped(tb), false, STEEL);
      rail(c, x0, x1, y0 + bb, 0.035, TRIMS); rail(c, x0, x1, tb, 0.035, TRIMS);
      return;
    }
    case 3: {
      // corrugation between plain bands, diamonds on the bands in the trim (picture 15)
      const bb = 0.19 * h, tb = h - 0.19 * h;
      sheet(c, x0, x1, y0, capped(y0 + bb), false);
      sheet(c, x0, x1, tb, top, r.shaped);
      if (!f) {
        corrugate(c, x0, x1, y0 + bb, capped(tb), 0.09, 0.022, STEEL);
        const n = Math.max(1, Math.round(W / 0.42)), dw = W / n;
        for (const [ya, yb] of [[y0, y0 + bb], [tb, Math.min(h, top(x0), top(x1))]]) {
          const ym = (ya + yb) / 2, hh = Math.max(0.05, (yb - ya) / 2 - 0.035), hw = Math.min(dw * 0.32, hh * 0.85);
          for (let i = 0; i < n; i++) {
            const xm = x0 + (i + 0.5) * dw;
            raised(c, [[xm, ym - hh], [xm + hw, ym], [xm, ym + hh], [xm - hw, ym]], [[xm, ym - hh + 0.01], [xm + hw - 0.01, ym], [xm, ym + hh - 0.01], [xm - hw + 0.01, ym]], 0.004, TRIMFLAT);
          }
        }
      } else sheet(c, x0, x1, y0 + bb, capped(tb), false, STEEL);
      rail(c, x0, x1, y0 + bb, 0.03); rail(c, x0, x1, tb, 0.03);
      return;
    }
    case 4: {
      // big plates below, fine ribbing, a rolled bolster rail, sloped plates above it (picture 14)
      const bb = 0.3 * h, bol = 0.84 * h, cols = Math.max(1, Math.round(W / 0.75));
      sheet(c, x0, x1, y0, capped(y0 + bb), false);
      sheet(c, x0, x1, bol, top, r.shaped);
      if (!f) {
        corrugate(c, x0, x1, y0 + bb, capped(bol), 0.045, 0.012, STEEL);
        plateBand(c, r, y0, y0 + bb, cols, 'bevel', SHEET);
        plateBand(c, r, bol + 0.06, null, cols, 'bevel', SHEET);
        c.k.rod(at((x0 + x1) / 2, bol + 0.02, c.z - TH / 2 - 0.012, 0, 0, Math.PI / 2), 0.032, W, c.near ? 8 : 5, STEEL);
      } else { sheet(c, x0, x1, y0 + bb, capped(bol), false, STEEL); rail(c, x0, x1, bol + 0.02, 0.06); }
      rail(c, x0, x1, y0 + bb, 0.03);
      return;
    }
    case 5: {
      // flat bars on the sheet, a band of rings between two rails, plates below, scrolls (pictures 10, 11)
      const bb = 0.28 * h, rb = 0.5 * h, rr = 0.05;
      sheet(c, x0, x1, y0, top, r.shaped);
      rail(c, x0, x1, y0 + bb, 0.035);
      if (f) { rail(c, x0, x1, rb, 0.025); rail(c, x0, x1, rb + 2 * rr + 0.03, 0.025); return; }
      plateBand(c, r, y0, y0 + bb, Math.max(1, Math.round(W / 0.65)), 'bevel', SHEET);
      const n = Math.max(2, Math.round(W / 0.13)), sw = W / n;
      for (let i = 1; i < n; i++) {
        const x = x0 + i * sw;
        flat(c, x, y0 + bb, x, top(x), 0.03, 0.012, STEEL, -TH / 2 - 0.006);
      }
      rail(c, x0, x1, rb, 0.025); rail(c, x0, x1, rb + 2 * rr + 0.03, 0.025);
      for (let i = 0; i < n; i++) ring(c, x0 + (i + 0.5) * sw, rb + rr + 0.015, Math.min(rr, sw * 0.42), 0.007, TRIMS);
      const sy = h * 0.76, sx = (x0 + x1) / 2;
      for (const a of [-1, 1]) for (const v of [-1, 1]) scroll(c, sx + a * 0.012, sy + v * 0.07, 0.05, -Math.PI / 2, a, v, TRIMS);
      sq(c, sx, sy - 0.16, sx, sy + 0.16, 0.012, TRIMS, -0.012);
      return;
    }
    case 6: {
      // louvred bands, a diamond-mesh middle with rings, bars and perforated plaques in the trim (picture 4)
      const lb = 0.24 * h, tb = h - 0.24 * h;
      const louvres = (ya: number, yb: Top) => {
        if (f) { sheet(c, x0, x1, ya, yb, r.shaped, STEEL); return; }
        sheet(c, x0, x1, ya, yb, r.shaped, SHEET, 0.004);
        const n = Math.max(2, Math.round((Math.min(yb(x0), yb(x1)) - ya) / 0.065));
        for (let i = 0; i < n; i++) {
          const y = ya + (i + 0.5) * ((Math.min(yb(x0), yb(x1)) - ya) / n);
          c.k.boxM(at((x0 + x1) / 2, y, c.z - 0.02, -0.5), W, 0.06, 0.006, STEEL);
        }
      };
      louvres(y0, () => y0 + lb);
      louvres(tb, top);
      sheet(c, x0, x1, y0 + lb, () => tb, false);
      rail(c, x0, x1, y0 + lb, 0.035); rail(c, x0, x1, tb, 0.035);
      if (f) return;
      if (c.near) {
        // the mesh: thin flats crossing at 45 degrees, just proud, each cut to the middle band
        const s = 0.11, ya = y0 + lb + 0.03, yb = tb - 0.03, hg = yb - ya;
        for (let d = -hg; d < W; d += s) {
          for (const sgn of [1, -1]) {
            // (x runs over d..d + hg as y runs ya..yb, rising or falling)
            const xa = x0 + d, xb = xa + hg;
            const t0 = Math.max(0, (x0 - xa) / hg), t1 = Math.min(1, (x1 - xa) / hg);
            if (t1 - t0 < 0.02) continue;
            const ya0 = sgn > 0 ? ya + hg * t0 : yb - hg * t0, ya1 = sgn > 0 ? ya + hg * t1 : yb - hg * t1;
            flat(c, xa + (xb - xa) * t0, ya0, xa + (xb - xa) * t1, ya1, 0.01, 0.004, STEEL, -TH / 2 - 0.004);
          }
        }
      }
      // the motifs in the trim, a section ~1.3 m wide each with a stile between: rings, three bars, three plaques in
      // turn by their place along the gate
      const ym = (y0 + lb + tb) / 2, ns = Math.max(1, Math.round(W / 1.3)), sw = W / ns;
      for (let i = 0; i < ns; i++) {
        const sa = x0 + i * sw, sb = sa + sw, xm = (sa + sb) / 2, kind = (Math.abs(Math.round(xm * 1.7)) + i) % 3;
        if (i > 0) sq(c, sa, y0 + lb, sa, tb, 0.04, STEEL, -0.008);
        if (kind === 0 && sw > 0.6) { for (const rr of [0.2, 0.14]) ring(c, xm, ym, rr, 0.01, TRIMS, -0.016); ring(c, xm, ym, 0.04, 0.01, TRIMS, -0.016); sq(c, xm + 0.2, ym, xm + 0.33, ym, 0.02, TRIMS, -0.016); }
        else if (kind === 1) for (const dy of [-0.12, 0, 0.12]) sq(c, sa + 0.1, ym + dy, sb - 0.1 - sw * 0.2, ym + dy, 0.022, TRIMS, -0.016);
        else for (const dy of [-0.16, 0, 0.16]) {
          const o: P[] = [[xm - 0.07, ym + dy - 0.07], [xm + 0.07, ym + dy - 0.07], [xm + 0.07, ym + dy + 0.07], [xm - 0.07, ym + dy + 0.07]];
          raised(c, o, inset(o, 0.012), 0.01, TRIMFLAT);
        }
      }
      return;
    }
    case 7: {
      // timber boards in a steel frame, scroll windows and a scroll band in the trim (picture 9)
      const lo = 0.42 * h, mb = 0.58 * h, cell = Math.max(0.4, W / Math.max(1, Math.round(W / 0.55)));
      const boards = (xa: number, xb: number, ya: number, yb: Top) => {
        if (c.lod > 0) { c.k.box((xa + xb) / 2, ya, c.z, xb - xa, Math.min(yb(xa), yb(xb)) - ya, 0.03, TIMBER); return; }
        const n = Math.max(1, Math.round((xb - xa) / 0.1)), bw = (xb - xa) / n;
        for (let i = 0; i < n; i++) { const x = xa + (i + 0.5) * bw; c.k.box(x, ya, c.z, bw - 0.006, yb(x) - ya, 0.03, TIMBER); }
      };
      boards(x0, x1, y0, () => lo);
      boards(x0, x1, lo, () => mb);
      rail(c, x0, x1, lo, 0.04); rail(c, x0, x1, mb, 0.04);
      if (!f) for (let x = x0 + 0.25; x < x1 - 0.2; x += 0.5) {
        for (const v of [-1, 1]) scroll(c, x, (lo + mb) / 2 + v * 0.02, 0.045, 0, v, v, TRIMS);
      }
      const cells = Math.max(1, Math.round(W / cell)), cw = W / cells;
      for (let i = 0; i < cells; i++) {
        const xa = x0 + i * cw, xb = xa + cw, xm = (xa + xb) / 2;
        if (i > 0) sq(c, xa, mb, xa, top(xa), 0.04, STEEL);
        if (i % 2 === 1 && !f) {
          // a scroll window: open, a frame of flat bar, scrolls up its middle
          for (const z of [mb + 0.04, (mb + h) / 2, h - 0.12]) for (const a of [-1, 1]) scroll(c, xm + a * 0.01, z, Math.min(0.08, cw * 0.18), Math.PI / 2, a, 1, TRIMS);
          sq(c, xm, mb, xm, top(xm), 0.012, TRIMS, -0.01);
          sq(c, xa + 0.06, mb + 0.02, xa + 0.06, top(xa + 0.06) - 0.02, 0.014, TRIMS); sq(c, xb - 0.06, mb + 0.02, xb - 0.06, top(xb - 0.06) - 0.02, 0.014, TRIMS);
        } else boards(xa + 0.02, xb - 0.02, mb, top);
      }
      return;
    }
    case 8: {
      // grey sheet under a wave, curved bars across an open window at its low end (+x: the street's left), upright
      // flats (picture 12)
      const win = x1 - W * 0.45, low: Top = (x) => (x > win ? Math.min(top(x), top(x) - 0.42 * (1 - (x1 - x) / (x1 - win)) ** 0.6 - 0.05) : top(x));
      sheet(c, x0, x1, y0, low, true);
      if (f) return;
      for (const k of [0.25, 0.5, 0.75]) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 8; i++) { const x = win + ((x1 - win) * i) / 8; pts.push(new THREE.Vector3(x, low(x) + (top(x) - low(x)) * k, c.z)); }
        c.k.tube(pts, 0.012, 4, STEEL, c.near ? 16 : 8);
      }
      for (const fx of [0.12, 0.28, 0.6, 0.82]) { const x = x0 + W * fx; flat(c, x, y0 + 0.08, x, top(x) - 0.04, 0.035, 0.01, STEEL, -TH / 2 - 0.005); }
      return;
    }
    case 9: {
      // the old sheet panels: a mid rail, beading round each panel
      sheet(c, x0, x1, y0, top, r.shaped);
      rail(c, x0, x1, 1.0, 0.04);
      if (f) return;
      for (const [ya, yb] of [[y0, 0.98], [1.02, null]] as [number, number | null][]) {
        const o: P[] = [[x0 + 0.06, ya + 0.06], [x1 - 0.06, ya + 0.06], [x1 - 0.06, (yb ?? top(x1)) - 0.06], [x0 + 0.06, (yb ?? top(x0)) - 0.06]];
        for (let i = 0; i < 4; i++) { const a = o[i], z = o[(i + 1) % 4]; flat(c, a[0], a[1], z[0], z[1], 0.022, 0.012, STEEL, -TH / 2 - 0.006); }
      }
      return;
    }
    case 10: case 11: {
      // bars over sheet (to a mid rail), or open spear bars from the bottom rail
      const ys = b === 10 ? 1.1 : y0 + 0.08;
      if (b === 10) sheet(c, x0, x1, y0, () => ys, false);
      rail(c, x0, x1, ys, 0.045);
      if (b === 11) rail(c, x0, x1, 0.32, 0.03);
      const n = Math.max(1, Math.round(W / 0.12));
      for (let i = 0; i < n; i++) {
        const x = x0 + ((i + 0.5) / n) * W, t = top(x);
        sq(c, x, ys, x, t + 0.06, f ? 0.03 : 0.018, STEEL);
        if (!f) c.k.add(new THREE.ConeGeometry(0.03, 0.09, 4, 1, true), at(x, t + 0.105, c.z, 0, Math.PI / 4), STEEL);
      }
      if (b === 10 && !f) { const o: P[] = [[x0 + 0.06, y0 + 0.06], [x1 - 0.06, y0 + 0.06], [x1 - 0.06, ys - 0.06], [x0 + 0.06, ys - 0.06]]; raised(c, o, inset(o, 0.04), 0.012, SHEET); }
      return;
    }
    case 12: {
      // the old ribbed sheet: box-profile ribs upright
      if (f) { sheet(c, x0, x1, y0, top, r.shaped, STEEL); return; }
      corrugate(c, x0, x1, y0, top, 0.15, 0.03, STEEL);
      return;
    }
    default: {
      // the burglar-proof lattice: flats upright every 0.14 m, short rungs staggered row by row
      const n = Math.max(3, Math.round(W / 0.14)), xs: number[] = [];
      for (let i = 0; i <= n; i++) xs.push(x0 + (i / n) * W);
      const hi = Math.min(top(x0), top(x1));
      for (let i = 1; i < n; i++) flat(c, xs[i], y0, xs[i], top(xs[i]), 0.032, 0.01, STEEL, 0);
      if (f) return;
      const rows = Math.round((hi - y0) / 0.24);
      for (let r2 = 1; r2 < rows; r2++) {
        const y = y0 + (r2 / rows) * (hi - y0);
        for (let i = r2 % 2; i < n; i += 2) flat(c, xs[i], y, xs[i + 1], y, 0.032, 0.01, STEEL, 0);
      }
    }
  }
}

// ------------------------------------------------------------------ the gate
/** the top edge over a span x0..x1 for a top kind at shoulder height h (`rise` over it) */
function topOf(kind: number, x0: number, x1: number, h: number, rise: number): Top {
  const m = (x0 + x1) / 2, hw = (x1 - x0) / 2 || 1;
  switch (kind) {
    case 1: case 2: return (x) => h + rise * Math.max(0, 1 - Math.abs(x - m) / hw);
    case 3: case 4: return (x) => { const u = (x - m) / hw; return h + rise * Math.max(0, 1 - u * u); };
    // (the wave low at the street's left, +x, rising to the right: picture 12)
    case 5: return (x) => { const u = Math.min(1, Math.max(0, (x1 - x) / (x1 - x0) / 0.62)); return h + rise * u * u * (3 - 2 * u); };
    default: return () => h;
  }
}

/** a leaf (or a door): its frame round x0..x1 under `top`, the body inside, `outer`: the hinge side (x) or null */
function leaf(c: Ctx, look: GateLook, x0: number, x1: number, h: number, top: Top, shaped: boolean, outer: number | null, frameS: Surf): void {
  const t = c.lod > 1 ? 0.06 : 0.05;
  // the frame: the stiles, the bottom rail, the top rail along the top in pieces
  sq(c, x0 + t / 2, Y0, x0 + t / 2, top(x0 + t / 2), t, frameS); sq(c, x1 - t / 2, Y0, x1 - t / 2, top(x1 - t / 2), t, frameS);
  sq(c, x0, Y0 + t / 2, x1, Y0 + t / 2, t, frameS);
  const pts = along(top, x0, x1, shaped, 0.35);
  for (let i = 0; i + 1 < pts.length; i++) sq(c, pts[i][0], pts[i][1] - t / 2, pts[i + 1][0], pts[i + 1][1] - t / 2, t, frameS);
  body(c, look.body, { x0: x0 + t, x1: x1 - t, y0: Y0 + t, top: (x) => top(x) - t, shaped, h: h - t });
  if (outer !== null) hinges(c, outer, h);
}

/** a frame's surface: the trim's on the container gates (picture 3's white frame), else the paint's */
const frameOf = (b: number): Surf => (b === 1 || b === 2 ? TRIMS : STEEL);

/**
 * A gate's model: `lookV` (a packed look), `w` its opening between the pier middles as the walls job cut it (m), `h` its
 * leaves' height at the piers, `lod` 0 near, 1 mid, 2 far. With a door beside, its leaf stands to that side past a third
 * pier (the walls job builds the piers).
 */
export function gateModel(lookV: number, w: number, h: number, lod: number): Kit {
  const look = unpackLook(lookV), k = new Kit(), L2 = leafSpan(w) / 2;
  // (a sliding leaf runs behind the piers: their shaft is 0.4 m square on the wall's line)
  const c: Ctx = { k, lod, near: lod === 0, z: look.slide ? SLIDE_Z : 0, crest: look.crest, tris: new Map() };
  const fs = frameOf(look.body);
  const single = look.single || look.slide;
  const rise = topRise(look.top, 2 * L2);
  const top = (x0: number, x1: number) => topOf(single && (look.top === 2 || look.top === 4) ? look.top - 1 : look.top, x0, x1, h, rise);
  const shaped = look.top !== 0;
  if (lod > 1) farModel(c, look, L2, h, single, top);
  else {
    const spans: [number, number, number | null][] = single ? [[-L2, L2, look.slide ? null : -L2]] : [[-L2, -0.006, -L2], [0.006, L2, L2]];
    const perLeaf = !single && (look.top === 2 || look.top === 4);
    const whole = top(-L2, L2);
    spans.forEach(([x0, x1, outer], li) => {
      const tp = perLeaf ? top(x0, x1) : whole;
      // a door in this leaf: against the leaves' meeting (or the far edge of a single leaf), its own frame
      // ('in the left leaf' as seen from the street: the +x leaf)
      const door = look.door === 1 ? spans.length - 1 : look.door === 2 ? 0 : -1;
      const dw = Math.min(0.9, (x1 - x0) * 0.48);
      if (door === li && x1 - x0 > 1.2) {
        const atLeft = single ? look.door === 2 : li === 1;
        const dx0 = atLeft ? x0 : x1 - dw, dx1 = atLeft ? x0 + dw : x1;
        leaf(c, look, dx0, dx1, h, tp, shaped, null, fs);
        leaf(c, look, atLeft ? dx1 + 0.004 : x0, atLeft ? x1 : dx0 - 0.004, h, tp, shaped, outer, fs);
        // the door's hinges against the rest of its leaf, its handle and lock at its free edge
        hinges(c, atLeft ? dx1 - 0.02 : dx0 + 0.02, h);
        lock(c, atLeft ? dx0 + 0.09 : dx1 - 0.09, 1.0);
      } else leaf(c, look, x0, x1, h, tp, shaped, outer, fs);
      crest(c, look.body === 10 || look.body === 11 ? 0 : look.crest, x0, x1, tp, look.crest === 5 ? TRIMS : STEEL);
    });
    // (the leaves' lock, unless a door at their meeting has its own there)
    const doorMid = !single && (look.door === 1 || look.door === 2);
    if (!look.slide) {
      // (a single leaf hangs at -x: its lock at the free edge, unless its door is there)
      if (!doorMid && !(single && look.door === 1)) lock(c, single ? L2 - 0.12 : 0.08);
      // a drop bolt into the ground on the leaf that stays shut
      if (c.near && !single) sq(c, -0.12, -0.04, -0.12, 0.45, 0.014, GALV, -0.03);
    } else if (c.lod === 0) {
      // the track behind the opening (the leaf runs away to -x, behind the wall), two grooved wheels, a guide post
      flat(c, -L2 - 2 * L2 - 0.2, 0.012, L2 + 0.15, 0.012, 0.035, 0.02, GALV, 0);
      for (const x of [-L2 + 0.35, L2 - 0.35]) k.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10), at(x, 0.03, c.z, Math.PI / 2), GALV);
      k.box(L2 - 0.06, 0, c.z + 0.12, 0.06, h + 0.1, 0.06, STEEL);
    }
    if (look.body === 8 && c.lod === 0) {
      // long pull handles in the trim either side of the meeting (picture 12)
      for (const sx of single ? [L2 - 0.2] : [-0.1, 0.1]) { k.box(sx, 0.75, c.z - 0.05, 0.03, 0.7, 0.03, TRIMS); for (const y of [0.8, 1.38]) k.box(sx, y, c.z - 0.03, 0.02, 0.02, 0.04, TRIMS); }
    }
    const bs = besideSide(look.door);
    if (bs) {
      // the door beside the gate, past the third pier: its own flat top (or its own small shape), its hinge at the pier
      const a = L2 + PIER_W, x0 = bs > 0 ? a : -a - BESIDE_W, x1 = bs > 0 ? a + BESIDE_W : -a;
      const dt = topOf(look.top === 0 ? 0 : 1, x0, x1, h, look.top === 0 ? 0 : topRise(1, BESIDE_W));
      leaf(c, look, x0, x1, h, dt, look.top !== 0, bs > 0 ? x0 : x1, fs);
      lock(c, bs > 0 ? x1 - 0.1 : x0 + 0.1, 1.0);
      crest(c, look.body === 10 || look.body === 11 ? 0 : look.crest, x0, x1, dt, look.crest === 5 ? TRIMS : STEEL);
    }
  }
  for (const [s, l] of c.tris) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(l, 3));
    k.add(g, new THREE.Matrix4(), s);
  }
  return k;
}

/** the far level: each leaf's outline in its paint, the bands' rails in the trim */
function farModel(c: Ctx, look: GateLook, L2: number, h: number, single: boolean, top: (x0: number, x1: number) => Top): void {
  const perLeaf = !single && (look.top === 2 || look.top === 4), whole = top(-L2, L2), shaped = look.top !== 0;
  const spans: [number, number][] = single ? [[-L2, L2]] : [[-L2, -0.006], [0.006, L2]];
  const banded = look.body >= 1 && look.body <= 6;
  for (const [x0, x1] of spans) {
    const tp = perLeaf ? top(x0, x1) : whole;
    sheet(c, x0, x1, Y0, tp, shaped, STEEL, 0.03);
    if (banded) for (const f of look.body === 4 ? [0.3, 0.84] : look.body === 5 ? [0.28, 0.5] : [0.2, 0.8]) c.k.box((x0 + x1) / 2, f * h - 0.02, c.z, x1 - x0, 0.04, 0.036, look.body === 1 || look.body === 2 ? TRIMS : STEEL);
  }
  const bs = besideSide(look.door);
  if (bs) {
    const a = L2 + PIER_W, x0 = bs > 0 ? a : -a - BESIDE_W, x1 = bs > 0 ? a + BESIDE_W : -a;
    sheet(c, x0, x1, Y0, () => h, false, STEEL, 0.03);
  }
}

/** a globe lamp on a pier's cap (the piers themselves are the walls', in their render: src/gen/walls.ts), its foot on
 *  y = 0: a short black post, the globe lit at night */
export function pierLamp(near: boolean): Kit {
  const k = new Kit();
  k.cyl(0, 0, 0, 0.06, 0.045, 0.16, near ? 8 : 4, BLACK);
  k.lathe(0, 0.14, 0, [[0.0001, 0], [0.09, 0.04], [0.13, 0.15], [0.11, 0.27], [0.0001, 0.31]], near ? 10 : 5, LAMP);
  return k;
}
