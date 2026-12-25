// The people viewer's picture (src/editor/ui/HumansLibrary.tsx, the Assets panel's Full-body people): any of the
// street's people at their nearest level (the close one where they have it), dressed as the viewer's controls say and
// moving in any of their clips (src/npc/assets.ts loadPeople: the game's geometry), drawn by the game's own people
// program (src/npc/materials.ts peopleMaterial), which reads a person from the simulation's snapshot: here a texture of
// one record written by the stage each frame (where they stand and face, their clip and when it began, the pose being
// left and when, their look). Walking, the ground goes by under them at the clip's own speed, so a planted foot keeps to
// it; a start, a stop or a turn plays from its first frame, holds its last a moment, and plays again, a turn turning
// them as the simulation does. Lit plainly, with a WebGL renderer of its own that lives only while the viewer is on
// screen. Editor only: the game never loads it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadPeople, VTAB, type PeopleModels } from '../npc/assets';
import { FINGER_W, N_SHAPE, SHAPE } from '../npc/fingers';
import { N_BONE, fingerSkins, type FingerTurns } from '../npc/pose';
import { clipMatrices, ownMatrices } from './rig/skeleton';
import initClips, { Motions, seat_at } from '../wasm/clips/accra_clips.js';
import { CLIP, type ClipsJson } from '../npc/clips';
import { CLIP_FILES } from '../human/rig/clips';
import { SkeletonView } from './rig/skeletonView';
import { heroMaterial, peopleMaterial, type LifeUniforms } from '../npc/materials';
import { loadHero, type HeroModel } from '../npc/hero';
import { onRings } from '../npc/heroRings';
import { HeroRingsView } from './heroRingsView';
import type { SharedUniforms } from '../render/materials';

/** a clip as the store lists it (clips.json), with where it came from (tools/npc/mixamo_bake.mjs's mixamo.json) */
export interface ClipInfo {
  name: string;
  /** its frames, 30 a second; where they are in the texture: its first row, its rows, how many of them a frame */
  len: number; row: number; rows: number; per: number;
  /** one the street has not (the player's own, the moves kit's): its file read here and its number there. It is worked out
   *  a frame at a time on the page and drawn through the pose's row */
  pack?: { of: Motions; k: number };
  /** one who sits: the legs that go with it, by the store's number (`legNames`); none: it stands */
  legs?: number[];
  /** a loop's metres a cycle; a start's, stop's or turn's metres it carries the body (0: a clip that goes nowhere) */
  stride: number;
  /** mixamo, gait (spiderbench's Spider-Man gait for this rig) or spiderbench (his clips as they are) */
  made: string;
  kind?: 'loop' | 'start' | 'stop' | 'turn';
  /** a turn's degrees, left positive */
  turn?: number;
  /** Mixamo's name and settings for it, and a loop's cycles (two steps each) */
  src?: string;
  cycles?: number;
}
/** one of the pack's people: its place in the simulation's table, its name, a woman, one of the Sketchfab people */
export interface BodyInfo { index: number; name: string; female: boolean; own: boolean }
/** how the picture's person is dressed (nothing of it is saved: in the game each person is dressed by the simulation) */
export interface PersonLook {
  /** deep 0 .. 1 light, as the simulation's scale */
  skin: number;
  /** a hairstyle of the eight, a colour of the four (black, softer black, brown, grey), a face of the eight */
  style: number; hair: number; face: number;
  top: string; bottom: string;
  /** sandals (else the body's closed shoe) */
  sandals: boolean;
  /** slight -0.12 .. heavy 0.28 (the Sketchfab people keep their own shape) */
  build: number;
  /** what the outfits add (a pack of version 7 on: wasm/accra-sim ped.rs Wear): the pattern (src/npc/clothLook.ts PAT)
   *  and where (1 the top, 2 the bottom, 3 both), the garments (GARMENT bits), a tunic's or a skirt's length (0 .. 3),
   *  the bottom's finish (1 jeans, 2 chinos), a jacket's colour, the person's seed for the pattern's own choices */
  pattern?: number; worn?: number; garments?: number; length?: number; finish?: number; outer?: string; seed?: number;
}
export const DEFAULT_LOOK: PersonLook = { skin: 0.42, style: 1, hair: 0, face: 0, top: '#2f6fb2', bottom: '#3a3a40', sandals: false, build: 0 };

/** the simulation's skins, deep to light (wasm/accra-sim ped.rs SKIN) */
const SKINS: [number, number, number][] = [[0.1, 0.034, 0.016], [0.15, 0.051, 0.024], [0.2, 0.068, 0.031], [0.245, 0.082, 0.038], [0.3, 0.104, 0.05]];
// the optional parts' bits (ped.rs O_*)
const O_OPEN = 16, O_CLOSED = 32;

/** r, g, b (linear 0 .. 1) as the shaders unpack them: square-root encoded, 8 bits a channel (ped.rs pack_rgb) */
function packRgb(r: number, g: number, b: number): number {
  const q = (v: number) => Math.floor(Math.sqrt(Math.min(1, Math.max(0, v))) * 255 + 0.5);
  return q(r) * 65536 + q(g) * 256 + q(b);
}
function packHex(hex: string): number {
  const c = new THREE.Color(hex);           // (three keeps colours linear: the CSS hex is taken as sRGB)
  return packRgb(c.r, c.g, c.b);
}
function skinAt(t: number): number {
  const x = Math.max(0, Math.min(1, t)) * (SKINS.length - 1), k = Math.min(SKINS.length - 2, Math.floor(x)), f = x - k;
  const c = [0, 1, 2].map((i) => SKINS[k][i] + (SKINS[k + 1][i] - SKINS[k][i]) * f);
  return packRgb(c[0], c[1], c[2]);
}

/** a floor of half-metre squares fading out, which goes by under a walker */
function floorTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#d9dcdf';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(60, 66, 74, 0.35)';
  g.lineWidth = 2;
  for (let k = 0; k <= 256; k += 128) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 256); g.moveTo(0, k); g.lineTo(256, k); g.stroke(); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const HOLD = 0.7;                            // seconds a start, stop or turn holds its last frame before it plays again

/** GLSL the Rig mode adds to a body's program (the window's own copy of it: the game's is not touched): how much of
 *  the picked bone each vertex has (a hand's with its fingers'), and the body drawn in those shares' colours, from grey
 *  for none through blue, green and yellow to red for all of it */
const RIG_VERT = /* glsl */ `
        {
          vec4 lRb = floor(aSI + 0.5);
          vec4 lRm = vec4(equal(lRb, vec4(uRigBone)));
          if (abs(uRigBone - 7.0) < 0.5) lRm += vec4(greaterThan(lRb, vec4(17.5))) * vec4(lessThan(lRb, vec4(32.5)));
          if (abs(uRigBone - 10.0) < 0.5) lRm += vec4(greaterThan(lRb, vec4(32.5)));
          vRigW = dot(aSW, lRm);
        }`;
const RIG_FRAG = /* glsl */ `
        if (uRigView > 0.5) {
          float lRw = clamp(vRigW, 0.0, 1.0);
          vec3 lRc = lRw < 0.004 ? vec3(0.4, 0.42, 0.47)
            : lRw < 0.25 ? mix(vec3(0.07, 0.16, 0.85), vec3(0.0, 0.72, 0.9), lRw / 0.25)
            : lRw < 0.5 ? mix(vec3(0.0, 0.72, 0.9), vec3(0.1, 0.78, 0.2), (lRw - 0.25) / 0.25)
            : lRw < 0.75 ? mix(vec3(0.1, 0.78, 0.2), vec3(0.98, 0.88, 0.1), (lRw - 0.5) / 0.25)
            : mix(vec3(0.98, 0.88, 0.1), vec3(0.93, 0.12, 0.08), (lRw - 0.75) / 0.25);
          float lRl = 0.45 + 0.55 * max(dot(normalize(normal), normalize(vec3(0.35, 0.55, 0.75))), 0.0);
          gl_FragColor = vec4(lRc * lRl, 1.0);
        }`;

export class PeopleStage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  private readonly env: THREE.Texture;
  private readonly floor: THREE.Mesh;
  private readonly floorMap = floorTexture();
  /** the snapshot: one person's record of six texels (wasm/accra-sim out.rs) */
  private readonly rec = new Float32Array(6 * 4);
  private readonly life = new THREE.DataTexture(this.rec, 6, 1, THREE.RGBAFormat, THREE.FloatType);
  private readonly u: LifeUniforms = { uSun: { value: new THREE.Vector3(0.45, 0.8, 0.4).normalize() }, uLife: { value: this.life }, uAlpha: { value: 1 }, uLifeTime: { value: 0 } };
  private readonly shared: SharedUniforms = {
    uNight: { value: 0 }, uHaze: { value: 1e6 }, uFadeR: { value: 1e6 }, uNightTex: { value: null }, uGroundRect: { value: new THREE.Vector4() },
    uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 }, uGrass: { value: new THREE.Vector4() }, uWet: { value: 0 },
  };
  /** what the game's programs bind that is the game renderer's: this stage's own instead */
  private readonly own: Record<string, { value: unknown }> = { uLifeWarm: { value: 0 }, uProbe: { value: null }, uProbeInfo: { value: new THREE.Vector4() } };
  // ---- the Rig, Pose and Animations modes (src/editor/ui/HumansLibrary.tsx)
  /** what the body does: plays its clip, or holds the pose last given (setPose) */
  bodyMode: 'clip' | 'pose' = 'clip';
  /** the clips' texture the programs read: the pack's, or while a pose is held a row of this stage's own, laid out as a
   *  frame of the clips is */
  private readonly animU: { value: THREE.Texture | null } = { value: null };
  private poseTex: THREE.DataTexture | null = null;
  private readonly poseM = new Float32Array(N_BONE * 12);
  /** the picked bone whose shares the body's colours show (rigView 1), for every body's program here */
  readonly rigBone = { value: -1 };
  readonly rigView = { value: 0 };
  /** the body's bones' matrices as drawn now (3 x 4 by rows each, before the body's turn `yawNow`): the skeleton's,
   *  and the weight brush's */
  readonly bonesNow = new Float32Array(N_BONE * 12);
  yawNow = 0;
  private readonly tmpA = new Float32Array(N_BONE * 12);
  private readonly tmpB = new Float32Array(N_BONE * 12);
  private readonly tmpC = new Float32Array(N_BONE * 12);
  /** the clip's row, frames, pace and start as the record has them */
  private cur = { row: 0, len: 1, rate: 1, t0: 0 };
  readonly skeleton: SkeletonView;
  /** each skeleton's rest joints (eighteen, x y z): the rig's, the Sketchfab man's and woman's */
  private rests: { rig: number[]; m: number[] | null; f: number[] | null } = { rig: [], m: null, f: null };
  /** the weight brush's reach, a circle on the body where the pointer is */
  private readonly brush: THREE.LineLoop;
  /** a hand shape of the pack's, kept while a pose's fingers stand in its place */
  private fingerKept: { row: number; data: Float32Array } | null = null;
  private ppl: PeopleModels | null = null;
  private loading: Promise<void> | null = null;
  /** the clips by name, in the pack's order */
  clips: ClipInfo[] = [];
  bodies: BodyInfo[] = [];
  private readonly meshes = new Map<number, THREE.Mesh[]>();
  private body = -1;
  private clip: ClipInfo | null = null;
  // the clip's start, the pose left (a row of the clip before) and when
  private t = 0;
  private t0 = 0;
  private leftRow = 0;
  private leftAt = -10;
  private walked = 0;
  private raf = 0;
  private last = 0;
  playing = true;
  /** the clip's pace against its own (the simulation plays a clip at the person's speed over the clip's) */
  rate = 1;
  /** the ground goes by at the clip's speed (off: they walk on the spot, the feet sliding) */
  moving = true;
  look: PersonLook = { ...DEFAULT_LOOK };
  /** the camera: about the person (radians: 0 in front), above (radians), how close (1: they fill the view), the
   *  height it looks at (m), and how far the place it looks at has been panned from there (m, the world's axes) */
  aim = 0.92;
  turn = 0.75;
  tilt = 0.12;
  zoom = 1;
  readonly pan = new THREE.Vector3();
  /** the picture's height in pixels and the camera's distance, as last drawn (a pan's metres a pixel) */
  private lastH = 1;
  private lastD = 4.6;
  /** the picture's pixels at its left and right that floating panels cover: the person is framed in the room between */
  inset = { l: 0, r: 0 };
  /** triangles and draws in the last picture */
  drawn = { tris: 0, calls: 0 };
  // ---- the main character (src/npc/hero.ts): drawn on the street man's skeleton and record, in place of his meshes;
  // his clothes' rings round him (src/editor/heroRingsView.ts), which stand in his rest pose
  private heroMesh: THREE.Mesh | null = null;
  private heroModel: HeroModel | null = null;
  private heroLoad: Promise<void> | null = null;
  heroOn = false;
  /** 1: his rest pose, no clip (the rings stand in it) */
  readonly heroRest = { value: 1 };
  readonly rings: HeroRingsView;
  private readonly unRings: () => void;

  constructor(readonly canvas: HTMLCanvasElement, private readonly root: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const pm = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.env = pm.fromScene(room, 0.04).texture;
    room.dispose();
    pm.dispose();
    this.scene.environment = this.env;
    const sun = new THREE.DirectionalLight(0xfff2e0, 2.4);
    sun.position.set(3, 6, 4);
    this.scene.add(new THREE.HemisphereLight(0xdfe8f2, 0x3c3530, 1.0), sun);
    this.life.minFilter = this.life.magFilter = THREE.NearestFilter;
    this.life.generateMipmaps = false;
    // (the floor: 16 m square, fading at its edge)
    const mat = new THREE.MeshBasicMaterial({ map: this.floorMap, transparent: true, depthWrite: false });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = position.xy;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= 1.0 - smoothstep(0.18, 0.5, length(vFloor));');
    };
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    this.floor.scale.set(16, 16, 1);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.renderOrder = -1;
    this.floorMap.repeat.set(32, 32);
    this.scene.add(this.floor);
    this.rings = new HeroRingsView(this.scene, this.camera, canvas);
    this.skeleton = new SkeletonView(this.scene, this.camera, canvas);
    Object.assign(this.own, { uAnim: this.animU, uRigBone: this.rigBone, uRigView: this.rigView });
    const circle = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos((i / 64) * Math.PI * 2), Math.sin((i / 64) * Math.PI * 2), 0)));
    this.brush = new THREE.LineLoop(circle, new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.9 }));
    this.brush.renderOrder = 40;
    this.brush.visible = false;
    this.scene.add(this.brush);
    this.unRings = onRings(() => this.rings.refresh());
  }

  /** the camera the picture is drawn with (the window's gizmo and picks) */
  get view(): THREE.PerspectiveCamera { return this.camera; }

  /** the main character's model while he is shown (the Rig mode's brush paints its weights) and how much of its index
   *  is drawn now (what his clothes leave) */
  get hero(): HeroModel | null { return this.heroOn ? this.heroModel : null; }
  heroDrawn(): { index: ArrayLike<number>; count: number } | null {
    const g = this.heroMesh?.geometry as THREE.BufferGeometry | undefined;
    return this.heroOn && g?.index ? { index: g.index.array, count: Math.min(g.drawRange.count, g.index.count) } : null;
  }
  /** the body shown: its vertices' bones and shares (four each) */
  weights(): { nv: number; si: Uint8Array; sw: Uint8Array } | null {
    const g = this.heroOn ? this.heroModel?.geom : (this.meshes.get(this.body)?.[0]?.geometry as THREE.BufferGeometry | undefined);
    const si = g?.getAttribute('aSI'), sw = g?.getAttribute('aSW');
    return si && sw ? { nv: si.count, si: si.array as Uint8Array, sw: sw.array as Uint8Array } : null;
  }

  /** the pan for a drag of (`dx`, `dy`) pixels: across the picture as it is seen, the place under the pointer staying
   *  under it at the distance looked at */
  panBy(dx: number, dy: number): void {
    const k = (2 * this.lastD * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / Math.max(1, this.lastH);
    const m = this.camera.matrixWorld.elements;
    // (the camera's right and up, its matrix's first two columns)
    this.pan.x += (-m[0] * dx + m[4] * dy) * k;
    this.pan.y += (-m[1] * dx + m[5] * dy) * k;
    this.pan.z += (-m[2] * dx + m[6] * dy) * k;
  }

  /** the camera as it first was: the person whole in view, a little to their side */
  home(): void { this.pan.set(0, 0, 0); this.zoom = 1; this.turn = 0.75; this.tilt = 0.12; }

  /** the world's axes (X their left, Y up, Z their front) in the camera's frame: the view gizmo's turn */
  axesInView(out: THREE.Quaternion): THREE.Quaternion { return out.copy(this.camera.quaternion).invert(); }

  /** a person's mesh of `src` drawn from the record's first texel */
  private one(src: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
    const g = new THREE.InstancedBufferGeometry();
    for (const k in src.attributes) if (k !== 'aStart') g.setAttribute(k, src.attributes[k]);
    if (src.index) g.setIndex(src.index);
    g.setAttribute('aStart', new THREE.InstancedBufferAttribute(new Float32Array(1), 1, false, 1e9));
    g.instanceCount = 1;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3);
    return g;
  }

  /** the stage's own uniforms on a program of the game's */
  private mk(m: THREE.Material, rig = true): THREE.Material {
    const f = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => {
      f.call(m, sh, r);
      Object.assign(sh.uniforms, this.own);
      if (!rig) return;
      // (the Rig mode's colours, on this window's copy of the program)
      sh.vertexShader = `uniform float uRigBone; varying float vRigW;\n${sh.vertexShader}`.replace('#include <project_vertex>', `${RIG_VERT}\n#include <project_vertex>`);
      sh.fragmentShader = `uniform float uRigView; varying float vRigW;\n${sh.fragmentShader}`.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${RIG_FRAG}`);
    };
    m.customProgramCacheKey = () => `${key.call(m)}-stage${rig ? '-rig' : ''}`;
    return m;
  }

  /** the weight brush's circle at `at` on the body, lying on the surface there (its `normal`), `radius` m across its
   *  half (null: hidden); `taking`: red, as it takes away */
  showBrush(at: readonly number[] | null, normal: readonly number[] = [0, 0, 1], radius = 0.05, taking = false): void {
    this.brush.visible = !!at;
    if (!at) return;
    this.brush.position.set(at[0], at[1], at[2]);
    this.brush.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(normal[0], normal[1], normal[2]).normalize());
    this.brush.scale.setScalar(radius);
    (this.brush.material as THREE.LineBasicMaterial).color.setHex(taking ? 0xff5a4a : 0xffffff);
  }

  /** the ray from the eye through a point of the picture (-1 .. 1 both ways) */
  rayAt(ndc: THREE.Vector2): THREE.Ray {
    const r = new THREE.Raycaster();
    r.setFromCamera(ndc, this.camera);
    return r.ray;
  }

  /** the skeleton a body plays on (0 the rig's, else one of the Sketchfab people's) and its rest joints */
  skelOf(body = this.body): number { return this.ppl && body >= 0 ? Math.round(this.ppl.variants[body * VTAB + 5] / this.ppl.look.frames) : 0; }
  restOf(body = this.body): ArrayLike<number> {
    // (the main character's own: tools/npc/hero/skin.py)
    const own = this.heroOwn();
    if (own && body === this.body) return own;
    if (this.skelOf(body) === 0) return this.rests.rig;
    return (this.bodies[body]?.female ? this.rests.f : this.rests.m) ?? this.rests.rig;
  }
  /** the main character's own rest joints while he is the body shown (none: a street body, or a pack of him from
   *  before he had them). The clips do not carry them: his frames are worked out here as the game's physics works
   *  them out (ownMatrices) and drawn through the pose's row */
  private heroOwn(): Float32Array | null { return this.heroOn ? this.heroModel?.heads ?? null : null; }
  /** a frame of the body's clips as its bones' matrices: the pack's own for a street body's skeleton */
  private frameM(row: number, out: Float32Array, legs = -1): Float32Array {
    const ppl = this.ppl!, own = this.heroOwn();
    if (!own) return clipMatrices(ppl.anim, ppl.look.animW ?? 0, this.skelOf(), row, out, legs);
    return ownMatrices(clipMatrices(ppl.anim, ppl.look.animW ?? 0, 0, row, this.tmpC, legs), this.rests.rig, own, out);
  }
  /** the store's leg poses by name; which of a seated clip's is shown (its first where it does not go with it), and how
   *  high the seat is (m) */
  legNames: string[] = [];
  legPose = 0;
  seatHigh = 0.43;
  /** where a seated clip's legs are in the texture (-1: it stands), and how far under their standing height the hips are (m) */
  private sat(c: ClipInfo): { row: number; at: number; down: number } {
    const ppl = this.ppl!;
    if (!c.legs?.length) return { row: -1, at: 0, down: 0 };
    const [n, hip] = seat_at(ppl.motions.seats, c.legs.includes(this.legPose) ? this.legPose : c.legs[0], this.seatHigh);
    return { row: ppl.motions.legsAt + n - 1, at: n, down: ppl.motions.seats[1 + this.legNames.length * 4 + this.skelOf()] - hip };
  }
  /** the store's rows round frame `f` of `c` blended, the body as high as it sits */
  private frameAt(c: ClipInfo, f: number, out: Float32Array): Float32Array {
    if (c.pack) {
      const m = c.pack.of.pose(c.pack.k, f, -1, this.seatHigh), rest = this.restOf();
      if (rest === this.rests.rig) { out.set(m); return out; }
      return ownMatrices(m, this.rests.rig, rest, out);
    }
    const x = Math.min(c.rows - 1, f * c.per), r0 = Math.floor(x), r1 = r0 + 1 < c.rows ? r0 + 1 : !c.kind || c.kind === 'loop' ? 0 : r0, u = x - r0, s = this.sat(c);
    this.frameM(c.row + r0, out, s.row);
    if (u > 0) { const b = this.frameM(c.row + r1, this.tmpB, s.row); for (let i = 0; i < out.length; i++) out[i] += (b[i] - out[i]) * u; }
    for (let b = 0; b < N_BONE; b++) out[b * 12 + 7] -= s.down;
    return out;
  }
  /** which texture the programs read their bones from: the pose's row (a pose held, or the main character on his
   *  own joints, whose every frame is put there), else the pack's clips */
  private syncAnim(): void { if (this.ppl) this.animU.value = this.bodyMode === 'pose' || this.heroOwn() || this.clip?.pack ? this.poseTex : this.ppl.anim; }
  /** the body shown has finger bones (the Sketchfab people's near levels: the main character has none) */
  hasFingers(): boolean { return !this.heroOn && this.skelOf() > 0 && !!this.ppl?.look.fingers && !!this.fingerRest(); }
  private fingerRest(): number[] | null { return this.ppl ? (this.bodies[this.body]?.female ? this.ppl.fingerRest.f : this.ppl.fingerRest.m) : null; }

  /** the pose held (bodyMode 'pose'): the bones' matrices (3 x 4 by rows, the body's space: src/editor/rig/skeleton.ts
   *  poseMatrices), and for hands with finger bones their fingers' turns */
  setPose(m: Float32Array, fingers: FingerTurns | null = null): void {
    const ppl = this.ppl, tex = this.poseTex;
    if (!ppl || !tex) return;
    this.poseM.set(m.subarray(0, N_BONE * 12));
    const d = tex.image.data as Float32Array, sk = this.skelOf();
    d.set(this.poseM);
    // (another skeleton's joints' places are in its own texels, after the rig's: src/npc/materials.ts boneRow)
    if (sk > 0) for (let b = 0; b < N_BONE; b++) d.set([m[b * 12 + 3], m[b * 12 + 7], m[b * 12 + 11], 0], (N_BONE * 3 + (sk - 1) * N_BONE + b) * 4);
    tex.needsUpdate = true;
    this.poseFingers(fingers);
  }

  /** a pose's fingers in the place of the body's skeleton's relaxed hand (the shape a clip that grips nothing shows:
   *  src/npc/fingers.ts), the pack's put back when there are none */
  private poseFingers(t: FingerTurns | null): void {
    const tex = this.ppl?.look.fingers?.tex as THREE.DataTexture | undefined;
    if (!tex) return;
    const d = tex.image.data as Float32Array, rest = this.fingerRest();
    const row = t && rest && this.hasFingers() ? this.skelOf() * N_SHAPE + SHAPE.relaxed : -1;
    if (this.fingerKept && this.fingerKept.row !== row) { d.set(this.fingerKept.data, this.fingerKept.row * FINGER_W * 4); this.fingerKept = null; tex.needsUpdate = true; }
    if (row < 0 || !t || !rest) return;
    this.fingerKept ??= { row, data: d.slice(row * FINGER_W * 4, (row + 1) * FINGER_W * 4) };
    d.set(fingerSkins(rest, t), row * FINGER_W * 4);
    tex.needsUpdate = true;
  }

  /** the body plays its clip, or holds the pose */
  setBodyMode(mode: 'clip' | 'pose'): void {
    if (!this.ppl || mode === this.bodyMode) return;
    this.bodyMode = mode;
    this.syncAnim();
    // (nothing blended across the change: the pose left is a row of the other texture)
    this.leftAt = -10;
    if (mode === 'clip') this.poseFingers(null);
  }

  /** how far through its clip the body is (frames), and the clip's length */
  frameNow(): { f: number; len: number } {
    const c = this.clip;
    if (!c) return { f: 0, len: 1 };
    if (!c.kind || c.kind === 'loop') { const f = ((this.t - this.t0) * this.rate * 30) % c.len; return { f: f < 0 ? f + c.len : f, len: c.len }; }
    const { u, hold } = this.once(c);
    return { f: hold ? c.len - 1 : Math.min(c.len - 1, u * c.len), len: c.len };
  }

  /** the clip put at frame `f` (it goes on from there if it is playing) */
  seek(f: number): void {
    const c = this.clip;
    if (!c) return;
    // (a hair into the frame, so the frame read back is this one)
    this.t0 = this.t - (Math.max(0, Math.min(c.len - 1, Math.floor(f))) + 0.01) / 30 / Math.max(this.rate, 0.05);
    this.leftAt = -10;
  }

  /** the clip's frame showing now as bones' matrices (whatever the body holds): a pose can be made from it */
  clipBones(): Float32Array | null {
    const ppl = this.ppl, c = this.clip;
    if (!ppl || !c) return null;
    return this.frameAt(c, Math.min(c.len - 1, Math.floor(this.frameNow().f)), new Float32Array(N_BONE * 12));
  }

  /** the bones' matrices as the programs have them this frame: the pose's, or the clip's two nearest frames blended,
   *  and the pose being left blended out (src/npc/materials.ts poseBone) */
  private bones(): void {
    const ppl = this.ppl, c = this.clip;
    if (this.bodyMode === 'pose' || !ppl || !c) { this.bonesNow.set(this.poseM); return; }
    if (c.pack) { this.frameAt(c, this.frameNow().f, this.bonesNow); return; }
    const C = this.cur;
    let fr = ((this.t - C.t0) * C.rate * 30) % C.len;
    if (fr < 0) fr += C.len;
    const f0 = Math.min(Math.floor(fr), C.len - 1), f1 = f0 + 1 >= C.len ? 0 : f0 + 1, ft = fr - f0;
    const S = this.sat(c), A = this.frameM(C.row + f0, this.tmpA, S.row), Bm = this.frameM(C.row + f1, this.tmpB, S.row);
    for (let i = 0; i < A.length; i++) this.bonesNow[i] = A[i] * (1 - ft) + Bm[i] * ft;
    for (let b = 0; b < N_BONE; b++) this.bonesNow[b * 12 + 7] -= S.down;
    const w = Math.max(0, Math.min(1, (this.t - this.leftAt) * 4));
    if (w < 1) {
      const Lm = this.frameM(Math.floor(this.leftRow), this.tmpA);
      for (let i = 0; i < Lm.length; i++) this.bonesNow[i] = Lm[i] * (1 - w) + this.bonesNow[i] * w;
    }
  }

  /** the main character shown (his model and atlas fetched the first time), in the street man's record: on his own
   *  joints where his pack has them (heroOwn), else on the street man's skeleton */
  showHero(): Promise<void> {
    // (the people first: his clips are theirs)
    return this.ready().then(() => this.heroNow());
  }

  private heroNow(): Promise<void> {
    const ppl = this.ppl;
    if (!ppl) return Promise.resolve();
    const man = ppl.names.indexOf('lp_m_tee');
    if (man < 0) return Promise.reject(new Error('the street\'s Sketchfab man (lp_m_tee), whose skeleton he plays on, is not in the pack'));
    // (in development, a pack of him built into another folder to be looked at before it goes live:
    // tools/npc/hero/build.py --out, `window.__heroRoot = '/models/hero-stage/new/'` before the window opens)
    const from = (import.meta.env.DEV && (window as unknown as { __heroRoot?: string }).__heroRoot) || this.root;
    this.heroLoad ??= loadHero(from, 2).then((h) => {
      if (!h) throw new Error('his model (npc/hero.json) could not be read');
      const geom = this.one(h.geom);
      // (drawn as much of as his clothes leave uncovered: src/npc/hero.ts)
      h.use(geom);
      this.heroModel = h;
      const m = new THREE.Mesh(geom, this.mk(heroMaterial(this.u, this.shared, ppl.anim, h, ppl.look.frames, this.heroRest, ppl.look.animW ?? 0)));
      m.frustumCulled = false;
      this.scene.add(m);
      this.heroMesh = m;
      this.rings.build();
    });
    return this.heroLoad.then(() => {
      this.heroOn = true;
      this.poseFingers(null);
      this.body = man;
      this.syncAnim();
      this.skeleton.setRest(this.restOf());
      for (const ms of this.meshes.values()) for (const m of ms) m.visible = false;
      this.heroMesh!.visible = true;
    });
  }

  /** the people, their clips and the clips' sources, fetched once */
  ready(): Promise<void> {
    return (this.loading ??= (async () => {
      const [ppl, meta, mix, veh] = await Promise.all([
        loadPeople(this.root, 8, 4, 2, true, true, 2, false, 2),
        fetch(`${this.root}people.json`).then((r) => r.json() as Promise<{ bones: { head: number[] }[] }>),
        fetch(`${this.root}src/mixamo.json`).then((r) => (r.ok ? r.json() as Promise<{ clips: { name: string; src: string; cycles?: number }[] }> : { clips: [] })).catch(() => ({ clips: [] })),
        // (the Sketchfab skeletons' rest joints are kept with the drivers' poses: tools/npc/cabin.py)
        fetch(`${this.root}vehicles.json`).then((r) => r.json() as Promise<{ driver?: { rest?: Record<string, number[]> } }>).catch(() => ({} as { driver?: { rest?: Record<string, number[]> } })),
      ]);
      this.ppl = ppl;
      this.rests = { rig: meta.bones.flatMap((b) => b.head), m: veh.driver?.rest?.m?.slice(0, N_BONE * 3) ?? null, f: veh.driver?.rest?.f?.slice(0, N_BONE * 3) ?? null };
      // (a pose's row: as wide as a frame of the clips, the rig's bones then each other skeleton's joints)
      const w = ppl.look.animW || (ppl.anim.image as { width: number }).width;
      const pt = new THREE.DataTexture(new Float32Array(w * 4), w, 1, THREE.RGBAFormat, THREE.FloatType);
      pt.minFilter = pt.magFilter = THREE.NearestFilter;
      pt.generateMipmaps = false;
      for (let b = 0; b < N_BONE; b++) { this.poseM[b * 12] = this.poseM[b * 12 + 5] = this.poseM[b * 12 + 10] = 1; }
      (pt.image.data as Float32Array).set(this.poseM);
      pt.needsUpdate = true;
      this.poseTex = pt;
      this.animU.value = ppl.anim;
      const from = new Map(mix.clips.map((c) => [c.name, c]));
      await initClips();
      const T = ppl.motions.table;
      this.legNames = ppl.motions.meta.legs ?? [];
      this.clips = ppl.motions.meta.clips.map((c, k) => {
        const [row, , , rows, flags, legs] = T.subarray(k * 6, k * 6 + 6), loop = (flags & CLIP.loop) !== 0;
        return { ...c, made: c.made ?? '', kind: c.kind as ClipInfo['kind'], legs: flags & CLIP.seated ? this.legNames.flatMap((_, i) => (legs / 2 ** i & 1 ? [i] : [])) : undefined,
          row, rows, per: loop ? rows / c.len : (rows - 1) / Math.max(1, c.len - 1), src: from.get(c.name)?.src ?? c.src, cycles: from.get(c.name)?.cycles };
      });
      for (const f of CLIP_FILES.slice(1)) {
        const [j, b] = await Promise.all([fetch(`${this.root}${f}.json`).then((r) => r.json() as Promise<ClipsJson>), fetch(`${this.root}${f}.bin`).then((r) => r.arrayBuffer())]), of = new Motions(new Uint8Array(b));
        j.clips.forEach((c, k) => { if (!this.clips.some((x) => x.name === c.name)) this.clips.push({ ...c, made: c.made ?? '', kind: c.kind as ClipInfo['kind'], legs: undefined, pack: { of, k }, row: 0, rows: c.len, per: 1 }); });
      }
      this.bodies = ppl.names.map((name, index) => ({ index, name, female: ppl.variants[index * VTAB] > 0.5, own: ppl.lods[index].length > 3 || name.startsWith('lp_') }));
    })());
  }

  /** the person shown: the body's meshes made the first time */
  show(index: number): void {
    const ppl = this.ppl;
    if (!ppl || (index === this.body && !this.heroOn)) return;
    this.heroOn = false;
    if (this.heroMesh) this.heroMesh.visible = false;
    this.rings.visible = false;
    for (const [k, ms] of this.meshes) for (const m of ms) m.visible = k === index;
    // (a pose's fingers stood in the last body's skeleton's hands: the pack's back)
    this.poseFingers(null);
    this.body = index;
    this.syncAnim();
    this.skeleton.setRest(this.restOf());
    if (this.meshes.has(index)) return;
    // its nearest level: the close one where it has it, else the near one; with the near level's program (four bones)
    const levels = ppl.lods[index];
    const geom = levels[3] ?? levels[0] ?? levels[1];
    if (!geom) return;
    const ms: THREE.Mesh[] = [new THREE.Mesh(this.one(geom), this.mk(peopleMaterial(this.u, this.shared, ppl.anim, 0, false, ppl.look)))];
    const cut = ppl.cuts[index]?.[levels[3] ? 3 : 0];
    if (cut) ms.push(new THREE.Mesh(this.one(cut), this.mk(peopleMaterial(this.u, this.shared, ppl.anim, 0, false, ppl.look, true), false)));
    for (const m of ms) { m.frustumCulled = false; this.scene.add(m); }
    this.meshes.set(index, ms);
  }

  /** the clip played: from its first frame, the pose it leaves blended out over a quarter of a second as in the game */
  play(name: string): void {
    const c = this.clips.find((x) => x.name === name);
    if (!c || c === this.clip) return;
    this.leftRow = this.clip ? this.clip.row + Math.floor(this.frameOf(this.clip) * this.clip.per) : c.row;
    this.leftAt = this.t;
    const own = !!(c.pack || this.clip?.pack);
    this.clip = c;
    this.syncAnim();
    this.t0 = this.t;
    // (nothing blended between the street's texture and the pose's row)
    if (own) this.leftAt = -10;
    this.walked = 0;
  }

  /** clip `name` held `s` seconds in, nothing blended in (a still: tools/npc/outfitsheet.ts) */
  hold(name: string, s: number): void {
    this.play(name);
    this.t = this.t0 + s;
    this.leftAt = -10;
  }

  /** the frame of `c` showing now (its own pace at this.rate) */
  private frameOf(c: ClipInfo): number {
    return Math.floor(((this.t - this.t0) * this.rate * 30) % c.len);
  }

  /** a one-off clip's place: how far through it (0 .. 1), and whether it holds its last frame */
  private once(c: ClipInfo): { u: number; hold: boolean } {
    const dur = c.len / 30 / Math.max(this.rate, 0.05);
    const k = (this.t - this.t0) % (dur + HOLD);
    return k >= dur ? { u: 1, hold: true } : { u: k / dur, hold: false };
  }

  /** metres a second the clip carries the body now (the ground goes by at that) */
  speedNow(): number {
    const c = this.clip;
    if (!c || c.stride <= 0 || this.bodyMode === 'pose') return 0;
    const v0 = c.stride * 30 / c.len * this.rate * this.strideK();
    if (!c.kind || c.kind === 'loop') return v0;
    const { u, hold } = this.once(c);
    if (hold) return 0;
    // (a start from standing up to twice its mean; a stop the other way; a turn at its mean)
    return c.kind === 'start' ? 2 * v0 * u : c.kind === 'stop' ? 2 * v0 * (1 - u) : v0;
  }

  /** how far the body's stride carries it against the rig's (the Sketchfab people's are their own) */
  private strideK(): number {
    return this.ppl && this.body >= 0 ? this.ppl.variants[this.body * VTAB + 4] || 1 : 1;
  }

  /** the record: where they stand and face, the clip, the pose left, the look */
  private write(): void {
    const ppl = this.ppl, c = this.clip, r = this.rec, L = this.look;
    if (!ppl || !c || this.body < 0) return;
    const base = ppl.variants[this.body * VTAB + 5];
    const female = this.bodies[this.body]?.female ?? false;
    const s = this.sat(c);
    let yaw = 0, row = c.row + base, frames = c.rows, t0 = this.t0, rate = this.rate;
    if (c.kind && c.kind !== 'loop') {
      const { u, hold } = this.once(c);
      // (holding: its last frame; else played from the start of this round)
      if (hold) { t0 = this.t - (c.len - 1) / 30 / Math.max(rate, 0.05); }
      else t0 = this.t - u * c.len / 30 / Math.max(rate, 0.05);
      // a turn turns them over it, as the simulation's facing comes round
      if (c.kind === 'turn' && c.turn) { const s = u * u * (3 - 2 * u); yaw = (c.turn * Math.PI / 180) * s; }
    }
    rate *= c.per;
    // (a pose held: the one row of the stage's own texture, this skeleton's)
    const posed = this.bodyMode === 'pose';
    if (posed) { yaw = 0; row = base; frames = 1; rate = 1; t0 = 0; }
    this.cur = { row: row - base, len: frames, rate, t0 };
    // (the main character on his own joints: the frame showing is worked out here (bones) and put in that row, so
    // his record holds the row as a pose's does)
    const held = posed || !!this.heroOwn() || !!c.pack;
    if (held && !posed) { row = base; frames = 1; rate = 1; t0 = 0; }
    this.yawNow = yaw;
    // (who sits: as low as the seat has them, their legs' row over the clip's: src/npc/materials.ts legsOf)
    r[0] = 0; r[1] = held ? 0 : -s.down; r[2] = 0; r[3] = yaw;
    r[4] = 0; r[5] = r[1]; r[6] = 0; r[7] = yaw;
    r[8] = row + (held ? 0 : s.at * 65536); r[9] = frames; r[10] = rate; r[11] = t0;
    const pat = L.pattern ?? 0;
    const look = (L.face & 7) + (female ? 8 : 0) | ((L.style & 7) + (female ? 8 : 0)) << 5 | (L.sandals ? O_OPEN : O_CLOSED) << 9 | (pat & 7) << 17 | (L.worn ?? (pat ? 1 : 0)) << 20 | (L.hair & 3) << 22;
    // (the seed the shader takes from the look, the bottom's colour and the height: a scale a hair off 1 moves it)
    r[12] = held ? base : this.leftRow + base; r[13] = look; r[14] = 1 + (L.seed ?? 0) * 0.073; r[15] = held ? -10 : this.leftAt;
    r[16] = packHex(L.top); r[17] = packHex(L.bottom); r[18] = packHex(L.outer ?? '#6b5e52'); r[19] = packHex('#5a3f2a');
    r[20] = skinAt(L.skin);
    r[21] = (L.sandals ? 1 : 0) | 3 << 2 | 3 << 5 | (female ? 1 : 0) << 9 | ((L.garments ?? 0) & 63) << 10 | ((L.length ?? 0) & 3) << 16 | ((pat >> 3) & 3) << 18 | ((L.finish ?? 0) & 3) << 20;
    r[22] = packHex(L.sandals ? '#7a5a3a' : '#2a2a2c');
    r[23] = this.bodies[this.body]?.own ? 0 : L.build;
    this.life.needsUpdate = true;
  }

  /** draws at `w` x `h` pixels: the time moved on by `dt` seconds (when playing) */
  draw(w: number, h: number, dt: number): void {
    if (!this.ppl || this.body < 0 || !this.clip) return;
    if (this.playing) {
      this.t += dt;
      // (the main character standing still to be sized: the floor too)
      if (!(this.heroOn && this.heroRest.value > 0.5)) this.walked += this.speedNow() * dt;
    }
    this.u.uLifeTime.value = this.t;
    this.write();
    this.bones();
    // (the main character's frame, on his own joints, into the row his record holds)
    if (this.bodyMode !== 'pose' && (this.heroOwn() || this.clip.pack) && this.poseTex) {
      const d = this.poseTex.image.data as Float32Array, m = this.bonesNow, sk = this.skelOf();
      d.set(m);
      if (sk > 0) for (let b = 0; b < N_BONE; b++) { const o = (N_BONE * 3 + (sk - 1) * N_BONE + b) * 4; d[o] = m[b * 12 + 3]; d[o + 1] = m[b * 12 + 7]; d[o + 2] = m[b * 12 + 11]; d[o + 3] = 0; }
      this.poseTex.needsUpdate = true;
    }
    // (the bones thinner as the eye comes close, so they keep about the width they have with the whole body in view)
    this.skeleton.update(this.bonesNow, this.yawNow, Math.max(0.3, Math.min(1, 1.4 / this.zoom)));
    // the floor goes by under them (they face +z; it moves back: the plane's v runs along -z)
    this.floorMap.offset.set(0, this.moving ? 1 - ((this.walked * 2) % 1) : 0);
    // the camera about them, the person framed in the room between the panels
    const px = this.renderer.getPixelRatio(), pr = Math.min(2, window.devicePixelRatio || 1);
    if (px !== pr) this.renderer.setPixelRatio(pr);
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) this.renderer.setSize(w, h, false);
    const d = 4.6 / this.zoom;
    this.lastH = h;
    this.lastD = d;
    this.camera.aspect = w / h;
    const p = this.pan;
    this.camera.position.set(p.x + Math.sin(this.turn) * Math.cos(this.tilt) * d, p.y + this.aim + 0.03 + Math.sin(this.tilt) * d, p.z + Math.cos(this.turn) * Math.cos(this.tilt) * d);
    this.camera.lookAt(p.x, p.y + this.aim, p.z);
    const shift = (this.inset.l - this.inset.r) / 2;
    this.camera.setViewOffset(w, h, -shift, 0, w, h);
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    const info = this.renderer.info.render;
    this.drawn = { tris: info.triangles, calls: info.calls };
  }

  /** drawn every frame until stopped; `size` the picture's pixels now; `after` once a frame (the controls' numbers) */
  start(size: () => { w: number; h: number }, after?: () => void): void {
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      const s = size();
      this.draw(s.w, s.h, dt);
      after?.();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.unRings();
    this.rings.dispose();
    this.skeleton.dispose();
    this.poseTex?.dispose();
    this.brush.geometry.dispose();
    (this.brush.material as THREE.Material).dispose();
    this.heroModel?.dispose();
    if (this.heroMesh) { (this.heroMesh.geometry as THREE.BufferGeometry).dispose(); (this.heroMesh.material as THREE.Material).dispose(); }
    for (const ms of this.meshes.values()) for (const m of ms) { (m.geometry as THREE.BufferGeometry).dispose(); (m.material as THREE.Material).dispose(); }
    this.floorMap.dispose();
    this.env.dispose();
    this.life.dispose();
    this.renderer.dispose();
  }
}
