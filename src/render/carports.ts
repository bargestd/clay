// The carports along the houses' side walls (Quality.carports; planned in src/gen/carports.ts by the building detail job,
// one record a carport among the chunk's props: type, x, y, ground, heading, variant). Four kinds, each single
// (3.2 m) or double (5.8 m), modelled after the Accra carport firms' photos (docs/screens/looks/carports/refs) once
// here with the props' modelling kit and drawn instanced in the props' material (vertex colours; the parts marked aTint
// take the instance colour: the roof, in the record's colour, dulled by its age):
//
//   cantilever  dark box posts down one side (double: down the middle), a curved rafter swept from each with a strut
//               under it, ribbed long-span sheet arched over, a dark fascia and gutter
//   arched      four dark posts, side rails, arched rafters and capping bars, polycarbonate arched across the drive
//   flat        posts at the back, a flat dark frame of smoked panels cantilevered from them on rods from their tops
//   tensile     white tube posts, arms and tie rods, a fabric pillow over them
//
// The polycarbonate and the fabric let the sun through: their undersides are their colour made brighter (LIT), so from
// under them they read lit as the photos do, at no cost (no shader of their own; the props' material as it is).
// Within Quality.carports m their full models (single / double: cantilever 1,038 / 2,056 triangles, arched 1,396 /
// 1,796, flat 308 / 394, tensile 380 / 456); beyond, a roof and its posts (32 to 76). A model is built to MODEL_D m deep and stretched to the record's depth. Records sorted into the meshes when
// the chunks change, the view changes (Quality.viewCull) or the camera has moved REFRESH m; nothing a frame otherwise.
//
// Cost (perf-gate): no program of its own (the props'); up to 16 draws (8 near, 8 far; only those with carports in
// them), the near ones shadow casters with the props; no texture (the CLAUDE.md rule on tiling does not arise).
import * as THREE from 'three';
import { Model, V } from './props';
import { CARPORT, CARPORT_W, MODEL_D, unpackCarport } from '../gen/carports';
import { memory } from '../stream/memory';
import { viewCull } from './viewCull';

const PROP_CARPORT = 36;
/** floats a record: x, y, ground, heading, variant */
const REC = 5;
const REFRESH = 20;
const KINDS = 4;
/** meshes: (kind * 2 + double) near, then the same far */
const MESHES = KINDS * 2 * 2;
/** the frames' dark powder coat, the tensile posts' white, a sheet's galvanised underside, a light fitting's grey */
const STEEL = 0x2e3134, WHITE = 0xe4e3dc, GALV = 0xa2a29c;
/** how much brighter a translucent roof's underside is than its top */
const LIT_POLY = 1.9, LIT_FABRIC = 1.35;
/** the posts' feet: below the ground, for the low side of a slope */
const FOOT = -0.6;
const D = MODEL_D;

const lin = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n);

/** the colours pushed since `n0`, times `k` (a translucent underside) */
function brighten(m: Model, n0: number, k: number): void { for (let i = n0; i < m.col.length; i++) m.col[i] *= k; }

/**
 * A sheet over the profile y(x) at the x's given (rising), from z0 to z1: its top in the instance colour, ribs of
 * height `rib` every `period` m along z if rib > 0; its underside `under` (tinted when `lit` > 0, that much brighter).
 */
function sheet(m: Model, xs: number[], y: (x: number) => number, z0: number, z1: number, rib: number, period: number, under: number, lit: number): void {
  const prof: [number, number][] = rib > 0 ? [[0, 0], [0.03, rib], [0.08, rib], [0.11, 0], [period, 0]] : [[0, 0], [z1 - z0, 0]];
  for (let k = 0; k + 1 < xs.length; k++) {
    const a = xs[k], b = xs[k + 1], ya = y(a), yb = y(b);
    for (let s = z0; s < z1 - 1e-3; s += prof[prof.length - 1][0]) {
      for (let p = 0; p + 1 < prof.length; p++) {
        const za = Math.min(z1, s + prof[p][0]), zb = Math.min(z1, s + prof[p + 1][0]);
        if (zb - za < 1e-4) continue;
        const ha = prof[p][1], hb = prof[p + 1][1];
        m.quad(V(a, ya + hb, zb), V(b, yb + hb, zb), V(b, yb + ha, za), V(a, ya + ha, za), 0xffffff, 1);
      }
    }
    const n0 = m.col.length, o = -0.006;
    m.quad(V(a, ya + o, z0), V(b, yb + o, z0), V(b, yb + o, z1), V(a, ya + o, z1), lit > 0 ? 0xffffff : under, lit > 0 ? 1 : 0);
    if (lit > 0) brighten(m, n0, lit);
  }
}

/** a member of box section along the x's given (rising) at z: its top on ytop(x), h(x) deep, 2 * hw wide; ends capped */
function curved(m: Model, xs: number[], ytop: (x: number) => number, h: (x: number) => number, z: number, hw: number, hex: number): void {
  const T = (x: number, dz: number) => V(x, ytop(x), z + dz), B = (x: number, dz: number) => V(x, ytop(x) - h(x), z + dz);
  for (let k = 0; k + 1 < xs.length; k++) {
    const a = xs[k], b = xs[k + 1];
    m.quad(T(a, hw), T(b, hw), T(b, -hw), T(a, -hw), hex);
    m.quad(B(a, -hw), B(b, -hw), B(b, hw), B(a, hw), hex);
    m.quad(B(a, hw), B(b, hw), T(b, hw), T(a, hw), hex);
    m.quad(T(a, -hw), T(b, -hw), B(b, -hw), B(a, -hw), hex);
  }
  const a = xs[0], b = xs[xs.length - 1];
  m.quad(B(a, -hw), B(a, hw), T(a, hw), T(a, -hw), hex);
  m.quad(B(b, hw), B(b, -hw), T(b, -hw), T(b, hw), hex);
}

/** a square post from the feet to `top` */
function post(m: Model, x: number, z: number, top: number, sx: number, sz: number, hex: number): void {
  m.box(x, (FOOT + top) / 2, z, sx, top - FOOT, sz, hex, { bottom: false });
}

/** a sloped member along z from z0 to z1 at x, its top on y(z) less `drop` */
function alongZ(m: Model, x: number, z0: number, z1: number, w: number, h: number, drop: number, hex: number, y: (z: number) => number): void {
  const y0 = y(z0) - drop - h / 2, y1 = y(z1) - drop - h / 2, len = Math.hypot(z1 - z0, y1 - y0);
  m.box(x, (y0 + y1) / 2, (z0 + z1) / 2, w, h, len, hex, { rx: -Math.atan2(y1 - y0, z1 - z0) });
}

// ---- cantilever: a wing runs from its posts' side (t 0) to its free edge (t 1), the sheet arched over it

/** the wing's sheet height at t: up from the posts, highest a third of the way out, down to the free edge */
const cantY = (t: number) => { const u = (t - 0.3) / 0.7; return 2.3 + 0.5 * (1 - u * u); };
/** the posts in z (single and double alike: about 3.7 m apart) */
const CANT_Z = [0.9, D - 0.9];

function cantilever(double: boolean, far: boolean): Model {
  const m = new Model(), w = CARPORT_W[double ? 1 : 0];
  // (single: posts on the +x side, the wing from behind them to the -x edge; double: posts on the middle, a wing either way)
  const px = double ? 0 : w / 2 + 0.05;
  const wings: [number, number][] = double ? [[0, w / 2 + 0.3], [0, -w / 2 - 0.3]] : [[w / 2 + 0.3, -w / 2 - 0.3]];
  for (const [xs, xe] of wings) {
    const tOf = (x: number) => (x - xs) / (xe - xs), y = (x: number) => cantY(tOf(x));
    const lo = Math.min(xs, xe), hi = Math.max(xs, xe);
    sheet(m, lin(lo, hi, far ? 3 : 5), y, -0.15, D + 0.15, far ? 0 : 0.03, 0.36, GALV, 0);
    if (far) continue;
    const rh = (x: number) => 0.24 - 0.16 * Math.abs(tOf(x));
    for (const z of CANT_Z) {
      // (the rafter, the strut from the post up under its middle)
      curved(m, lin(lo, hi, 8), (x) => y(x) - 0.03, rh, z, 0.04, STEEL);
      const xm = xs + (xe - xs) * 0.5;
      m.tube(V(px + Math.sign(xe - xs) * 0.06, 1.45, z), V(xm, y(xm) - 0.03 - rh(xm), z), 0.045, 0.04, 4, STEEL);
    }
    // (purlins along z; the gutter at the free edge; the fascia along the front and back edges)
    for (const t of [0.03, 0.2, 0.38, 0.56, 0.74, 0.92]) { const x = xs + (xe - xs) * t; m.box(x, y(x) - 0.06, D / 2, 0.05, 0.05, D + 0.3, STEEL); }
    m.box(xe, y(xe) - 0.03, D / 2, 0.1, 0.09, D + 0.3, STEEL);
    for (const z of [-0.16, D + 0.16]) curved(m, lin(lo, hi, 5), (x) => y(x) + 0.04, () => 0.11, z, 0.012, STEEL);
  }
  for (const z of CANT_Z) {
    const top = cantY(double ? 0 : (px - wings[0][0]) / (wings[0][1] - wings[0][0])) - 0.2;
    post(m, px, z, top, 0.16, 0.12, STEEL);
    // (the foot's gussets)
    if (!far) for (const s of double ? [-1, 1] : [-1]) m.box(px + s * 0.14, 0.1, z, 0.12, 0.2, 0.02, STEEL);
  }
  return m;
}

// ---- arched: the arch across the drive (x), hanging past the posts

function archOf(w: number): { xh: number; px: number; y: (x: number) => number } {
  const xh = w / 2 + 0.45, px = w / 2 - 0.1, rise = 0.17 * w, f = px / xh, yC = 2.45 + rise * f * f;
  return { xh, px, y: (x: number) => yC - rise * (x / xh) * (x / xh) };
}
const ARCH_Z = [0.45, D - 0.45];

function arched(double: boolean, far: boolean): Model {
  const m = new Model(), w = CARPORT_W[double ? 1 : 0], { xh, px, y } = archOf(w), n = double ? 16 : 12;
  sheet(m, lin(-xh, xh, far ? 4 : n), y, -0.25, D + 0.25, 0, 0, 0, LIT_POLY);
  for (const x of [-px, px]) for (const z of ARCH_Z) post(m, x, z, y(px) - 0.14, 0.1, 0.1, STEEL);
  if (far) return m;
  // (the arched beams on the posts, the rafters between, the capping bars over the sheet on each)
  const rz = [...ARCH_Z];
  const nr = Math.max(1, Math.round((ARCH_Z[1] - ARCH_Z[0]) / 1.05));
  for (let k = 1; k < nr; k++) rz.push(ARCH_Z[0] + ((ARCH_Z[1] - ARCH_Z[0]) * k) / nr);
  for (const z of rz) {
    const main = z === ARCH_Z[0] || z === ARCH_Z[1];
    curved(m, lin(-xh, xh, n), (x) => y(x) - 0.012, () => (main ? 0.13 : 0.06), z, main ? 0.05 : 0.025, STEEL);
    curved(m, lin(-xh, xh, n), (x) => y(x) + 0.025, () => 0.02, z, 0.02, STEEL);
  }
  for (const z of [-0.25, D + 0.25]) curved(m, lin(-xh, xh, n), (x) => y(x) + 0.03, () => 0.09, z, 0.015, STEEL);
  // (the side rails on the posts, the purlins, the edge rails)
  for (const x of [-px, px]) m.box(x, y(x) - 0.012 - 0.07, D / 2, 0.1, 0.14, D + 0.2, STEEL);
  for (const f of [-0.66, -0.33, 0, 0.33, 0.66]) { const x = f * xh; m.box(x, y(x) - 0.04, D / 2, 0.04, 0.05, D + 0.5, STEEL); }
  for (const x of [-xh, xh]) m.box(x, y(x) - 0.02, D / 2, 0.06, 0.1, D + 0.5, STEEL);
  return m;
}

// ---- flat: posts at the back (z = D), the frame cantilevered towards the gate

const flatY = (z: number) => 2.42 + 0.18 * (z / D);
const FLAT_PZ = D - 0.3, FLAT_TOP = 3.35;

function flat(double: boolean, far: boolean): Model {
  const m = new Model(), w = CARPORT_W[double ? 1 : 0], hx = w / 2 + 0.25;
  const pxs = double ? [-w / 2 + 0.2, 0, w / 2 - 0.2] : [-w / 2 + 0.2, w / 2 - 0.2];
  sheet(m, [-hx, hx], flatY, -0.2, D + 0.2, 0, 0, 0, LIT_POLY * 0.8);
  for (const x of pxs) post(m, x + 0.13, FLAT_PZ, FLAT_TOP, 0.15, 0.15, STEEL);
  m.box(pxs.reduce((a, b) => a + b) / pxs.length + 0.13, FLAT_TOP - 0.06, FLAT_PZ, (pxs[pxs.length - 1] - pxs[0]) + 0.15, 0.12, 0.12, STEEL);
  if (far) return m;
  // (the main beams on the posts' lines, the edge frame, the cross purlins, the glazing bars over the panels)
  for (const x of pxs) alongZ(m, x, -0.2, D + 0.2, 0.1, 0.22, 0.008, STEEL, flatY);
  for (const x of [-hx, hx]) alongZ(m, x, -0.2, D + 0.2, 0.06, 0.15, -0.02, STEEL, flatY);
  for (const z of [-0.2, D + 0.2]) m.box(0, flatY(z) - 0.055, z, 2 * hx + 0.06, 0.15, 0.06, STEEL);
  for (let z = 0.5; z < D; z += 0.7) m.box(0, flatY(z) - 0.035, z, 2 * hx, 0.06, 0.05, STEEL);
  for (const x of lin(-hx, hx, Math.round((2 * hx) / 0.7))) alongZ(m, x, -0.2, D + 0.2, 0.03, 0.022, -0.022, STEEL, flatY);
  // (the tie rods from the posts' tops out along the beams)
  for (const x of pxs) for (const z of [0.8, 2.6]) m.tube(V(x + 0.05, FLAT_TOP - 0.1, FLAT_PZ), V(x, flatY(z), z), 0.016, 0.016, 4, STEEL);
  return m;
}

// ---- tensile: white tube posts down one side (double: both), arms across, the fabric over

const TEN_Z = [0.5, D - 0.5], TEN_TOP = 3.55, TEN_ARM = 2.42;

function tensile(double: boolean, far: boolean): Model {
  const m = new Model(), w = CARPORT_W[double ? 1 : 0], hx = w / 2 + 0.1, ex = w / 2 + 0.15;
  const sides = double ? [-ex, ex] : [ex];
  for (const x of sides) for (const z of TEN_Z) m.tube(V(x, FOOT, z), V(x, TEN_TOP, z), 0.055, 0.055, far ? 4 : 8, WHITE, true);
  // (the fabric: a pillow, highest along its middle, its edges drawn in between the corners)
  const nu = far ? 3 : 8, nv = far ? 3 : 8, hz = D / 2 - 0.05, zc = D / 2;
  const P = (u: number, v: number) => V(u * hx * (1 - 0.07 * (1 - v * v)), TEN_ARM + 0.05 + 0.42 * (1 - u * u) * (1 - 0.3 * v * v), zc + v * hz * (1 - 0.05 * (1 - u * u)));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const u0 = -1 + (2 * i) / nu, u1 = -1 + (2 * (i + 1)) / nu, v0 = -1 + (2 * j) / nv, v1 = -1 + (2 * (j + 1)) / nv;
    m.quad(P(u0, v1), P(u1, v1), P(u1, v0), P(u0, v0), 0xffffff, 1);
    const n0 = m.col.length, o = V(0, -0.008, 0);
    m.quad(P(u0, v0).add(o), P(u1, v0).add(o), P(u1, v1).add(o), P(u0, v1).add(o), 0xffffff, 1);
    brighten(m, n0, LIT_FABRIC);
  }
  if (far) return m;
  // (the arms across at the posts, the rails along the edges, the tie rods from the posts' tops)
  for (const z of TEN_Z) m.tube(V(-hx, TEN_ARM, z), V(hx, TEN_ARM, z), 0.04, 0.04, 6, WHITE);
  for (const x of [-hx, hx]) m.tube(V(x, TEN_ARM, TEN_Z[0]), V(x, TEN_ARM, TEN_Z[1]), 0.035, 0.035, 6, WHITE);
  for (const x of sides) for (const z of TEN_Z) {
    const far = double ? 0 : -hx;
    m.tube(V(x, TEN_TOP - 0.1, z), V(far, TEN_ARM, z), 0.013, 0.013, 4, WHITE);
    m.tube(V(x, TEN_TOP - 0.1, z), V((x + far) / 2, TEN_ARM, z), 0.013, 0.013, 4, WHITE);
  }
  return m;
}

function model(kind: number, double: boolean, far: boolean): Model {
  return kind === CARPORT.cantilever ? cantilever(double, far) : kind === CARPORT.arched ? arched(double, far)
    : kind === CARPORT.flat ? flat(double, far) : tensile(double, far);
}
const farModel = (kind: number, double: boolean) => model(kind, double, true);
const nearModel = (kind: number, double: boolean) => model(kind, double, false);

/** the triangles of each model, near then far (for the worklog and the Quality doc) */
export function carportTris(): number[] {
  const out: number[] = [];
  for (const far of [false, true]) for (let k = 0; k < KINDS; k++) for (const d of [false, true]) out.push((far ? farModel(k, d) : nearModel(k, d)).pos.length / 9);
  return out;
}

export class Carports {
  readonly group = new THREE.Group();
  private readonly chunks = new Map<number, Float32Array>();
  private readonly geoms: THREE.BufferGeometry[] = [];
  private readonly meshes: (THREE.InstancedMesh | null)[] = new Array(MESHES).fill(null);
  private readonly fill = new Int32Array(MESHES);
  private dirty = false;
  private visible = true;
  private lastX = Infinity; private lastY = Infinity;
  private cullVersion = -1;
  /** carports in the buffers now: near, far */
  readonly shown = [0, 0];
  private readonly m4 = new THREE.Matrix4(); private readonly c = new THREE.Color(); private readonly dust = new THREE.Color(0x8a7a66);

  /** `near`: Quality.carports (m of the full models); `material`: the props' */
  constructor(scene: THREE.Scene, private readonly material: THREE.Material, private readonly near: number) {
    this.group.name = 'carports';
    scene.add(this.group);
    for (const far of [false, true]) for (let k = 0; k < KINDS; k++) for (const d of [false, true]) {
      const g = (far ? farModel(k, d) : nearModel(k, d)).geometry();
      memory.add('carports', g.getAttribute('position').count * 36);
      this.geoms.push(g);
    }
  }

  private mesh(k: number, cap: number): THREE.InstancedMesh {
    const old = this.meshes[k];
    if (old) { this.group.remove(old); old.dispose(); memory.remove('carports', old.instanceMatrix.count * 76); }
    const m = new THREE.InstancedMesh(this.geoms[k], this.material, cap);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    // (near: a shadow caster with the props; far: not)
    m.name = k < MESHES / 2 ? 'props' : 'detail_carports';
    memory.add('carports', cap * 76);
    this.meshes[k] = m;
    this.group.add(m);
    return m;
  }

  /** the carports among a chunk's building detail (Props.set's array: type, x, y, z, heading, variant), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    let n = 0;
    if (props) for (let i = 0; i < props.length; i += 6) if (props[i] === PROP_CARPORT) n++;
    if (!n) { if (this.chunks.delete(chunkKey)) this.dirty = true; return; }
    const out = new Float32Array(n * REC);
    let k = 0;
    for (let i = 0; i < props!.length; i += 6) if (props![i] === PROP_CARPORT) { out.set(props!.subarray(i + 1, i + 6), k * REC); k++; }
    this.chunks.set(chunkKey, out);
    this.dirty = true;
  }

  /** shown or hidden with the buildings (the editor's Layers eye) */
  setShown(on: boolean): void {
    this.visible = on;
    for (const m of this.meshes) if (m) m.visible = on && m.count > 0;
  }

  /** once a frame: the camera's local position (x east, y north) */
  update(x: number, y: number): void {
    if (!this.dirty && Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = x; this.lastY = y;
    this.cullVersion = viewCull.version;
    const near2 = this.near * this.near, f = this.fill;
    // (which mesh, or -1 when out of view: by its middle, half its depth in from its front)
    const which = (r: Float32Array, i: number): number => {
      const v = r[i + 4], tx = Math.cos(r[i + 3]), ty = Math.sin(r[i + 3]), d = unpackDepth(v);
      const cx = r[i] + ty * d / 2, cy = r[i + 1] - tx * d / 2;
      if (!viewCull.keeps(cx, r[i + 2] + 1.5, -cy, 4, 3)) return -1;
      const dx = cx - x, dy = cy - y, k = (v & 3) * 2 + ((v & 4) ? 1 : 0);
      return dx * dx + dy * dy < near2 ? k : k + MESHES / 2;
    };
    f.fill(0);
    for (const r of this.chunks.values()) for (let i = 0; i < r.length; i += REC) { const k = which(r, i); if (k >= 0) f[k]++; }
    for (let k = 0; k < MESHES; k++) {
      const m = this.meshes[k];
      if (f[k] && (!m || f[k] > m.instanceMatrix.count)) this.mesh(k, Math.max(16, Math.ceil(f[k] * 1.5)));
    }
    f.fill(0);
    const e = this.m4.elements;
    for (const r of this.chunks.values()) {
      for (let i = 0; i < r.length; i += REC) {
        const k = which(r, i);
        if (k < 0) continue;
        const m = this.meshes[k]!, n = f[k]++, cp = unpackCarport(r[i + 4]);
        // (its local x along the gate, y up, z in from the gate: three's x east, y up, z south; the depth stretched)
        const tx = Math.cos(r[i + 3]), ty = Math.sin(r[i + 3]), sz = cp.depth / MODEL_D;
        e[0] = tx; e[1] = 0; e[2] = -ty; e[3] = 0;
        e[4] = 0; e[5] = 1; e[6] = 0; e[7] = 0;
        e[8] = ty * sz; e[9] = 0; e[10] = tx * sz; e[11] = 0;
        e[12] = r[i]; e[13] = r[i + 2]; e[14] = -r[i + 1]; e[15] = 1;
        this.m4.toArray(m.instanceMatrix.array, n * 16);
        // (its colour, dulled and dusted by its age)
        this.c.setHex(cp.colour).lerp(this.dust, 0.25 * cp.age).multiplyScalar(1 - 0.2 * cp.age);
        this.c.toArray(m.instanceColor!.array, n * 3);
      }
    }
    for (let k = 0; k < MESHES; k++) {
      const m = this.meshes[k];
      if (!m) continue;
      m.count = f[k];
      m.visible = this.visible && m.count > 0;
      if (!m.count) continue;
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.clearUpdateRanges(); m.instanceColor!.addUpdateRange(0, m.count * 3); m.instanceColor!.needsUpdate = true;
    }
    let near = 0, far = 0;
    for (let k = 0; k < MESHES; k++) if (k < MESHES / 2) near += f[k]; else far += f[k];
    this.shown[0] = near; this.shown[1] = far;
  }

  get draws(): number { let n = 0; for (const m of this.meshes) if (m?.count) n++; return n; }
}

function unpackDepth(v: number): number { return unpackCarport(v).depth; }
