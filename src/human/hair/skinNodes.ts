// Points on the character's skin for an outline his editors shape on his head (his viewer/headEditor.ts and
// faceEditor.ts): the hairline's, the sideburns' corners and the ears' zone (hairlineNodes.ts), a beard's, a
// moustache's and the brows' lines (faceNodes.ts). What they share is here: the skin both ways, the nodes and the lines
// drawn, the node under the pointer.
//
// His points are in his head space (an azimuth round the head, a height; a place on the side of the head; a place on
// the face seen from the front); the character's head is not his. Each render vertex of the skin carries its place on
// the hair's head (the paint's aHair, runtime.ts repaint), so a point of his is put on the character through the skin
// triangle his head-space ray meets (his rays are all level: round the head toward its axis, in from the side, in from
// the front), and the pointer on the character's skin is taken back to his head space through the triangle it meets:
// the same triangles both ways, on any head and posed.
//
// Drawn as his own editors draw them (Kobina, 21 Nov 2026: "again the gizmo for hairlines seems quite different from
// the web 3d hair one"; his viewer/headEditor.ts and faceEditor.ts): each node a bead on the skin, its size in
// millimetres on the head (his spheres: 2.1 mm across the hairline's, 1.6 mm a beard's, 0.6 of that a moustache's and a
// brow's), flat in his colours as his renderer shows them (his unlit materials through his Neutral tone mapping): the
// hairline's points pale gold, its two ends orange, a sharp corner a white cube, the sideburn's corners blue, an ear's
// handle a larger blue; a face's first line gold, its second blue; the one under the pointer or dragged cyan (a face's
// white). His beads are over the skin, a node on the far side of the head not drawn. The hairline has no line of its
// own: its outline is the zone's bright edge on the skin (paint.ts, his overlay); a face's lines are drawn through its
// nodes in that edge's colour. The pointer over a node is Clay's node cursor.
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { NODE_CURSOR } from '../../editor/handleHover';
import type { ScalpConfig } from '../../hair/vendor/head/scalp';

/** what the points need of the stage: its camera and canvas, the overlay they are drawn in, the skin (the hair's) */
export interface NodesStage {
  readonly camera: THREE.Camera;
  readonly canvas: HTMLCanvasElement;
  readonly overlay: THREE.Group;
  readonly hair: { skin(): THREE.BufferGeometry | null; scalpBase(): ScalpConfig | null };
  redraw(): void;
}

/** what a node is drawn as: a point, an end of a line, a sharp corner, a sideburn's corner, an ear's handle; + AMBER a
 *  second line's */
export const K_KNOT = 0, K_END = 1, K_CORNER = 2, K_SIDEBURN = 3, K_EAR = 4, AMBER = 8;

/** his head space's heights the skin's triangles are binned by, for his level rays (m) */
const Y0 = -0.2, BIN = 0.004, BINS = 100;
/** a node's and a line's lift off the skin (m) */
export const NODE_LIFT = 0.0015, LINE_LIFT = 0.0008;
/** his beads' sizes against a node's radius: an ear's handle, a sideburn's corner, a corner's cube (half its 3.6 mm edge
 *  over the 2.1 mm sphere), and his invisible grab sphere round each (5 mm over 2.1); the least reach on the screen (CSS
 *  pixels) */
const EAR_SCALE = 1.6, SIDEBURN_SCALE = 1.05, CUBE_SCALE = 0.857, GRAB_SCALE = 2.38, MIN_REACH_PX = 6;
/** how a set of nodes is drawn: its beads' radius (m), a face's colours (a line's, not the hairline's kinds), its lines */
export interface NodesLook { radius: number; face: boolean; lines: boolean }
const MAX_NODES = 128, MAX_SEGS = 2048;
/** a second click on the same point this soon is a double-click (ms, his) */
export const DOUBLE_MS = 350;

/** his colours (hex) as his renderer shows them: linear, through three's Neutral tone mapping (Khronos PBR Neutral),
 *  back to sRGB, so they match his on the screen */
function shown(hex: number): string {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  let c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((x) => lin(x / 255));
  const START = 0.76, DESAT = 0.15, x = Math.min(...c), off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c = c.map((v) => v - off);
  const peak = Math.max(...c);
  if (peak >= START) {
    const d = 1 - START, np = 1 - (d * d) / (peak + d - START);
    c = c.map((v) => (v * np) / peak);
    const g = 1 - 1 / (DESAT * (peak - np) + 1);
    c = c.map((v) => v * (1 - g) + np * g);
  }
  const srgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  return `vec3(${c.map((v) => Math.min(1, Math.max(0, srgb(v))).toFixed(4)).join(', ')})`;
}

const NODE_VERT = /* glsl */ `
uniform float uR;
uniform float uHalfH;
attribute float kind;
attribute float hot;
attribute vec3 nrm;
varying float vKind;
varying float vHot;
varying float vSize;
void main() {
  vKind = kind; vHot = hot;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  // (his bead's size on the head, as the camera sees it; drawn over the skin and the hair, a node round the far side
  // of the head not at all)
  float k = mod(kind, 8.0);
  float r = uR * (abs(k - 4.0) < 0.5 ? ${EAR_SCALE.toFixed(2)} : abs(k - 3.0) < 0.5 ? ${SIDEBURN_SCALE.toFixed(2)} : abs(k - 2.0) < 0.5 ? ${CUBE_SCALE.toFixed(3)} : 1.0);
  vSize = 2.0 * r * projectionMatrix[1][1] * uHalfH / max(-mv.z, 1e-3);
  float facing = dot(normalize(cameraPosition - wp.xyz), nrm);
  gl_PointSize = facing < -0.05 ? 0.0 : max(vSize, 3.0);
}`;
// (his beads, flat: the hairline's points gold, its ends orange, a corner a white square, the sideburn's corners and an
// ear's handle blue, the hot one cyan; a face's first line gold, its second blue, the hot one white)
const NODE_FRAG = /* glsl */ `
uniform float uFace;
varying float vKind;
varying float vHot;
varying float vSize;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float k = mod(vKind, 8.0);
  float d = abs(k - 2.0) < 0.5 ? max(abs(p.x), abs(p.y)) : length(p);
  float a = 1.0 - smoothstep(1.0 - 2.0 / max(vSize, 3.0), 1.0, d);
  if (a <= 0.0) discard;
  vec3 c;
  if (uFace > 0.5) c = vHot > 0.5 ? ${shown(0xffffff)} : vKind > 7.5 ? ${shown(0xffd27a)} : ${shown(0x5aa2ff)};
  else c = vHot > 0.5 ? ${shown(0x7fe3ff)} : k < 0.5 ? ${shown(0xffd27a)} : k < 1.5 ? ${shown(0xff9a3c)} : k < 2.5 ? ${shown(0xffffff)} : k < 3.5 ? ${shown(0x2f7fe0)} : ${shown(0x5aa2ff)};
  gl_FragColor = vec4(c, a);
}`;

/** the skin's triangles on the head, in his head space and binned by height */
interface Surface {
  geo: THREE.BufferGeometry;
  hairVer: number;
  /** the paint's channel itself (the figure hands a new one for a new paint, channelBank: its version alone is not enough) */
  hair: THREE.BufferAttribute;
  /** three render vertices a triangle */
  tri: Uint32Array;
  /** CSR by height bin: the triangles (their number) whose heights reach into each */
  binAt: Uint32Array;
  binTri: Uint32Array;
}

/** an attribute's version (it counts its uploads asked for); none: -1 */
const ver = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined): number => (a as THREE.BufferAttribute | undefined)?.version ?? -1;

// (scratch: no allocation as the pointer moves)
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), _px = new THREE.Vector2();
/** a place found on the skin: his head space (x, y, z), the character's now (w), its normal (n) */
export const hit = { x: 0, y: 0, z: 0, wx: 0, wy: 0, wz: 0, nx: 0, ny: 0, nz: 0 };

export abstract class SkinNodes {
  private surf: Surface | null = null;
  private posVer = -1;
  private readonly nodes: THREE.Points;
  private readonly nodeGeo = new THREE.BufferGeometry();
  private readonly nodePos = new Float32Array(MAX_NODES * 3);
  private readonly nodeNrm = new Float32Array(MAX_NODES * 3);
  private readonly nodeKind = new Float32Array(MAX_NODES);
  private readonly nodeHot = new Float32Array(MAX_NODES);
  /** each node's tag (its point's number on its line, or a sideburn's corner's), its side (+1 the character's left), its
   *  line (a face's), and a number to keep (a sideburn's corner's z) */
  protected readonly nodeTag = new Int16Array(MAX_NODES);
  protected readonly nodeSide = new Int8Array(MAX_NODES);
  protected readonly nodeLine = new Int8Array(MAX_NODES);
  protected readonly nodeAux = new Float32Array(MAX_NODES);
  protected count = 0;
  private readonly line = new THREE.Group();
  private readonly lineGeo = new LineSegmentsGeometry();
  private readonly lineBuf = new Float32Array(MAX_SEGS * 6);
  private readonly lineMats: LineMaterial[];
  private segs = 0;
  private had = false;
  private px = 0; private py = 0; private pz = 0;
  protected hot = -1;
  private readonly leave = () => this.hover(null);

  constructor(protected readonly st: NodesStage, name: string, private readonly look: NodesLook) {
    const g = this.nodeGeo;
    g.setAttribute('position', new THREE.BufferAttribute(this.nodePos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('nrm', new THREE.BufferAttribute(this.nodeNrm, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('kind', new THREE.BufferAttribute(this.nodeKind, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('hot', new THREE.BufferAttribute(this.nodeHot, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    const uHalfH = { value: 400 };
    this.nodes = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uR: { value: look.radius }, uHalfH, uFace: { value: look.face ? 1 : 0 } },
      vertexShader: NODE_VERT, fragmentShader: NODE_FRAG, depthTest: false, depthWrite: false, transparent: true,
    }));
    this.nodes.name = `${name}_nodes`;
    this.nodes.frustumCulled = false;
    this.nodes.renderOrder = 1001;
    // (the skin re-baked, or its places on the hair's head painted again: the nodes and the lines put back on it)
    this.nodes.onBeforeRender = (renderer) => {
      uHalfH.value = renderer.getDrawingBufferSize(_px).y / 2;
      const g = this.st.hair.skin();
      if (!g || this.dragging) return;
      if (ver(g.attributes.position) !== this.posVer || g !== this.surf?.geo || ver(g.attributes.aHair) !== this.surf?.hairVer || g.attributes.aHair !== this.surf?.hair) {
        this.build();
        this.st.redraw();
      }
    };
    this.lineGeo.setPositions(this.lineBuf);
    this.lineGeo.instanceCount = 0;
    // (a face's lines in the colour of his overlay's edge, on the skin, so the head hides their far side)
    this.lineMats = [new LineMaterial({ color: new THREE.Color().setRGB(1, 0.92, 0.6, THREE.SRGBColorSpace), linewidth: 1.6, transparent: true, depthWrite: false })];
    this.lineMats.forEach((m, i) => {
      const l = new LineSegments2(this.lineGeo, m);
      l.frustumCulled = false;
      l.renderOrder = 11 + i;
      l.raycast = () => {};
      l.onBeforeRender = () => { m.resolution.set(this.st.canvas.clientWidth || 1, this.st.canvas.clientHeight || 1); };
      this.line.add(l);
    });
    this.line.name = `${name}_line`;
    st.overlay.add(this.line, this.nodes);
    st.canvas.addEventListener('pointerleave', this.leave);
  }

  dispose(): void {
    this.st.overlay.remove(this.line, this.nodes);
    this.st.canvas.removeEventListener('pointerleave', this.leave);
    if (this.st.canvas.style.cursor === NODE_CURSOR) this.st.canvas.style.cursor = '';
    this.nodeGeo.dispose();
    (this.nodes.material as THREE.Material).dispose();
    this.lineGeo.dispose();
    for (const m of this.lineMats) m.dispose();
    this.st.redraw();
  }

  /** a drag is on (the nodes are not put back on the skin meanwhile: the drag's own changes put them) */
  protected abstract get dragging(): boolean;
  /** the nodes (addNode) and the lines (lineTo, lineBreak) for the shape now */
  protected abstract layout(): void;

  // ---- the skin, both ways

  /** the skin's triangles on the head (its places on the hair's head, aHair), binned by height; again when the skin or
   *  its places change */
  protected surface(): Surface | null {
    const g = this.st.hair.skin();
    const hair = g?.attributes.aHair as THREE.BufferAttribute | undefined;
    if (!g || !hair || !g.index) return null;
    if (this.surf && this.surf.geo === g && this.surf.hairVer === hair.version && this.surf.hair === hair) return this.surf;
    const A = hair.array as Float32Array, I = g.index.array;
    // (the body's own triangles: the face's parts, the eyes and the teeth, are groups after them)
    const end = g.groups.length ? g.groups[0].start + g.groups[0].count : I.length;
    const keep: number[] = [];
    for (let t = 0; t < end; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2];
      // (on the head: down to where his head mesh ends, the neck under the jaw, a beard's neckline's)
      if (A[a * 4 + 3] <= 0 || A[b * 4 + 3] <= 0 || A[c * 4 + 3] <= 0) continue;
      if (Math.max(A[a * 4 + 1], A[b * 4 + 1], A[c * 4 + 1]) < Y0) continue;
      keep.push(a, b, c);
    }
    const tri = Uint32Array.from(keep), n = tri.length / 3;
    const lo = new Int32Array(n), hi = new Int32Array(n), binAt = new Uint32Array(BINS + 1);
    const bin = (y: number) => Math.max(0, Math.min(BINS - 1, Math.floor((y - Y0) / BIN)));
    for (let t = 0; t < n; t++) {
      const ya = A[tri[t * 3] * 4 + 1], yb = A[tri[t * 3 + 1] * 4 + 1], yc = A[tri[t * 3 + 2] * 4 + 1];
      lo[t] = bin(Math.min(ya, yb, yc)); hi[t] = bin(Math.max(ya, yb, yc));
      for (let b = lo[t]; b <= hi[t]; b++) binAt[b + 1]++;
    }
    for (let b = 0; b < BINS; b++) binAt[b + 1] += binAt[b];
    const binTri = new Uint32Array(binAt[BINS]), fill = binAt.slice(0, BINS);
    for (let t = 0; t < n; t++) for (let b = lo[t]; b <= hi[t]; b++) binTri[fill[b]++] = t;
    this.surf = { geo: g, hairVer: hair.version, hair, tri, binAt, binTri };
    return this.surf;
  }

  /** where his level ray (from (ox, y, oz) along (dx, 0, dz), as far as `far`) meets the character's skin: the place
   *  and the normal into `hit`'s w and n, his head space's into x, y, z (false: it meets none) */
  protected place(ox: number, oz: number, dx: number, dz: number, y: number, far = 0.4): boolean {
    const s = this.surf;
    const g = s?.geo;
    if (!s || !g) return false;
    const b = Math.floor((y - Y0) / BIN);
    if (b < 0 || b >= BINS) return false;
    const A = (g.attributes.aHair as THREE.BufferAttribute).array as Float32Array;
    let best = far, bt = -1, bu = 0, bv = 0;
    for (let i = s.binAt[b]; i < s.binAt[b + 1]; i++) {
      const t = s.binTri[i], a = s.tri[t * 3] * 4, p = s.tri[t * 3 + 1] * 4, q = s.tri[t * 3 + 2] * 4;
      // (Möller and Trumbore, the ray's y step 0)
      const e1x = A[p] - A[a], e1y = A[p + 1] - A[a + 1], e1z = A[p + 2] - A[a + 2];
      const e2x = A[q] - A[a], e2y = A[q + 1] - A[a + 1], e2z = A[q + 2] - A[a + 2];
      const px = -dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y;
      const det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-14) continue;
      const inv = 1 / det, tx = ox - A[a], ty = y - A[a + 1], tz = oz - A[a + 2];
      const u = (tx * px + ty * py + tz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = (dx * qx + dz * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (d > 0 && d < best) { best = d; bt = t; bu = u; bv = v; }
    }
    if (bt < 0) return false;
    this.atTriangle(bt, 1 - bu - bv, bu, bv);
    return true;
  }

  /** his point round the head (|azimuth| `az`, height `y`, on side `side`): his picking.ts headPointAt, level from
   *  0.25 m out toward the head's axis */
  protected placeRound(az: number, y: number, side: number): boolean {
    const dx = -Math.sin(az) * side, dz = -Math.cos(az);
    return this.place(-dx * 0.25, -dz * 0.25, dx, dz, y, 0.3);
  }
  /** his point on the side of the head (z, y on side `side`): his traceHead in from the side, 0.25 m out */
  protected placeSide(z: number, y: number, side: number): boolean {
    return this.place(side * 0.25, z, -side, 0, y, 0.3);
  }
  /** his point on the face seen from the front (x, y): his traceHead from 0.3 m in front, back along -z */
  protected placeFront(x: number, y: number): boolean {
    return this.place(x, 0.3, 0, -1, y, 0.4);
  }

  /** the skin's place now, its normal and its place on the hair's head at a triangle's barycentrics, into `hit` */
  private atTriangle(t: number, wa: number, wb: number, wc: number): void {
    const s = this.surf!, g = s.geo;
    const P = g.attributes.position.array as Float32Array, N = g.attributes.normal.array as Float32Array;
    const A = (g.attributes.aHair as THREE.BufferAttribute).array as Float32Array;
    const a = s.tri[t * 3], b = s.tri[t * 3 + 1], c = s.tri[t * 3 + 2];
    hit.wx = wa * P[a * 3] + wb * P[b * 3] + wc * P[c * 3];
    hit.wy = wa * P[a * 3 + 1] + wb * P[b * 3 + 1] + wc * P[c * 3 + 1];
    hit.wz = wa * P[a * 3 + 2] + wb * P[b * 3 + 2] + wc * P[c * 3 + 2];
    let nx = wa * N[a * 3] + wb * N[b * 3] + wc * N[c * 3], ny = wa * N[a * 3 + 1] + wb * N[b * 3 + 1] + wc * N[c * 3 + 1], nz = wa * N[a * 3 + 2] + wb * N[b * 3 + 2] + wc * N[c * 3 + 2];
    const l = 1 / (Math.hypot(nx, ny, nz) || 1);
    nx *= l; ny *= l; nz *= l;
    hit.nx = nx; hit.ny = ny; hit.nz = nz;
    hit.x = wa * A[a * 4] + wb * A[b * 4] + wc * A[c * 4];
    hit.y = wa * A[a * 4 + 1] + wb * A[b * 4 + 1] + wc * A[c * 4 + 1];
    hit.z = wa * A[a * 4 + 2] + wb * A[b * 4 + 2] + wc * A[c * 4 + 2];
  }

  /** the skin of the head under a ray (the picture's pointer): its place on the hair's head into `hit` (false: off it) */
  protected pick(ray: THREE.Ray): boolean {
    const s = this.surface();
    if (!s) return false;
    const P = s.geo.attributes.position.array as Float32Array, T = s.tri;
    const o = ray.origin, d = ray.direction;
    let best = Infinity, bt = -1, bu = 0, bv = 0;
    for (let t = 0; t < T.length / 3; t++) {
      const a = T[t * 3] * 3, p = T[t * 3 + 1] * 3, q = T[t * 3 + 2] * 3;
      const e1x = P[p] - P[a], e1y = P[p + 1] - P[a + 1], e1z = P[p + 2] - P[a + 2];
      const e2x = P[q] - P[a], e2y = P[q + 1] - P[a + 1], e2z = P[q + 2] - P[a + 2];
      const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-14) continue;
      const inv = 1 / det, tx = o.x - P[a], ty = o.y - P[a + 1], tz = o.z - P[a + 2];
      const u = (tx * px + ty * py + tz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = (d.x * qx + d.y * qy + d.z * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const dist = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (dist > 0 && dist < best) { best = dist; bt = t; bu = u; bv = v; }
    }
    if (bt < 0) return false;
    this.atTriangle(bt, 1 - bu - bv, bu, bv);
    return true;
  }

  // ---- the nodes and the lines

  /** a node where the last place found is (`hit`), drawn as `kind`, with its tag, side, line and number */
  protected addNode(kind: number, tag: number, side: number, line = 0, aux = 0): void {
    const n = this.count;
    if (n >= MAX_NODES) return;
    this.nodePos[n * 3] = hit.wx + hit.nx * NODE_LIFT;
    this.nodePos[n * 3 + 1] = hit.wy + hit.ny * NODE_LIFT;
    this.nodePos[n * 3 + 2] = hit.wz + hit.nz * NODE_LIFT;
    this.nodeNrm[n * 3] = hit.nx; this.nodeNrm[n * 3 + 1] = hit.ny; this.nodeNrm[n * 3 + 2] = hit.nz;
    this.nodeKind[n] = kind;
    this.nodeTag[n] = tag;
    this.nodeSide[n] = side;
    this.nodeLine[n] = line;
    this.nodeAux[n] = aux;
    this.count = n + 1;
  }

  /** the line on to where the last place found is (`hit`; `ok` false: not found there, the line broken) */
  protected lineTo(ok: boolean): void {
    if (!ok) { this.had = false; return; }
    const x = hit.wx + hit.nx * LINE_LIFT, y = hit.wy + hit.ny * LINE_LIFT, z = hit.wz + hit.nz * LINE_LIFT;
    // (a step across a fold of the skin, an ear's say, is not drawn)
    if (this.had && this.segs < MAX_SEGS && (x - this.px) ** 2 + (y - this.py) ** 2 + (z - this.pz) ** 2 < 4e-4) {
      const o = this.segs * 6, B = this.lineBuf;
      B[o] = this.px; B[o + 1] = this.py; B[o + 2] = this.pz; B[o + 3] = x; B[o + 4] = y; B[o + 5] = z;
      this.segs++;
    }
    this.had = true; this.px = x; this.py = y; this.pz = z;
  }
  /** a new line starts */
  protected lineBreak(): void { this.had = false; }

  /** the nodes and the lines put on the skin for the shape */
  protected build(): void {
    const s = this.surface();
    const g = this.st.hair.skin();
    this.posVer = g ? ver(g.attributes.position) : -1;
    this.count = 0;
    this.segs = 0;
    this.had = false;
    if (s) this.layout();
    const n = this.count;
    if (this.hot >= n) this.hot = -1;
    this.paintHot();
    const ng = this.nodeGeo;
    ng.setDrawRange(0, n);
    for (const k of ['position', 'nrm', 'kind'] as const) (ng.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
    const start = this.lineGeo.attributes.instanceStart as THREE.InterleavedBufferAttribute;
    start.data.needsUpdate = true;
    this.lineGeo.instanceCount = this.segs;
    this.line.visible = this.look.lines && this.segs > 0;
    this.st.redraw();
  }

  protected paintHot(): void {
    for (let i = 0; i < this.count; i++) this.nodeHot[i] = i === this.hot ? 1 : 0;
    (this.nodeGeo.attributes.hot as THREE.BufferAttribute).needsUpdate = true;
  }
  /** the node now hot (green): a dragged one, the one under the pointer */
  protected setHot(i: number): void {
    this.hot = i;
    this.paintHot();
    this.st.redraw();
  }

  /** the node under the pointer (his grab sphere round each bead, as the camera sees it), or -1 */
  protected nodeAt(e: { clientX: number; clientY: number }): number {
    const cam = this.st.camera, r = this.st.canvas.getBoundingClientRect();
    cam.updateMatrixWorld();
    const p11 = cam.projectionMatrix.elements[5];
    let best = -1, bestPx = Infinity;
    for (let i = 0; i < this.count; i++) {
      _v.fromArray(this.nodePos, i * 3);
      _n.fromArray(this.nodeNrm, i * 3);
      if (_n.dot(_w.copy(cam.position).sub(_v)) < 0) continue;
      const depth = -_w.copy(_v).applyMatrix4(cam.matrixWorldInverse).z;
      _v.project(cam);
      if (_v.z < -1 || _v.z > 1 || depth <= 0) continue;
      const sx = r.left + ((_v.x + 1) / 2) * r.width, sy = r.top + ((1 - _v.y) / 2) * r.height;
      const px = Math.hypot(sx - e.clientX, sy - e.clientY);
      const k = this.nodeKind[i] % AMBER;
      const grab = this.look.radius * GRAB_SCALE * (k === K_EAR ? EAR_SCALE : k === K_SIDEBURN ? SIDEBURN_SCALE : 1);
      const reach = Math.max(MIN_REACH_PX, (grab * p11 * r.height) / 2 / depth);
      if (px < reach && px < bestPx) { best = i; bestPx = px; }
    }
    return best;
  }

  /** the node with this tag, side and line (after a rebuild), or -1 */
  protected indexOf(tag: number, side: number, line = 0): number {
    for (let i = 0; i < this.count; i++) if (this.nodeTag[i] === tag && this.nodeSide[i] === side && this.nodeLine[i] === line) return i;
    return -1;
  }

  /** the pointer's cursor: Clay's node cursor over a node or while one is dragged */
  protected cursor(on: boolean): void {
    const cur = on ? NODE_CURSOR : '';
    if (this.st.canvas.style.cursor !== cur) this.st.canvas.style.cursor = cur;
  }

  hover(_ray: THREE.Ray | null, e?: PointerEvent): void {
    const i = e ? this.nodeAt(e) : -1;
    if (i !== this.hot) this.setHot(i);
    this.cursor(i >= 0);
  }
}
