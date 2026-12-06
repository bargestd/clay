// Road signs on High and Ultra (Quality.roadSigns; Kobina, 22 Oct 2026: "the road signs (both small ones like stop, bus
// stop, speed limit and large ones like directional one)"). Eight shapes, each a printed face on a pressed metal plate
// with its rim and clamps on galvanised round posts, at the sizes Ghana's (British-pattern) signs are:
//   0 stop       a 750 mm octagon            4 name       a 1.2 m green plate with the street's name
//   1 give way   a 900 mm triangle, point down  5 board2  a 4 m direction board, two rows, on two posts
//   2 round      a 600 mm disc: a speed limit, no entry   6 board3  the same, three rows
//   3 bus stop   a 500 mm plate                7 overhead  a 5 m three-row board hung over the road from a cantilever
//   8 warning    a 900 mm triangle, point up, over a plate (a speed ramp's: SPEED RAMP)
// Faces: the fixed designs (faces.ts) by a layer on the instance; a name's or a board row's lettering from the text
// layers, given only to signs near the camera (far ones show their green, which is all a row is at that distance).
// Instances: the city's (the road chunks' furniture: stop, give way, speed, name, bus stop pole; src/render/props.ts
// hands them over), those this game adds (direction boards and speed limits on the signalised junctions' main
// approaches: src/render/signs/roadside.ts) and those placed in the editor (world.json `signs`).
//
// Cost (perf-gate): one program; a draw per shape and level in use (sixteen at most, a street shows three to six); the
// signs of the loaded detail chunks and the others in range sorted into near and far when the chunks change or the
// camera has moved REFRESH m (a pass over a few hundred records, a text layer looked up for each near one with lettering,
// a canvas drawn and one layer uploaded only for a new text). Near: the full plate (60 to 900 triangles), within
// Quality.roadSigns m, casting shadows with the props; far: face, back and a post of four sides (14 to 80).
import * as THREE from 'three';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from '../materials';
import { memory } from '../../stream/memory';
import { warmPrograms } from '../warm';
import { PROP, RAMP_SIGN_VAR } from '../props';
import { OVER } from '../kit/poles';
import { TextLayers, designTexture, designOf, speedDesign, type Arrow } from './faces';
import type { SignPlace } from '../../data/worldEdits';
import { broken } from '../../game/broken';
import { ROADSIGN } from '../../game/shared';
import { viewCull } from '../viewCull';

export const SIGN = { stop: 0, giveway: 1, round: 2, busstop: 3, name: 4, board2: 5, board3: 6, overhead: 7, warning: 8 } as const;
const SHAPES = 9;
/** a warning sign (SIGN.warning: a speed ramp's) on its square design: the triangle's side and where its apex is (m),
 *  and the square's side in metres (the design draws the triangle 0.72 of it wide, its plate below) */
const WARN = { side: 0.9, apex: 2.95, square: 1.25 } as const;

/** a sign as the renderer takes it (local metres; heading radians clockwise from north: the way its face looks) */
export interface SignRec {
  x: number; y: number; z: number; head: number; shape: number;
  /** its fixed design (stop, give way, a speed, no entry, bus stop: faces.ts), or -1 */
  design: number;
  /** a name plate's name, a board's rows ("arrow|words") */
  text?: string[];
  /** a junction board's or speed limit's key for the editor ("site id:approach:b" or ":s": src/render/signs/roadside.ts) */
  key?: string;
}

/** floats a record: x, y, z, heading, shape, design, three texts (an index into the strings, -1 none) */
const REC = 9;
/** the camera moves this far (m) before the signs are sorted again */
const REFRESH = 20;
/** signs of a shape at a level the buffers hold from the start */
const CAP = [48, 160];
/** nothing this game adds or the editor placed beyond this (m) (the city's go with their chunks) */
const RANGE = 700;

// ------------------------------------------------------------------ the shapes
type Parts = { pos: number[]; nrm: number[]; face: number[] };
/** the face kinds in aFace.z: metal, the fixed design, plain green, a text row (3 + the row) */
const METAL = 0, DESIGN = 1, GREEN = 2, ROW = 3;

function addGeom(p: Parts, g: THREE.BufferGeometry, kind: number, uv?: (x: number, y: number) => [number, number]): void {
  const ng = g.index ? g.toNonIndexed() : g;
  ng.computeVertexNormals();
  const a = ng.getAttribute('position'), n = ng.getAttribute('normal');
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
    p.pos.push(x, y, z); p.nrm.push(n.getX(i), n.getY(i), n.getZ(i));
    // (a face looks -Z: seen from in front, its right is -X, so its u runs against x)
    const [u, v] = uv ? uv(x, y) : [0, 0];
    if (uv) { p.face.push(1 - u, v, kind); continue; }
    p.face.push(u, v, kind);
  }
}

/** a flat face facing -Z at z (its outline counter-clockwise seen from the front, x right, y up), with its uv */
function face(p: Parts, outline: [number, number][], z: number, kind: number, uv: (x: number, y: number) => [number, number]): void {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(-x, y)));
  const g = new THREE.ShapeGeometry(shape);
  // (drawn mirrored and turned about y: its front looks -Z)
  g.rotateY(Math.PI);
  g.translate(0, 0, z);
  addGeom(p, g, kind, uv);
}

/** the plate behind a face: pressed metal, its rim `d` deep, behind z */
function plate(p: Parts, outline: [number, number][], z: number, d: number): void {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))), { depth: d, bevelEnabled: false });
  g.translate(0, 0, z);
  addGeom(p, g, METAL);
}

function post(p: Parts, x: number, h: number, r: number, sides: number, z = 0): void {
  addGeom(p, new THREE.CylinderGeometry(r, r, h, sides, 1, false).translate(x, h / 2, z), METAL);
}

function clamp(p: Parts, x: number, y: number, z: number): void {
  addGeom(p, new THREE.BoxGeometry(0.1, 0.05, 0.06).translate(x, y, z), METAL);
}

const ngon = (n: number, r: number, rot: number, cy: number): [number, number][] =>
  Array.from({ length: n }, (_, k) => [Math.cos(rot + (k * Math.PI * 2) / n) * r, cy + Math.sin(rot + (k * Math.PI * 2) / n) * r]);
const rect = (w: number, h: number, cy: number): [number, number][] => [[-w / 2, cy - h / 2], [w / 2, cy - h / 2], [w / 2, cy + h / 2], [-w / 2, cy + h / 2]];

/** a shape at a level: its geometry (position, normal, aFace: u, v, kind) */
function shapeGeometry(shape: number, near: boolean): THREE.BufferGeometry {
  const p: Parts = { pos: [], nrm: [], face: [] };
  const sides = near ? 10 : 4, rim = near ? 0.025 : 0.004, zf = -0.002;
  /** a plate on one post: its outline about its middle at height cy, uv over a square of side s */
  const single = (outline: [number, number][], cy: number, s: number, kind: number, postH: number, uv?: (x: number, y: number) => [number, number]) => {
    post(p, 0, postH, 0.038, sides, 0.06);
    plate(p, outline, 0, rim);
    face(p, outline, zf, kind, uv ?? ((x, y) => [0.5 + x / s, 0.5 - (y - cy) / s]));
    if (near) { clamp(p, 0, cy - s * 0.25, 0.04); clamp(p, 0, cy + s * 0.25, 0.04); }
  };
  switch (shape) {
    case SIGN.stop: single(ngon(8, 0.375, Math.PI / 8, 2.1), 2.1, 0.75, DESIGN, 2.48); break;
    case SIGN.giveway: {
      const s = 0.9, top = 2.5, tri: [number, number][] = [[-s / 2, top], [0, top - s * 0.866], [s / 2, top]];
      single(tri.slice().reverse() as [number, number][], top - s * 0.4, s, DESIGN, 2.5, (x, y) => [0.5 + x / s, 0.06 + (top - y) / s]);
      break;
    }
    case SIGN.round: single(ngon(near ? 28 : 12, 0.3, 0, 2.15), 2.15, 0.6, DESIGN, 2.45); break;
    case SIGN.warning: {
      // a triangle point up over its plate, both printed from one design (faces.ts 'ramp'), on one post
      const { side, apex, square: q } = WARN, base = apex - side * 0.866;
      const uv = (x: number, y: number): [number, number] => [0.5 + x / q, 0.02 + (apex - y) / q];
      const tri: [number, number][] = [[-side / 2, base], [side / 2, base], [0, apex]];
      const top = apex - (0.7 - 0.02) * q, bottom = apex - (0.96 - 0.02) * q, board = rect(0.76 * q, top - bottom, (top + bottom) / 2);
      post(p, 0, apex - 0.15, 0.038, sides, 0.06);
      plate(p, tri, 0, rim); face(p, tri, zf, DESIGN, uv);
      plate(p, board, 0, rim); face(p, board, zf, DESIGN, uv);
      if (near) { clamp(p, 0, base + 0.15, 0.04); clamp(p, 0, (top + bottom) / 2, 0.04); }
      break;
    }
    case SIGN.busstop: single(rect(0.5, 0.5, 2.45), 2.45, 0.5, DESIGN, 2.7); break;
    case SIGN.name: single(rect(1.2, 0.15, 2.45), 2.45, 1.2, ROW, 2.53, (x, y) => [0.5 + x / 1.2, 0.5 - (y - 2.45) / 0.15]); break;
    case SIGN.board2: case SIGN.board3: case SIGN.overhead: {
      const rows = shape === SIGN.board2 ? 2 : 3, W = shape === SIGN.overhead ? 5.0 : 4.0, rh = (W - 0.2) / 8, H = rows * rh + 0.24;
      const over = shape === SIGN.overhead, bx = over ? OVER.headX(1) + 0.4 : 0, b0 = over ? OVER.armY - 0.35 - H : 2.1, cy = b0 + H / 2;
      if (over) {
        // the cantilever: a galvanised mast as the signals' (kit/poles.ts), its arm over the lanes, the board hung under it
        post(p, 0, OVER.armY + 0.9, 0.17, near ? 14 : 5);
        addGeom(p, new THREE.CylinderGeometry(0.075, 0.09, bx + W / 2 + 0.3, sides).rotateZ(Math.PI / 2).translate((bx + W / 2 + 0.3) / 2, OVER.armY, 0), METAL);
        for (const hx of [bx - W * 0.35, bx + W * 0.35]) addGeom(p, new THREE.BoxGeometry(0.08, 0.4, 0.08).translate(hx, OVER.armY - 0.2, 0.02), METAL);
      } else for (const px of [-W * 0.34, W * 0.34]) post(p, px, b0 + H, 0.06, sides, 0.08);
      const out = rect(W, H, cy).map(([x, y]) => [x + bx, y] as [number, number]);
      plate(p, out, 0, near ? 0.05 : 0.004);
      // the green ground, and a row of lettering each, top to bottom
      face(p, out, zf, GREEN, () => [0, 0]);
      for (let r = 0; r < rows; r++) {
        const ry = b0 + H - 0.12 - (r + 0.5) * rh;
        face(p, rect(W - 0.2, rh, ry).map(([x, y]) => [x + bx, y] as [number, number]), zf - 0.002, ROW + r, (x, y) => [0.5 + (x - bx) / (W - 0.2), 0.5 - (y - ry) / rh]);
      }
      break;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nrm, 3));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(p.face, 3));
  g.computeBoundingSphere();
  return g;
}

// ------------------------------------------------------------------ the program
const U = { uSignDesign: { value: null as THREE.Texture | null }, uSignText: { value: null as THREE.Texture | null } };

function signMaterial(shared: SharedUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec3 aFace;      // u, v, kind (0 metal, 1 the design, 2 green, 3.. a row of lettering)
        attribute vec4 aSign;      // the design's layer, the rows' text layers (-1: none)
        varying vec3 vFace;
        varying float vLayer;
        varying vec3 vPW;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vFace = aFace;
        vLayer = aFace.z < 1.5 ? aSign.x : aFace.z < 3.5 ? aSign.y : aFace.z < 4.5 ? aSign.z : aSign.w;
        vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2DArray uSignDesign;
        uniform highp sampler2DArray uSignText;
        uniform float uNight;
        varying vec3 vFace;
        varying float vLayer;
        varying vec3 vPW;
        ${STREETLIGHT_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float sRough = 0.42, sMetal = 0.75;
        bool sPrinted = vFace.z > 0.5;
        if (!sPrinted) diffuseColor.rgb = vec3(0.58, 0.59, 0.6);              // galvanised posts, the plates' backs
        else {
          sRough = 0.35; sMetal = 0.0;                                         // retroreflective sheeting
          vec3 green = vec3(0.0, 0.135, 0.045);
          if (vFace.z < 1.5) diffuseColor.rgb = texture(uSignDesign, vec3(vFace.xy, vLayer)).rgb;
          else if (vFace.z < 2.5 || vLayer < -0.5) diffuseColor.rgb = green;
          else diffuseColor.rgb = texture(uSignText, vec3(vFace.xy, vLayer)).rgb;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        // (sheeting catches what light there is at night: the street's, a little stronger)
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * (sPrinted ? 0.9 : 0.5);`);
  };
  m.customProgramCacheKey = () => 'roadsigns';
  return m;
}

interface Level { mesh: THREE.InstancedMesh; sign: Float32Array; cap: number }

export class RoadSigns {
  readonly material: THREE.MeshStandardMaterial;
  readonly text: TextLayers;
  /** signs drawn now, near and far */
  shown = [0, 0];
  /** the speed ramps' warning signs among the chunks' furniture shown (Quality.rampSigns) */
  rampSigns = true;
  private readonly chunks = new Map<number, Float32Array>();
  /** the signs this game adds and those placed in the editor, by their source */
  private readonly extra = new Map<string, Float32Array>();
  private readonly strings: string[] = [];
  private readonly stringId = new Map<string, number>();
  private readonly levels: Level[][] = [[], []];
  private readonly fill = [new Int32Array(SHAPES), new Int32Array(SHAPES)];
  private dirty = false;
  private visible = true;
  private lastX = Infinity; private lastY = Infinity;
  /** the view's version the levels were sorted for (Quality.viewCull) */
  private cullVersion = -1;
  /** each shape's sphere about its foot (the near model's, which holds the far one): its centre's height, its radius
   *  taken out to hold the centre's offset to the side whichever way the sign faces, and the model's top */
  private readonly sphere = new Float32Array(SHAPES * 3);
  private warmed: (() => boolean) | null;
  private readonly m4 = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1); private readonly up = new THREE.Vector3(0, 1, 0);

  /** `near`: Quality.roadSigns (m of full detail); `textHeight`: Quality.signText (a text layer's height, px);
   *  `nameAt`: the street named at a point (src/ui/labels.ts roadAt), for the city's name plates */
  constructor(private readonly scene: THREE.Scene, shared: SharedUniforms, private readonly near: number, textHeight: number,
    private readonly nameAt: (x: number, y: number) => string | null) {
    U.uSignDesign.value = designTexture(256);
    this.text = new TextLayers(textHeight, 48);
    U.uSignText.value = this.text.texture;
    this.material = signMaterial(shared);
    for (let l = 0; l < 2; l++) for (let s = 0; s < SHAPES; s++) this.levels[l].push(this.level(shapeGeometry(s, l === 0), CAP[l], l));
    for (let s = 0; s < SHAPES; s++) {
      const b = this.levels[0][s].mesh.geometry.boundingSphere!;
      this.sphere[s * 3] = b.center.y; this.sphere[s * 3 + 1] = b.radius + Math.hypot(b.center.x, b.center.z); this.sphere[s * 3 + 2] = b.center.y + b.radius;
    }
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(scene, this.levels.flat().map((lv) => {
      const w = new THREE.InstancedMesh(lv.mesh.geometry, this.material, 1);
      w.setMatrixAt(0, none);
      w.name = lv.mesh.name;
      return w;
    }), true);
    // (a sign the game knocked down is left out from the next sorting on)
    broken.onChange(() => { this.dirty = true; });
  }

  /** a knocked-down sign (the city's furniture type and variant; or one of its own lists', ROADSIGN with its shape and
   *  design + 1 packed in the variant: solid) as the game's debris (src/game/draw.ts): the near plate with its face,
   *  without lettering */
  debrisMesh(type: number, variant: number, cap: number): THREE.InstancedMesh | null {
    const ramp = type === PROP.rampSign || (type === PROP.speedSign && variant === RAMP_SIGN_VAR);
    const [shape, design] = ramp ? [SIGN.warning, designOf('ramp')] : type === PROP.stopSign ? [SIGN.stop, designOf('stop')] : type === PROP.giveWaySign ? [SIGN.giveway, designOf('giveway')]
      : type === PROP.speedSign ? [SIGN.round, speedDesign(variant || 50)] : type === PROP.busStopPole ? [SIGN.busstop, designOf('busstop')]
      : type === PROP.nameSign ? [SIGN.name, -1] : type === ROADSIGN ? [variant & 7, (variant >> 3) - 1] : [-1, -1];
    if (shape < 0) return null;
    const g = shapeGeometry(shape, true), a = new Float32Array(cap * 4);
    for (let k = 0; k < cap; k++) a.set([design, -1, -1, -1], k * 4);
    g.setAttribute('aSign', new THREE.InstancedBufferAttribute(a, 4));
    const m = new THREE.InstancedMesh(g, this.material, cap);
    m.count = 0;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.name = 'props';
    return m;
  }

  private level(geom: THREE.BufferGeometry, cap: number, l: number, old?: Level): Level {
    const sign = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    sign.setUsage(THREE.DynamicDrawUsage);
    geom.setAttribute('aSign', sign);
    const mesh = new THREE.InstancedMesh(geom, this.material, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    // near: a small caster with the props, out of the probes; far: neither (src/render/lighting)
    mesh.name = l === 0 ? 'props' : 'detail_roadsigns';
    if (old) { this.scene.remove(old.mesh); old.mesh.dispose(); memory.remove('signs', old.cap * 80); }
    this.scene.add(mesh);
    memory.add('signs', cap * 80);
    return { mesh, sign: sign.array as Float32Array, cap };
  }

  private sid(s: string | undefined): number {
    if (!s) return -1;
    let k = this.stringId.get(s);
    if (k === undefined) { k = this.strings.length; this.strings.push(s); this.stringId.set(s, k); }
    return k;
  }

  private pack(list: readonly SignRec[]): Float32Array {
    const a = new Float32Array(list.length * REC);
    list.forEach((r, k) => a.set([r.x, r.y, r.z, r.head, r.shape, r.design, this.sid(r.text?.[0]), this.sid(r.text?.[1]), this.sid(r.text?.[2])], k * REC));
    return a;
  }

  /** the signs among a chunk's street furniture (Props.set's array: type, x, y, z, heading, variant), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    const list: SignRec[] = [];
    if (props) for (let i = 0; i < props.length; i += 6) {
      const t = props[i], x = props[i + 1], y = props[i + 2], z = props[i + 3], head = props[i + 4], v = props[i + 5];
      if (t === PROP.stopSign) list.push({ x, y, z, head, shape: SIGN.stop, design: designOf('stop') });
      else if (t === PROP.giveWaySign) list.push({ x, y, z, head, shape: SIGN.giveway, design: designOf('giveway') });
      else if (t === PROP.speedSign) list.push({ x, y, z, head, shape: SIGN.round, design: speedDesign(v || 50) });
      else if (t === PROP.busStopPole) list.push({ x, y, z, head, shape: SIGN.busstop, design: designOf('busstop') });
      else if (t === PROP.rampSign) { if (this.rampSigns) list.push({ x, y, z, head, shape: SIGN.warning, design: designOf('ramp') }); }
      else if (t === PROP.nameSign) {
        // the street ahead of the traffic it faces: the junction behind the plate
        const name = this.nameAt(x - Math.sin(head) * 9, y - Math.cos(head) * 9);
        list.push({ x, y, z, head, shape: SIGN.name, design: -1, text: name ? [name] : undefined });
      }
    }
    if (!list.length) { if (this.chunks.delete(chunkKey)) this.dirty = true; return; }
    this.chunks.set(chunkKey, this.pack(list));
    this.dirty = true;
  }

  /** the signs from a source of their own (this game's junction signs, the editor's), or null to take them away */
  setGroup(key: string, list: readonly SignRec[] | null): void {
    if (list?.length) this.extra.set(key, this.pack(list)); else if (!this.extra.delete(key)) return;
    this.dirty = true;
    this.version++;
  }

  /** its own lists' signs stood on the ground again (their foot is the ground's height: junctionSigns, placedSigns),
   *  after the ground under the roads was laid flat (src/main.ts reground): a few hundred heights, in place */
  restand(ground: (x: number, y: number) => number): void {
    let moved = false;
    for (const a of this.extra.values()) {
      for (let i = 0; i < a.length; i += REC) {
        const z = ground(a[i], a[i + 1]);
        if (Math.abs(z - a[i + 2]) > 1e-3) { a[i + 2] = z; moved = true; }
      }
    }
    if (moved) { this.dirty = true; this.version++; }
  }

  /** counts the changes to its own lists: the game takes `solid` again when it moves */
  version = 0;

  /** its own lists' signs (a junction's direction boards, overhead boards and speed limits; the editor's) as the game's
   *  collision makes them (src/workers/game.worker.ts signsInto): x, y, foot's height, heading, shape, design each. The
   *  city's signs come with their chunks' furniture (src/gen/collide.ts). Made when the lists change, a few hundred. */
  solid(): Float32Array {
    let n = 0;
    for (const a of this.extra.values()) n += a.length / REC;
    const r = new Float32Array(n * 6);
    let o = 0;
    for (const a of this.extra.values()) for (let i = 0; i < a.length; i += REC, o += 6) r.set(a.subarray(i, i + 6), o);
    return r;
  }

  setShown(on: boolean): void {
    this.visible = on;
    for (const l of this.levels) for (const lv of l) lv.mesh.visible = on && lv.mesh.count > 0;
  }

  /** once a frame: the camera's local position */
  update(x: number, y: number): void {
    if (this.warmed?.()) this.warmed = null;
    if (!this.dirty && Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = x; this.lastY = y;
    this.cullVersion = viewCull.version;
    const near2 = this.near * this.near, range2 = RANGE * RANGE, S = this.sphere;
    // (the view's choice, Quality.viewCull: the shape's sphere about the foot; the near level casts with the props, so
    // its shadow's reach counts too, the far one casts none)
    const kept = (a: Float32Array, i: number, near: boolean) => {
      const s3 = a[i + 4] * 3;
      return viewCull.keeps(a[i], a[i + 2] + S[s3], -a[i + 1], S[s3 + 1], near ? S[s3 + 2] : 0);
    };
    const f0 = this.fill[0].fill(0), f1 = this.fill[1].fill(0);
    const count = (a: Float32Array, cull: boolean) => {
      for (let i = 0; i < a.length; i += REC) {
        const dx = a[i] - x, dy = a[i + 1] - y, d2 = dx * dx + dy * dy;
        // (what the game knocked down is left out where it stood, the city's and its own lists' alike)
        if ((cull && d2 > range2) || (broken.count > 0 && broken.near(a[i], a[i + 1]))) continue;
        if (!kept(a, i, d2 < near2)) continue;
        (d2 < near2 ? f0 : f1)[a[i + 4]]++;
      }
    };
    for (const a of this.chunks.values()) count(a, false);
    for (const a of this.extra.values()) count(a, true);
    for (let l = 0; l < 2; l++) for (let s = 0; s < SHAPES; s++) {
      const lv = this.levels[l][s];
      if (this.fill[l][s] > lv.cap) this.levels[l][s] = this.level(lv.mesh.geometry, Math.ceil(this.fill[l][s] * 1.5), l, lv);
    }
    f0.fill(0); f1.fill(0);
    const write = (a: Float32Array, cull: boolean) => {
      for (let i = 0; i < a.length; i += REC) {
        const dx = a[i] - x, dy = a[i + 1] - y, d2 = dx * dx + dy * dy;
        if ((cull && d2 > range2) || (broken.count > 0 && broken.near(a[i], a[i + 1]))) continue;
        if (!kept(a, i, d2 < near2)) continue;
        const l = d2 < near2 ? 0 : 1, s = a[i + 4], lv = this.levels[l][s], n = this.fill[l][s]++;
        this.q.setFromAxisAngle(this.up, -a[i + 3]);
        this.p.set(a[i], a[i + 2], -a[i + 1]);
        this.m4.compose(this.p, this.q, this.one).toArray(lv.mesh.instanceMatrix.array, n * 16);
        lv.sign[n * 4] = a[i + 5];
        // (lettering only near: a layer each, drawn once while it stays among the recent)
        for (let r = 0; r < 3; r++) lv.sign[n * 4 + 1 + r] = l === 0 && a[i + 6 + r] >= 0 ? this.text.layer(this.strings[a[i + 6 + r]]) : -1;
      }
    };
    for (const a of this.chunks.values()) write(a, false);
    for (const a of this.extra.values()) write(a, true);
    this.shown[0] = this.shown[1] = 0;
    for (let l = 0; l < 2; l++) for (let s = 0; s < SHAPES; s++) {
      const m = this.levels[l][s].mesh;
      m.count = this.fill[l][s];
      m.visible = this.visible && m.count > 0;
      if (m.count) { m.instanceMatrix.needsUpdate = true; m.geometry.getAttribute('aSign').needsUpdate = true; }
      this.shown[l] += m.count;
    }
  }
}

/** a direction board's row: its arrow and its words */
export const row = (arrow: Arrow, words: string) => `${arrow}|${words}`;

/** the signs placed in the editor (world.json `signs`) as the renderer takes them */
export function placedSigns(list: readonly SignPlace[], ground: (x: number, y: number) => number): SignRec[] {
  return list.filter((s) => !s.hidden).map((s) => {
    const r: SignRec = { x: s.x, y: s.y, z: ground(s.x, s.y), head: (s.hd * Math.PI) / 180, shape: SIGN.round, design: -1 };
    switch (s.kind) {
      case 'stop': r.shape = SIGN.stop; r.design = designOf('stop'); break;
      case 'giveway': r.shape = SIGN.giveway; r.design = designOf('giveway'); break;
      case 'speed': r.design = speedDesign(s.speed ?? 50); break;
      case 'noentry': r.design = designOf('noentry'); break;
      case 'busstop': r.shape = SIGN.busstop; r.design = designOf('busstop'); break;
      case 'name': r.shape = SIGN.name; r.text = s.text ? [s.text] : undefined; break;
      default: {
        const rows = (s.rows ?? []).slice(0, 3).filter((w) => w.words.trim());
        r.shape = s.kind === 'overhead' ? SIGN.overhead : rows.length > 2 ? SIGN.board3 : SIGN.board2;
        r.text = rows.map((w) => row(w.arrow as Arrow, w.words.trim()));
      }
    }
    return r;
  });
}
