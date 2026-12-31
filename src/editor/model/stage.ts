// The model editor's picture: a model's objects drawn, what is under the pointer found, and the marks over them (the
// edges and vertices of the object worked in, the selection, the gizmo). One stage for both places a model is edited:
// in the window (a studio: its own renderer, src/editor/model/studio.ts) and in the game (the game's renderer, camera and
// the landmark materials themselves, the model standing where the game puts it: src/editor/model/world.ts). The two differ
// only in the `StageView` they hand over and in the `Placer` that says where a model's own coordinates are drawn.
//
// What is under the pointer is found as the car editor finds it (src/editor/vehiclePreview.ts): the vertices' numbers drawn
// into a small target, read back, and the triangles at that vertex met with the pointer's ray. Editor only, and only on a
// press or a hover: nothing here runs in the game's frame but the drawing of the objects themselves.
import * as THREE from 'three';
import { loose } from '../../render/stillMatrices';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { OP, applyOps, type CarMesh, type GeoOp } from '../carMesh';
import { coplanar, cornersAt, hidden, vpos, type Topo } from '../carTopo';
import { GIZMO_SIZE, makeGizmo } from '../gizmo';
import { drawOf, freshObj, meshOf, topoOf, type Doc, type Obj, type ViewMode } from './doc';
import type { Stroke } from './sculpt';
import { FIN } from '../../gen/landmark';
import { classOf, lookOf } from './looks';
import { vertsOfIds } from './ops';
import { CageGizmo, type CageShape } from './cage';

/** where a model's own coordinates are drawn */
export interface Placer {
  /** before the objects are placed: what the whole model decides (the ground under its groups) */
  begin(doc: Doc): void;
  /** an object's vertices as drawn (may be `m.pos` itself) and their texture coordinates for the game's materials */
  place(o: Obj, m: CarMesh): { pos: Float32Array; uv: Float32Array | null };
  /** the model's frame to the picture's, for object `o` round point `near` of the model (rigid: a draped object's own
   *  rise at that point) */
  frame(o: Obj, out: THREE.Matrix4, near?: THREE.Vector3): THREE.Matrix4;
  /** an instanced object's matrices in the picture, and where the mesh they are drawn by stands */
  instances(o: Obj): { matrices: Float32Array; count: number; at: THREE.Vector3 } | null;
  /** the whole model moved in the editor (the game's placement of it): every drawn object's matrix */
  readonly moved: THREE.Matrix4;
  /** the material an object's draw `c` takes in the Materials view instead of the game's (a garment's fabric on its
   *  texture coordinates: the part editor's Fabric tab); null: the game's */
  material?(o: Obj, c: number): THREE.Material | null;
}

export interface StageView {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  /** where the objects are drawn, and where the marks are (drawn after, over them) */
  readonly scene: THREE.Object3D;
  readonly overlay: THREE.Object3D;
  /** the element the pointer is on */
  readonly dom: HTMLElement;
  /** the picture's size (CSS px) */
  size(): { w: number; h: number };
  /** the three draws' materials: solid, mirror glass, clear glass */
  materials(): [THREE.Material, THREE.Material, THREE.Material];
  /** the marks need the objects' depth drawn again under them (the game's overlay has none of the scene's) */
  readonly occlude: boolean;
  /** drawn objects' names' beginnings, by draw (the game knows its casters and its glass by name) */
  readonly names: [string, string, string];
  /** ask for a frame (the studio draws when asked; the game draws every frame) */
  redraw(): void;
}

export type Hit = { key: string; id: number };
export type Surface = { key: string; id: number; k: number; at: THREE.Vector3; n: THREE.Vector3 };
/** what the line tool and the vertex and edge selection snap to (src/editor/vehiclePreview.ts Snap), in an object */
export type Snap = ({ kind: 'vertex'; v: number; pos: THREE.Vector3 } | { kind: 'edge'; e: number; s: number; pos: THREE.Vector3; mid: boolean }) & { of: Topo; key: string };
export type GizmoTarget =
  | { kind: 'ids'; key: string; ids: number[]; apart: boolean }
  | { kind: 'verts'; key: string; verts: number[] }
  | { kind: 'objects'; keys: string[] };
/** what the gizmo let go of: the transform in the model's frame (three rows of four), and for corners which */
export type GizmoDone =
  | { kind: 'ids'; key: string; ids: number[]; apart: boolean; m: THREE.Matrix4; corners: number[] }
  | { kind: 'verts'; key: string; m: THREE.Matrix4; corners: number[] }
  | { kind: 'objects'; keys: string[]; m: THREE.Matrix4 };

interface Incident { off: Int32Array; list: Int32Array }
function incident(idx: ArrayLike<number>, nv: number): Incident {
  const off = new Int32Array(nv + 1);
  for (let k = 0; k < idx.length; k++) off[idx[k] + 1]++;
  for (let v = 0; v < nv; v++) off[v + 1] += off[v];
  const pos = off.slice(0, nv), list = new Int32Array(idx.length);
  for (let k = 0; k < idx.length; k++) list[pos[idx[k]]++] = (k / 3) | 0;
  return { off, list };
}

/** how far along the ray it meets triangle `t` (Infinity: it does not), and where on it (u, v of its second and third
 *  corners) */
const _uv = { u: 0, v: 0 };
function hit(pos: ArrayLike<number>, idx: ArrayLike<number>, t: number, o: THREE.Vector3, d: THREE.Vector3): number {
  const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
  const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
  const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
  const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-14) return Infinity;
  const inv = 1 / det, tx = o.x - pos[a], ty = o.y - pos[a + 1], tz = o.z - pos[a + 2];
  const u = (tx * px + ty * py + tz * pz) * inv;
  if (u < -1e-4 || u > 1 + 1e-4) return Infinity;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const v = (d.x * qx + d.y * qy + d.z * qz) * inv;
  if (v < -1e-4 || u + v > 1 + 1e-4) return Infinity;
  const s = (e2x * qx + e2y * qy + e2z * qz) * inv;
  _uv.u = u; _uv.v = v;
  return s > 0 ? s : Infinity;
}

function pickMaterial(base: number): THREE.RawShaderMaterial {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, blending: THREE.NoBlending, side: THREE.DoubleSide, uniforms: { uBase: { value: base } },
    vertexShader: /* glsl */ `precision highp float; precision highp int;
      uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix; uniform int uBase;
      in vec3 position; flat out int vId;
      void main() { vId = gl_VertexID + uBase; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `precision highp float; precision highp int;
      flat in int vId; out vec4 oId;
      void main() { int k = vId + 1; oId = vec4(float(k & 255), float((k >> 8) & 255), float((k >> 16) & 255), 255.0) / 255.0; }`,
  });
}

/** lines and points over the model, a hair nearer the eye than the faces they lie on; `uThrough`: a fixed step nearer,
 *  so what is a hand's width behind a face shows too (the car editor's See through) */
function overlayMaterial(points: boolean, color: number, opacity: number, size = 4): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uSize: { value: size }, uThrough: { value: 0 } },
    vertexShader: 'uniform float uSize; uniform float uThrough;\nvoid main() {\n  vec4 mv = modelViewMatrix * vec4(position, 1.0);\n  if (uThrough < 0.5) mv.xyz *= 0.9985;\n  gl_Position = projectionMatrix * mv;\n  if (uThrough > 0.5) gl_Position.z -= 6e-4 * gl_Position.w;\n  gl_PointSize = uSize;\n}',
    fragmentShader: points
      ? 'uniform vec3 uColor; uniform float uOpacity;\nvoid main() {\n  vec2 d = gl_PointCoord - 0.5;\n  if (dot(d, d) > 0.25) discard;\n  gl_FragColor = vec4(uColor, uOpacity);\n}'
      : 'uniform vec3 uColor; uniform float uOpacity;\nvoid main() { gl_FragColor = vec4(uColor, uOpacity); }',
    transparent: true, depthWrite: false, toneMapped: false,
  });
}

/** one colour, lit from one side: the plain and the objects' views (no lights needed, so the same in the game) */
function flatMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xb9b6b0) }, uOpacity: { value: 1 } }, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN;\nvoid main() { vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; varying vec3 vN;\nvoid main() {\n  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);\n  float l = 0.42 + 0.5 * max(dot(n, normalize(vec3(0.35, 0.8, 0.55))), 0.0) + 0.12 * max(dot(n, normalize(vec3(-0.6, 0.3, -0.5))), 0.0);\n  gl_FragColor = vec4(uColor * l, uOpacity);\n}',
  });
}
/** the model drawn over the game faded behind it (the game's view, its Game slider under 1): its materials' colours,
 *  lit as the plain view is, in the overlay after its depth is cleared, so nothing of the city hides it */
function echoMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 1 } }, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    vertexShader: 'attribute vec4 aCol; varying vec3 vN; varying vec3 vC;\nvoid main() { vC = aCol.rgb; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uOpacity; varying vec3 vN; varying vec3 vC;\nvoid main() {\n  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);\n  float l = 0.5 + 0.45 * max(dot(n, normalize(vec3(0.35, 0.8, 0.55))), 0.0) + 0.1 * max(dot(n, normalize(vec3(-0.6, 0.3, -0.5))), 0.0);\n  gl_FragColor = vec4(vC * l, uOpacity);\n}',
  });
}
/** the backdrop the game fades toward under the model (the window's studio's) */
const VEIL = 0x2a2d33;
const OBJECT_COLOURS = [0x6fa8dc, 0xe69138, 0x93c47d, 0xc27ba0, 0xf1c232, 0x76a5af, 0xe06666, 0x8e7cc3, 0xb6d7a8, 0xd5a6bd, 0x9fc5e8, 0xf9cb9c];

/** an object as it is drawn */
interface Shown {
  key: string;
  /** what it was made from: made again when these are not the object's any more */
  ops: readonly GeoOp[]; mats: readonly string[];
  mesh: CarMesh;
  /** its vertices in the picture (the model's own where the placer leaves them) */
  dpos: Float32Array;
  position: THREE.BufferAttribute; normal: THREE.BufferAttribute;
  /** the three draws (solid, glass, clear), each over the same vertices with an index of its own */
  draws: THREE.Mesh[];
  pick: THREE.Mesh; base: number;
  /** the selection's marks: the same vertices, an index as long as the object's, rewritten in place */
  hl: THREE.Mesh;
  occ: THREE.Mesh | null;
  inst: THREE.InstancedMesh[];
  inc?: Incident;
  tris: number;
  colour: number;
}

const ORANGE = 0xff8a1f;

/** the key of an object not made yet (a shape drawn on open ground): its frame is a new object's */
export const NEW_KEY = '@new';
const GHOST: Obj = freshObj(NEW_KEY, NEW_KEY, { pos: new Float32Array(9), nrm: new Int8Array(9), col: new Uint8Array(12), pm: new Uint8Array(6), uv: null, idx: new Uint32Array([0, 1, 2]) }, ['']);

export class ModelStage {
  readonly root = new THREE.Group();
  readonly marks = new THREE.Group();
  private readonly shown = new Map<string, Shown>();
  private doc: Doc | null = null;
  private readonly pickScene = new THREE.Scene();
  private readonly pickTarget = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
  private nextBase = 0;
  private readonly flat = flatMaterial();
  private readonly normals = new THREE.MeshNormalMaterial();
  private readonly flats = OBJECT_COLOURS.map((c) => { const m = flatMaterial(); m.uniforms.uColor.value.set(c); return m; });
  private readonly hlMat = new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false });
  private readonly occMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  /** the see-through copies of the materials (an object faded, Kobina 15 Dec 2026): by material, by opacity in 5% steps */
  private readonly fadedMats = new Map<THREE.Material, Map<number, THREE.Material>>();
  private readonly echoMat = echoMaterial();
  /** frees the gizmo's grey handle materials (lockGrey) */
  private readonly ungrey: () => void;
  private readonly veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    // (blended, but drawn with the opaque, so before the overlay's depth is cleared and the model drawn again: three
    // puts what is `transparent` after everything opaque, whatever its order)
    uniforms: { uColor: { value: new THREE.Color(VEIL) }, uOpacity: { value: 0 } }, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uOpacity;\nvoid main() { gl_FragColor = vec4(uColor, uOpacity); }',
  }));
  // the marks of the object worked in
  private readonly edgeLines = new THREE.LineSegments(new THREE.BufferGeometry(), overlayMaterial(false, 0x10141a, 0.9));
  private readonly softLines = new THREE.LineSegments(new THREE.BufferGeometry(), overlayMaterial(false, 0x10141a, 0.22));
  private readonly looseLines = new THREE.LineSegments(new THREE.BufferGeometry(), overlayMaterial(false, 0x35c8ff, 1));
  /** every other object's lines of the editor's own (Kobina, 30 Nov 2026: lines drawn anywhere, as SketchUp's: they stay
   *  in sight, whichever object is worked in) */
  private readonly wires = new THREE.LineSegments(new THREE.BufferGeometry(), overlayMaterial(false, 0x35c8ff, 0.8));
  private wiresOf: { doc: Doc; active: string | null; alone: boolean } | null = null;
  private readonly dots = new THREE.Points(new THREE.BufferGeometry(), overlayMaterial(true, 0x10141a, 0.95, 5));
  private readonly selDots = new THREE.Points(new THREE.BufferGeometry(), overlayMaterial(true, ORANGE, 1, 10));
  private readonly selLines = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({ color: ORANGE, linewidth: 3, depthTest: false, transparent: true, toneMapped: false }));
  private readonly guide = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x35c8ff, depthTest: false, transparent: true, toneMapped: false }));
  private readonly clear = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }));
  private marksOf: Topo | null = null;
  private marksWire = false;
  readonly gizmo: TransformControls;
  private readonly proxy = new THREE.Object3D();
  private gz: (GizmoTarget & { start: THREE.Matrix4; half?: THREE.Vector3; at0?: THREE.Vector3; sc0?: THREE.Vector3; corners?: number[]; v0?: number; v1?: number; pos0?: Float32Array; nrm0?: Int8Array; base?: Map<string, THREE.Matrix4>; frame?: THREE.Matrix4 }) | null = null;
  onGizmo: ((d: GizmoDone) => void) | null = null;
  /** after a drag: the picture may be of a mesh in hand, to be brought up to the document again */
  onStale: (() => void) | null = null;
  /** the object worked in (its edges and vertices are the marks) */
  active: string | null = null;
  view: ViewMode = 'finish';
  wire = true;
  through = false;
  showEdges = false;
  showDots = false;
  /** only the object worked in is drawn */
  alone = false;
  /** each object's opacity (absent: solid), and the game's round the model in the game's view (1: as drawn) */
  fade: Readonly<Record<string, number>> = {};
  worldFade = 1;

  constructor(readonly v: StageView, readonly placer: Placer) {
    v.scene.add(this.root); loose(this.root);
    v.overlay.add(this.marks);
    this.root.name = 'model_edit';
    this.marks.name = 'model_marks';
    // (the game's overlay holds none of the scene's depth: it is cleared, then the objects' depth drawn, before the marks)
    this.clear.frustumCulled = false;
    this.clear.renderOrder = -1000;
    this.clear.onBeforeRender = (r) => { r.clearDepth(); };
    if (v.occlude) this.marks.add(this.clear);
    // (the game faded toward the backdrop, under the model drawn again over it: before the depth is cleared)
    this.veil.frustumCulled = false; this.veil.renderOrder = -1001; this.veil.visible = false;
    if (v.occlude) this.marks.add(this.veil);
    for (const m of [this.edgeLines, this.softLines, this.looseLines, this.wires, this.dots, this.selDots, this.selLines, this.guide]) { m.frustumCulled = false; m.visible = false; this.marks.add(m); }
    this.selDots.material.depthTest = false;
    this.selDots.renderOrder = 20; this.selLines.renderOrder = 19; this.guide.renderOrder = 21;
    this.gizmo = makeGizmo(v.camera, v.dom);
    this.ungrey = lockGrey(this.gizmo, () => this.lock);
    this.marks.add(this.proxy);
    const helper = this.gizmo.getHelper();
    helper.visible = false;
    this.marks.add(helper);
    this.gizmo.addEventListener('dragging-changed', (e) => this.dragged(!!(e as unknown as { value: boolean }).value));
    this.gizmo.addEventListener('objectChange', () => { this.anchorScale(); this.movedNow(); });
    this.gizmo.addEventListener('change', () => v.redraw());
  }

  dispose(): void {
    this.detach();
    this.gizmo.dispose();
    this.ungrey();
    if (this.cageG) { this.marks.remove(this.cageG); this.cageG.free(); this.cageG = null; }
    for (const s of this.shown.values()) this.drop(s);
    this.shown.clear();
    this.v.scene.remove(this.root);
    this.v.overlay.remove(this.marks);
    this.pickTarget.dispose();
    for (const m of [this.edgeLines, this.softLines, this.looseLines, this.wires, this.dots, this.selDots, this.guide]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.selLines.geometry.dispose(); this.selLines.material.dispose();
    this.flat.dispose(); this.normals.dispose(); this.flats.forEach((m) => m.dispose()); this.hlMat.dispose(); this.occMat.dispose(); this.echoMat.dispose();
    for (const by of this.fadedMats.values()) for (const m of by.values()) m.dispose();
    this.veil.geometry.dispose(); (this.veil.material as THREE.Material).dispose();
  }

  private drop(s: Shown): void {
    for (const d of s.draws) { this.root.remove(d); d.geometry.dispose(); }
    this.pickScene.remove(s.pick);
    s.pick.geometry.dispose(); (s.pick.material as THREE.Material).dispose();
    this.marks.remove(s.hl); s.hl.geometry.dispose();
    if (s.occ) { this.marks.remove(s.occ); s.occ.geometry.dispose(); }
    for (const i of s.inst) { this.root.remove(i); i.geometry.dispose(); i.dispose(); }
  }

  // ---- the objects drawn

  /** the picture brought up to `doc` (objects made again where they changed), with `sel` (ids of the object worked in)
   *  and `osel` (objects whole) lit */
  sync(doc: Doc | null, sel: readonly number[], osel: readonly string[]): void {
    if (this.gizmo.dragging || this.modalD) return;
    const was = this.doc;
    this.doc = doc;
    if (!doc) { for (const s of this.shown.values()) this.drop(s); this.shown.clear(); this.hideMarks(); this.wires.visible = false; this.wiresOf = null; return; }
    if (doc !== was) this.placer.begin(doc);
    // (the game's lighting tells its shadow casters as things join and leave its scene: where objects are made again,
    // the stage's group leaves first and joins again after, so the new ones cast and the old ones are forgotten)
    const remake = [...this.shown].some(([k, s]) => { const o = doc.objs[k]; return !o || s.ops !== o.ops || s.mats !== o.mats; }) || doc.order.some((k) => !this.shown.has(k));
    if (remake) this.v.scene.remove(this.root);
    for (const [k, s] of this.shown) if (!doc.objs[k]) { this.drop(s); this.shown.delete(k); }
    const mats = this.v.materials();
    doc.order.forEach((k, n) => {
      const o = doc.objs[k];
      let s = this.shown.get(k);
      if (s && (s.ops !== o.ops || s.mats !== o.mats)) { this.drop(s); s = undefined; }
      if (!s) { s = this.make(o, meshOf(o), n); this.shown.set(k, s); }
      const on = !o.hidden && (!this.alone || !this.active || k === this.active), a = this.fade[k] ?? 1;
      s.draws.forEach((d, c) => {
        d.visible = on && (d.geometry.index?.count ?? 0) > 0;
        d.material = this.faded((this.view === 'finish' ? this.placer.material?.(o, c) : null) ?? this.matOf(mats, c, s!.colour), a);
        d.matrix.copy(this.placer.moved);
      });
      for (const i of s.inst) { i.visible = on; i.matrix.copy(this.placer.moved).multiply(_m1.makeTranslation(i.userData.at as THREE.Vector3)); i.material = this.faded(this.matOf(mats, (i.userData.mat as number) === 1 ? 1 : 0, s.colour), a); }
      s.pick.visible = on && !o.inst;
      s.pick.matrix.copy(this.placer.moved);
      // (in the overlay: the object's depth under the marks, or, with the game faded, the object drawn again over it; a
      // faded object hides no marks behind it)
      if (s.occ) {
        const echo = this.worldFade < 1;
        s.occ.visible = on && !o.inst && (echo || a >= 1);
        s.occ.material = echo ? this.faded(this.echoMat, a) : this.occMat;
        s.occ.matrix.copy(this.placer.moved);
      }
      s.hl.matrix.copy(this.placer.moved);
      this.light(s, o, osel.includes(k) ? null : k === this.active ? sel : []);
      s.hl.visible = on && s.hl.geometry.drawRange.count > 0;
    });
    if (remake) this.v.scene.add(this.root);
    const veil = this.veil.material as THREE.ShaderMaterial;
    this.veil.visible = this.worldFade < 1;
    veil.uniforms.uOpacity.value = 1 - this.worldFade;
    this.baseMarks();
    this.v.redraw();
  }

  /** every object placed again (a host's placer changed: a garment posed another way); the session's apply draws them */
  replaceAll(): void {
    if (this.gizmo.dragging || this.modalD) return;
    for (const s of this.shown.values()) this.drop(s);
    this.shown.clear();
    this.marksOf = null;
    this.wiresOf = null;
  }

  private make(o: Obj, m: CarMesh, n: number): Shown {
    const nv = m.pos.length / 3, nt = m.idx.length / 3;
    const placed = this.placer.place(o, m), dpos = placed.pos;
    const aCol = new Uint8Array(nv * 4), aPbr = new Uint8Array(nv * 4), cls = new Uint8Array(o.mats.length || 1);
    // (the game draws no clear glass instanced: an instanced part of it is solid glazing, src/gen/landmark.ts)
    const looks = o.mats.map((name) => { const l = lookOf(name); return o.inst && l.clear ? { ...l, clear: false, a: FIN.glassy, e: [26, 51, 255, 0] as [number, number, number, number] } : l; });
    looks.forEach((l, i) => { cls[i] = classOf(l); });
    for (let v = 0; v < nv; v++) {
      const l = looks[m.pm[v * 2]] ?? looks[0];
      if (!l) continue;
      aCol[v * 4] = l.rgb[0]; aCol[v * 4 + 1] = l.rgb[1]; aCol[v * 4 + 2] = l.rgb[2]; aCol[v * 4 + 3] = l.a;
      aPbr[v * 4] = l.e[0]; aPbr[v * 4 + 1] = l.e[1]; aPbr[v * 4 + 2] = l.e[2]; aPbr[v * 4 + 3] = l.e[3];
    }
    const position = new THREE.BufferAttribute(dpos, 3), normal = new THREE.BufferAttribute(m.nrm, 3, true);
    const uv = new THREE.BufferAttribute(placed.uv ?? new Float32Array(nv * 2), 2);
    const col = new THREE.BufferAttribute(aCol, 4, true), pbr = new THREE.BufferAttribute(aPbr, 4, true), frame = new THREE.BufferAttribute(new Uint8Array(nv * 4), 4, true);
    position.setUsage(THREE.DynamicDrawUsage); normal.setUsage(THREE.DynamicDrawUsage);
    // (each draw's triangles: by its first corner's material)
    const by: number[][] = [[], [], []];
    for (let k = 0; k < nt; k++) { const a = m.idx[k * 3]; by[cls[m.pm[a * 2]] ?? 0].push(m.idx[k * 3], m.idx[k * 3 + 1], m.idx[k * 3 + 2]); }
    const sphere = new THREE.Sphere();
    { const b = new THREE.Box3().setFromBufferAttribute(position); if (b.isEmpty()) sphere.set(new THREE.Vector3(), 0); else b.getBoundingSphere(sphere); }
    const geo = (index: ArrayLike<number> | null): THREE.BufferGeometry => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', position); g.setAttribute('normal', normal); g.setAttribute('uv', uv); g.setAttribute('aCol', col);
      g.setAttribute('aPbr', pbr); g.setAttribute('aRoom', pbr); g.setAttribute('aFrame', frame);
      if (index) g.setIndex(new THREE.BufferAttribute(index instanceof Uint32Array ? index : Uint32Array.from(index), 1));
      g.boundingSphere = sphere.clone();
      return g;
    };
    const inst = this.placer.instances(o), draws: THREE.Mesh[] = [], insts: THREE.InstancedMesh[] = [];
    by.forEach((list, c) => {
      const d = new THREE.Mesh(geo(list), this.flat);
      d.name = `${this.v.names[c]}edit_${o.key}__m`;
      d.matrixAutoUpdate = false;
      d.visible = false;
      // (an instanced object's shape is drawn by its instances only)
      if (!inst) { this.root.add(d); draws.push(d); return; }
      d.geometry.dispose();
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo(list), this.flat, inst.count);
      im.instanceMatrix = new THREE.InstancedBufferAttribute(inst.matrices, 16);
      im.matrixAutoUpdate = false;
      im.userData.at = inst.at.clone();
      im.name = `${this.v.names[c === 2 ? 0 : c]}edit_${o.key}__mi`;
      im.userData.mat = c;
      im.frustumCulled = false;
      this.root.add(im);
      insts.push(im);
    });
    const base = this.nextBase;
    this.nextBase += nv + 8;
    const pick = new THREE.Mesh(geo(m.idx), pickMaterial(base));
    pick.matrixAutoUpdate = false;
    pick.frustumCulled = false;
    this.pickScene.add(pick);
    const hl = new THREE.Mesh(geo(new Uint32Array(Math.max(3, m.idx.length))), this.hlMat);
    hl.geometry.setDrawRange(0, 0);
    hl.matrixAutoUpdate = false; hl.frustumCulled = false; hl.visible = false; hl.renderOrder = 5;
    this.marks.add(hl);
    let occ: THREE.Mesh | null = null;
    if (this.v.occlude && !inst) {
      occ = new THREE.Mesh(geo(m.idx), this.occMat);
      occ.matrixAutoUpdate = false; occ.frustumCulled = false; occ.renderOrder = -999;
      this.marks.add(occ);
    }
    return { key: o.key, ops: o.ops, mats: o.mats, mesh: m, dpos, position, normal, draws, pick, base, hl, occ, inst: insts, tris: nt, colour: n };
  }

  /** triangles `ids` of an object lit (null: all of it) */
  private light(s: Shown, o: Obj, ids: readonly number[] | null): void {
    const index = s.hl.geometry.index!, out = index.array as Uint32Array, src = s.mesh.idx;
    let k = 0;
    if (ids === null) { const n = Math.min(out.length, src.length); out.set(src.subarray(0, n)); k = n; }
    else if (ids.length && s.mesh === meshOf(o)) {
      const d = drawOf(o);
      for (const t of ids) { const j = d[t] ?? -1; if (j >= 0 && k + 3 <= out.length) { out[k++] = src[j * 3]; out[k++] = src[j * 3 + 1]; out[k++] = src[j * 3 + 2]; } }
    }
    index.clearUpdateRanges();
    index.addUpdateRange(0, Math.max(k, 3));
    index.needsUpdate = true;
    s.hl.geometry.setDrawRange(0, k);
  }

  /** `m` drawn at opacity `a` (1: `m` itself): a see-through copy, made once for each 5% step */
  private faded(m: THREE.Material, a: number): THREE.Material {
    if (a >= 1) return m;
    const k = Math.max(1, Math.round(a * 20)) / 20;
    let by = this.fadedMats.get(m);
    if (!by) this.fadedMats.set(m, (by = new Map()));
    let f = by.get(k);
    if (f) return f;
    try { f = m.clone(); } catch { f = this.flat.clone(); }
    // (three's copy leaves out the game's own shader changes: they are the same program's)
    f.onBeforeCompile = m.onBeforeCompile;
    f.customProgramCacheKey = m.customProgramCacheKey;
    f.transparent = true; f.opacity = k; f.depthWrite = false;
    const u = (f as THREE.ShaderMaterial).uniforms;
    if (u?.uOpacity) u.uOpacity.value = k;
    by.set(k, f);
    return f;
  }

  /** the material an object's draw `c` takes in the view in hand */
  private matOf(mats: readonly THREE.Material[], c: number, colour: number): THREE.Material {
    return this.view === 'finish' ? mats[c] : this.view === 'objects' ? this.flats[colour % this.flats.length] : this.view === 'normals' ? this.normals : this.flat;
  }

  // ---- a brush's stroke shown as it goes (src/editor/model/sculpt.ts): the object's drawn vertices moved, on arrays of
  // the picture's own (the object's mesh is not touched: the stroke lands as a step, or is let go)
  // (one held per object: a brush's, or the Blender keys' proportional move, one; Skew and Distort, every object framed)
  private sc = new Map<string, { pos0: Float32Array; lines: { a: THREE.BufferAttribute; base: Float32Array; verts: number[] }[] }>();
  /** the vertex of the object each of the marks' points is at: the hard edges', the faint edges', the dots' */
  private marksVerts: [number[], number[], number[]] = [[], [], []];
  sculptBegin(key: string): boolean {
    const s = this.shown.get(key), o = this.doc?.objs[key];
    if (!s || !o || o.inst || s.mesh !== meshOf(o)) return false;
    const pos = (s.position.array as Float32Array).slice(), nrm = (s.normal.array as Int8Array).slice();
    s.position.array = pos; s.normal.array = nrm; s.dpos = pos;
    // (the mesh's lines and dots follow the stroke: Kobina, 19 Nov 2026, "the mesh lines vanish until I let go ... I
    // should see the shape change live")
    const lines = this.marksOf === topoOf(o) ? [this.edgeLines, this.softLines, this.dots].map((m, i) => {
      const a = m.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      return a && a.count === this.marksVerts[i].length ? { a, base: (a.array as Float32Array).slice(), verts: this.marksVerts[i] } : null;
    }).filter((x): x is NonNullable<typeof x> => !!x) : [];
    this.sc.set(key, { pos0: pos.slice(), lines });
    return true;
  }
  sculptShow(stroke: Stroke): void {
    const sc = this.sc.get(stroke.o.key), s = sc ? this.shown.get(stroke.o.key) : null;
    if (!sc || !s) return;
    const P = s.position.array as Float32Array, N = s.normal.array as Int8Array, P0 = sc.pos0;
    let lo = Infinity, hi = -1;
    stroke.take((mv, dx, dy, dz, nx, ny, nz) => {
      P[mv * 3] = P0[mv * 3] + dx; P[mv * 3 + 1] = P0[mv * 3 + 1] + dy; P[mv * 3 + 2] = P0[mv * 3 + 2] + dz;
      N[mv * 3] = nx; N[mv * 3 + 1] = ny; N[mv * 3 + 2] = nz;
      if (mv < lo) lo = mv; if (mv > hi) hi = mv;
    });
    if (hi < 0) return;
    for (const A of [s.position, s.normal]) { A.clearUpdateRanges(); A.addUpdateRange(lo * 3, (hi - lo + 1) * 3); A.needsUpdate = true; }
    const V = stroke.vp, V0 = stroke.vp0;
    for (const L of sc.lines) {
      const out = L.a.array as Float32Array, vs = L.verts;
      for (let i = 0; i < vs.length; i++) { const v = vs[i] * 3; out[i * 3] = L.base[i * 3] + V[v] - V0[v]; out[i * 3 + 1] = L.base[i * 3 + 1] + V[v + 1] - V0[v + 1]; out[i * 3 + 2] = L.base[i * 3 + 2] + V[v + 2] - V0[v + 2]; }
      L.a.needsUpdate = true;
    }
    this.v.redraw();
  }
  /** the stroke done with: the object drawn again from the document (as the step has it, or as it was) */
  sculptEnd(): void {
    const keys = [...this.sc.keys()];
    this.sc.clear();
    this.marksOf = null;
    for (const k of keys) { const s = this.shown.get(k); if (s) s.ops = []; }
  }

  /** triangles of the object worked in lit while a brush or a box is over them (the selection's marks put back by `sync`) */
  preview(key: string | null, ids: readonly number[]): void {
    const s = key ? this.shown.get(key) : null, o = key ? this.doc?.objs[key] : null;
    if (!s || !o) return;
    this.light(s, o, ids);
    s.hl.visible = s.hl.geometry.drawRange.count > 0;
    this.v.redraw();
  }

  // ---- the marks: the object worked in's edges, vertices and lines

  private hideMarks(): void { for (const m of [this.edgeLines, this.softLines, this.looseLines, this.dots, this.selDots, this.selLines]) m.visible = false; }

  /** a vertex of `T` where it is drawn (`s`'s picture) */
  private at(s: Shown, T: Topo, v: number, out: number[]): void {
    if (s.dpos === s.mesh.pos) { out.push(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]); return; }
    const k = T.vTris[v]?.[0];
    if (k !== undefined) for (let c = 0; c < 3; c++) if (T.vOf[k * 3 + c] === v) { const i = s.mesh.idx[k * 3 + c] * 3; out.push(s.dpos[i], s.dpos[i + 1], s.dpos[i + 2]); return; }
    const p = new THREE.Vector3(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]), o = this.doc!.objs[s.key];
    p.applyMatrix4(this.placer.frame(o, _m1, p));
    out.push(p.x, p.y, p.z);
  }

  /** an edge between two faces that lie in one plane with one material: a face's own triangulation, drawn faint */
  soft(T: Topo, e: number): boolean {
    const E = T.edges[e];
    if (E.loose.length || E.tris.length !== 2) return false;
    const [a, b] = E.tris, m = T.mesh;
    // (a face the editor made, a shape cut into a wall, keeps its edge though it lies in the wall's plane)
    if (T.face[a] !== T.face[b] && (m.face[a] >= 0 || m.face[b] >= 0)) return false;
    return m.pm[m.idx[a * 3] * 2] === m.pm[m.idx[b * 3] * 2] && coplanar(T, T.face[a], T.face[b]);
  }
  /** an edge the marks show and the tools take: not inside a face, and not a face's own triangulation unless the mesh is shown */
  seen(T: Topo, e: number): boolean { return !hidden(T, e) && (this.wire || !this.soft(T, e)); }

  /** the lines of the editor's own of every object shown, but the one worked in where its marks show its own */
  private wireMarks(mine: boolean): void {
    const doc = this.doc, active = mine ? this.active : null;
    if (!doc) { this.wires.visible = false; return; }
    if (!this.wiresOf || this.wiresOf.doc !== doc || this.wiresOf.active !== active || this.wiresOf.alone !== this.alone) {
      this.wiresOf = { doc, active, alone: this.alone };
      const out: number[] = [];
      for (const k of doc.order) {
        const o = doc.objs[k], s = this.shown.get(k);
        if (!o || !s || k === active || o.hidden || o.inst || s.mesh !== meshOf(o) || !s.mesh.loose.some((L) => L.alive) || (this.alone && this.active && k !== this.active)) continue;
        const T = topoOf(o);
        for (const e of T.looseEdges) { this.at(s, T, T.edges[e].a, out); this.at(s, T, T.edges[e].b, out); }
      }
      this.wires.geometry.dispose();
      this.wires.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    }
    this.wires.matrixAutoUpdate = false;
    this.wires.matrix.copy(this.placer.moved);
    const u = (this.wires.material as THREE.ShaderMaterial).uniforms;
    if (u?.uThrough) u.uThrough.value = this.through ? 1 : 0;
    this.wires.visible = (this.wires.geometry.getAttribute('position')?.count ?? 0) > 0;
  }

  private baseMarks(): void {
    const o = this.active ? this.doc?.objs[this.active] : null, s = o ? this.shown.get(o.key) : null;
    // (a locked object worked in, taken by its row: its edges and vertices not shown, as none of them can be taken)
    const want = !!o && !!s && !o.inst && !o.hidden && !o.locked && s.mesh === meshOf(o) && (this.showEdges || this.showDots);
    this.wireMarks(want && this.showEdges);
    if (!want) { this.hideMarks(); this.marksOf = null; return; }
    const T = topoOf(o!);
    if (this.marksOf !== T || this.marksWire !== this.wire) {
      this.marksOf = T;
      this.marksWire = this.wire;
      const hard: number[] = [], softs: number[] = [], lo: number[] = [], dots: number[] = [], has = new Uint8Array(T.nV);
      const hv: number[] = [], sv: number[] = [], dv: number[] = [];
      T.edges.forEach((E, e) => {
        if (hidden(T, e)) return;
        const soft = this.soft(T, e);
        if (soft && !this.wire) return;
        const out = !E.tris.length ? lo : soft ? softs : hard;
        this.at(s!, T, E.a, out); this.at(s!, T, E.b, out);
        if (out === hard) hv.push(E.a, E.b); else if (out === softs) sv.push(E.a, E.b);
        has[E.a] = has[E.b] = 1;
      });
      for (let v = 0; v < T.nV; v++) if (has[v]) { this.at(s!, T, v, dots); dv.push(v); }
      this.marksVerts = [hv, sv, dv];
      for (const [m, a] of [[this.edgeLines, hard], [this.softLines, softs], [this.looseLines, lo], [this.dots, dots]] as const) {
        m.geometry.dispose();
        m.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
      }
    }
    for (const m of [this.edgeLines, this.softLines, this.looseLines, this.dots, this.selDots, this.selLines]) {
      m.matrixAutoUpdate = false;
      m.matrix.copy(this.placer.moved);
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      if (u?.uThrough) u.uThrough.value = this.through ? 1 : 0;
    }
    this.edgeLines.visible = this.softLines.visible = this.looseLines.visible = this.showEdges;
    this.dots.visible = this.showDots;
  }

  /** the vertices and edges selected in the object worked in, marked large over everything */
  markPath(verts: readonly number[], edges: readonly number[]): void {
    const o = this.active ? this.doc?.objs[this.active] : null, s = o ? this.shown.get(o.key) : null;
    const T = o && s && !o.locked && s.mesh === meshOf(o) && (verts.length || edges.length) ? topoOf(o) : null;
    const dv: number[] = [], dl: number[] = [];
    if (T && s) {
      for (const v of verts) if (v < T.nV) this.at(s, T, v, dv);
      for (const e of edges) if (e < T.edges.length) { this.at(s, T, T.edges[e].a, dl); this.at(s, T, T.edges[e].b, dl); }
    }
    this.selDots.geometry.dispose();
    this.selDots.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(dv, 3));
    this.selLines.geometry.dispose();
    this.selLines.geometry = new LineSegmentsGeometry();
    if (dl.length) this.selLines.geometry.setPositions(dl);
    const { w, h } = this.v.size();
    this.selLines.material.resolution.set(w, h);
    this.selDots.visible = dv.length > 0;
    this.selLines.visible = dl.length > 0;
    this.v.redraw();
  }

  /** lines of the picture's own (a measure, a slice's cut, a shape's plane), in the model's frame of object `key` */
  /** lines (pairs of points) in object `key`'s model frame; with no key, in the scene's own (the Blender keys' axis);
   *  in `colour` (cyan where none is given) */
  guideLines(key: string | null, pts: readonly THREE.Vector3[], colour = 0x35c8ff): void {
    const o = key ? this.doc?.objs[key] : null, out: number[] = [];
    if (o) for (const p of pts) { const q = p.clone().applyMatrix4(this.placer.frame(o, _m1, p)); out.push(q.x, q.y, q.z); }
    else if (!key) for (const p of pts) out.push(p.x, p.y, p.z);
    this.guide.geometry.dispose();
    this.guide.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    this.guide.material.color.set(colour);
    this.guide.matrixAutoUpdate = false;
    if (o) this.guide.matrix.copy(this.placer.moved); else this.guide.matrix.identity();
    this.guide.visible = out.length > 0;
    this.v.redraw();
  }

  // ---- the pointer

  /** the model's frame of object `key` to the scene's (the placer's, and the model as moved in the editor) */
  frameOf(key: string, near?: THREE.Vector3, out = new THREE.Matrix4()): THREE.Matrix4 {
    const o = this.doc?.objs[key] ?? (key === NEW_KEY ? GHOST : null);
    if (!o) return out.identity();
    return out.multiplyMatrices(this.placer.moved, this.placer.frame(o, _m1, near));
  }

  /** the frame an object not in the document yet would be drawn in (a primitive about to be added) */
  frameFor(o: Obj, near?: THREE.Vector3): THREE.Matrix4 { return new THREE.Matrix4().multiplyMatrices(this.placer.moved, this.placer.frame(o, _m1, near)); }

  /** the ray through (`cx`, `cy`) of the picture, in the scene's frame */
  ray(cx: number, cy: number): THREE.Ray {
    const { w, h } = this.v.size();
    _rc.setFromCamera(_ndc.set((cx / w) * 2 - 1, 1 - (cy / h) * 2), this.v.camera);
    return _rc.ray.clone();
  }
  /** that ray in the model's frame of object `key` (round `near`) */
  rayIn(cx: number, cy: number, key: string, near?: THREE.Vector3): THREE.Ray {
    return this.ray(cx, cy).applyMatrix4(this.frameOf(key, near, _m2).invert());
  }
  /** the eye, in the model's frame of object `key` */
  eyeIn(key: string, near?: THREE.Vector3): THREE.Vector3 {
    return this.v.camera.getWorldPosition(new THREE.Vector3()).applyMatrix4(this.frameOf(key, near, _m2).invert());
  }
  /** where a point of the scene is in the picture (px; w: its distance along the view) */
  screenOfWorld(p: THREE.Vector3): { x: number; y: number; w: number } {
    const { w, h } = this.v.size(), cam = this.v.camera;
    const depth = -_v1.copy(p).applyMatrix4(cam.matrixWorldInverse).z;
    _v1.copy(p).project(cam);
    return { x: ((_v1.x + 1) / 2) * w, y: ((1 - _v1.y) / 2) * h, w: depth };
  }
  /** where a point of object `key`'s model frame is in the picture */
  screenOf(key: string, p: THREE.Vector3): { x: number; y: number; w: number } {
    return this.screenOfWorld(p.clone().applyMatrix4(this.frameOf(key, p, _m2)));
  }
  /** how many metres a pixel is at point `p` of the scene */
  pixelSizeAt(p: THREE.Vector3): number {
    return (2 * Math.max(1e-3, this.screenOfWorld(p).w) * Math.tan(THREE.MathUtils.degToRad(this.v.camera.fov / 2))) / this.v.size().h;
  }
  /** how many metres a pixel is at point `p` of object `key` */
  pixelSize(key: string, p: THREE.Vector3): number {
    return (2 * Math.max(1e-3, this.screenOf(key, p).w) * Math.tan(THREE.MathUtils.degToRad(this.v.camera.fov / 2))) / this.v.size().h;
  }

  /** the triangles under the pixels within `r` of (`cx`, `cy`) (one pixel where `r` is 0), or in the rectangle `rect`:
   *  the nearest along each pixel's ray, of every object drawn */
  under(cx: number, cy: number, r: number, rect?: [number, number, number, number]): Hit[] {
    const { w, h } = this.v.size(), cam = this.v.camera, rd = this.v.renderer;
    const [ax, ay, bx, by] = rect ? [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]), Math.max(rect[1], rect[3])] : [cx - r, cy - r, cx + r, cy + r];
    const x0 = Math.max(0, Math.floor(ax)), y0 = Math.max(0, Math.floor(ay));
    const rw = Math.min(w, Math.floor(bx) + 1) - x0, rh = Math.min(h, Math.floor(by) + 1) - y0;
    if (rw <= 0 || rh <= 0 || !this.shown.size) return [];
    // (the camera's own view offset, the studio's, kept and put back)
    const view = cam.view?.enabled ? { ...cam.view } : null, ox = view ? view.offsetX : 0, oy = view ? view.offsetY : 0;
    this.pickTarget.setSize(rw, rh);
    // (a locked object is not drawn for the pick: what is behind it is taken; src/editor/model/session.ts's lock)
    const locked = [...this.shown.values()].filter((s) => s.pick.visible && this.doc?.objs[s.key]?.locked);
    for (const s of locked) s.pick.visible = false;
    cam.setViewOffset(w, h, ox + x0, oy + y0, rw, rh);
    const r0 = rd.getRenderTarget(), cc = rd.getClearColor(new THREE.Color()), ca = rd.getClearAlpha(), ac = rd.autoClear;
    rd.setRenderTarget(this.pickTarget);
    rd.setClearColor(0x000000, 0);
    rd.autoClear = true;
    rd.clear();
    rd.render(this.pickScene, cam);
    for (const s of locked) s.pick.visible = true;
    rd.setRenderTarget(r0);
    rd.setClearColor(cc, ca);
    rd.autoClear = ac;
    if (view) cam.setViewOffset(view.fullWidth, view.fullHeight, view.offsetX, view.offsetY, view.width, view.height); else cam.clearViewOffset();
    const buf = new Uint8Array(rw * rh * 4);
    rd.readRenderTargetPixels(this.pickTarget, 0, 0, rw, rh, buf);
    const list = [...this.shown.values()].filter((s) => s.pick.visible).sort((a, b) => a.base - b.base);
    const inv = _m2.copy(this.placer.moved).invert(), o = new THREE.Vector3(), d = new THREE.Vector3();
    const out = new Map<string, Set<number>>();
    for (let j = 0; j < rh; j++) {
      for (let i = 0; i < rw; i++) {
        const px = x0 + i + 0.5, py = y0 + (rh - 1 - j) + 0.5;
        if (!rect && r > 0 && (px - cx) ** 2 + (py - cy) ** 2 > r * r) continue;
        const q = (j * rw + i) * 4, id = (buf[q] | (buf[q + 1] << 8) | (buf[q + 2] << 16)) - 1;
        if (id < 0) continue;
        let s: Shown | null = null;
        for (const x of list) { if (x.base > id) break; s = x; }
        if (!s || id - s.base >= s.mesh.pos.length / 3) continue;
        _rc.setFromCamera(_ndc.set((px / w) * 2 - 1, 1 - (py / h) * 2), cam);
        o.copy(_rc.ray.origin).applyMatrix4(inv); d.copy(_rc.ray.direction).transformDirection(inv);
        const inc = (s.inc ??= incident(s.mesh.idx, s.mesh.pos.length / 3)), v = id - s.base;
        let best = Infinity, bt = -1;
        for (let k = inc.off[v]; k < inc.off[v + 1]; k++) { const t = inc.list[k], dd = hit(s.dpos, s.mesh.idx, t, o, d); if (dd < best) { best = dd; bt = t; } }
        if (bt >= 0 && s.mesh.id[bt] >= 0) { let set = out.get(s.key); if (!set) out.set(s.key, set = new Set()); set.add(s.mesh.id[bt]); }
      }
    }
    const hits: Hit[] = [];
    for (const [key, ids] of out) for (const id of ids) hits.push({ key, id });
    return hits;
  }

  /** the triangle under (`cx`, `cy`) (`r`: or the nearest within that many pixels): the object, where the pointer's ray
   *  meets it and the way it faces, in the model's frame */
  surfaceAt(cx: number, cy: number, r = 0, only?: string): Surface | null {
    let hits = this.under(cx, cy, 0);
    if (only) hits = hits.filter((x) => x.key === only);
    if (!hits.length && r > 0) { hits = this.under(cx, cy, r); if (only) hits = hits.filter((x) => x.key === only); }
    const ray = this.ray(cx, cy), inv = _m2.copy(this.placer.moved).invert(), o = ray.origin.clone().applyMatrix4(inv), d = ray.direction.clone().transformDirection(inv);
    // (the pixel's middle too: what was found under the pixel was met by the ray through its middle, and a sliver can
    // lie between that and the pointer's own place in it)
    const mid = this.ray(Math.floor(cx) + 0.5, Math.floor(cy) + 0.5), mo = mid.origin.clone().applyMatrix4(inv), md = mid.direction.clone().transformDirection(inv);
    let best: Surface | null = null, bd = Infinity;
    for (const x of hits) {
      const s = this.shown.get(x.key), ob = this.doc?.objs[x.key];
      if (!s || !ob || s.mesh !== meshOf(ob)) continue;
      const k = drawOf(ob)[x.id] ?? -1;
      if (k < 0) continue;
      let dd = hit(s.dpos, s.mesh.idx, k, o, d), u = _uv.u, v = _uv.v;
      if (!Number.isFinite(dd)) { dd = hit(s.dpos, s.mesh.idx, k, mo, md); u = _uv.u; v = _uv.v; }
      // (a triangle near the pointer, not under it: its middle, behind any that is under it)
      if (!Number.isFinite(dd)) { dd = 1e9; u = v = 1 / 3; }
      if (dd >= bd) continue;
      bd = dd;
      const m = s.mesh, P = (c: number) => new THREE.Vector3().fromArray(m.pos, m.idx[k * 3 + c] * 3), a = P(0), b = P(1), c = P(2);
      const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
      if (n.lengthSq() < 1e-20) continue;
      best = { key: x.key, id: x.id, k, at: a.multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v), n: n.normalize() };
    }
    return best;
  }

  /** what is under (`cx`, `cy`) to snap to in object `key`: a vertex within 10 px, an edge's middle or an edge within 7 */
  snap(cx: number, cy: number, key: string, want: { verts: boolean; edges: boolean; mid: boolean; loose: boolean }): Snap | null {
    const o = this.doc?.objs[key], s = this.shown.get(key);
    // (a locked object: none of its vertices, edges or lines taken, nor lit under the pointer)
    if (!o || !s || s.mesh !== meshOf(o) || o.inst || o.locked) return null;
    const T = topoOf(o), d = drawOf(o), vs = new Set<number>(), es = new Set<number>();
    for (const x of this.under(cx, cy, 12)) {
      if (x.key !== key) continue;
      const k = d[x.id] ?? -1;
      if (k < 0) continue;
      for (let c = 0; c < 3; c++) { const a = T.vOf[k * 3 + c], b = T.vOf[k * 3 + (c + 1) % 3]; vs.add(a); const e = T.edgeOf(a, b); if (e >= 0) es.add(e); }
    }
    for (const e of T.looseEdges) { es.add(e); vs.add(T.edges[e].a); vs.add(T.edges[e].b); }
    const at = new Map<number, { x: number; y: number; w: number }>(), q: number[] = [];
    const scr = (v: number) => {
      let p = at.get(v);
      if (!p) { q.length = 0; this.at(s, T, v, q); p = this.screenOfWorld(_v2.set(q[0], q[1], q[2]).applyMatrix4(this.placer.moved)); at.set(v, p); }
      return p;
    };
    if (want.verts) {
      let best = -1, bd = 100;
      for (const v of vs) { const p = scr(v), dd = (p.x - cx) ** 2 + (p.y - cy) ** 2; if (dd < bd) { bd = dd; best = v; } }
      if (best >= 0) return { kind: 'vertex', v: best, pos: vpos(T, best), of: T, key };
    }
    if (!want.edges) return null;
    let best: Snap | null = null, bd = 49;
    for (const e of es) {
      const E = T.edges[e];
      if (!this.seen(T, e) || (!E.tris.length && !want.loose)) continue;
      const a = scr(E.a), b = scr(E.b), dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
      if (L2 < 1 || a.w <= 0 || b.w <= 0) continue;
      let t = Math.max(0, Math.min(1, ((cx - a.x) * dx + (cy - a.y) * dy) / L2));
      const dd = (a.x + dx * t - cx) ** 2 + (a.y + dy * t - cy) ** 2;
      if (dd >= bd) continue;
      bd = dd;
      const mid = want.mid && Math.abs(t - 0.5) * Math.sqrt(L2) < 7;
      if (mid) t = 0.5;
      const along = mid ? 0.5 : (t / b.w) / ((1 - t) / a.w + t / b.w);
      best = { kind: 'edge', e, s: along, pos: vpos(T, E.a).lerp(vpos(T, E.b), along), mid, of: T, key };
    }
    return best;
  }

  /** the nearest end (within 10 px) or line (within 7 px; its middle within 7 of it) of the editor's lines of any object
   *  shown and not locked, under (`cx`, `cy`): lines in the air are on no triangle the pick can find */
  wireSnap(cx: number, cy: number, mid = true): Snap | null {
    const doc = this.doc;
    if (!doc) return null;
    let bestV: Snap | null = null, bv = 100, bestE: Snap | null = null, be = 49;
    const q: number[] = [];
    for (const k of doc.order) {
      const o = doc.objs[k], s = this.shown.get(k);
      if (!o || !s || o.hidden || o.locked || o.inst || s.mesh !== meshOf(o) || !s.mesh.loose.some((L) => L.alive) || (this.alone && this.active && k !== this.active)) continue;
      const T = topoOf(o), at = new Map<number, { x: number; y: number; w: number }>();
      const scr = (v: number) => {
        let p = at.get(v);
        if (!p) { q.length = 0; this.at(s, T, v, q); p = this.screenOfWorld(_v2.set(q[0], q[1], q[2]).applyMatrix4(this.placer.moved)); at.set(v, p); }
        return p;
      };
      for (const e of T.looseEdges) {
        const E = T.edges[e], a = scr(E.a), b = scr(E.b);
        for (const [v, p] of [[E.a, a], [E.b, b]] as const) {
          const dd = (p.x - cx) ** 2 + (p.y - cy) ** 2;
          if (p.w > 0 && dd < bv) { bv = dd; bestV = { kind: 'vertex', v, pos: vpos(T, v), of: T, key: k }; }
        }
        const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
        if (L2 < 1 || a.w <= 0 || b.w <= 0) continue;
        let t = Math.max(0, Math.min(1, ((cx - a.x) * dx + (cy - a.y) * dy) / L2));
        const dd = (a.x + dx * t - cx) ** 2 + (a.y + dy * t - cy) ** 2;
        if (dd >= be) continue;
        be = dd;
        const middle = mid && Math.abs(t - 0.5) * Math.sqrt(L2) < 7;
        if (middle) t = 0.5;
        const along = middle ? 0.5 : (t / b.w) / ((1 - t) / a.w + t / b.w);
        bestE = { kind: 'edge', e, s: along, pos: vpos(T, E.a).lerp(vpos(T, E.b), along), mid: middle, of: T, key: k };
      }
    }
    return bestV ?? bestE;
  }

  /** the vertices of object `key`'s triangles seen in a box of the picture, inside it */
  vertsIn(key: string, rect: [number, number, number, number]): number[] {
    const o = this.doc?.objs[key], s = this.shown.get(key);
    if (!o || !s || s.mesh !== meshOf(o) || o.locked) return [];
    const T = topoOf(o), d = drawOf(o), vs = new Set<number>(), q: number[] = [];
    const [x0, x1] = [Math.min(rect[0], rect[2]), Math.max(rect[0], rect[2])], [y0, y1] = [Math.min(rect[1], rect[3]), Math.max(rect[1], rect[3])];
    for (const x of this.under(0, 0, 0, rect)) { if (x.key !== key) continue; const k = d[x.id] ?? -1; if (k >= 0) for (let c = 0; c < 3; c++) vs.add(T.vOf[k * 3 + c]); }
    for (const e of T.looseEdges) { vs.add(T.edges[e].a); vs.add(T.edges[e].b); }
    return [...vs].filter((v) => { q.length = 0; this.at(s, T, v, q); const p = this.screenOfWorld(_v2.set(q[0], q[1], q[2]).applyMatrix4(this.placer.moved)); return p.w > 0 && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1; });
  }

  /** the box of what is drawn (the scene's frame): to frame the camera on */
  bounds(keys?: readonly string[]): THREE.Box3 {
    const b = new THREE.Box3(), p = new THREE.Vector3();
    for (const s of this.shown.values()) {
      if (keys && !keys.includes(s.key)) continue;
      if (!keys && !s.pick.visible && !s.inst.length) continue;
      for (const i of s.inst) { i.computeBoundingBox(); if (i.boundingBox) b.union(i.boundingBox.clone().applyMatrix4(i.matrixWorld)); }
      if (s.inst.length) continue;
      for (let v = 0; v < s.dpos.length; v += 3) b.expandByPoint(p.set(s.dpos[v], s.dpos[v + 1], s.dpos[v + 2]).applyMatrix4(this.placer.moved));
    }
    return b;
  }
  /** the triangles drawn */
  get tris(): number { let n = 0; for (const s of this.shown.values()) if (s.pick.visible || s.inst.some((i) => i.visible)) n += s.tris * Math.max(1, s.inst[0]?.count ?? 1); return n; }

  // ---- the gizmo

  /** the editor's gizmo on a selection (null: none) */
  attach(mode: 'translate' | 'rotate' | 'scale' | null, target: GizmoTarget | null): void {
    if (this.gizmo.dragging || this.modalD) return;
    const doc = this.doc;
    if (!mode || !target || !doc) { this.detach(); return; }
    const box = new THREE.Box3(), p = new THREE.Vector3();
    let key: string | null = null;
    if (target.kind === 'objects') {
      if (!target.keys.length) { this.detach(); return; }
      box.copy(this.bounds(target.keys));
    } else {
      key = target.key;
      const o = doc.objs[key], s = this.shown.get(key);
      if (!o || !s || s.mesh !== meshOf(o)) { this.detach(); return; }
      const T = topoOf(o), vs = target.kind === 'verts' ? target.verts : vertsOfIds(o, target.ids), q: number[] = [];
      for (const v of vs) { q.length = 0; this.at(s, T, v, q); box.expandByPoint(p.set(q[0], q[1], q[2]).applyMatrix4(this.placer.moved)); }
    }
    if (box.isEmpty()) { this.detach(); return; }
    box.getCenter(this.proxy.position);
    this.middle0.copy(this.proxy.position);
    // (Turn about the rotation origin where it was moved: the ring goes with it)
    this.turning = mode === 'rotate';
    if (this.turning && this.origin) this.proxy.position.copy(this.origin);
    this.proxy.quaternion.identity();
    this.proxy.scale.set(1, 1, 1);
    this.proxy.updateMatrix();
    this.gz = { ...target, start: this.proxy.matrix.clone(), half: box.getSize(new THREE.Vector3()).multiplyScalar(0.5) };
    this.gizmo.setMode(mode);
    this.showAxes();
    if (this.gizmo.object !== this.proxy) this.gizmo.attach(this.proxy);
    this.gizmo.enabled = true;
    this.gizmo.getHelper().visible = true;
    this.v.redraw();
  }

  // ---- the axis lock and the rotation origin (Kobina, 15 Dec 2026)

  /** the axis the transforms keep to (0 X, 1 Y, 2 Z; null: none): the gizmo's other handles stay in sight, greyed and
   *  not taken by a press (Kobina, 15 Dec 2026: "should not be hidden but disabled and grayed out"; lockGrey below) */
  lock: 0 | 1 | 2 | null = null;
  private showAxes(): void {
    const tc = this.gizmo;
    tc.showX = tc.showY = tc.showZ = true;
  }
  setLock(l: 0 | 1 | 2 | null): void {
    if (l === this.lock) return;
    this.lock = l;
    this.v.redraw();
  }
  /** the selection's middle as the gizmo last took it (the scene's frame), and whether the gizmo is Turn's */
  private readonly middle0 = new THREE.Vector3();
  private turning = false;
  /** where Turn turns about, moved from the selection's middle by its handle (the scene's frame; null: the middle) */
  private origin: THREE.Vector3 | null = null;
  /** the rotation origin (the scene's frame) and whether it was moved; null: Turn's gizmo is not on a selection */
  rotOrigin(): { at: THREE.Vector3; moved: boolean } | null {
    if (!this.gz || !this.turning) return null;
    return { at: this.origin?.clone() ?? this.middle0.clone(), moved: !!this.origin };
  }
  /** the rotation origin put at `p` (the scene's frame; null: back to the selection's middle). Turn's ring goes with it */
  setRotOrigin(p: THREE.Vector3 | null): void {
    if (this.gizmo.dragging || this.modalD) return;
    this.origin = p ? p.clone() : null;
    if (this.gz && this.turning) {
      this.proxy.position.copy(this.origin ?? this.middle0);
      this.proxy.updateMatrix();
      this.gz = { ...this.gz, start: this.proxy.matrix.clone() };
    }
    this.v.redraw();
  }

  detach(): void {
    if (this.gizmo.dragging || this.modalD) return;
    this.gizmo.detach();
    this.gizmo.enabled = false;
    this.gizmo.getHelper().visible = false;
    this.gz = null;
    this.v.redraw();
  }

  /** the gizmo stood aside, still on view but deaf to the pointer (Alt held with Move, Turn or Stretch: a click takes
   *  the vertex or edge under it, through the handles). The next `attach` brings it back */
  holdGizmo(): void {
    if (this.gizmo.dragging || this.modalD) return;
    this.gizmo.enabled = false;
    this.gizmo.axis = null;
    this.v.redraw();
  }

  /** Skew's and Distort's box (src/editor/model/cage.ts), drawn with the marks as the gizmo is */
  private cageG: CageGizmo | null = null;
  cageShow(c: CageShape | null): void {
    if (!c && !this.cageG?.visible) return;
    if (!this.cageG) { this.cageG = new CageGizmo((p) => this.gizmoUnit(p)); this.marks.add(this.cageG); }
    this.cageG.set(c);
    this.v.redraw();
  }
  /** the gizmo's unit at point `p` of the scene, as three's gizmo sizes itself (its size the editor's, GIZMO_SIZE) */
  private gizmoUnit(p: THREE.Vector3): number {
    const cam = this.v.camera;
    return p.distanceTo(cam.getWorldPosition(_v1)) * Math.min(1.9 * Math.tan((Math.PI * cam.fov) / 360) / cam.zoom, 7) * GIZMO_SIZE / 4;
  }

  /** Stretch about its middle (Alt held), not from the side opposite the handle held */
  private fromMiddle = false;
  setFromMiddle(on: boolean): void {
    if (on === this.fromMiddle) return;
    this.fromMiddle = on;
    if (this.gizmo.dragging && this.gizmo.mode === 'scale') { this.anchorScale(); this.movedNow(); this.v.redraw(); }
  }
  /** a Stretch handle's drag from one side (Kobina, 30 Nov 2026: "when I drag a gizmo handle the change affects the
   *  opposite direction as well. that should only be the case when dragging with option/alt held down. the default
   *  should happen in only one direction"): the side opposite the handle held stays where it was, the gizmo's middle
   *  going with the side that moves; with Alt, the middle stays. The yellow cube (all three ways) stretches about the
   *  middle */
  private anchorScale(): void {
    const g = this.gz, tc = this.gizmo;
    if (!g || !tc.dragging || tc.mode !== 'scale' || !g.half || !g.at0 || !g.sc0) return;
    const p = this.proxy.position.copy(g.at0), axis = tc.axis ?? '';
    if (this.fromMiddle || !/^[XYZ]{1,2}$/.test(axis)) { this.proxy.updateMatrixWorld(); return; }
    // (the handle held: on the side of the middle the press was, along each of its ways)
    const at = (tc as unknown as { pointStart: THREE.Vector3 }).pointStart;
    for (const ch of axis) {
      const i = 'XYZ'.indexOf(ch), side = Math.sign(at.getComponent(i)) || 1;
      p.setComponent(i, p.getComponent(i) + side * g.half.getComponent(i) * (this.proxy.scale.getComponent(i) - g.sc0.getComponent(i)));
    }
    this.proxy.updateMatrixWorld();
  }

  /** whether the pointer is on the gizmo (a press there is its drag) */
  get gizmoActive(): boolean { return this.gizmo.enabled && (this.gizmo.axis !== null || this.gizmo.dragging); }
  get dragging(): boolean { return this.gizmo.dragging; }

  // ---- a transform from the keys (the Blender keys' G, R and S: src/editor/model/blender.ts): the gizmo's own drag, its
  // move given in place of its handles'

  private modalD: THREE.Matrix4 | null = null;
  /** the selection the gizmo is on (attach first) taken in hand; false where there is none */
  modalStart(): boolean {
    if (!this.gz || this.gizmo.dragging || this.modalD) return false;
    this.modalD = new THREE.Matrix4();
    this.gizmo.getHelper().visible = false;
    this.dragged(true);
    return true;
  }
  /** the selection in hand moved by `D` (the scene's frame, from where it was taken) */
  modalSet(D: THREE.Matrix4): void {
    if (!this.modalD) return;
    this.modalD.copy(D);
    this.movedNow();
  }
  /** let go: the move made a step (`commit`), or put back as it was */
  modalEnd(commit: boolean): void {
    if (!this.modalD) return;
    if (!commit) this.modalD.identity();
    const cb = this.onGizmo;
    if (!commit) this.onGizmo = null;
    try { this.dragged(false); } finally { this.onGizmo = cb; this.modalD = null; }
    this.gizmo.getHelper().visible = this.gizmo.enabled;
    // (the picture, held while the move was in hand, brought up to the document as the step left it)
    this.onStale?.();
    this.v.redraw();
  }
  get inModal(): boolean { return !!this.modalD; }
  /** where the gizmo is (the selection's middle, the scene's frame); null with none */
  pivot(): THREE.Vector3 | null { return this.gz ? this.proxy.position.clone() : null; }

  /** the gizmo's transform since it was taken hold of, in the scene's frame */
  private delta(): THREE.Matrix4 {
    if (this.modalD) return this.modalD.clone();
    this.proxy.updateMatrix();
    return this.proxy.matrix.clone().multiply(this.gz!.start.clone().invert());
  }

  private dragged(on: boolean): void {
    const g = this.gz, doc = this.doc;
    if (!g || !doc) return;
    if (on) {
      g.at0 = this.proxy.position.clone();
      g.sc0 = this.proxy.scale.clone();
      if (g.kind === 'objects') {
        g.base = new Map();
        for (const k of g.keys) { const s = this.shown.get(k); if (s) g.base.set(k, s.draws[0]?.matrix.clone() ?? new THREE.Matrix4()); }
        this.hideMarks();
        return;
      }
      // (the triangles, or the corners at the vertices, on vertices of their own: they follow the gizmo as it is dragged)
      const o = doc.objs[g.key], s = this.shown.get(g.key);
      if (!o || !s) return;
      const T = topoOf(o);
      g.corners = g.kind === 'verts' ? cornersAt(T, g.verts) : g.apart ? [] : cornersAt(T, vertsOfIds(o, g.ids));
      const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
      const extra: GeoOp = g.kind === 'ids' && g.apart ? { op: OP.MOVE, ids: g.ids, m: I } : { op: OP.VMOVE, ids: [], corners: g.corners, m: I };
      const mesh = applyOps(o.base, o.nSrc, [...o.ops, extra]);
      const n = doc.order.indexOf(g.key);
      this.v.scene.remove(this.root);
      this.drop(s);
      const made = this.make(o, mesh, n);
      // (made of a mesh that is not the object's: `sync` makes it again when the drag's step is in)
      made.ops = [];
      this.shown.set(g.key, made);
      const mats = this.v.materials();
      made.draws.forEach((d, c) => { d.visible = (d.geometry.index?.count ?? 0) > 0; d.material = this.matOf(mats, c, n); d.matrix.copy(this.placer.moved); });
      made.pick.matrix.copy(this.placer.moved); made.hl.matrix.copy(this.placer.moved);
      if (made.occ) made.occ.matrix.copy(this.placer.moved);
      this.v.scene.add(this.root);
      g.v0 = mesh.last[0]; g.v1 = mesh.last[1];
      g.pos0 = made.dpos.slice(g.v0 * 3, g.v1 * 3);
      g.nrm0 = mesh.nrm.slice(g.v0 * 3, g.v1 * 3);
      // (the dragged triangles lit: by their ids in the mesh as it is in hand)
      if (g.kind === 'ids') {
        const index = made.hl.geometry.index!, out = index.array as Uint32Array, want = new Set(g.ids);
        let k = 0;
        mesh.id.forEach((t, j) => { if (want.has(t) && k + 3 <= out.length) { out[k++] = mesh.idx[j * 3]; out[k++] = mesh.idx[j * 3 + 1]; out[k++] = mesh.idx[j * 3 + 2]; } });
        index.needsUpdate = true;
        made.hl.geometry.setDrawRange(0, k);
        made.hl.visible = k > 0;
      }
      g.frame = this.frameOf(g.key, this.proxy.position.clone().applyMatrix4(this.frameOf(g.key).invert()));
      this.hideMarks();
      return;
    }
    const D = this.delta();
    if (g.kind === 'objects') {
      // (each object's own frame: the same move seen from where it stands)
      this.onGizmo?.({ kind: 'objects', keys: g.keys, m: D });
    } else {
      const F = g.frame ?? this.frameOf(g.key), m = F.clone().invert().multiply(D).multiply(F);
      this.onGizmo?.(g.kind === 'ids' ? { kind: 'ids', key: g.key, ids: g.ids, apart: g.apart, m, corners: g.corners ?? [] } : { kind: 'verts', key: g.key, m, corners: g.corners ?? [] });
    }
    this.gz = { ...g, start: this.proxy.matrix.clone() } as typeof this.gz;
    this.onStale?.();
  }

  private movedNow(): void {
    const g = this.gz;
    if (!g || (!this.gizmo.dragging && !this.modalD)) return;
    const D = this.delta();
    if (g.kind === 'objects') {
      for (const k of g.keys) {
        const s = this.shown.get(k), b = g.base?.get(k);
        if (!s || !b) continue;
        const m = D.clone().multiply(b);
        for (const d of s.draws) d.matrix.copy(m);
        s.hl.matrix.copy(m);
        if (s.occ) s.occ.matrix.copy(m);
        for (const i of s.inst) i.matrix.copy(D).multiply(this.placer.moved).multiply(_m1.makeTranslation(i.userData.at as THREE.Vector3));
      }
      this.v.redraw();
      return;
    }
    const s = this.shown.get(g.key);
    if (!s || g.v0 === undefined || g.v1 === undefined || !g.pos0 || !g.nrm0) return;
    // (in the drawn vertices' own frame: the model as moved in the editor taken off)
    const M = this.placer.moved, G = M.clone().invert().multiply(D).multiply(M), nm = new THREE.Matrix3().getNormalMatrix(G), v = new THREE.Vector3();
    const P = s.dpos, N = s.mesh.nrm;
    for (let i = 0, w = g.v0; w < g.v1; w++, i++) {
      v.set(g.pos0[i * 3], g.pos0[i * 3 + 1], g.pos0[i * 3 + 2]).applyMatrix4(G);
      P[w * 3] = v.x; P[w * 3 + 1] = v.y; P[w * 3 + 2] = v.z;
      v.set(g.nrm0[i * 3], g.nrm0[i * 3 + 1], g.nrm0[i * 3 + 2]).applyMatrix3(nm).normalize().multiplyScalar(127);
      N[w * 3] = Math.round(v.x); N[w * 3 + 1] = Math.round(v.y); N[w * 3 + 2] = Math.round(v.z);
    }
    for (const A of [s.position, s.normal]) { A.clearUpdateRanges(); A.addUpdateRange(g.v0 * 3, (g.v1 - g.v0) * 3); A.needsUpdate = true; }
    this.v.redraw();
  }

  /** an object's transform in its own model frame from one in the scene's (a gizmo's move of whole objects) */
  inModel(key: string, D: THREE.Matrix4): THREE.Matrix4 {
    const o = this.doc?.objs[key];
    if (!o) return D.clone();
    const b = new THREE.Box3(), m = meshOf(o), p = new THREE.Vector3();
    for (let v = 0; v < Math.min(m.pos.length, 3000); v += 3) b.expandByPoint(p.set(m.pos[v], m.pos[v + 1], m.pos[v + 2]));
    const F = this.frameOf(key, b.isEmpty() ? undefined : b.getCenter(p));
    return F.clone().invert().multiply(D).multiply(F);
  }
}

const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _rc = new THREE.Raycaster(), _ndc = new THREE.Vector2();


/** Under an axis lock, the gizmo's handles for anything but that axis (the other axes, the planes, the middle, the
 *  view ring) are drawn grey and their pick shapes are off, so a press can only take the locked axis. three's gizmo
 *  sets each handle's colour and visibility in its updateMatrixWorld (it can only hide), so this runs after it. The
 *  grey materials are made once a handle material and kept (editor only) */
function lockGrey(tc: TransformControls, lock: () => 0 | 1 | 2 | null): () => void {
  type Handle = THREE.Mesh & { material: THREE.MeshBasicMaterial };
  type Gz = THREE.Object3D & { mode: string; gizmo: Record<string, THREE.Object3D>; picker: Record<string, THREE.Object3D> };
  const gz = (tc as unknown as { _gizmo: Gz })._gizmo;
  const own = new Map<THREE.Object3D, THREE.MeshBasicMaterial>(), greyOf = new Map<THREE.Material, THREE.MeshBasicMaterial>();
  const grey = (m: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial => {
    let g = greyOf.get(m);
    if (!g) {
      g = m.clone();
      g.color.setHex(0x6b6f76);
      g.opacity = Math.min(m.opacity, 0.45);
      g.transparent = true;
      greyOf.set(m, g);
    }
    return g;
  };
  const update = gz.updateMatrixWorld.bind(gz);
  gz.updateMatrixWorld = (force?: boolean) => {
    update(force);
    const l = lock(), name = l === null ? null : 'XYZ'[l];
    for (const mode of ['translate', 'rotate', 'scale']) {
      for (const h of gz.gizmo[mode].children as Handle[]) {
        const off = name !== null && mode === gz.mode && h.name !== name;
        const was = own.get(h);
        if (off) {
          if (!was) { own.set(h, h.material); h.material = grey(h.material); }
        } else if (was) { h.material = was; own.delete(h); }
      }
    }
    if (name !== null) for (const h of gz.picker[gz.mode].children) if (h.name !== name) h.visible = false;
  };
  return () => { for (const g of greyOf.values()) g.dispose(); };
}
