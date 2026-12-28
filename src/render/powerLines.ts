// Power lines placed in the editor (Clay's Power Line: a straight run of poles along its own X, so many at an interval,
// wires sagging between them), drawn with the city's materials: the poles in the street furniture's (src/render/
// powerPoles.ts: green treated timber, concrete, the city's utility pole, steel lattice towers, each look's model made
// once and instanced, so the program is the props' and nothing new is compiled) and the wires in the street detail's
// cable material (as many as the line has, arranged as it says: src/data/powerLines.ts). Since 6 Nov 2026 the city's
// own lines are edited this way too: a run of the city's poles changed in the editor is drawn here and the city's
// taken out (src/editor/modules/powerLines.tsx). Per 500 m block: one instanced draw for each look of pole there, one
// for their street lamps, one of wires, dropped beyond Quality.powerLines and culled by the frustum. Saved in world.json
// `powerLines`; with none nothing is made or drawn.
//
// Close up on High and Ultra (Quality.powerNear; Kobina, 7 Nov 2026: "let's upgrade them to be high quality when up near
// and up close for high and ultra"), within that many metres of the camera:
//   - the timber and concrete poles and their lamps are the kit's models (src/render/kit/powerPoles.ts: scanned green
//     treated wood and concrete, galvanised arms and braces, brown porcelain insulators), drawn with the street lights'
//     program (src/render/kit/streetMaterial.ts, compiled and warmed by them: nothing new compiled), one instanced draw a
//     look and height in use; the far instance of each is put out of sight (its matrix zeroed) while its near one
//     stands. Sorted when the camera has moved NEAR_REFRESH m: a pass over the poles of the blocks in reach;
//   - the wires are ribbons as wide as the conductor (src/gen/place/lines.ts ribbon): turned to the camera in the vertex
//     shader, a pixel wide at least, moved towards the camera by their radius so the pixel-wide line under them is
//     hidden; shaded as a round, stranded aluminium conductor (seven strands, six round one, his photograph) and blended
//     to the line's colour as they go out to `ribbonFar`, past which they are nothing (their vertices collapse) and the
//     line is the wire. One program, warmed when the lines are first made.
//
// The city's own poles too, since 7 Nov 2026 (Kobina: "change 95% of all the power lines poles in the city to the green
// wooden one. and 5% to the concrete one"; and, as a felled one fell as the old brown model, "what the fuck is that"):
// the street detail's utility poles (src/render/props.ts hands them over, setCity) drawn here as the green treated
// timber pole or the concrete one, their wires down the pole or on an arm, as src/data/powerLines.ts cityLook says where
// each stands ("90% of the powerlines have vertical cables, the 10 are horzontal"; src/gen/roads.ts strings the city's
// cables to their insulators), their lamps this one's lamp, one draw a look for
// the whole city, close up their kit models as a line's, the camera kept off them, leant and left out as the game knocks
// them (src/game/broken.ts). A pole the game fells falls as its own model (debrisMesh), the city's and a line's alike.
import * as THREE from 'three';
import type { TerrainSampler } from '../gen/terrainSampler';
import { memory } from '../stream/memory';
import { leanOf, PROP, type Props } from './props';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { place } from './placeWorker';
import type { LinesBlock } from '../gen/place/lines';
import { poleLamp, powerPole } from './powerPoles';
import type { CityGrid, SubstationPlace, TowerLook } from './grid/city';
import { CITY_LOOKS, CITY_POLE_H, cityLook, layoutOf, POLE_SPECS, poleKey, type PoleKind, type WireArrange } from '../data/powerLines';
import { hasNear, poleLampNear, powerPoleNear } from './kit/powerPoles';
import { shareGeometry } from './streetLights';
import { warmPrograms } from './warm';
import { watchCableRibbons } from '../stream/layers';
import { broken } from '../game/broken';
import { viewCull } from './viewCull';

const BLOCK = 500;

/** a power line placed in the editor, as world.json keeps it: its middle (local m), its direction (radians from east,
 *  anticlockwise), how many poles, their height (m; the city's pole is 9.2). Drawn since 16 Oct 2026, `pts` is its line
 *  (local m); since 7 Nov 2026 a pole stands on each of its nodes and on no other place, the line in parts where `gaps`
 *  says (a node listed has no wires on to the next: src/editor/paths.ts), src/gen/place/lines.ts polesAlong. One saved
 *  before keeps its `interval` (m): between its nodes as many poles more as keep them no further apart (the editor opens
 *  it with a node on each and saves it without). Without `pts`, a straight run of `poles` along `turn` */
export interface PowerLinePlace {
  id: string; name?: string;
  x: number; y: number; turn: number;
  poles: number; interval?: number; height: number;
  pts?: [number, number][];
  gaps?: number[];
  /** the city's pole in timber (the city's poles are concrete or timber) */
  timber?: boolean;
  /** since 6 Nov 2026: the pole (none: the city's), how its wires are arranged, how many (none: the pole's own:
   *  src/data/powerLines.ts POLE_SPECS) */
  pole?: PoleKind; arrange?: WireArrange; wires?: number;
  /** a line of steel towers (`pole` 'pylon'): what it has of its own (src/render/grid/city.ts) */
  grid?: TowerLook;
  /** the nodes (indices into `pts`) whose poles carry a street lamp, over the line's left as drawn (`lampSide` -1: its
   *  right): a run of the city's poles keeps the lamps it had */
  lamps?: number[]; lampSide?: 1 | -1;
  hidden?: boolean;
}

export { polesOf } from '../gen/place/lines';

interface Batch { objects: THREE.Object3D[]; x: number; z: number; ribbon: THREE.Mesh | null; wires: THREE.LineSegments | null; wireIds: LinesBlock['wireIds'] }

/** the camera moves this far (m) before the poles are sorted near and far again */
const NEAR_REFRESH = 8;
/** a near model's sphere for the view's choice (Quality.viewCull): its centre's height over the foot, its radius, its
 *  height for its shadow's reach (m): a timber or concrete pole up to 15 m with its arms and lamp, whatever its height */
const NEAR_SPHERE = [7.5, 9.5, 16] as const;
/** near models kept made at most (a look and height each: a few are in use; one no longer standing goes first) */
const NEAR_MODELS = 24;
/** the lamps' colour at night (linear, before intensity): the far lamp's warm white */
const LAMP_RGB = [1.0, 0.8, 0.52] as const;
/** the camera's clearance from the poles and wires (src/main.ts: its near plane, which matters within 4 m of them) is
 *  found among the pieces gathered within CLEAR_REACH m of where it was, gathered again once it has gone CLEAR_REFRESH m
 *  along any axis; CLEAR_MAX pieces at most (a pole's or a lamp's upright through its box, a piece of wire) */
const CLEAR_REACH = 16, CLEAR_REFRESH = 6, CLEAR_MAX = 1024;
/** how far (m) the camera is kept off a pole, a lamp or a wire (src/main.ts: the near plane, 0.45 of the way to the
 *  nearest and 15 cm at the least, then never reaches one; Kobina, 7 Nov 2026, a cable cut 13 cm from the camera: "how
 *  can we stop it from happening in any case") */
export const CAMERA_KEEP = 0.35;
/** a pole's shaft, a cross-arm, a wire's hold, a rack's reach round their lines (model metres) */
const SHAFT_R = 0.22, ARM_R = 0.35, HOLD_R = 0.25, RACK_R = 0.32;

/** a look's pieces in its model's own frame (records of seven: a segment, the reach round it), made from its layout
 *  (src/data/powerLines.ts layoutOf: the cross-arms, the wires' holds, the rack) and the model's box: the shaft up the
 *  middle, each arm along its length, each hold up to where its wire rests, the rack down its side; a tower, and a lamp,
 *  the long axis of its box, as far round as the box is */
function piecesOf(key: string, bb: THREE.Box3): Float32Array {
  const out: number[] = [];
  const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number) => out.push(ax, ay, az, bx, by, bz, r);
  const [kind, , arrange, wires] = key.split('|');
  if (!key || kind === 'pylon') {
    // (the box's longest side as the segment, through its middle, as far round as the larger of the other two halves)
    const c = bb.getCenter(new THREE.Vector3()), h = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    if (h.y >= h.x && h.y >= h.z) seg(c.x, bb.min.y, c.z, c.x, bb.max.y, c.z, Math.max(h.x, h.z));
    else if (h.x >= h.z) seg(bb.min.x, c.y, c.z, bb.max.x, c.y, c.z, Math.max(h.y, h.z));
    else seg(c.x, c.y, bb.min.z, c.x, c.y, bb.max.z, Math.max(h.x, h.y));
    return new Float32Array(out);
  }
  seg(0, bb.min.y, 0, 0, bb.max.y, 0, SHAFT_R);
  const L = layoutOf(kind as PoleKind, arrange as WireArrange, Number(wires));
  for (const a of L.arms) seg(a.from, a.h, 0, a.to, a.h, 0, ARM_R);
  // (each wire's hold, up to where the wire rests on it; wires side by side at one height are on an arm, the city's as
  // the others: an arm from the outermost to the outermost)
  const byH = new Map<number, number[]>();
  for (const w of L.wires) {
    seg(w.off, w.h, 0, w.off, w.h + (w.up ?? 0), 0, HOLD_R);
    const k = Math.round(w.h * 100);
    byH.set(k, [...(byH.get(k) ?? []), w.off]);
  }
  for (const [k, offs] of byH) if (offs.length > 1) seg(Math.min(...offs) - 0.18, k / 100, 0, Math.max(...offs) + 0.18, k / 100, 0, ARM_R);
  if (L.rack) seg(0.24, L.rack[0], 0, 0.24, L.rack[1], 0, RACK_R);
  return new Float32Array(out);
}

/** a far pole mesh's instances as the worker made them, and which are out of sight now (their near one stands) */
interface Far { mesh: THREE.InstancedMesh; orig: Float32Array; near: string[] | null; hidden: Uint8Array; x: number; z: number }
/** a near look's instances */
interface Near { mesh: THREE.InstancedMesh; n: number; key: string }

/** the close-up level: the street lights' material, how far from the camera (m) */
export interface PowerNear { material: THREE.Material; range: number }

/** how far (m) the point (px py pz) is from the segment a-b */
function segDist(px: number, py: number, pz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  const ux = bx - ax, uy = by - ay, uz = bz - az, l2 = ux * ux + uy * uy + uz * uz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * ux + (py - ay) * uy + (pz - az) * uz) / l2)) : 0;
  const dx = px - ax - ux * t, dy = py - ay - uy * t, dz = pz - az - uz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** the city's wires' radius in their ribbons (m): between the low conductor's and the arm's (src/data/powerLines.ts
 *  WIRE_R), as the street detail's spans do not say which they are */
const CITY_WIRE_R = 0.0063;

/** the cables' ribbons' program (one, shared by every block's ribbon). `seg`: the city's spans' variant (Kobina, 10 Dec
 *  2026: "when we upgraded all the poles in the city the lines cables remained the old ones"), a quad per segment of
 *  the street detail's cable lines, instanced over the very array the lines draw (src/stream/layers.ts
 *  watchCableRibbons): each instance's two ends (aA, aB), each corner's end and side (aCorner); the wire's radius
 *  CITY_WIRE_R, and how far along it the strands lie its level place along the span (continuous from one segment to the
 *  next, as a span runs straight on the map). The game's changes to the lines (a pole knocked or leant:
 *  src/game/cables.ts) are the ribbons' too */
function ribbonMaterial(far: number, seg = false): { mat: THREE.MeshStandardMaterial; uPx: { value: number } } {
  const uPx = { value: 0.001 }, uFar = { value: far }, uLineCol = { value: new THREE.Color(0x15161a) };
  // (weathered aluminium: a dull pale grey, half metallic)
  const mat = new THREE.MeshStandardMaterial({ color: 0x9fa2a4, metalness: 0.55, roughness: 0.46, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uPx, uFar, uLineCol });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${seg ? `attribute vec3 aA;
        attribute vec3 aB;
        attribute vec2 aCorner;` : `attribute vec4 aWire;
        attribute float aAlong;`}
        uniform float uPx;
        uniform float uFar;
        varying vec3 vRS; varying vec3 vRP; varying vec3 vRT;
        varying float vS; varying float vAlong; varying float vRR; varying float vD;`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        ${seg ? `vec3 rPos = mix(aA, aB, aCorner.x), rAB = aB - aA;
        vec4 aWire = vec4(rAB, aCorner.y * ${CITY_WIRE_R.toFixed(4)});
        float rHL = length(rAB.xz);
        float aAlong = rHL > 1e-4 ? dot(rPos.xz, rAB.xz / rHL) : rPos.y;` : 'vec3 rPos = position;'}
        // the strip across the wire, turned to the camera; vS runs -1 to 1 across it
        vec3 rC = cameraPosition - (modelMatrix * vec4(rPos, 1.0)).xyz;
        float rD = max(length(rC), 1e-3);
        vec3 rT = normalize(aWire.xyz);
        vec3 rS = cross(rT, rC);
        rS = dot(rS, rS) > 1e-10 ? normalize(rS) : vec3(1.0, 0.0, 0.0);
        vec3 rP = cross(rS, rT);
        float rSide = aWire.w < 0.0 ? -1.0 : 1.0, rR = abs(aWire.w);
        vRS = rS; vRP = rP; vRT = rT; vS = rSide; vAlong = aAlong; vRR = rR; vD = rD;
        vec3 objectNormal = rS * rSide;`)
      .replace('#include <begin_vertex>', /* glsl */ `
        // as wide as the conductor, half a pixel either side at least, its face the wire's front (moved towards the
        // camera by the radius: the line under it hidden); past uFar nothing (both sides on the line)
        vec3 transformed = rD < uFar ? rPos + rS * rSide * max(rR, 0.5 * uPx * rD) + rP * rR : rPos;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uFar;
        uniform vec3 uLineCol;
        varying vec3 vRS; varying vec3 vRP; varying vec3 vRT;
        varying float vS; varying float vAlong; varying float vRR; varying float vD;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `{
        // round: the normal across the strip as a cylinder's; stranded: six strands laid round the core, a lay of 13
        // diameters, each a ridge (its normal tilted across it, the grooves between darker), faded out where a strand is
        // under a pixel wide
        float s = clamp(vS, -0.999, 0.999), c = sqrt(1.0 - s * s);
        vec3 T = normalize(vRT), nW = normalize(s * normalize(vRS) + c * normalize(vRP));
        vec3 R = cross(T, vec3(0.0, 1.0, 0.0));
        R = dot(R, R) > 1e-6 ? normalize(R) : vec3(1.0, 0.0, 0.0);
        vec3 W = cross(R, T);
        float lay = vRR * 26.0;
        float ph = 6.0 * (atan(dot(nW, W), dot(nW, R)) / 6.2831853 - vAlong / lay);
        float phC = 6.0 * (asin(s) / 6.2831853 - vAlong / lay);
        float sharp = 1.0 - smoothstep(0.3, 0.8, fwidth(phC));
        float x = fract(ph) - 0.5, y = sqrt(max(0.0, 0.25 - x * x));
        vec3 g = normalize(-cross(T, nW) * (6.0 / (6.2831853 * vRR)) - T * (6.0 / lay));
        nW = normalize(nW + g * (x / max(y, 0.15)) * 0.5 * sharp);
        diffuseColor.rgb *= mix(1.0, 0.55 + 0.9 * y, sharp);
        normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
      }`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        // (the line's colour as it goes out to where the line takes over)
        outgoingLight = mix(outgoingLight, uLineCol, smoothstep(uFar * 0.5, uFar, vD));
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => (seg ? 'cables-near-city' : 'cables-near');
  return { mat, uPx };
}

/** a quad's corners for the city's ribbons (end along the segment, side), two triangles */
let cornerGeo: { corner: THREE.BufferAttribute; pos: THREE.BufferAttribute; index: THREE.BufferAttribute } | null = null;
function cityRibbonGeometry(lines: Float32Array | null): THREE.InstancedBufferGeometry {
  cornerGeo ??= {
    corner: new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, 1, -1, 1, 1]), 2),
    pos: new THREE.BufferAttribute(new Float32Array(12), 3),
    index: new THREE.BufferAttribute(new Uint16Array([0, 2, 3, 0, 3, 1]), 1),
  };
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', cornerGeo.pos);
  g.setAttribute('aCorner', cornerGeo.corner);
  g.setIndex(cornerGeo.index);
  const ib = new THREE.InstancedInterleavedBuffer(lines ?? new Float32Array(6), 6);
  g.setAttribute('aA', new THREE.InterleavedBufferAttribute(ib, 3, 0));
  g.setAttribute('aB', new THREE.InterleavedBufferAttribute(ib, 3, 3));
  g.instanceCount = lines ? lines.length / 6 : 1;
  return g;
}

/** a street detail chunk's cables as ribbons: the mesh, the lines' attribute it reads, the version of it sent */
interface CityRibbon { mesh: THREE.Mesh; lines: THREE.BufferAttribute; ib: THREE.InstancedInterleavedBuffer; version: number }

export class PowerLines {
  readonly group = new THREE.Group();
  /** each look of pole's model, made the first time a line of that look is drawn (a few at most) */
  private readonly poles = new Map<string, THREE.BufferGeometry>();
  private lamp: THREE.BufferGeometry | null = null;
  private batches: Batch[] = [];
  /** each pole mesh's lines, and its instances' matrices as made (a near pole's far one is zeroed in the mesh) */
  private owners = new Map<THREE.InstancedMesh, { ids: string[]; orig: Float32Array; key: string }>();
  /** goes up each time the lines are drawn anew (the game's collision asks for solid() again: src/game/game.ts) */
  version = 0;
  private last: PowerLinePlace[] = [];
  private bytes = 0;
  private modelBytes = 0;
  private readonly counted = new Set<string>();
  // (close up)
  private fars: Far[] = [];
  private readonly nears = new Map<string, Near>();
  private readonly nearGeo = new Map<string, THREE.BufferGeometry>();
  /** the near looks the sort in hand stands (none of them let go to make room for another) */
  private wanted: ReadonlyMap<string, number> = new Map();
  private nearX = NaN; private nearZ = NaN;
  private ribbon: { mat: THREE.MeshStandardMaterial; uPx: { value: number } } | null = null;
  /** the city's cables close up (ribbonMaterial's `seg`): their program, and each street detail chunk's ribbons, shown
   *  where the chunk's cables come within ribbonFar of the camera */
  private cityRibbon: { mat: THREE.MeshStandardMaterial; uPx: { value: number } } | null = null;
  private readonly cityRibbons = new Map<number, CityRibbon[]>();
  /** how far the cables' ribbons reach (m): a conductor is a pixel wide some 20 m off; past this the line is drawn */
  readonly ribbonFar: number;
  private warm: (() => boolean) | null = null;
  private readonly buf = new THREE.Vector2();
  /** near poles standing now (scripted checks) */
  nearShown = 0;
  /** the pieces near the camera when last gathered: each a segment (x y z, x y z, scene) and how far it reaches round
   *  it (m) */
  private readonly clearSeg = new Float32Array(CLEAR_MAX * 7);
  private clearN = 0;
  private clearAt = new THREE.Vector3(NaN, NaN, NaN);

  // ---- the city's own poles (setCity)
  /** each street detail chunk's utility poles: type, x, y, ground, heading, variant (Props.set's records) */
  private readonly cityChunks = new Map<number, Float32Array>();
  private cityDirty = false;
  /** shown (the editor's Layers eye on the city's power lines) */
  private cityOn = true;
  /** a mesh a look of pole (and '' their lamps) for the whole city, its instances' matrices as made, how many */
  private readonly cityMeshes = new Map<string, THREE.InstancedMesh>();
  private readonly cityOwn = new Map<THREE.InstancedMesh, { orig: Float32Array; key: string; n: number }>();
  private cityFars: Far[] = [];
  private cityBytes = 0;
  /** the city's poles held now (drawn or not: the view chooses, writeCity) */
  cityCount = 0;
  /** the view's version the city's meshes were written for (Quality.viewCull) */
  private cityView = -1;
  /** the looks a fall is drawn with (the game's loose furniture, src/game/draw.ts), numbered in a pole's variant (bits
   *  2 to 7: src/gen/collide.ts, src/workers/game.worker.ts polesInto): first the city's (CITY_LOOKS, as cityLookNo
   *  numbers them), a line's own after as solid() meets them; its look's key, its height, the way its lamp reaches
   *  (radians from its arm's: NaN, none) */
  private readonly looks: { key: string; h: number; lamp: number }[] = CITY_LOOKS.map((l) => ({ key: poleKey(l.kind, l.arrange, l.wires, false), h: CITY_POLE_H, lamp: NaN }));

  constructor(private readonly scene: THREE.Scene, private readonly props: Props, private readonly cableMat: THREE.Material,
    private readonly terrain: TerrainSampler, public range: number, private readonly near: PowerNear | null = null, private readonly makeGrid: (() => Promise<CityGrid>) | null = null) {
    this.group.name = 'power_lines';
    this.group.matrixAutoUpdate = false;
    this.ribbonFar = near ? Math.min(near.range, 45) : 0;
    if (near) {
      this.ribbon = ribbonMaterial(this.ribbonFar);
      // the ribbons' program, used while the lines load (src/render/warm.ts): a ribbon of no size, its real layout
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
      g.setAttribute('aWire', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 0.01, 1, 0, 0, -0.01, 1, 0, 0, 0.01]), 4));
      g.setAttribute('aAlong', new THREE.BufferAttribute(new Float32Array(3), 1));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2]), 1));
      const w = new THREE.Mesh(g, this.ribbon.mat);
      w.name = 'cables_near';
      // (and the city's spans', with their own layout: a quad of no size)
      this.cityRibbon = ribbonMaterial(this.ribbonFar, true);
      const wc = new THREE.Mesh(cityRibbonGeometry(null), this.cityRibbon.mat);
      wc.name = 'cables_near_city';
      this.warm = warmPrograms(scene, [w, wc]);
      watchCableRibbons((key, lines, cells) => this.cityCables(key, lines, cells));
    }
    // (what the game knocks down or leans over: src/game/broken.ts)
    broken.onChange(() => this.knocked());
  }

  private poleGeometry(key: string): THREE.BufferGeometry {
    let g = this.poles.get(key);
    if (!g) {
      const [kind, timber, arrange, wires] = key.split('|');
      g = powerPole(kind as PoleKind, arrange as WireArrange, Number(wires), timber === '1').geometry();
      g.computeBoundingSphere();
      this.poles.set(key, g);
    }
    return g;
  }

  /** the lines to draw: made in the place worker (src/gen/place/lines.ts: the poles' matrices and the wires), wrapped
   *  here; a newer list replaces one on its way */
  private asked = 0;
  /** the lines themselves changed since the game last asked for their poles (not only what the game did to them) */
  private changed = false;
  set(list: readonly PowerLinePlace[]): void {
    // (the lines of steel towers are the grid's: made the first time there is one, src/render/grid/city.ts)
    const steel = list.filter((l) => l.pole === 'pylon');
    this.last = list.filter((l) => l.pole !== 'pylon');
    this.changed = true;
    this.steel = steel;
    if (this.grid) this.grid.set(steel);
    else if (steel.length) void this.steelGrid();
    this.make();
  }
  /** the substations (src/render/grid/city.ts): the grid's too */
  setYards(list: readonly SubstationPlace[]): void { this.yards = [...list]; if (this.grid) this.grid.setYards(this.yards); else if (list.length) void this.steelGrid(); }
  private yards: SubstationPlace[] = [];
  private gridMaking: Promise<CityGrid | null> | null = null;
  /** the steel towers' and substations' grid, made the first time it is asked for (null: this preset has none) */
  steelGrid(): Promise<CityGrid | null> {
    return (this.gridMaking ??= !this.makeGrid ? Promise.resolve(null) : this.makeGrid().then((g) => { this.grid = g; g.set(this.steel); g.setYards(this.yards); return g; }).catch((e: unknown) => { console.error('the grid', e); return null; }));
  }
  private steel: PowerLinePlace[] = [];
  grid: CityGrid | null = null;

  /** made again in the worker, with what the game did to the poles (src/game/broken.ts: one down left out, one leant
   *  over turned about its foot, their wires hung as they went) */
  private make(): void {
    const mine = ++this.asked;
    void place<LinesBlock[]>({ type: 'lines', list: this.last, near: !!this.near, knocked: broken.knocked() }).then((blocks) => { if (mine === this.asked) this.show(blocks); })
      .catch((e: unknown) => console.error('power lines', e));
  }

  /** the game knocked something down or leant it over: made again if it was one of these poles (a pass over them, on
   *  such an event only) */
  private knocked(): void {
    if (this.cityChunks.size) this.cityDirty = true;
    const x = broken.lastX, z = -broken.lastY;
    for (const [, o] of this.owners) {
      if (!o.key) continue;
      const m = o.orig;
      for (let k = 0; k < m.length; k += 16) if ((m[k + 12] - x) ** 2 + (m[k + 14] - z) ** 2 < 0.36) { this.make(); return; }
    }
  }

  private show(blocks: LinesBlock[]): void {
    // out of the scene with the old batches and back with the new: the lighting forgets the one and flags the other
    this.group.removeFromParent();
    for (const b of this.batches) for (const o of b.objects) {
      this.group.remove(o);
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); else (o as THREE.Mesh).geometry.dispose();
    }
    this.batches = [];
    this.owners = new Map();
    this.fars = [];
    let bytes = 0;
    for (const blk of blocks) {
      const objects: THREE.Object3D[] = [], bx = (blk.bx + 0.5) * BLOCK, bz = -(blk.by + 0.5) * BLOCK;
      for (const pl of [...blk.poles, ...(blk.lamps ? [{ ...blk.lamps, key: '' }] : [])]) {
        const n = pl.ids.length;
        const geo = pl.key ? this.poleGeometry(pl.key) : (this.lamp ??= poleLamp().geometry());
        const mesh = new THREE.InstancedMesh(geo, this.props.material, n);
        const orig = pl.m.slice();
        mesh.instanceMatrix = new THREE.InstancedBufferAttribute(pl.m, 16);
        // (an instance colour, as the city's props have: the same program)
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
        mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(pl.sphere[0], pl.sphere[1], pl.sphere[2]), pl.sphere[3]);
        mesh.matrixAutoUpdate = false;
        mesh.name = 'props';
        this.owners.set(mesh, { ids: pl.ids, orig, key: pl.key });
        objects.push(mesh);
        bytes += n * 140;
        // (a look's model counted once, the first time it stands)
        if (pl.key && !this.counted.has(pl.key)) { this.counted.add(pl.key); this.modelBytes += geo.getAttribute('position').count * 44; }
        // close up: the near model's key for each instance (its look and its height to the quarter metre), or none
        if (this.near) {
          const [kind, , arrange, wires] = pl.key.split('|');
          const near = !pl.key ? Array.from({ length: n }, () => 'lamp') : hasNear(kind) ? Array.from({ length: n }, (_, i) => {
            const h = Math.hypot(orig[i * 16 + 4], orig[i * 16 + 5], orig[i * 16 + 6]) * POLE_SPECS[kind as PoleKind].ref;
            return `${kind}|${arrange}|${wires}|${(Math.round(h * 4) / 4).toFixed(2)}`;
          }) : null;
          if (near) this.fars.push({ mesh, orig, near, hidden: new Uint8Array(n), x: bx, z: bz });
        }
      }
      let wires: THREE.LineSegments | null = null;
      if (blk.wires) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(blk.wires, 3));
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(blk.wsphere[0], blk.wsphere[1], blk.wsphere[2]), blk.wsphere[3]);
        const w = new THREE.LineSegments(g, this.cableMat);
        w.name = `cables_placed_${blk.bx}_${blk.by}`;
        w.matrixAutoUpdate = false;
        objects.push(w);
        wires = w;
        bytes += blk.wires.byteLength;
      }
      let ribbon: THREE.Mesh | null = null;
      if (blk.ribbon && this.ribbon) {
        const r = blk.ribbon, g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(r.pos, 3));
        g.setAttribute('aWire', new THREE.BufferAttribute(r.wire, 4));
        g.setAttribute('aAlong', new THREE.BufferAttribute(r.along, 1));
        g.setIndex(new THREE.BufferAttribute(r.index, 1));
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(blk.wsphere[0], blk.wsphere[1], blk.wsphere[2]), blk.wsphere[3] + 1);
        ribbon = new THREE.Mesh(g, this.ribbon.mat);
        ribbon.name = `cables_near_${blk.bx}_${blk.by}`;
        ribbon.matrixAutoUpdate = false;
        ribbon.visible = false;
        // (a pixel's width in radians, for the strip's least width: the view's, as it is drawn)
        const uPx = this.ribbon.uPx, buf = this.buf;
        ribbon.onBeforeRender = (renderer, _s, cam) => {
          const c = cam as THREE.PerspectiveCamera;
          if (c.isPerspectiveCamera) uPx.value = (2 * Math.tan((c.fov * Math.PI) / 360)) / Math.max(1, renderer.getDrawingBufferSize(buf).y);
        };
        objects.push(ribbon);
        bytes += r.pos.byteLength + r.wire.byteLength + r.along.byteLength + r.index.byteLength;
      }
      for (const o of objects) this.group.add(o);
      this.batches.push({ objects, x: bx, z: bz, ribbon, wires, wireIds: blk.wireIds });
    }
    // (the near poles stand again on the new far ones)
    for (const nr of this.nears.values()) { nr.n = 0; nr.mesh.count = 0; nr.mesh.visible = false; this.group.add(nr.mesh); }
    // the near models of the looks that stand, made now (as the lines load or are edited: 1 to 9 ms each on the
    // development machine) and not when one first comes near in flight
    this.wanted = new Map([...this.fars, ...this.cityFars].flatMap((f) => f.near!).map((k) => [k, 1]));
    for (const k of [...this.wanted.keys()].slice(0, NEAR_MODELS)) this.nearMesh(k, 1);
    if (this.group.children.length) this.scene.add(this.group);
    memory.remove('powerlines', this.bytes);
    memory.add('powerlines', (this.bytes = bytes + this.modelBytes));
    this.lastX = NaN;
    this.nearX = NaN;
    this.clearAt.x = NaN;
    // (the game's collision asks for the poles again only when the lines changed: a pole knocked down or leant over is
    // the game's already, and the part it stands in is not made again under the car)
    if (this.changed) { this.changed = false; this.version++; }
  }

  /**
   * The poles as the game's collision (src/workers/game.worker.ts polesInto: struck, they lean over or come down as the
   * city's do, wasm/accra-phys lib.rs pole_hit), seven floats a pole: local x, y, its foot's height, its heading
   * (clockwise from north), its variant (timber in the low bit, 2: a look of these, its look's number from bit 2 for
   * its fall: debrisMesh), its height, its type (the utility pole, with a lamp or without). The steel towers are left
   * out (no give in them). Asked once each time the lines are drawn anew, while the game runs.
   */
  solid(): Float32Array {
    let n = 0;
    for (const [, o] of this.owners) if (o.key && !o.key.startsWith('pylon|')) n += o.ids.length;
    // (the lamps' places and turns: a pole with one falls with it)
    const lampAt = new Map<string, number>(), at = (x: number, z: number) => `${Math.round(x * 10)},${Math.round(z * 10)}`;
    for (const [, o] of this.owners) if (!o.key) for (let k = 0; k < o.orig.length; k += 16) lampAt.set(at(o.orig[k + 12], o.orig[k + 14]), Math.atan2(-o.orig[k + 2], o.orig[k]));
    const out = new Float32Array(n * 7);
    let w = 0;
    for (const [mesh, o] of this.owners) {
      if (!o.key || o.key.startsWith('pylon|')) continue;
      const [kind, timber] = o.key.split('|'), g = mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const top = g.boundingBox!.max.y, m = o.orig, wood = kind === 'wood' || timber === '1' ? 1 : 0;
      for (let i = 0, k = 0; i < o.ids.length; i++, k += 16) {
        // (its turn about up from its x axis; the heading is the other way round)
        const yaw = Math.atan2(-m[k + 2], m[k]), h = Math.hypot(m[k + 4], m[k + 5], m[k + 6]) * top, lamp = lampAt.get(at(m[k + 12], m[k + 14]));
        const rel = lamp === undefined ? NaN : Math.atan2(Math.sin(lamp - yaw), Math.cos(lamp - yaw));
        const variant = wood | 2 | (this.lookNo(o.key, Math.hypot(m[k + 4], m[k + 5], m[k + 6]) * POLE_SPECS[kind as PoleKind].ref, rel) << 2);
        out.set([m[k + 12], -m[k + 14], m[k + 13], -yaw, variant, h, lamp === undefined ? PROP.utilityPole : PROP.utilityPoleLamp], w);
        w += 7;
      }
    }
    return out;
  }

  /** a look's number among those a fall is drawn with (looks; 63 at most, past that the city's timber) */
  private lookNo(key: string, h: number, lamp: number): number {
    const same = (a: number, b: number) => (Number.isNaN(a) ? Number.isNaN(b) : Math.abs(a - b) < 0.1);
    const i = this.looks.findIndex((l) => l.key === key && Math.abs(l.h - h) < 0.05 && same(l.lamp, lamp));
    if (i >= 0) return i;
    if (this.looks.length >= 64) return 0;
    this.looks.push({ key, h, lamp });
    return this.looks.length - 1;
  }

  /**
   * A pole the game felled, as it falls and lies (src/game/draw.ts; main.ts asks here for a utility pole whose variant
   * says it is one of these looks): its own model, close up's kit one where there is a near level (High, Ultra), the far
   * one stretched to its height elsewhere, its lamp with it. One mesh of `cap` instances a look.
   */
  debrisMesh(type: number, variant: number, cap: number): THREE.InstancedMesh | null {
    const no = (variant >> 2) & 63, look = this.looks[no] ?? this.looks[variant & 1 ? 0 : CITY_LOOKS.length - 1];
    // (the city's lamp reaches a quarter turn from its arm, over the road: setCity)
    const lamp = type === PROP.utilityPoleLamp && no < CITY_LOOKS.length ? Math.PI / 2 : type === PROP.utilityPoleLamp ? look.lamp : NaN;
    const [kind, , arrange, wires] = look.key.split('|') as [PoleKind, string, WireArrange, string];
    const turned = (g: THREE.BufferGeometry) => g.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(lamp));
    let mesh: THREE.InstancedMesh;
    if (this.near && hasNear(kind)) {
      const pole = powerPoleNear(kind as 'wood' | 'concrete', arrange, Number(wires), look.h).done().single!;
      const g = Number.isNaN(lamp) ? pole : mergeGeometries([pole, turned(poleLampNear().done().single!)]) ?? pole;
      const inst = new Float32Array(cap * 4);
      if (!Number.isNaN(lamp)) for (let i = 0; i < cap; i++) inst.set(LAMP_RGB, i * 4);
      g.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
      mesh = new THREE.InstancedMesh(g, this.near.material, cap);
    } else {
      const pole = this.poleGeometry(look.key).clone().applyMatrix4(new THREE.Matrix4().makeScale(1, look.h / POLE_SPECS[kind].ref, 1));
      const g = Number.isNaN(lamp) ? pole : mergeGeometries([pole, turned(this.lamp ??= poleLamp().geometry())]) ?? pole;
      mesh = new THREE.InstancedMesh(g, this.props.material, cap);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    }
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.name = 'props';
    return mesh;
  }

  // ---- the city's own poles
  /** a street detail chunk's furniture (Props.set's records: type, x, y, ground, heading, variant), or null: its utility
   *  poles drawn here from the next update */
  setCity(chunkKey: number, props: Float32Array | null): void {
    let n = 0;
    if (props) for (let i = 0; i + 5 < props.length; i += 6) if (props[i] === PROP.utilityPole || props[i] === PROP.utilityPoleLamp) n++;
    if (!n) { if (this.cityChunks.delete(chunkKey)) this.cityDirty = true; return; }
    const out = new Float32Array(n * 6);
    let w = 0;
    for (let i = 0; i + 5 < props!.length; i += 6) if (props![i] === PROP.utilityPole || props![i] === PROP.utilityPoleLamp) { out.set(props!.subarray(i, i + 6), w); w += 6; }
    this.cityChunks.set(chunkKey, out);
    this.cityDirty = true;
  }

  /** the city's poles shown or not (the editor's Layers eye), on a click */
  setCityShown(on: boolean): void {
    this.cityOn = on;
    for (const m of this.cityMeshes.values()) m.visible = on && m.count > 0;
    for (const l of this.cityRibbons.values()) for (const r of l) r.mesh.visible = false;
    this.nearX = NaN;
  }

  /** a street detail chunk's cables as they come (their line segments' attribute, and their cells: src/gen/roads.ts
   *  RoadDetail.cableCells) and go (null): close up, their ribbons, a mesh a cell (125 m square) over its part of the
   *  same array (its GPU copy their own: 24 bytes a segment), made here and shown by update where the cell's cables
   *  come within ribbonFar of the camera (so a frame draws the few cells round the camera, never a whole chunk) */
  private cityCables(key: number, lines: THREE.BufferAttribute | null, cells: Float32Array | null): void {
    const old = this.cityRibbons.get(key);
    if (old) {
      for (const r of old) {
        this.group.remove(r.mesh);
        r.mesh.geometry.dispose();
        memory.remove('powerlines', r.ib.array.length * 4);
      }
      this.cityRibbons.delete(key);
    }
    if (!lines || !this.cityRibbon) return;
    const arr = lines.array as Float32Array, all = cells ?? new Float32Array([0, arr.length / 6, -Infinity, -Infinity, -Infinity, Infinity, Infinity, Infinity]);
    const list: CityRibbon[] = [];
    for (let t = 0; t < all.length; t += 8) {
      const first = all[t], n = all[t + 1];
      if (!n) continue;
      const g = cityRibbonGeometry(arr.subarray(first * 6, (first + n) * 6));
      const box = cells ? new THREE.Box3(new THREE.Vector3(all[t + 2], all[t + 3], all[t + 4]), new THREE.Vector3(all[t + 5], all[t + 6], all[t + 7]))
        : new THREE.Box3().setFromBufferAttribute(lines);
      // (the ribbons stand within a few centimetres of the lines)
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      sphere.radius += 1;
      g.boundingSphere = sphere;
      const mesh = new THREE.Mesh(g, this.cityRibbon.mat);
      mesh.name = `cables_near_city_${key}`;
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      const ib = (g.getAttribute('aA') as THREE.InterleavedBufferAttribute).data as THREE.InstancedInterleavedBuffer;
      const r: CityRibbon = { mesh, lines, ib, version: lines.version };
      const uPx = this.cityRibbon.uPx, buf = this.buf;
      mesh.onBeforeRender = (renderer, _s, cam) => {
        const c = cam as THREE.PerspectiveCamera;
        if (c.isPerspectiveCamera) uPx.value = (2 * Math.tan((c.fov * Math.PI) / 360)) / Math.max(1, renderer.getDrawingBufferSize(buf).y);
        // (the game moved the wires: src/game/cables.ts)
        if (r.lines.version !== r.version) { r.version = r.lines.version; r.ib.needsUpdate = true; }
      };
      this.group.add(mesh);
      memory.add('powerlines', n * 24);
      list.push(r);
    }
    this.cityRibbons.set(key, list);
  }

  /** the city's poles' instances made again (a chunk came or went, the game knocked one): a pass over those held,
   *  on such a change only; a mesh a look for them all, made anew (half again) when too small */
  private rebuildCity(): void {
    this.cityDirty = false;
    const counts = new Map<string, number>();
    for (const a of this.cityChunks.values()) for (let i = 0; i < a.length; i += 6) {
      if (broken.count && broken.near(a[i + 1], a[i + 2])) continue;
      const c = cityLook(a[i + 1], a[i + 2]), k = poleKey(c.kind, c.arrange, c.wires, false);
      counts.set(k, (counts.get(k) ?? 0) + 1);
      if (a[i] === PROP.utilityPoleLamp) counts.set('', (counts.get('') ?? 0) + 1);
    }
    for (const [k, n] of counts) {
      const old = this.cityMeshes.get(k);
      if (old && old.instanceMatrix.count >= n) continue;
      if (old) { this.group.remove(old); old.dispose(); this.cityOwn.delete(old); }
      const geo = k ? this.poleGeometry(k) : (this.lamp ??= poleLamp().geometry()), cap = Math.ceil(n * 1.5) + 8;
      const mesh = new THREE.InstancedMesh(geo, this.props.material, cap);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      mesh.frustumCulled = false;                 // (its instances are the whole detail disc's)
      mesh.matrixAutoUpdate = false;
      mesh.name = 'props';
      this.cityMeshes.set(k, mesh);
      this.cityOwn.set(mesh, { orig: new Float32Array(cap * 16), key: k, n: 0 });
      this.group.add(mesh);
    }
    for (const own of this.cityOwn.values()) own.n = 0;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const L = { x: 0, y: 0, dx: 0, dy: 0, a: 0 };
    for (const a of this.cityChunks.values()) for (let i = 0; i < a.length; i += 6) {
      const x = a[i + 1], y = a[i + 2], g = a[i + 3], head = a[i + 4];
      if (broken.count && broken.near(x, y)) continue;
      const c = cityLook(x, y), kind = c.kind, mesh = this.cityMeshes.get(poleKey(kind, c.arrange, c.wires, false))!, own = this.cityOwn.get(mesh)!;
      // (turned as the street detail's model was, its arm across its cables; leant about its foot as the game leant it)
      const lean = broken.leans > 0 && broken.leanAt(x, y, L);
      q.setFromAxisAngle(up, -head);
      if (lean) q.premultiply(leanOf(L));
      m4.compose(p.set(x, g, -y), q, sc.set(1, CITY_POLE_H / POLE_SPECS[kind].ref, 1)).toArray(own.orig, own.n++ * 16);
      if (a[i] !== PROP.utilityPoleLamp) continue;
      // (its lamp reaching a quarter turn from the arm, as the street detail's model's did)
      const lm = this.cityMeshes.get('')!, lo = this.cityOwn.get(lm)!;
      q.setFromAxisAngle(up, -head + Math.PI / 2);
      if (lean) q.premultiply(leanOf(L));
      m4.compose(p, q, sc.set(1, 1, 1)).toArray(lo.orig, lo.n++ * 16);
    }
    this.cityFars = [];
    let total = 0, bytes = 0;
    for (const [mesh, own] of this.cityOwn) {
      bytes += mesh.instanceMatrix.count * 140;
      if (own.key) total += own.n;
      if (!this.near || !own.n) continue;
      const [kk, , ka, kw] = own.key.split('|'), nk = own.key ? `${kk}|${ka}|${kw}|${CITY_POLE_H.toFixed(2)}` : 'lamp';
      this.cityFars.push({ mesh, orig: own.orig.subarray(0, own.n * 16), near: new Array<string>(own.n).fill(nk), hidden: new Uint8Array(own.n), x: NaN, z: NaN });
    }
    this.cityCount = total;
    // (into the meshes: those the view keeps; close up, the near sort that follows in this update writes them again)
    this.writeCity();
    memory.remove('powerlines', this.cityBytes);
    memory.add('powerlines', (this.cityBytes = bytes));
    // (their near models made now, not when one first comes near)
    if (this.near) {
      const keys = new Set(this.cityFars.flatMap((f) => f.near!));
      this.wanted = new Map([...this.wanted, ...[...keys].map((k) => [k, 1] as [string, number])]);
      for (const k of keys) this.nearMesh(k, 1);
    }
    this.nearX = NaN;
    this.clearAt.x = NaN;
    if (!this.group.parent && this.group.children.length) this.scene.add(this.group);
  }

  /** the city's poles into their meshes, packed from the first slot: those not standing as their near model (sortNear's
   *  `hidden`) that the view keeps (Quality.viewCull: a pole's sphere, half its height and 2.5 m more (its arms, its
   *  lamp, a lean) round a point half its height up; it casts with the props, so its shadow's reach counts too). On a
   *  chunk change, a near sort or a change of view: a pass over the poles held, nothing allocated. The instances' own
   *  matrices stay in `cityOwn` (orig), which is what everything else here reads (gatherClear, the near sort). */
  private writeCity(): void {
    this.cityView = viewCull.version;
    const H = CITY_POLE_H, R = H * 0.5 + 2.5;
    for (const [mesh, own] of this.cityOwn) {
      let hidden: Uint8Array | null = null;
      for (const f of this.cityFars) if (f.mesh === mesh) { hidden = f.hidden; break; }
      const o = own.orig, arr = mesh.instanceMatrix.array as Float32Array;
      let c = 0;
      for (let i = 0; i < own.n; i++) {
        if (hidden && hidden[i]) continue;
        const k = i * 16;
        if (!viewCull.keeps(o[k + 12], o[k + 13] + H * 0.5, o[k + 14], R, H)) continue;
        const d = c++ * 16;
        for (let e = 0; e < 16; e++) arr[d + e] = o[k + e];
      }
      mesh.count = c;
      mesh.visible = this.cityOn && c > 0;
      if (c) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** the view has changed since the city's poles were chosen (src/main.ts then updates this before its turn) */
  get viewStale(): boolean { return (this.cityCount > 0 || this.batches.length > 0) && this.cityView !== viewCull.version; }

  /**
   * How near the camera is (m) to a pole, a lamp or a wire: the camera's near plane comes in to it (src/main.ts; it
   * follows the height above the ground, 1.1 m at a pole's top, and cut the top off: Kobina, 7 Nov 2026). With `keepOff`,
   * the camera is first moved out to CAMERA_KEEP from any (straight out from the nearest point of the nearest, a few times
   * over where two are near): with the near plane at 0.45 of the way, none of them is ever cut. Exact to 4 m at least;
   * Infinity with none near. Every frame: a pass over the few pieces gathered round the camera (gathered again once it
   * has gone CLEAR_REFRESH m), a few more where it is moved. Nothing allocated.
   */
  clearance(cam: THREE.Vector3, keepOff = false): number {
    const keep = keepOff ? CAMERA_KEEP : 0;
    if ((!this.batches.length && !this.cityCount) || !this.group.parent) return Infinity;
    const c = this.clearAt;
    if (!(Math.abs(cam.x - c.x) < CLEAR_REFRESH && Math.abs(cam.y - c.y) < CLEAR_REFRESH && Math.abs(cam.z - c.z) < CLEAR_REFRESH)) this.gatherClear(cam);
    const s = this.clearSeg;
    let best = Infinity;
    for (let round = 0; round < 4; round++) {
      best = Infinity;
      let at = -1;
      for (let i = 0, o = 0; i < this.clearN; i++, o += 7) {
        const d = segDist(cam.x, cam.y, cam.z, s[o], s[o + 1], s[o + 2], s[o + 3], s[o + 4], s[o + 5]) - s[o + 6];
        if (d < best) { best = d; at = o; }
      }
      if (best >= keep - 1e-4 || at < 0 || round === 3) break;
      // (out from the nearest point of that piece, to `keep` off it; from a point on its line, straight up)
      const ax = s[at], ay = s[at + 1], az = s[at + 2], ux = s[at + 3] - ax, uy = s[at + 4] - ay, uz = s[at + 5] - az, l2 = ux * ux + uy * uy + uz * uz;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((cam.x - ax) * ux + (cam.y - ay) * uy + (cam.z - az) * uz) / l2)) : 0;
      const nx = ax + ux * t, ny = ay + uy * t, nz = az + uz * t;
      let dx = cam.x - nx, dy = cam.y - ny, dz = cam.z - nz, len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 1e-4) { dx = 0; dy = 1; dz = 0; len = 1; }
      const want = (keep + s[at + 6] + 1e-3) / len;
      cam.set(nx + dx * want, ny + dy * want, nz + dz * want);
    }
    return Math.max(0, best);
  }

  /** each look's pieces in its own frame (piecesOf), made once a look */
  private readonly lookPieces = new Map<string, Float32Array>();

  /** the pieces within CLEAR_REACH m of `cam`: each pole's (its shaft, arms, holds and rack), lamp's and tower's
   *  (piecesOf) as its instance stands, and each piece of wire */
  private gatherClear(cam: THREE.Vector3): void {
    this.clearAt.copy(cam);
    const s = this.clearSeg, R = CLEAR_REACH, reach = BLOCK * 0.71 + R;
    let n = 0;
    const add = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number): void => {
      if (n >= CLEAR_MAX || segDist(cam.x, cam.y, cam.z, ax, ay, az, bx, by, bz) - r > R) return;
      const o = n++ * 7;
      s[o] = ax; s[o + 1] = ay; s[o + 2] = az; s[o + 3] = bx; s[o + 4] = by; s[o + 5] = bz; s[o + 6] = r;
    };
    /** a mesh's instances' pieces, as each stands: turned, leant, stretched to its height; their reach by its width */
    const instances = (mesh: THREE.InstancedMesh, key: string, m: Float32Array, n: number): void => {
      const g = mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      let pc = this.lookPieces.get(key);
      if (!pc) this.lookPieces.set(key, (pc = piecesOf(key, g.boundingBox!)));
      for (let i = 0, k = 0; i < n; i++, k += 16) {
        if ((m[k + 12] - cam.x) ** 2 + (m[k + 14] - cam.z) ** 2 > (R + 40) ** 2) continue;
        const sx = Math.hypot(m[k], m[k + 1], m[k + 2]);
        for (let q = 0; q < pc.length; q += 7) {
          const lx = pc[q], ly = pc[q + 1], lz = pc[q + 2], ex = pc[q + 3], ey = pc[q + 4], ez = pc[q + 5];
          add(m[k] * lx + m[k + 4] * ly + m[k + 8] * lz + m[k + 12], m[k + 1] * lx + m[k + 5] * ly + m[k + 9] * lz + m[k + 13], m[k + 2] * lx + m[k + 6] * ly + m[k + 10] * lz + m[k + 14],
            m[k] * ex + m[k + 4] * ey + m[k + 8] * ez + m[k + 12], m[k + 1] * ex + m[k + 5] * ey + m[k + 9] * ez + m[k + 13], m[k + 2] * ex + m[k + 6] * ey + m[k + 10] * ez + m[k + 14], pc[q + 6] * sx);
        }
      }
    };
    // (the city's poles and lamps: a pass over those held, every CLEAR_REFRESH m)
    if (this.cityOn) for (const [mesh, own] of this.cityOwn) if (own.n) instances(mesh, own.key, own.orig, own.n);
    for (const b of this.batches) {
      if (Math.abs(b.x - cam.x) > reach || Math.abs(b.z - cam.z) > reach) continue;
      for (const o of b.objects) {
        const own = this.owners.get(o as THREE.InstancedMesh);
        if (!own) continue;
        const mesh = o as THREE.InstancedMesh;
        if (mesh.boundingSphere && mesh.boundingSphere.distanceToPoint(cam) > R) continue;
        instances(mesh, own.key, own.orig, own.ids.length);
      }
      if (!b.wires) continue;
      const ws = b.wires.geometry.boundingSphere;
      if (ws && ws.distanceToPoint(cam) > R) continue;
      const p = b.wires.geometry.getAttribute('position').array as Float32Array;
      for (let k = 0; k < p.length; k += 6) add(p[k], p[k + 1], p[k + 2], p[k + 3], p[k + 4], p[k + 5], 0.02);
    }
    this.clearN = n;
  }

  /** the same lines again (the ground under them changed) */
  rebuild(): void { this.grid?.rebuild(); if (this.last.length) { this.changed = true; this.make(); } }

  private lastX = NaN;
  private lastZ = NaN;
  /** the blocks' batches in range of the camera (a few times a second; only after 25 m of travel); close up, the poles
   *  sorted near and far after NEAR_REFRESH m */
  update(cam: THREE.Vector3): void {
    if (this.warm?.()) this.warm = null;
    if (this.cityDirty) this.rebuildCity();
    // the city's cables close up: a chunk's ribbons where its cables come within their reach (a few chunks at most
    // held, a sphere's distance each)
    for (const l of this.cityRibbons.values()) for (const r of l) r.mesh.visible = this.cityOn && r.mesh.geometry.boundingSphere!.distanceToPoint(cam) < this.ribbonFar;
    if (!this.batches.length && !this.cityCount) return;
    // (NaN, after new batches: as far as can be)
    if (this.batches.length && !(Math.abs(cam.x - this.lastX) < 25 && Math.abs(cam.z - this.lastZ) < 25)) {
      this.lastX = cam.x;
      this.lastZ = cam.z;
      for (const b of this.batches) {
        const d = Math.hypot(b.x - cam.x, b.z - cam.z) - BLOCK * 0.71, on = d < this.range;
        for (const o of b.objects) o.visible = on && o !== b.ribbon;
        if (b.ribbon) b.ribbon.visible = d < this.ribbonFar + 25;
      }
    }
    if (this.near && (!(Math.abs(cam.x - this.nearX) < NEAR_REFRESH && Math.abs(cam.z - this.nearZ) < NEAR_REFRESH) || this.cityView !== viewCull.version)) this.sortNear(cam.x, cam.z);
    else if (!this.near && this.cityView !== viewCull.version) this.writeCity();
  }

  /** the near model of a key, made once (the oldest not standing let go past NEAR_MODELS) */
  private nearMesh(key: string, need: number): Near {
    let nr = this.nears.get(key);
    if (nr && nr.mesh.instanceMatrix.count >= need) return nr;
    let geo = this.nearGeo.get(key);
    if (!geo) {
      const [kind, arrange, wires, h] = key.split('|');
      const kit = key === 'lamp' ? poleLampNear() : powerPoleNear(kind as 'wood' | 'concrete', arrange as WireArrange, Number(wires), Number(h));
      geo = kit.done().single!;
      this.nearGeo.set(key, geo);
      memory.add('powerlines', geo.getAttribute('position').count * 36);
      if (this.nearGeo.size > NEAR_MODELS) for (const [k, g] of this.nearGeo) {
        if (k === key || this.wanted.has(k) || (this.nears.get(k)?.n ?? 0) > 0) continue;
        const old = this.nears.get(k);
        if (old) { this.group.remove(old.mesh); old.mesh.dispose(); this.nears.delete(k); memory.remove('powerlines', old.mesh.instanceMatrix.count * 80); }
        memory.remove('powerlines', g.getAttribute('position').count * 36);
        g.dispose();
        this.nearGeo.delete(k);
        break;
      }
    }
    const cap = nr ? Math.ceil(need * 1.5) : Math.max(8, need);
    if (nr) { this.group.remove(nr.mesh); nr.mesh.dispose(); memory.remove('powerlines', nr.mesh.instanceMatrix.count * 80); }
    const g = shareGeometry(geo), inst = new Float32Array(cap * 4);
    // (a lamp's colour lights its lens at night: src/render/kit/streetMaterial.ts; a pole has no lens)
    if (key === 'lamp') for (let i = 0; i < cap; i++) inst.set(LAMP_RGB, i * 4);
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
    const mesh = new THREE.InstancedMesh(g, this.near!.material, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;                 // (its instances stand round the camera)
    mesh.matrixAutoUpdate = false;
    mesh.name = 'props';                        // (a small shadow caster with the street's props)
    mesh.visible = false;
    memory.add('powerlines', cap * 80);
    this.group.add(mesh);
    nr = { mesh, n: nr?.n ?? 0, key };
    this.nears.set(key, nr);
    return nr;
  }

  /** the poles within the near range of the camera (local x east, scene z) stand as their near models, the rest as their
   *  far ones: the blocks in reach only, their far meshes rewritten only where one went near or came back */
  private sortNear(cx: number, cz: number): void {
    this.nearX = cx; this.nearZ = cz;
    const R = this.near!.range, R2 = R * R, reach = R + BLOCK * 0.71;
    for (const nr of this.nears.values()) nr.n = 0;
    // (first how many of each, so each near mesh is big enough before any is written)
    const want = new Map<string, number>(), lists = this.cityOn ? [this.fars, this.cityFars] : [this.fars];
    // (the city's are the whole detail disc's: no block to test, NaN)
    for (const list of lists) for (const f of list) {
      if (Math.abs(f.x - cx) > reach || Math.abs(f.z - cz) > reach) continue;
      for (let i = 0; i < f.hidden.length; i++) {
        const dx = f.orig[i * 16 + 12] - cx, dz = f.orig[i * 16 + 14] - cz;
        if (dx * dx + dz * dz < R2) want.set(f.near![i], (want.get(f.near![i]) ?? 0) + 1);
      }
    }
    this.wanted = want;
    for (const [k, n] of want) this.nearMesh(k, n);
    let shown = 0;
    const [ny, nrad, nh] = NEAR_SPHERE;
    for (const list of lists) for (const f of list) {
      const inReach = !(Math.abs(f.x - cx) > reach || Math.abs(f.z - cz) > reach), arr = f.mesh.instanceMatrix.array as Float32Array;
      // (the city's far meshes are written packed by writeCity, after this; a line's keep a slot for each pole)
      const city = list === this.cityFars;
      let changed = false;
      for (let i = 0; i < f.hidden.length; i++) {
        const o = i * 16, dx = f.orig[o + 12] - cx, dz = f.orig[o + 14] - cz;
        const near = inReach && dx * dx + dz * dz < R2 ? 1 : 0;
        if (near !== f.hidden[i]) {
          f.hidden[i] = near;
          changed = true;
          if (!city) { if (near) arr.fill(0, o, o + 16); else arr.set(f.orig.subarray(o, o + 16), o); }
        }
        if (!near) continue;
        // (the view's choice, Quality.viewCull: a near model casts with the props, so its shadow's reach counts too)
        if (!viewCull.keeps(f.orig[o + 12], f.orig[o + 13] + ny, f.orig[o + 14], nrad, nh)) continue;
        const nr = this.nears.get(f.near![i])!, dst = nr.mesh.instanceMatrix.array as Float32Array, d = nr.n++ * 16;
        dst.set(f.orig.subarray(o, o + 16), d);
        // (the near model is made at the pole's height: upright, unstretched)
        if (f.near![i] !== 'lamp') {
          const k = 1 / Math.max(1e-6, Math.hypot(dst[d + 4], dst[d + 5], dst[d + 6]));
          dst[d + 4] *= k; dst[d + 5] *= k; dst[d + 6] *= k;
        }
        shown++;
      }
      if (changed && !city) f.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const nr of this.nears.values()) {
      nr.mesh.count = nr.n;
      nr.mesh.visible = nr.n > 0;
      if (nr.n) nr.mesh.instanceMatrix.needsUpdate = true;
    }
    this.nearShown = shown;
    this.writeCity();
  }

  /** the line whose pole or wire a ray meets first: a pole is met within a few pixels of its axis (a thin pole is a
   *  pixel or two wide from afar, too thin to hit as drawn), a tower's within its legs' reach, a wire within a few pixels
   *  of it (`wire`: a wire was met, not a pole). A click, not a frame: every pole and wire in range */
  lineAt(ray: THREE.Ray): { id: string; distance: number; tight: boolean; wire?: boolean } | null {
    let best: { id: string; distance: number; tight: boolean; wire?: boolean } | null = this.grid?.lineAt(ray) ?? null;
    if (!this.group.parent) return best;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), on = new THREE.Vector3();
    for (const bt of this.batches) {
      if (!bt.wires?.visible) continue;
      const p = bt.wires.geometry.getAttribute('position').array as Float32Array;
      for (const w of bt.wireIds) for (let k = w.from; k < w.to; k++) {
        a.fromArray(p, k * 6); b.fromArray(p, k * 6 + 3);
        const d = Math.sqrt(ray.distanceSqToSegment(a, b, undefined, on)), dist = on.distanceTo(ray.origin);
        const tight = d < Math.max(0.12, dist * 0.002);
        if (d < Math.max(0.3, dist * 0.005) && (!best || (tight && !best.tight) || (tight === best.tight && dist < best.distance))) best = { id: w.id, distance: dist, tight, wire: true };
      }
    }
    const m = new THREE.Matrix4(), inv = new THREE.Matrix4(), base = new THREE.Vector3(), top = new THREE.Vector3(), onRay = new THREE.Vector3(), up = new THREE.Vector3();
    const local = new THREE.Ray(), box = new THREE.Box3(), hit = new THREE.Vector3();
    for (const [mesh, { ids, orig }] of this.owners) {
      if (!mesh.visible) continue;
      const g = mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox!, h = bb.max.y, wide = Math.max(bb.max.x, -bb.min.x) > 3;
      // (what a click on is right on it, as well as near the pole's axis: a tower's whole body and arms; a pole's head,
      // its cross-arms and insulators, the top 1.6 m of the model's box)
      box.copy(bb);
      if (!wide) box.min.y = Math.max(bb.min.y, bb.max.y - 1.6);
      for (let i = 0; i < ids.length; i++) {
        // (as made: a pole standing as its near model is zeroed in the far mesh)
        m.fromArray(orig, i * 16);
        base.setFromMatrixPosition(m);
        up.setFromMatrixColumn(m, 1);
        top.copy(base).addScaledVector(up, h);
        const d = Math.sqrt(ray.distanceSqToSegment(base, top, onRay)), dist = onRay.distanceTo(ray.origin);
        // (right on it, or within a few pixels: the editor weighs the two apart)
        const reach = wide ? 3.5 : Math.max(0.45, dist * 0.006), tight = d < (wide ? 2.5 : Math.max(0.25, dist * 0.0025));
        if (d < reach && (!best || (tight && !best.tight) || (tight === best.tight && dist < best.distance))) best = { id: ids[i], distance: dist, tight };
        // on its arms or its body
        if (dist > 6 && d > (wide ? 9 : 2.5)) continue;
        local.copy(ray).applyMatrix4(inv.copy(m).invert());
        if (!local.intersectBox(box, hit)) continue;
        const dh = hit.applyMatrix4(m).distanceTo(ray.origin);
        if (!best || !best.tight || dh < best.distance) best = { id: ids[i], distance: dh, tight: true };
      }
    }
    return best;
  }
}
