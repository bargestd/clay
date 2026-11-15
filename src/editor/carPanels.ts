// Doors, bonnet, boot and bumpers in the vehicles editor (Kobina, 29 Oct 2026: "is there a way I can demarcate which
// polygons make up a part ... I can edit them", the outlines edited as well): what the packer makes of them
// (tools/npc/carpack.py cut_panels: the outlines in tools/npc/panels.json, redrawn in `<id>:l`, then the marks by
// triangle in `<id>:b` over them) as the editor shows it before it is packed: the outlines' guess on whole triangles
// under the marks, written into the vertices as the packer writes it (the part byte's bits 32 and 64, the occlusion's
// lowest bit above them); the Panels view's colours; the outlines drawn over the car's left side.
import * as THREE from 'three';
import type { CarMesh } from './carMesh';
import type { PanelOutline } from '../npc/assets';

/** the panels, in the packer's order (PANEL_IDS) */
export const PANEL_KINDS = [
  { name: 'door', id: 1, label: 'Front doors', colour: '#e5484d' },
  { name: 'door2', id: 2, label: 'Rear doors', colour: '#f5a524' },
  { name: 'bonnet', id: 3, label: 'Bonnet', colour: '#3e7bfa' },
  { name: 'boot', id: 5, label: 'Boot', colour: '#30a46c' },
  { name: 'bumper', id: 6, label: 'Front bumper', colour: '#8e4ec6' },
  { name: 'bumper2', id: 7, label: 'Rear bumper', colour: '#e93d82' },
] as const;
/** the body's colour in the Panels view (what is in no panel: panelsMaterial's grey, dark so the panels stand out) */
export const BODY_COLOUR = '#5c5c5c';
export type Outlines = Record<string, PanelOutline>;
/** the hinges a panel's outline may name (tools/npc/carpack.py hinges), with words */
export const HINGES: Record<string, readonly (readonly [string, string])[]> = {
  door: [['front', 'At its front edge']],
  door2: [['front', 'At its front edge'], ['slide', 'Slides back (a van\'s)']],
  bonnet: [['rear', 'At its rear edge'], ['front', 'At its front edge']],
  boot: [['front', 'A lid, at its front edge'], ['top', 'A tailgate, at its top'], ['bottom', 'Drops down (a pickup\'s)'], ['outer', 'Two doors, at their outer edges'],
    ['left', 'One door, hung on the left'], ['right', 'One door, hung on the right']],
  bumper: [['droop', 'Drops at its ends']],
  bumper2: [['droop', 'Drops at its ends']],
};
/** how far a panel turns open on its hinge when its outline sets no angle (degrees, tools/npc/carpack.py hinges' own:
 *  a door about its front edge 1.15 rad, a lid 1.1, a bonnet about its rear 0.85 ...); a sliding door does not turn */
export function usualDeg(panel: string, hinge: string): number {
  if (hinge === 'front') return panel === 'door' || panel === 'door2' ? 66 : 63;
  return ({ rear: 49, top: 74, bottom: 89, outer: 100, left: 97, right: 97, droop: 23 } as Record<string, number>)[hinge] ?? 0;
}

/** the outlines a car has now: as packed (panels.json's) with those the editor redrew over them (null: taken away) */
export function outlinesNow(packed: Outlines | undefined, own: string | undefined): Outlines {
  const out: Outlines = { ...(packed ?? {}) };
  if (own) {
    try {
      for (const [k, v] of Object.entries(JSON.parse(own) as Record<string, PanelOutline | null>)) {
        if (v && v.at?.length >= 3) out[k] = v; else delete out[k];
      }
    } catch { /* (a record the editor did not write) */ }
  }
  return out;
}

function inside(x: number, y: number, at: readonly number[][]): boolean {
  let c = false;
  for (let i = 0, j = at.length - 1; i < at.length; j = i++) {
    const [xi, yi] = at[i], [xj, yj] = at[j];
    if ((yi > y) !== (yj > y) && x < xi + ((y - yi) * (xj - xi)) / (yj - yi)) c = !c;
  }
  return c;
}

const GLASS = 3;

/** per drawn triangle its panel by the outlines (0 none), as the packer guesses it on whole triangles: a door's what
 *  is in its outline on its side beyond 0.3 m inside its skin (its window however far it leans in), a lid's within its
 *  half width (a bonnet and a lid hinged at the front take no glass), a bumper's all of it */
export function panelGuess(m: CarMesh, outlines: Outlines): Uint8Array {
  const nt = m.idx.length / 3, out = new Uint8Array(nt);
  const cx = new Float32Array(nt), cy = new Float32Array(nt), cz = new Float32Array(nt), nz = new Float32Array(nt), area = new Float32Array(nt);
  const part = new Uint8Array(nt), wheel = new Uint8Array(nt);
  let half = 0;
  for (let v = 0; v < m.pos.length / 3; v++) half = Math.max(half, Math.abs(m.pos[v * 3 + 2]));
  const p = m.pos;
  for (let k = 0; k < nt; k++) {
    const a = m.idx[k * 3] * 3, b = m.idx[k * 3 + 1] * 3, c = m.idx[k * 3 + 2] * 3;
    cx[k] = (p[a] + p[b] + p[c]) / 3; cy[k] = (p[a + 1] + p[b + 1] + p[c + 1]) / 3; cz[k] = (p[a + 2] + p[b + 2] + p[c + 2]) / 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nn = ux * vy - uy * vx, l = Math.hypot(nx, ny, nn);
    area[k] = l / 2; nz[k] = l > 0 ? nn / l : 0;
    const pm = m.pm[m.idx[k * 3] * 2];
    part[k] = pm & 31; wheel[k] = pm & 128 ? 1 : 0;
  }
  for (const kind of PANEL_KINDS) {
    const o = outlines[kind.name];
    if (!o || o.at.length < 3) continue;
    const at = o.at, isIn = new Uint8Array(nt);
    for (let k = 0; k < nt; k++) isIn[k] = !out[k] && !wheel[k] && inside(cx[k], cy[k], at) ? 1 : 0;
    if (kind.id <= 2) {
      for (const sd of (o.sides ?? 'LR').split('')) {
        const side = sd === 'L' ? -1 : 1;
        // (its skin: where most of what faces its side inside its outline is, by area)
        const zs: [number, number][] = [];
        for (let k = 0; k < nt; k++) if (isIn[k] && part[k] !== GLASS && nz[k] * side > 0.7 && cz[k] * side > 0) zs.push([Math.abs(cz[k]), area[k]]);
        zs.sort((x, y) => x[0] - y[0]);
        const total = zs.reduce((s, z) => s + z[1], 0);
        let acc = 0, skin = half;
        for (const [z, w] of zs) { acc += w; if (acc >= total / 2) { skin = z; break; } }
        const inner = o.inner ?? (zs.length > 3 ? skin : half) - 0.3;
        for (let k = 0; k < nt; k++) {
          if (!isIn[k]) continue;
          const ok = part[k] === GLASS ? Math.abs(nz[k]) > 0.3 && cz[k] * side > 0.2 : cz[k] * side > inner;
          if (ok) out[k] = kind.id;
        }
      }
    } else if (kind.id === 3 || kind.id === 5) {
      const w = o.w ?? 0.8 * half, noGlass = kind.id === 3 || (o.hinge ?? 'front') === 'front';
      for (let k = 0; k < nt; k++) if (isIn[k] && Math.abs(cz[k]) < w && !(noGlass && part[k] === GLASS)) out[k] = kind.id;
    } else for (let k = 0; k < nt; k++) if (isIn[k]) out[k] = kind.id;
  }
  return out;
}

/** a vertex's panel (PANEL_KINDS' ids, 0 none) from its part byte and its occlusion byte, as the packer writes them */
export const panelOf = (pm: number, ao: number) => (pm & 128 ? 0 : (pm >> 5) & 3 ? ((pm >> 5) & 3) + 4 * (ao & 1) : 0);

/** the hinges' kinds (tools/npc/carpack.py SWING, SLIDE, DROOP) */
const SWING = 0, SLIDE = 1, DROOP = 2;

/** a number at fraction `q` of the way through `xs` sorted (numpy's percentile, linear between neighbours) */
function quantile(xs: number[], q: number): number {
  if (!xs.length) return 0;
  xs.sort((a, b) => a - b);
  const at = q * (xs.length - 1), i = Math.floor(at), f = at - i;
  return i + 1 < xs.length ? xs[i] * (1 - f) + xs[i + 1] * f : xs[i];
}

/** A panel's hinge as the editor set it (Kobina, 12 Nov 2026: "I can't edit the pivot/hinge origin, even though some
 *  cars have their doors far away from the vehicle when open"), kept by panel in `<id>:e` (JSON), over its outline's and
 *  its kind's usual: `at` where it turns about (x, y, z in the car's frame; for a panel with a left and a right, z is
 *  how far out from the middle, the same both sides), `hinge` how it is hung (HINGES), `deg` how far it opens */
export interface Hinge { at?: number[]; hinge?: string; deg?: number }
export type Hinges = Record<string, Hinge>;
export function hingesNow(own: string | undefined): Hinges | null {
  if (!own) return null;
  try { const o = JSON.parse(own) as Hinges; return o && typeof o === 'object' && Object.keys(o).length ? o : null; } catch { return null; }
}
/** how panel `name` is hung now: the editor's, its outline's, its kind's usual */
export const hingeOf = (name: string, outlines: Outlines | null | undefined, own: Hinges | null | undefined): string => {
  const h = own?.[name]?.hinge ?? outlines?.[name]?.hinge;
  return h && HINGES[name]?.some(([k]) => k === h) ? h : HINGES[name][0][0];
};
/** whether a panel turns as one piece (a bonnet, a boot lid or tailgate): its hinge's z is the car's, not mirrored */
export const hingeWhole = (name: string, hinge: string) => (name === 'bonnet' || name === 'boot') && hinge !== 'outer';

/** `table` (panelHinges) with only the panels of `mask` opening (bit k: the table's slot k, PANEL_KINDS[k >> 1], its
 *  left then its right); the rest stay shut */
export function hingesOpen(table: readonly number[][], mask: number): number[][] {
  return table.map((s, k) => ((mask >> k) & 1 ? s : new Array<number>(11).fill(0)));
}
/** every panel open */
export const OPEN_ALL = 0xfff;

/** the table the game turns the panels by (src/npc/assets.ts setPanels), from the mesh as the editor has it now, its
 *  panels as designated here, saved or not (tools/npc/carpack.py hinges, by the same rules): per slot of 12 (front
 *  doors, rear doors, bonnet, boot, front bumper, rear bumper; each left then right) [kind, pivot x y z, angle (rad, its
 *  sign the way out), axis x y z, the door's belt (-1 none), slide x z]. A panel's hinge is its outline's, or its kind's
 *  usual; null: no panel */
export function panelHinges(m: CarMesh, outlines: Outlines | null | undefined, own: Hinges | null = null): number[][] | null {
  const nv = m.pos.length / 3, pan = new Uint8Array(nv), p = m.pos;
  for (let v = 0; v < nv; v++) pan[v] = panelOf(m.pm[v * 2], m.col[v * 4 + 3]);
  const slots = Array.from({ length: 12 }, () => new Array<number>(11).fill(0));
  let any = false;
  PANEL_KINDS.forEach((kind, i) => {
    const o = outlines?.[kind.name], mine = own?.[kind.name], h = hingeOf(kind.name, outlines, own);
    // (a bonnet or a boot lid turns as one: the same hinge in both its halves' slots)
    const whole = hingeWhole(kind.name, h);
    for (const side of [-1, 1]) {
      const at: number[] = [];
      for (let v = 0; v < nv; v++) if (pan[v] === kind.id && (whole || p[v * 3 + 2] * side > 0)) at.push(v);
      if (at.length < 3) continue;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      let glass = 0, gy = Infinity, zMax = 0;
      for (const v of at) {
        for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], p[v * 3 + c]); hi[c] = Math.max(hi[c], p[v * 3 + c]); }
        zMax = Math.max(zMax, Math.abs(p[v * 3 + 2]));
        if ((m.pm[v * 2] & 31) === GLASS) { glass++; gy = Math.min(gy, p[v * 3 + 1]); }
      }
      // (the highest point within `d` of an end along the car)
      const topNear = (x: number, d: number) => at.reduce((y, v) => (Math.abs(p[v * 3] - x) < d ? Math.max(y, p[v * 3 + 1]) : y), -Infinity);
      let kd = SWING, piv = [0, 0, 0], ang = 0, axis = [0, 1, 0], slide = [0, 0];
      if (h === 'front' && kind.id <= 2) {
        // a door: about the upright at its front edge, on its outside (its skin there, not a mirror standing out of it)
        piv = [hi[0], 0, side * quantile(at.filter((v) => p[v * 3] > hi[0] - 0.12).map((v) => Math.abs(p[v * 3 + 2])), 0.75)]; ang = side * 1.15;
      } else if (h === 'front') { piv = [hi[0], topNear(hi[0], 0.1), 0]; ang = -1.1; axis = [0, 0, 1]; }
      else if (h === 'slide') { kd = SLIDE; slide = [-(hi[0] - lo[0]) - 0.04, side * 0.07]; piv = [hi[0], 0, side * zMax]; ang = 1; }
      else if (h === 'outer') { piv = [lo[0], 0, side * zMax]; ang = side * 1.75; }
      else if (h === 'left' || h === 'right') { const hs = h === 'left' ? -1 : 1; piv = [lo[0], 0, hs * zMax]; ang = hs * 1.7; }
      else if (h === 'rear') { piv = [lo[0], topNear(lo[0], 0.1), 0]; ang = 0.85; axis = [0, 0, 1]; }
      else if (h === 'top') { piv = [hi[0], hi[1], 0]; ang = -1.3; axis = [0, 0, 1]; }
      else if (h === 'bottom') { piv = [hi[0], lo[1], 0]; ang = 1.55; axis = [0, 0, 1]; }
      else if (h === 'droop') { kd = DROOP; piv = [(lo[0] + hi[0]) / 2, hi[1], 0]; ang = side * 0.4; axis = [1, 0, 0]; }
      const deg = mine?.deg ?? o?.deg;
      if (deg !== undefined) ang = (ang < 0 ? -1 : 1) * (deg * Math.PI) / 180;
      // (where the editor put it: a sided panel's the same distance out on each side)
      if (mine?.at?.length === 3) piv = [mine.at[0], mine.at[1], whole ? mine.at[2] : side * Math.abs(mine.at[2])];
      slots[i * 2 + (side < 0 ? 0 : 1)] = [kd, ...piv, ang, ...axis, glass >= 3 ? gy : -1, ...slide];
      any = true;
    }
  });
  return any ? slots : null;
}

/** the mesh's places and normals with its panels open as the game opens them (src/npc/materials.ts panelGlsl: every
 *  door, lid and bumper half all the way, the windows up) about the hinges of `table` (panelHinges): the Panels and
 *  Parts views with Open on, whose programs do not open them */
export function openedMesh(m: CarMesh, table: readonly (readonly number[])[]): { pos: Float32Array; nrm: Int8Array } {
  const pos = m.pos.slice(), nrm = m.nrm.slice(), nv = pos.length / 3;
  const turn = (a: Float32Array | Int8Array, i: number, px: number, py: number, pz: number, ax: number, ay: number, az: number, c: number, s: number, k: number) => {
    // (k: 1 a place, 127 a normal in bytes, rounded)
    const qx = a[i] / k - px, qy = a[i + 1] / k - py, qz = a[i + 2] / k - pz, d = (ax * qx + ay * qy + az * qz) * (1 - c);
    const put = (j: number, x: number) => { a[j] = k === 1 ? x : Math.round(x * k); };
    put(i, px + qx * c + (ay * qz - az * qy) * s + ax * d);
    put(i + 1, py + qy * c + (az * qx - ax * qz) * s + ay * d);
    put(i + 2, pz + qz * c + (ax * qy - ay * qx) * s + az * d);
  };
  for (let v = 0; v < nv; v++) {
    const b = m.pm[v * 2];
    if (b < 32 || b > 127) continue;
    const s = table[((b >> 5) - 1 + 3 * (m.col[v * 4 + 3] & 1)) * 2 + (m.pos[v * 3 + 2] > 0 ? 1 : 0)];
    if (!s || s[4] === 0) continue;
    if (s[0] === SLIDE) { pos[v * 3] += s[9]; pos[v * 3 + 2] += s[10]; continue; }
    // about its hinge (a bumper's half drops about its middle)
    const c = Math.cos(s[4]), sn = Math.sin(s[4]);
    turn(pos, v * 3, s[1], s[2], s[3], s[5], s[6], s[7], c, sn, 1);
    turn(nrm, v * 3, 0, 0, 0, s[5], s[6], s[7], c, sn, 127);
  }
  return { pos, nrm };
}

/** the mesh with each drawn triangle's panel in its vertices: `marks` by id (255: as packed) over `guess` by drawn
 *  triangle (null: the vertices' own, as packed); a triangle whose vertices say otherwise gets vertices of its own */
export function withPanels(m: CarMesh, marks: Uint8Array | null, guess: Uint8Array | null): CarMesh {
  if (!marks && !guess) return m;
  const nt = m.idx.length / 3, want = new Int16Array(nt).fill(-1), list: number[] = [];
  for (let k = 0; k < nt; k++) {
    const t = m.id[k], mk = marks && t >= 0 && t < marks.length ? marks[t] : 255;
    const w = mk !== 255 ? mk : guess ? guess[k] : -1;
    if (w < 0 || m.pm[m.idx[k * 3] * 2] & 128) continue;
    want[k] = w;
    for (let c = 0; c < 3; c++) { const v = m.idx[k * 3 + c]; if (panelOf(m.pm[v * 2], m.col[v * 4 + 3]) !== w) { list.push(k); break; } }
  }
  if (!list.length) return m;
  const nv = m.pos.length / 3, n = nv + list.length * 3;
  const grow = <T extends Float32Array | Int8Array | Uint8Array | Uint16Array>(a: T, size: number): T => {
    const b = new (a.constructor as new (n: number) => T)(n * size);
    b.set(a);
    return b;
  };
  const pos = grow(m.pos, 3), nrm = grow(m.nrm, 3), col = grow(m.col, 4), pm = grow(m.pm, 2), uv = m.uv ? grow(m.uv, 2) : null;
  const idx = new Uint32Array(m.idx);
  list.forEach((k, j) => {
    const w = want[k];
    for (let c = 0; c < 3; c++) {
      const v = m.idx[k * 3 + c], d = nv + j * 3 + c;
      for (let q = 0; q < 3; q++) { pos[d * 3 + q] = pos[v * 3 + q]; nrm[d * 3 + q] = nrm[v * 3 + q]; }
      for (let q = 0; q < 4; q++) col[d * 4 + q] = col[v * 4 + q];
      pm[d * 2] = (pm[v * 2] & ~0x60) | ((w & 3) << 5); pm[d * 2 + 1] = pm[v * 2 + 1];
      col[d * 4 + 3] = (col[v * 4 + 3] & 254) | (w >> 2);
      if (uv) { uv[d * 2] = uv[v * 2]; uv[d * 2 + 1] = uv[v * 2 + 1]; }
      idx[k * 3 + c] = d;
    }
  });
  return { ...m, pos, nrm, col, pm, uv, idx };
}

/** the Panels view: each panel its colour, the body a grey, the wheels darker; lit by one light as the Parts view is */
export function panelsMaterial(): THREE.ShaderMaterial {
  const pal = new Float32Array(8 * 3).fill(parseInt(BODY_COLOUR.slice(1, 3), 16) / 255);
  for (const k of PANEL_KINDS) for (let c = 0; c < 3; c++) pal[k.id * 3 + c] = parseInt(k.colour.slice(1 + c * 2, 3 + c * 2), 16) / 255;
  return new THREE.ShaderMaterial({
    uniforms: { uPal: { value: pal } },
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    vertexShader: /* glsl */ `attribute vec2 aPM; attribute vec4 aCol; varying vec3 vN; varying float vP; varying float vW;
      void main() {
        float c = floor(mod(aPM.x, 128.0) / 32.0);
        vW = aPM.x > 127.5 ? 1.0 : 0.0;
        vP = vW > 0.5 || c < 0.5 ? 0.0 : c + 4.0 * mod(floor(aCol.a * 255.0 + 0.5), 2.0);
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uPal[8]; varying vec3 vN; varying float vP; varying float vW;
      void main() {
        vec3 c = vW > 0.5 ? vec3(0.22) : uPal[int(vP + 0.5)];
        // (a panel's inside, seen when it is open: its colour darker, as a lining)
        if (!gl_FrontFacing && vP > 0.5) c *= 0.45;
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        gl_FragColor = vec4(c * (0.4 + 0.6 * max(dot(n, normalize(vec3(0.35, 0.8, 0.55))), 0.0)), 1.0);
      }`,
  });
}

/** the outlines over the car's left side (they are cut through both sides alike: a door on one side only is said in
 *  its outline), always on top: each its panel's colour, the one being drawn brighter with its points, the point in
 *  hand larger */
export class OutlineOverlay {
  readonly group = new THREE.Group();
  private readonly lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, toneMapped: false }));
  private readonly points = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 9, sizeAttenuation: false, vertexColors: true, depthTest: false, transparent: true, toneMapped: false }));
  /** the plane they are drawn on and edited in (the car's frame: z) */
  z = -1;

  constructor() {
    this.lines.renderOrder = this.points.renderOrder = 30;
    this.group.add(this.lines, this.points);
    this.group.visible = false;
  }

  set(outlines: Outlines | null, active: string | null, point: number, z: number): void {
    this.z = z;
    this.group.visible = !!outlines;
    if (!outlines) return;
    const lp: number[] = [], lc: number[] = [], pp: number[] = [], pc: number[] = [];
    for (const kind of PANEL_KINDS) {
      const o = outlines[kind.name];
      if (!o) continue;
      const c = new THREE.Color(kind.colour), on = kind.name === active, f = on ? 1 : 0.45;
      o.at.forEach(([x, y], i) => {
        const [x2, y2] = o.at[(i + 1) % o.at.length];
        lp.push(x, y, z, x2, y2, z);
        lc.push(c.r * f, c.g * f, c.b * f, c.r * f, c.g * f, c.b * f);
        if (on) { pp.push(x, y, z); const w = i === point ? 1 : 0.85; pc.push(i === point ? 1 : c.r * w, i === point ? 1 : c.g * w, i === point ? 1 : c.b * w); }
      });
    }
    const put = (g: THREE.BufferGeometry, p: number[], c: number[]) => {
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.computeBoundingSphere();
    };
    put(this.lines.geometry, lp, lc);
    put(this.points.geometry, pp, pc);
  }

  dispose(): void {
    this.lines.geometry.dispose(); (this.lines.material as THREE.Material).dispose();
    this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose();
  }
}

/** a panel's hinge over the car, always on top: where it turns about as a dot and the line it turns about (a sliding
 *  door's and a bumper's: the dot alone), for each side that has one */
export class HingeOverlay {
  readonly group = new THREE.Group();
  private readonly lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, toneMapped: false }));
  private readonly points = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 10, sizeAttenuation: false, color: 0xffffff, depthTest: false, transparent: true, toneMapped: false }));

  constructor() {
    this.lines.renderOrder = this.points.renderOrder = 31;
    this.lines.frustumCulled = this.points.frustumCulled = false;
    this.group.add(this.lines, this.points);
    this.group.visible = false;
  }

  /** `rows`: the panel's slots of the hinges' table (carPanels.ts panelHinges), null: none */
  set(rows: readonly (readonly number[])[] | null, colour: string): void {
    const on = (rows ?? []).filter((r) => r && r[4] !== 0);
    this.group.visible = on.length > 0;
    if (!on.length) return;
    const lp: number[] = [], pp: number[] = [];
    for (const r of on) {
      pp.push(r[1], r[2], r[3]);
      // (a door's upright from the sill to the roof; a lid's across the car)
      if (r[0] === SWING) lp.push(r[1] - r[5] * 0.7, r[2] - r[6] * 0.1, r[3] - r[7] * 0.7, r[1] + r[5] * 0.7, r[2] + r[6] * 1.5, r[3] + r[7] * 0.7);
    }
    (this.lines.material as THREE.LineBasicMaterial).color.set(colour);
    (this.points.material as THREE.PointsMaterial).color.set(colour);
    this.lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    this.points.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
  }

  dispose(): void {
    this.lines.geometry.dispose(); (this.lines.material as THREE.Material).dispose();
    this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose();
  }
}

/** Where the hands go (Kobina, 31 Oct 2026: "car designations like the doors, trunk etc for door handle(s) position,
 *  steering wheel position. door inner handle help to close it"): the steering wheel's rim and each door's handles,
 *  as the packer found them (tools/npc/carpack.py grips, vehicles.json `grips`) with those placed here over them
 *  (`<id>:i`, JSON: `wheel` its middle, the way its face looks and its radius; `<door><o|i>` a handle, outside or inside,
 *  the door shut, x y z). The game puts the hands on them: the handle as the door opens, the inside one as it is pulled
 *  shut, the rim at the wheel and round it as it steers (wasm/accra-phys board.rs). */
export interface Grips { wheel?: number[]; doors?: number[][] }
export const GRIP_MARKS = [
  { key: 'wheel', label: 'Steering wheel', hint: 'Click its rim: the round piece is fitted' },
  { key: '0o', label: 'Front left door, handle', hint: 'Click the handle outside' },
  { key: '0i', label: 'Front left door, inside', hint: 'Click where the hand pulls it shut from inside' },
  { key: '1o', label: 'Front right door, handle', hint: 'Click the handle outside' },
  { key: '1i', label: 'Front right door, inside', hint: 'Click where the hand pulls it shut from inside' },
  { key: '2o', label: 'Rear left door, handle', hint: 'Click the handle outside' },
  { key: '2i', label: 'Rear left door, inside', hint: 'Click where the hand pulls it shut from inside' },
  { key: '3o', label: 'Rear right door, handle', hint: 'Click the handle outside' },
  { key: '3i', label: 'Rear right door, inside', hint: 'Click where the hand pulls it shut from inside' },
] as const;
export type GripMark = (typeof GRIP_MARKS)[number]['key'];

/** the grips a car has now: as packed with those placed here over them */
export function gripsNow(packed: Grips | undefined, own: string | undefined): Grips {
  const out: Grips = { wheel: packed?.wheel ? [...packed.wheel] : undefined, doors: (packed?.doors ?? []).map((d) => [...d]) };
  if (!own) return out;
  let o: Record<string, number[]> = {};
  try { o = JSON.parse(own) as Record<string, number[]>; } catch { return out; }
  if (o.wheel?.length === 7) out.wheel = o.wheel;
  for (let k = 0; k < 4; k++) {
    for (const [j, s] of [[0, 'o'], [3, 'i']] as const) {
      const p = o[`${k}${s}`];
      if (p?.length !== 3) continue;
      const d = out.doors![k]?.length === 6 ? out.doors![k] : [0, 0, 0, 0, 0, 0];
      d.splice(j, 3, ...p);
      out.doors![k] = d;
    }
  }
  return out;
}

/** The rim among corners `p` (x y z, the car's frame): the circle most of them lie on, facing back at the driver
 *  (its face looking back and up, leaning back no more than a bus's), 0.12 to 0.3 m across, as the packer finds one
 *  (carpack.py _rim): its middle, the way it faces and its radius, or null */
export function fitRim(p: readonly number[]): number[] | null {
  const n = p.length / 3;
  if (n < 6) return null;
  const P = (i: number) => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
  let best: { score: number; c: THREE.Vector3; n: THREE.Vector3; r: number } | null = null;
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return (seed >>> 8) / 16777216; };
  const q = new THREE.Vector3();
  for (let it = 0; it < 500; it++) {
    const a = P(Math.floor(rnd() * n)), b = P(Math.floor(rnd() * n)), c = P(Math.floor(rnd() * n));
    const u = b.clone().sub(a), v = c.clone().sub(a), w = u.clone().cross(v);
    const ww = w.lengthSq();
    if (ww < 1e-12) continue;
    const nn = w.clone().normalize();
    if (nn.x > 0) nn.negate();
    if (nn.x > -0.35 || nn.y < -0.05 || nn.y > 0.72 || Math.abs(nn.z) > 0.25) continue;
    const ctr = a.clone().add(w.clone().cross(u).multiplyScalar(v.dot(v)).add(v.clone().cross(w).multiplyScalar(u.dot(u))).multiplyScalar(1 / (2 * ww)));
    const r = a.distanceTo(ctr);
    if (r < 0.12 || r > 0.3) continue;
    const e1 = u.clone().normalize(), e2 = nn.clone().cross(e1), seen = new Set<number>();
    let on = 0;
    for (let i = 0; i < n; i++) {
      q.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).sub(ctr);
      const h = q.dot(nn);
      const rr = Math.sqrt(Math.max(0, q.lengthSq() - h * h));
      if (Math.abs(h) < 0.025 && Math.abs(rr - r) < 0.03) { on++; seen.add(Math.floor((Math.atan2(q.dot(e2), q.dot(e1)) + Math.PI) / (Math.PI / 8))); }
    }
    const cover = seen.size / 16, score = on * cover * Math.min(1, r / 0.17) ** 2;
    if (cover >= 0.6 && (!best || score > best.score)) best = { score, c: ctr, n: nn, r };
  }
  return best ? [best.c.x, best.c.y, best.c.z, best.n.x, best.n.y, best.n.z, best.r].map((x) => Math.round(x * 1e4) / 1e4) : null;
}

/** the grips over the car, always on top: the wheel's rim as a ring, each handle a dot (outside orange, inside blue),
 *  the one being placed larger and white */
export class GripsOverlay {
  readonly group = new THREE.Group();
  private readonly ring = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff3b30, depthTest: false, transparent: true, toneMapped: false }));
  private readonly points = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 11, sizeAttenuation: false, vertexColors: true, depthTest: false, transparent: true, toneMapped: false }));

  constructor() {
    this.ring.renderOrder = this.points.renderOrder = 31;
    this.group.add(this.ring, this.points);
    this.group.visible = false;
  }

  set(g: Grips | null, active: string | null): void {
    this.group.visible = !!g;
    if (!g) return;
    const rp: number[] = [];
    const w = g.wheel;
    if (w?.length === 7) {
      const c = new THREE.Vector3(w[0], w[1], w[2]), n = new THREE.Vector3(w[3], w[4], w[5]).normalize();
      const top = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), right = top.clone().cross(n);
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        rp.push(...c.clone().addScaledVector(top, Math.cos(a) * w[6]).addScaledVector(right, Math.sin(a) * w[6]).toArray());
      }
    }
    (this.ring.material as THREE.LineBasicMaterial).color.set(active === 'wheel' ? 0xffffff : 0xff3b30);
    const pp: number[] = [], pc: number[] = [];
    (g.doors ?? []).forEach((d, k) => {
      if (d?.length !== 6) return;
      for (const [j, s, col] of [[0, 'o', [1, 0.55, 0]], [3, 'i', [0, 0.45, 1]]] as const) {
        const on = active === `${k}${s}`;
        pp.push(d[j], d[j + 1], d[j + 2]);
        pc.push(...(on ? [1, 1, 1] : col));
      }
    });
    const put = (geo: THREE.BufferGeometry, p: number[], c?: number[]) => {
      geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      if (c) geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      geo.computeBoundingSphere();
    };
    put(this.ring.geometry, rp);
    put(this.points.geometry, pp, pc);
  }

  dispose(): void {
    this.ring.geometry.dispose(); (this.ring.material as THREE.Material).dispose();
    this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose();
  }
}
