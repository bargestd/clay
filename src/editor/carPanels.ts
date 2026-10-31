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
/** the body's colour in the Panels view (what is in no panel: panelsMaterial's grey) */
export const BODY_COLOUR = '#9e9e9e';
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
  const pal = new Float32Array(8 * 3).fill(0.62);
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
