import * as THREE from 'three';
import { DEFAULT_FACE, FACE_LANDMARKS, faceGroomAt, lashRoots, type FaceConfig, type FaceGroom } from '../head/face';
import type { HeadAsset } from '../head/headAsset';
import { activeScalp, CROWN, earClearance, edgeUnevenness, scalpRevision } from '../head/scalp';
import type { CardMeshData } from '../hair/cards';
import { buildBall, massBody, vertexNormals, type MeshData } from '../hair/mass';
import { dyeBaseColor, hairBaseColor, type HairDye } from '../hair/color';
import type { HairAsset } from '../hair/generate';
import type { GatherSample, HairColor, HairStyle } from '../hair/style';
import { CARD_VIEW, createClayMaterial, createLineMaterial, lineGeometry, quadEdges, shortEdges } from './cardView';
import { createHairDepthMaterial, createHairMaterials, createStandInMaterials, type HairMaterialSet } from './hairMaterial';
import { createHeadDepthMaterial, createHeadMaterial } from './headMaterial';
import { HairShadow } from './hairShadow';
import { LightRig } from './lights';
import { createMassMaterial, createMassPlainMaterial } from './massMaterial';
import { emptyFieldSample, hairField, ScalpMap, type ScalpShown } from './scalpMap';
import { createShellMaterial, shellUniforms } from './shellMaterial';
import { buildStandIn } from './standIn';
import { headFieldTexture, swingUniforms } from './swing';
import { headField } from '../head/headSdf';
import { supportLost } from '../hair/swing';
import { strandLines, type StrandLines } from './strandLines';
import { createStrandMaterial, createStrandShadowMaterial, FACE_SEGMENTS, STRAND_PARTS, strandRibbon, STRAND_SEGMENTS, WAVY_STRAND_SEGMENTS } from './strandMaterial';

/** The view (the materials' uDebug) that shows the hair's geometry: cards, ribbons and meshes without their textures. */
export const CARDS_VIEW = 8;

/**
 * What short hair, the face's hair and the coat of a mass of hair are drawn as: 'strands'
 * (single strands and coat layers, at every level of detail that draws them), 'cards'
 * (hair cards that stand in for them, at every level: what a game engine gets), or 'auto'
 * (strands near, cards from STAND_IN_FROM on).
 */
export type HairAs = 'auto' | 'strands' | 'cards';
/** The first level of detail at which cards stand in for strands and coat layers when that is left to the viewer. */
export const STAND_IN_FROM = 3;

/** View directions with pre-sorted card orders; opposite directions sit in adjacent pairs. */
const SORT_DIRS: THREE.Vector3[] = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  [1, 1, 1], [-1, -1, -1], [1, 1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, -1], [-1, 1, 1], [1, -1, -1],
].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize());

/** Split every triangle into four (new points at the middles of its edges). */
function subdivide(m: MeshData): MeshData {
  const pos = Array.from(m.positions), nrm = Array.from(m.normals), idx: number[] = [];
  const mids = new Map<number, number>();
  const mid = (a: number, b: number) => {
    const key = a < b ? a * 1e6 + b : b * 1e6 + a;
    let i = mids.get(key);
    if (i === undefined) {
      i = pos.length / 3;
      let nx = nrm[a * 3] + nrm[b * 3], ny = nrm[a * 3 + 1] + nrm[b * 3 + 1], nz = nrm[a * 3 + 2] + nrm[b * 3 + 2];
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      // Lift the new point onto the curve the two normals describe, so the surface stays round.
      const dx = pos[b * 3] - pos[a * 3], dy = pos[b * 3 + 1] - pos[a * 3 + 1], dz = pos[b * 3 + 2] - pos[a * 3 + 2];
      const bulge = ((dx * nrm[a * 3] + dy * nrm[a * 3 + 1] + dz * nrm[a * 3 + 2]) - (dx * nrm[b * 3] + dy * nrm[b * 3 + 1] + dz * nrm[b * 3 + 2])) / 8;
      pos.push((pos[a * 3] + pos[b * 3]) / 2 + nx * bulge, (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2 + ny * bulge, (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2 + nz * bulge);
      nrm.push(nx, ny, nz);
      mids.set(key, i);
    }
    return i;
  };
  for (let i = 0; i < m.indices.length; i += 3) {
    const a = m.indices[i], b = m.indices[i + 1], c = m.indices[i + 2];
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    idx.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
  }
  return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices: new Uint32Array(idx) };
}

/** Shell count per LOD (the coat of a mass of hair). */
const SHELLS_PER_LOD = [16, 10, 5, 0];
/** Height of one shell step for short hair (m): fewer shells are drawn for 1 mm stubble than for a 6 mm crop. */
const SHELL_STEP = 0.00036;
/** Short hair, strand by strand: hairs per square metre of skin, and the share of them drawn per LOD. */
const STRANDS_PER_M2 = 2.0e6;
const STRAND_KEEP = [1, 0.5, 0.22, 0];
/**
 * Strands are stored in this many groups, in the order the levels of detail drop them: a
 * coarser level draws the first groups only, so the strands it leaves out cost nothing.
 */
const STRAND_GROUPS = 64;
/** The most loose hair trails the head's turn on the shoulders by (radians). */
const TRAIL_MOST = Math.PI / 2;
/** A coarser level of detail draws a strand with this share of its segments (far away, a hair is a line). */
const SEGMENT_SHARE = [1, 0.55, 0.34, 0.34];
const lodSegments = (segments: number, lod: number) => Math.max(1, Math.round(segments * SEGMENT_SHARE[lod]));

/** Every root the head can carry, in the order the levels of detail drop them. */
interface RootCache {
  /** Per root: its triangle (the place of the triangle's first corner in the head's index). */
  tri: Uint32Array;
  /** Per root: where in its triangle it is (two weights), then three random numbers. */
  data: Float32Array;
  /** The first root of each group (and, last, the number of roots). */
  start: Uint32Array;
  /** How many roots each triangle has. */
  perTri: Uint16Array;
}

/** Small seeded generator (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Projected head height (px) at which each finer LOD kicks in. */
const LOD_PIXELS = [400, 200, 90];
const HEAD_RADIUS = 0.13;

interface LodGpu {
  opaque: THREE.BufferGeometry;
  blend: THREE.BufferGeometry;
  /** View directions the cards are sorted for (the stand-in cards are short and many: one order). */
  orders: number;
  /** The outlines of the cards' quads, for the cards view (made when first shown). */
  wire?: THREE.BufferGeometry;
  triangles: number;
  cards: number;
  indicesPerOrder: number;
}

/** The kinds of hair that can be shown or hidden one by one. */
export interface HairParts {
  /** The head's hair. */
  hair: boolean;
  /** The sideburns (with the head's hair, or on their own when it is hidden; the head's hair can also be shown without them). */
  sideburns: boolean;
  beard: boolean;
  moustache: boolean;
  brows: boolean;
}

/** What one level of detail draws. */
export interface LodStats {
  /** Whether cards stand in for the strands and the coat layers at this level. */
  standIn: boolean;
  cards: number;
  cardTriangles: number;
  strands: number;
  strandTriangles: number;
  /** Layers of the coat of a mass of hair, and their triangles (with the body under them). */
  coatLayers: number;
  coatTriangles: number;
  /** Height of the head on screen (px) from which this level is used when the level follows the size on screen. */
  fromPixels: number;
}

export interface HairStats {
  lod: number;
  cards: number;
  /** Strands drawn at this level of detail (short hair on the scalp and the face's hair). */
  strands: number;
  hairTriangles: number;
  shellTriangles: number;
  headTriangles: number;
  vertices: number;
  generationMs: number;
}

/**
 * Everything needed to draw a head of hair in three.js: head + scalp, fur shells,
 * card hair in two passes, the deep-opacity shadow map, LOD switching by screen
 * size, and view-dependent card ordering via pre-sorted index ranges (a draw-range
 * switch per frame — no CPU sorting, no buffer uploads).
 */
export class HairSystem {
  readonly group = new THREE.Group();
  readonly lights = new LightRig();
  readonly shadow = new HairShadow(2048);
  readonly materials: HairMaterialSet;
  readonly head: THREE.Mesh;
  readonly shells: THREE.Mesh;
  /** Shells on the face (beard, moustache), drawn on the head mesh's own triangles. */
  readonly faceShells: THREE.Mesh;
  /** Short hair on the scalp (buzzed and faded hair, root hair), every hair a strand of its own. */
  readonly strands: THREE.Mesh;
  /** Beard and moustache, strand by strand: each hair has its own length and may coil. */
  readonly faceStrands: THREE.Mesh;
  /** The same strands in the shadow map: a beard shades the neck and its own depths. */
  private readonly faceStrandShadow: THREE.Mesh;
  private strandGeometry = new THREE.InstancedBufferGeometry();
  private faceStrandGeometry = new THREE.InstancedBufferGeometry();
  private faceSegments: number = FACE_SEGMENTS[0];
  /** Segments a strand needs at full detail: on the scalp, on the face. */
  private strandDetail: number = STRAND_SEGMENTS;
  private faceDetail: number = FACE_SEGMENTS[0];
  /** Every root the head can carry, in drawing order (made once). */
  private roots: RootCache | null = null;
  /** How many strands the first n groups hold: scalp, face. */
  private readonly strandCum = new Uint32Array(STRAND_GROUPS + 1);
  private readonly faceCum = new Uint32Array(STRAND_GROUPS + 1);
  private strandKeep = -1;
  /** The cards view's meshes: cards, the body of a mass of hair and the head, each plain with its polygons outlined. */
  private readonly cardFill: THREE.Mesh;
  private readonly cardWire: THREE.LineSegments;
  private readonly massClay: THREE.Mesh;
  private readonly massWire: THREE.Mesh;
  private readonly headClay: THREE.Mesh;
  private readonly headWire: THREE.LineSegments;
  private debugValue = 0;
  private headVisibleValue = true;
  /** The cards that stand in for strands and coat layers, per level of detail (made when first needed, dropped when the hair changes). */
  private standIns: Array<(LodGpu & { fur: number }) | null> = [null, null, null, null];
  private hairAsValue: HairAs = 'auto';
  /** Stand-in cards: the two passes, their shadow, and their outlines in the cards view. */
  readonly standOpaque: THREE.Mesh;
  readonly standBlend: THREE.Mesh;
  private readonly standShadow: THREE.Mesh;
  private readonly standFill: THREE.Mesh;
  private readonly standWire: THREE.LineSegments;
  /** Whether the strands are hidden at the level in use (cards stand in for them). */
  private strandsHidden = false;
  /** Ribbons for strands, by segment count. */
  private readonly ribbons = new Map<number, { position: THREE.BufferAttribute; index: THREE.BufferAttribute }>();
  private strandSegments: number = STRAND_SEGMENTS;
  /** The share of the strands drawn when the level of detail follows the size on screen. */
  private autoKeep = 1;
  /** Height of the head on screen at the last frame (px). */
  private lastPixels = 1000;
  private readonly parts: HairParts = { hair: true, sideburns: true, beard: true, moustache: true, brows: true };
  /** Each strand part's own colour (rgb) if it has one (a): read by its strands and by the skin under them. */
  private readonly partColors = STRAND_PARTS.map(() => new THREE.Vector4(0, 0, 0, 0));
  private color: HairColor = { melanin: 0.9, redness: 0.2, grey: 0 };
  /** Per-pixel hair on the skin: outline, shell length, coverage, density. */
  readonly scalpMap = new ScalpMap(256);
  readonly hairOpaque: THREE.Mesh;
  readonly hairBlend: THREE.Mesh;
  private readonly headGeometry: THREE.BufferGeometry;
  /** The opaque body of a hair mass (afro, puff), under the shells. */
  readonly mass: THREE.Mesh;
  private readonly massShadow: THREE.Mesh;
  private shellGeometry: THREE.InstancedBufferGeometry;
  private massGeometry: THREE.BufferGeometry;
  private readonly shellLayers: THREE.InstancedBufferAttribute;
  private readonly headSphere: THREE.Sphere;
  private readonly patch: MeshData;
  private finePatch: MeshData | null = null;
  private readonly faceShellGeometry: THREE.InstancedBufferGeometry;
  private readonly headIndex: ArrayLike<number>;
  private face: FaceConfig = DEFAULT_FACE;
  private faceKey = '';
  private readonly hairShadowMesh: THREE.Mesh;
  private lods: LodGpu[] = [];
  private asset: HairAsset | null = null;
  private currentLod = 0;
  private currentDir = -1;
  private shellBudget = SHELLS_PER_LOD[0];
  private lodOverrideValue: number | null = null;
  private readonly edgeNoise = { value: 0 };
  private readonly clump = { size: { value: 0.01 }, amount: { value: 0 } };
  private hasMass = false;
  private scalpKey = '';
  private styleRevision = 0;
  private readonly scratch = new THREE.Vector3();
  windEnabled = false;
  /** How fast the wind blows, as a multiple of a light breeze (1): faster wind sways the hair quicker and further. */
  windSpeed = 1;
  /** The wind's own clock: it runs at the wind's speed, so a change of speed never makes the hair jump. */
  private windClock = 0;
  private windTime = -1;
  /**
   * Gravity. `down` is where gravity pulls in the head's own space: (0, −1, 0) with the
   * head upright, which is how every style is grown. Set it from the head's orientation
   * whenever that changes (the room's "down" turned into the head's space); the hair then
   * swings to hang that way and settles, each strand as far as its length and stiffness
   * let it (hair/swing.ts). While it swings, `moving` is true: keep drawing frames.
   */
  readonly down = new THREE.Vector3(0, -1, 0);
  /** Whether the hair answers to gravity (off: it keeps the shape it was grown with, however the head is turned). */
  gravityEnabled = true;
  /** Where the hair hangs now, in the head's own space (it follows `down` like a damped spring), and how fast that is turning. */
  private readonly hang = new THREE.Vector3(0, -1, 0);
  private readonly hangSpeed = new THREE.Vector3();
  private readonly swingAxis = new THREE.Vector3(1, 0, 0);
  /**
   * The head's turn on the shoulders (radians, + to its left), about the neck (head/neck.ts):
   * looking over a shoulder. The shoulders stay where they are in the room, so the skin of
   * the neck twists, hair that rests on the shoulders stays on them, and loose hair is slow
   * to follow: it trails the turn, then swings round and settles (`moving` is true
   * meanwhile). This is apart from `down`: a turn about the neck leaves gravity where it was.
   */
  turn = 0;
  /** How far round the loose hair has come (it follows `turn` like a damped spring), and how fast it is turning. */
  private turnFollowed = 0;
  private turnSpeed = 0;
  private readonly swing: Record<string, THREE.IUniform>;
  private swingTime = -1;
  /** Whether the hair was still swinging at the last frame. */
  private swinging = false;
  private hairVisibleValue = true;
  /** Counts every change to what is drawn (a viewer that only draws when something changed watches it). */
  version = 0;

  /**
   * head: the rendered head mesh. scalp: a coarser patch covering where hair can grow,
   * drawn by the fur shells (they never need the head's full resolution).
   */
  constructor(head: HeadAsset, scalp: HeadAsset, mask: THREE.Texture, flow: THREE.Texture) {
    // Gravity response: the head's distance field goes to the GPU, so hair that swings stays out of the head.
    let field = null;
    try {
      field = headField();
    } catch {
      // (No field installed: the hair swings without colliding.)
    }
    this.swing = swingUniforms(headFieldTexture(field));
    const shared: Record<string, THREE.IUniform> = { ...this.lights.uniforms, ...this.shadow.uniforms, ...this.swing };
    this.materials = createHairMaterials(mask, flow, this.lights);
    Object.assign(this.materials.uniforms, this.shadow.uniforms, this.swing);
    for (const m of [this.materials.opaque, this.materials.blend]) Object.assign(m.uniforms, this.shadow.uniforms, this.swing);
    const hu = this.materials.uniforms;
    // Head and shells read the hair colour/roughness/shadow from the same uniform objects.
    Object.assign(shared, {
      uPartColor: { value: this.partColors },
      uScalpMap: { value: this.scalpMap.texture },
      uScalpCentre: { value: this.scalpMap.centre },
      uEdgeNoise: this.edgeNoise,
      uSoftness: hu.uSoftness,
      uClumpSize: this.clump.size,
      uShellClump: this.clump.amount,
      uHairBase: hu.uBaseColor,
      uHairRoughness: hu.uRoughness,
      uShadowDensity: hu.uShadowDensity,
      uAmbient: hu.uAmbient,
      uGrey: hu.uGrey,
      uDyeColor: hu.uDyeColor,
      uDye: hu.uDye,
      uScalpShade: hu.uScalpShade,
      uDebug: hu.uDebug,
    });

    // Head.
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(head.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(head.normals, 3));
    g.setAttribute('aAO', new THREE.BufferAttribute(head.ao, 1));
    const vc = head.positions.length / 3;
    g.setAttribute('aComb', new THREE.BufferAttribute(new Float32Array(vc * 3), 3));
    g.setAttribute('aEdit', new THREE.BufferAttribute(new Float32Array(vc * 3), 3));
    g.setIndex(new THREE.BufferAttribute(head.indices, 1));
    this.headIndex = head.indices;
    g.computeBoundingSphere();
    this.headGeometry = g;
    this.head = new THREE.Mesh(g, createHeadMaterial(shared));
    this.head.name = 'head';

    // The coat: fur shells, and under them the body of a hair mass (an afro, a puff). Its
    // geometry is rebuilt per style from the coarse scalp patch (subdivided once for a
    // mass, whose surface needs to be smooth) plus any balls of hair.
    this.patch = { positions: scalp.positions, normals: scalp.normals, indices: new Uint32Array(scalp.indices) };
    const maxShells = SHELLS_PER_LOD[0];
    const shellH = new Float32Array(maxShells);
    for (let i = 0; i < maxShells; i++) shellH[i] = (i + 1) / maxShells;
    this.shellLayers = new THREE.InstancedBufferAttribute(shellH, 1);
    this.headSphere = g.boundingSphere!.clone();
    this.headSphere.radius += 0.2;
    this.shellGeometry = new THREE.InstancedBufferGeometry();
    this.massGeometry = new THREE.BufferGeometry();
    Object.assign(shared, shellUniforms());
    const shellMaterial = createShellMaterial(shared);
    (shellMaterial.uniforms.uCrown.value as THREE.Vector3).set(CROWN[0], CROWN[1], CROWN[2]);
    this.shells = new THREE.Mesh(this.shellGeometry, shellMaterial);
    this.shells.name = 'shells';
    this.shells.renderOrder = 1;
    this.mass = new THREE.Mesh(this.massGeometry, createMassMaterial(shared));
    this.mass.name = 'hair-mass';
    this.mass.visible = false;
    this.massShadow = new THREE.Mesh(this.massGeometry, createMassPlainMaterial(this.swing, null));
    this.massShadow.visible = false;
    // Facial hair grows where the scalp patch doesn't reach: the same shells on the head's own triangles.
    const fg = new THREE.InstancedBufferGeometry();
    fg.setAttribute('position', g.getAttribute('position'));
    fg.setAttribute('normal', g.getAttribute('normal'));
    fg.setAttribute('aComb', g.getAttribute('aComb'));
    fg.setAttribute('aRoot', g.getAttribute('position'));
    fg.setAttribute('aLen', new THREE.BufferAttribute(new Float32Array(vc).fill(-1), 1));
    fg.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(vc).fill(1), 1));
    fg.setAttribute('aShell', this.shellLayers);
    fg.setIndex(new THREE.BufferAttribute(new Uint32Array(0), 1));
    fg.instanceCount = maxShells;
    fg.boundingSphere = this.headSphere;
    this.faceShellGeometry = fg;
    this.faceShells = new THREE.Mesh(fg, createShellMaterial(shared, true));
    this.faceShells.name = 'face-shells';
    this.faceShells.renderOrder = 1;

    this.strands = new THREE.Mesh(this.strandGeometry, createStrandMaterial(shared));
    this.strands.name = 'strands';
    this.strands.renderOrder = 0.5;
    this.strands.visible = false;
    this.faceStrands = new THREE.Mesh(this.faceStrandGeometry, createStrandMaterial(shared, true));
    this.faceStrands.name = 'face-strands';
    this.faceStrands.renderOrder = 0.6;
    this.faceStrands.visible = false;
    this.faceStrandShadow = new THREE.Mesh(this.faceStrandGeometry, createStrandShadowMaterial(this.faceStrands.material as THREE.ShaderMaterial, 2048));
    this.faceStrandShadow.visible = false;

    this.hairOpaque = new THREE.Mesh(new THREE.BufferGeometry(), this.materials.opaque);
    this.hairOpaque.name = 'hair-opaque';
    this.hairOpaque.renderOrder = 2;
    this.hairBlend = new THREE.Mesh(new THREE.BufferGeometry(), this.materials.blend);
    this.hairBlend.name = 'hair-blend';
    this.hairBlend.renderOrder = 3;
    // The cards view: the same geometry, plain, with its polygons outlined.
    const line = createLineMaterial(1, { of: 'cards', uniforms: this.swing });
    this.cardFill = new THREE.Mesh(new THREE.BufferGeometry(), createClayMaterial(CARD_VIEW.card, THREE.DoubleSide, { of: 'cards', uniforms: this.swing }));
    this.cardWire = new THREE.LineSegments(new THREE.BufferGeometry(), line);
    this.massClay = new THREE.Mesh(this.massGeometry, createClayMaterial(CARD_VIEW.body, THREE.DoubleSide, { of: 'mass', uniforms: this.swing }));
    this.massWire = new THREE.Mesh(this.massGeometry, createMassPlainMaterial(this.swing, CARD_VIEW.line, true));
    this.headClay = new THREE.Mesh(g, createClayMaterial(CARD_VIEW.head, THREE.FrontSide, { of: 'head', uniforms: this.swing }));
    this.headWire = new THREE.LineSegments(new THREE.BufferGeometry(), createLineMaterial(0.55, { of: 'head', uniforms: this.swing }));
    // Cards that stand in for strands and coat layers: drawn as the hair's own cards are.
    const standMaterials = createStandInMaterials(this.materials);
    this.standOpaque = new THREE.Mesh(new THREE.BufferGeometry(), standMaterials.opaque);
    this.standOpaque.name = 'stand-in-opaque';
    this.standOpaque.renderOrder = 2;
    this.standBlend = new THREE.Mesh(new THREE.BufferGeometry(), standMaterials.blend);
    this.standBlend.name = 'stand-in-blend';
    this.standBlend.renderOrder = 3;
    this.standFill = new THREE.Mesh(new THREE.BufferGeometry(), this.cardFill.material);
    this.standWire = new THREE.LineSegments(new THREE.BufferGeometry(), line);
    for (const m of [this.cardFill, this.cardWire, this.massClay, this.massWire, this.headClay, this.headWire, this.standOpaque, this.standBlend, this.standFill, this.standWire]) m.visible = false;
    for (const m of [
      this.head, this.mass, this.strands, this.faceStrands, this.shells, this.faceShells, this.hairOpaque, this.hairBlend, this.standOpaque, this.standBlend,
      this.headClay, this.headWire, this.massClay, this.massWire, this.cardFill, this.cardWire, this.standFill, this.standWire,
    ]) {
      m.frustumCulled = false;
      this.group.add(m);
    }

    // Shadow casters.
    const headDepth = new THREE.Mesh(g, createHeadDepthMaterial(this.swing));
    this.hairShadowMesh = new THREE.Mesh(new THREE.BufferGeometry(), createHairDepthMaterial(mask, hu));
    this.standShadow = new THREE.Mesh(new THREE.BufferGeometry(), this.hairShadowMesh.material);
    this.standShadow.visible = false;
    for (const m of [headDepth, this.massShadow, this.hairShadowMesh, this.standShadow, this.faceStrandShadow]) {
      m.frustumCulled = false;
      this.shadow.scene.add(m);
    }
  }

  /** Force a LOD (null = automatic by screen size). Applies immediately. */
  get lodOverride(): number | null {
    return this.lodOverrideValue;
  }

  set lodOverride(lod: number | null) {
    this.lodOverrideValue = lod;
    this.version++;
    this.selectLod(lod ?? this.lodFor(this.lastPixels), true);
  }

  /** The level of detail for a head `px` pixels tall on screen (with 10% of give either way, so it does not flicker at a boundary). */
  private lodFor(px: number): number {
    let lod = this.currentLod;
    const up = (i: number) => LOD_PIXELS[i] * 1.1, down = (i: number) => LOD_PIXELS[i] * 0.9;
    while (lod > 0 && px > up(lod - 1)) lod--;
    while (lod < 3 && px < down(lod)) lod++;
    return lod;
  }

  /**
   * What the materials show: 0 the finished picture, 1–7 one quantity of the shading, and
   * CARDS_VIEW the geometry itself (cards, ribbons and meshes, plain, with their polygons outlined).
   */
  get debug(): number {
    return this.debugValue;
  }

  set debug(v: number) {
    if (v === this.debugValue) return;
    this.debugValue = v;
    this.materials.uniforms.uDebug.value = v;
    // In the cards view a strand is a solid ribbon: it hides what is behind it.
    for (const m of [this.strands, this.faceStrands]) (m.material as THREE.ShaderMaterial).depthWrite = v === CARDS_VIEW;
    this.selectLod(this.currentLod, true);
  }

  /** What short hair, the face's hair and the coat of a mass are drawn as (see HairAs). */
  get hairAs(): HairAs {
    return this.hairAsValue;
  }

  set hairAs(v: HairAs) {
    if (v === this.hairAsValue) return;
    this.hairAsValue = v;
    this.selectLod(this.currentLod, true);
  }

  /** Whether cards stand in for the strands and the coat layers at a level of detail. */
  private standsIn(lod: number): boolean {
    return this.hairAsValue === 'cards' || (this.hairAsValue === 'auto' && lod >= STAND_IN_FROM);
  }

  /** The stand-in cards of a level of detail, made now if the hair has changed since they last were. */
  private standIn(lod: number): (LodGpu & { fur: number }) | null {
    const style = this.asset?.style;
    if (!style) return null;
    let s = this.standIns[lod];
    if (!s) {
      const built = buildStandIn({
        scalp: this.strandGeometry, face: this.faceStrandGeometry, faceUniforms: (this.faceStrands.material as THREE.ShaderMaterial).uniforms,
        lean: style.shell?.lean ?? 0.9, bend: (this.strands.material as THREE.ShaderMaterial).uniforms.uStrandBend.value as number,
        scalpCum: this.strandCum, faceCum: this.faceCum,
        mass: this.hasMass ? this.massGeometry : null, shell: (this.shells.material as THREE.ShaderMaterial).uniforms.uShellMax.value as number,
        style, partColors: this.partColors,
      }, lod);
      s = { ...this.uploadLod(built.mesh, built.tint), fur: built.furCards };
      this.standIns[lod] = s;
    }
    return s;
  }

  /** The hair changed: its stand-in cards are made again when next needed. */
  private dropStandIns() {
    for (const [i, s] of this.standIns.entries()) {
      if (!s) continue;
      s.opaque.dispose();
      s.blend.dispose();
      s.wire?.dispose();
      this.standIns[i] = null;
    }
  }

  /** Show or hide the head itself (the hair stays). */
  get headVisible(): boolean {
    return this.headVisibleValue;
  }

  set headVisible(v: boolean) {
    this.headVisibleValue = v;
    this.selectLod(this.currentLod, true);
  }

  /** Show or hide the hair (cards, shells and their shadow), e.g. while editing the scalp. */
  get hairVisible(): boolean {
    return this.hairVisibleValue;
  }

  set hairVisible(v: boolean) {
    this.hairVisibleValue = v;
    this.selectLod(this.currentLod, true);
  }

  /** Which kinds of hair are shown: the head's hair, the beard, the moustache, the eyebrows. */
  get shown(): Readonly<HairParts> {
    return this.parts;
  }

  /** Show or hide kinds of hair (e.g. the beard alone, to work on it). */
  show(parts: Partial<HairParts>) {
    const before = JSON.stringify(this.parts);
    Object.assign(this.parts, parts);
    if (JSON.stringify(this.parts) === before) return;
    this.refreshScalp(true);
  }

  get style(): HairStyle | null {
    return this.asset?.style ?? null;
  }

  /**
   * Show a new hairstyle (or a new groom of the current one). The scalp layer is only
   * rewritten when the style or the scalp configuration changed. Colour and roughness
   * reset to the style's own when the style changes.
   */
  setStyle(asset: HairAsset, preview = false) {
    for (const l of this.lods) {
      l.opaque.dispose();
      l.blend.dispose();
      l.wire?.dispose();
    }
    const newStyle = this.asset?.style.id !== asset.style.id;
    // A resolved style is a new object whenever its settings (fade, texture, part) change.
    if (this.asset?.style !== asset.style) this.styleRevision++;
    this.asset = asset;
    this.lods = asset.lods.map((d) => this.uploadLod(d));
    this.version++;
    this.refreshScalp(false, preview);
    if (newStyle) this.setColor(asset.style.color);
    this.materials.uniforms.uRoughness.value = asset.style.roughness;
    this.currentDir = -1;
    this.selectLod(this.currentLod, true);
    this.shadow.dirty = true;
  }

  /** Facial hair (beard, moustache, eyebrows) to draw on the head. */
  setFace(face: FaceConfig, preview = false) {
    this.face = face;
    this.faceKey = JSON.stringify(face);
    this.refreshScalp(false, preview);
  }

  /**
   * Re-bake the scalp map if the style, the scalp configuration or the face changed.
   * `preview` bakes a coarse map (a slider or a point being dragged); call again
   * without it when the change is done.
   */
  refreshScalp(force = false, preview = false) {
    const key = `${this.asset?.style.id}|${scalpRevision()}|${this.styleRevision}|${this.faceKey}|${preview ? 'p' : 'f'}|${JSON.stringify(this.parts)}`;
    if (!force && key === this.scalpKey) return;
    this.scalpKey = key;
    this.version++;
    if (this.asset) this.applyScalp(this.asset.style, preview);
  }

  /** Strength of the editing overlay on the head (hair zone, ear zones, outline). */
  get overlay(): number {
    return (this.head.material as THREE.ShaderMaterial).uniforms.uOverlay.value;
  }

  set overlay(v: number) {
    (this.head.material as THREE.ShaderMaterial).uniforms.uOverlay.value = v;
    this.version++;
  }

  setColor(color: HairColor) {
    this.version++;
    this.color = color;
    const [r, g, b] = hairBaseColor(color);
    (this.materials.uniforms.uBaseColor.value as THREE.Vector3).set(r, g, b);
    this.materials.uniforms.uGrey.value = color.grey;
    this.applyPartColors();
  }

  /** The colours of the parts that have one of their own, and of the brows painted on the skin. */
  private applyPartColors() {
    const flags = (this.faceStrands.material as THREE.ShaderMaterial).uniforms.uPartFlags.value as THREE.Vector4[];
    const own = [this.face.beard.color, this.face.moustache.color, this.face.brows.color, activeScalp().sideburns.color];
    own.forEach((c, i) => {
      if (c) {
        const [r, g, b] = hairBaseColor(c);
        this.partColors[i].set(r, g, b, 1);
        flags[i].z = c.grey;
      } else {
        this.partColors[i].set(0, 0, 0, 0);
        flags[i].z = 0;
      }
    });
    // Painted brows: their own colour, or the hair's a shade darker (fair hair usually has darker brows), as it looks on skin.
    const bc = this.face.brows.color ?? { melanin: Math.min(1, this.color.melanin * 0.75 + 0.3), redness: this.color.redness, grey: 0 };
    const [br, bg, bb] = hairBaseColor({ ...bc, grey: 0 });
    ((this.head.material as THREE.ShaderMaterial).uniforms.uBrowColor.value as THREE.Vector3).set(Math.pow(br, 0.7) * 0.7, Math.pow(bg, 0.7) * 0.7, Math.pow(bb, 0.7) * 0.7);
  }

  /** Skin tone as a hex colour (#rrggbb); null for the grey mannequin. */
  setSkin(hex: string | null) {
    this.version++;
    const u = (this.head.material as THREE.ShaderMaterial).uniforms;
    const c = hex ? new THREE.Color(hex) : null;
    // (THREE.Color holds linear values, as the shader expects.) The mannequin is a cool grey; real skin scatters warm light under its surface.
    if (c) (u.uSkinColor.value as THREE.Vector3).set(c.r, c.g, c.b);
    else (u.uSkinColor.value as THREE.Vector3).set(0.36, 0.4, 0.44);
    u.uSkinWarmth.value = c ? 1 : 0;
  }

  /** Dye over the hair's own colour (null: none). */
  setDye(dye: HairDye | null) {
    this.version++;
    const u = this.materials.uniforms;
    const v = u.uDye.value as THREE.Vector4;
    if (!dye || !(dye.reach > 0)) {
      v.set(0, 0.5, -1, 0.12);
      return;
    }
    const [r, g, b] = dyeBaseColor(dye.color);
    (u.uDyeColor.value as THREE.Vector3).set(r, g, b);
    if (dye.mode === 'tips') v.set(1, 1 - dye.reach, -1, 0.12);
    else if (dye.mode === 'top') v.set(1, -1, CROWN[1] + 0.012 - dye.reach * 0.13, 0.12);
    else v.set(1, -1, -1, 0.12);
  }

  /** How strongly hair is painted onto the skin under the hair: 0 leaves bare skin between strands, 1 a full dark tone. */
  set scalpShade(v: number) {
    this.materials.uniforms.uScalpShade.value = v;
    this.version++;
  }

  get scalpShade(): number {
    return this.materials.uniforms.uScalpShade.value;
  }

  /**
   * Bakes the style's hair-on-skin into the scalp map, writes the combing direction
   * per vertex, and trims the shell patches to the triangles that carry shells.
   */
  private applyScalp(style: HairStyle, preview: boolean) {
    // Eyebrows are drawn by the skin shader from their own numbers; everything else on the face goes through the map.
    const b = this.face.brows, on = this.parts;
    const hu = (this.head.material as THREE.ShaderMaterial).uniforms;
    (hu.uBrowA.value as THREE.Vector4).set(b.spacing * 0.5, b.length, b.thickness, b.arch);
    (hu.uBrowB.value as THREE.Vector4).set(b.tail, Math.tan(b.tilt), on.brows ? b.density : 0, b.slits);
    hu.uBrowY.value = FACE_LANDMARKS.browY + 0.0015;
    hu.uBrowRelax.value = b.relax;
    // A hidden beard, moustache or pair of brows is left out of the field altogether (the same object as before while it is shown: its outline's tables are kept by it).
    const face: FaceConfig = {
      beard: on.beard ? this.face.beard : { ...this.face.beard, length: 0 },
      moustache: on.moustache ? this.face.moustache : { ...this.face.moustache, length: 0 },
      brows: on.brows ? b : { ...b, density: 0 },
      // (Eyelashes show with the eyebrows.)
      lashes: on.brows ? this.face.lashes : { ...this.face.lashes, length: 0, lower: 0 },
      groom: this.face.groom,
    };
    const scalpOn: ScalpShown = on.hair ? (on.sideburns ? true : 'hair') : on.sideburns ? 'sideburns' : false;
    this.scalpMap.bake(style, face, preview ? 2 : 1, scalpOn);
    const sample = emptyFieldSample();

    // Head: combing direction, painted-strand stretch and the ear zone (overlay).
    const hp = this.headGeometry.getAttribute('position') as THREE.BufferAttribute;
    const hn = this.headGeometry.getAttribute('normal') as THREE.BufferAttribute;
    const comb = this.headGeometry.getAttribute('aComb') as THREE.BufferAttribute;
    const edit = this.headGeometry.getAttribute('aEdit') as THREE.BufferAttribute;
    const faceVertex = new Uint8Array(hp.count), hairy = new Uint8Array(hp.count), gatherV = new Uint8Array(hp.count);
    const body = new Float32Array(hp.count);
    for (let v = 0; v < hp.count; v++) {
      const x = hp.getX(v), y = hp.getY(v), z = hp.getZ(v);
      if (y < -0.2) {
        comb.setXYZ(v, 0, -1, 0);
        edit.setXYZ(v, 0.45, 0, 0);
        continue;
      }
      hairField(style, face, x, y, z, sample, true, scalpOn);
      const nx = hn.getX(v), ny = hn.getY(v), nz = hn.getZ(v);
      const d = sample.dx * nx + sample.dy * ny + sample.dz * nz;
      const tx = sample.dx - nx * d, ty = sample.dy - ny * d, tz = sample.dz - nz * d;
      const l = Math.hypot(tx, ty, tz) || 1;
      comb.setXYZ(v, tx / l, ty / l, tz / l);
      edit.setXYZ(v, sample.stretch, y > -0.12 ? 1 - earClearance(x, y, z, 0) : 0, sample.part);
      // Hair that is a part of its own (the face's, or a sideburn's own): its roots are sorted out one by one.
      if (sample.part > 0 && sample.edge > -0.6 && sample.shell > 0.0001) faceVertex[v] = 1;
      if (sample.edge > -0.6 && sample.shell > 0.0001 && sample.density > 0.004) hairy[v] = 1;
      body[v] = sample.mass;
      if (sample.gathered) gatherV[v] = 1;
    }
    comb.needsUpdate = true;
    edit.needsUpdate = true;

    this.buildCoat(style, face, scalpOn);

    this.buildStrands(style, face, scalpOn, hairy, body, faceVertex, gatherV);
    this.dropStandIns();
    const bend = Math.min(1, (style.shell?.curl ?? 0) * 0.8 + (style.texture?.frizz ?? 0) * 0.3);
    (this.strands.material as THREE.ShaderMaterial).uniforms.uStrandBend.value = bend;
    (this.strands.material as THREE.ShaderMaterial).uniforms.uGatherWave.value = style.braids?.baseWave ?? 0;
    // Beard and moustache: each has its own body and may coil, whatever the hair on the head does.
    const fu = (this.faceStrands.material as THREE.ShaderMaterial).uniforms;
    const bd = face.beard, mo = face.moustache, br = face.brows;
    fu.uStrandBend.value = 0.35;
    this.applyPartColors();
    const curls = fu.uPartCurl.value as THREE.Vector4[], bodies = fu.uPartBody.value as THREE.Vector4[];
    const pf = fu.uPartFlags.value as THREE.Vector4[];
    for (const [i, h] of [bd, mo].entries()) {
      pf[i].w = h.clump;
      curls[i].set(h.coil ? h.curliness : 0, h.coilSize * 0.5, h.frizz, h.relax);
      // Fullness: lying close to the skin and combed .. standing out, the hairs going every way.
      bodies[i].set(0.97 - 0.5 * h.fullness, 1 + 1.4 * h.fullness, 1, 1.25);
    }
    // Eyebrows lie flat along the brow, all much the same way, and are too short to sag.
    curls[2].set(br.coil ? br.curliness : 0, br.coilSize * 0.5, br.frizz, br.relax);
    bodies[2].set(0.95, 0.4, 0, 1);
    // Sideburns with hair of their own lean as the haircut's short hair does.
    const sb = activeScalp().sideburns;
    curls[3].set(sb.coil ? sb.curliness : 0, sb.coilSize * 0.5, sb.frizz, sb.relax);
    bodies[3].set(style.shell?.lean ?? 0.9, 0.8, 1, 1);
    // Eyelashes leave the lid the way each was set and curl: the upper ones up, the lower ones a little down.
    const la = face.lashes, flags = fu.uPartFlags.value as THREE.Vector4[];
    curls[4].set(0, 0.001, 0.1, 0);
    curls[5].set(0, 0.001, 0.1, 0);
    bodies[4].set(0, 0.5, (-0.061 * la.curl) / Math.max(0.002, la.length), 2.4);
    bodies[5].set(0, 0.5, (0.03 * la.curl) / Math.max(0.002, la.lower), 1.9);
    // Lashes are thick and dark, whatever the hair's colour.
    flags[4].set(1, 0.7, 0, 0);
    flags[5].set(1, 0.7, 0, 0);

    const u = (this.shells.material as THREE.ShaderMaterial).uniforms;
    const maxLen = Math.max(this.scalpMap.maxShell, ...(style.balls ?? []).map((b) => b.shell));
    this.edgeNoise.value = edgeUnevenness();
    this.materials.uniforms.uSoftness.value = style.softness ?? 0.2;
    // How firmly the body of a mass of hair stands against gravity.
    this.swing.uSwingHold.value = style.holdLength ?? 1;
    // Clumps of coils: about one and a half curls across, and only where the hair coils.
    const tex = style.texture;
    this.clump.size.value = Math.max(0.005, Math.min(0.035, (tex?.curlSize ?? 0.006) * 2));
    this.clump.amount.value = Math.min(1, (style.shell?.curl ?? 0) * (0.35 + 0.9 * (tex?.clump ?? 0.5)));
    (u.uCrown.value as THREE.Vector3).set(CROWN[0] + (style.origin?.x ?? 0), CROWN[1], CROWN[2] + (style.origin?.z ?? 0));
    u.uShellMax.value = maxLen;
    u.uShellCurl.value = style.shell?.curl ?? 0;
    u.uShellLean.value = style.shell?.lean ?? 0.9;
    u.uShellWaves.value = style.shell?.waves ?? 0;
    u.uShellCell.value = style.shellCell ?? 0.0006;
    this.shellBudget = maxLen > 0 ? Math.min(SHELLS_PER_LOD[0], Math.max(4, Math.ceil(maxLen / SHELL_STEP))) : 0;
    this.selectLod(this.currentLod, true);
  }

  /**
   * The coat's geometry for a style: the scalp patch pushed out to the surface of the
   * hair's body where the style is a mass, plus any balls of hair. Shells are drawn on
   * the triangles with shell hair, the mass on those that stand off the scalp.
   */
  private buildCoat(style: HairStyle, face: FaceConfig, scalpOn: ScalpShown) {
    const isMass = !!style.massHeight;
    if (isMass) this.finePatch ??= subdivide(this.patch);
    const patch = isMass ? this.finePatch! : this.patch;
    const balls = (style.balls ?? []).map((b, i) => ({ ball: b, mesh: buildBall(b, style.seed + i * 17) }));
    const pc = patch.positions.length / 3;
    const count = pc + balls.reduce((n, b) => n + b.mesh.positions.length / 3, 0);
    const pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3), root = new Float32Array(count * 3);
    const comb = new Float32Array(count * 3), len = new Float32Array(count).fill(-1), ao = new Float32Array(count).fill(1);
    const has = new Uint8Array(count), body = new Uint8Array(count);
    const sample = emptyFieldSample();
    const lumps = style.mass?.lumps ?? 0.5;
    let top = 0;
    const height = new Float32Array(pc);
    for (let v = 0; v < pc; v++) {
      const x = patch.positions[v * 3], y = patch.positions[v * 3 + 1], z = patch.positions[v * 3 + 2];
      hairField(style, face, x, y, z, sample, true, scalpOn);
      has[v] = sample.edge > -0.2 && sample.shell > 0.0001 && sample.density > 0.004 ? 1 : 0;
      height[v] = sample.mass;
      top = Math.max(top, sample.mass);
      comb[v * 3] = sample.dx;
      comb[v * 3 + 1] = sample.dy;
      comb[v * 3 + 2] = sample.dz;
    }
    // Lumps a few centimetres across; hollows are darker.
    const shade = { lump: 0 };
    for (let v = 0; v < pc; v++) {
      const o = v * 3;
      const x = patch.positions[o], y = patch.positions[o + 1], z = patch.positions[o + 2];
      let h = height[v];
      if (h > 0) {
        h = massBody(h, x, y, z, lumps, style.seed, shade);
        ao[v] = Math.max(0.3, Math.min(1, 0.72 + 0.28 * (top > 0 ? h / top : 1) + 0.55 * shade.lump));
        if (h > 0.0015) body[v] = 1;
      }
      for (let a = 0; a < 3; a++) {
        root[o + a] = patch.positions[o + a];
        pos[o + a] = patch.positions[o + a] + patch.normals[o + a] * h;
      }
      height[v] = h;
    }
    // Normals: the scalp's own where the hair lies on it, the displaced surface's where it stands off.
    const shaped = isMass ? vertexNormals(pos.subarray(0, pc * 3), patch.indices) : patch.normals;
    for (let v = 0; v < pc; v++) {
      const o = v * 3, k = Math.min(1, height[v] / 0.004);
      let x = patch.normals[o] + (shaped[o] - patch.normals[o]) * k, y = patch.normals[o + 1] + (shaped[o + 1] - patch.normals[o + 1]) * k, z = patch.normals[o + 2] + (shaped[o + 2] - patch.normals[o + 2]) * k;
      const l = Math.hypot(x, y, z) || 1;
      x /= l;
      y /= l;
      z /= l;
      nrm[o] = x;
      nrm[o + 1] = y;
      nrm[o + 2] = z;
      // Combing direction, on the surface.
      const d = comb[o] * x + comb[o + 1] * y + comb[o + 2] * z;
      const tx = comb[o] - x * d, ty = comb[o + 1] - y * d, tz = comb[o + 2] - z * d;
      const tl = Math.hypot(tx, ty, tz) || 1;
      comb[o] = tx / tl;
      comb[o + 1] = ty / tl;
      comb[o + 2] = tz / tl;
    }
    const shellTris: number[] = [], massTris: number[] = [];
    const idx = patch.indices;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      // Shells clothe the body only; hair lying on the skin is drawn strand by strand.
      if (body[a] || body[b] || body[c]) {
        if (has[a] || has[b] || has[c]) shellTris.push(a, b, c);
        massTris.push(a, b, c);
      }
    }
    // Balls of hair: their own strand length, no scalp under them.
    let base = pc;
    for (const { ball, mesh } of balls) {
      const n = mesh.positions.length / 3;
      pos.set(mesh.positions, base * 3);
      root.set(mesh.positions, base * 3);
      nrm.set(mesh.normals, base * 3);
      for (let v = 0; v < n; v++) {
        const o = (base + v) * 3;
        const nx = mesh.normals[v * 3], ny = mesh.normals[v * 3 + 1], nz = mesh.normals[v * 3 + 2];
        // Any direction on the surface will do for coils; lean them a little downwards.
        const d = -ny;
        comb[o] = -nx * d;
        comb[o + 1] = -1 - ny * d;
        comb[o + 2] = -nz * d;
        len[base + v] = ball.shell;
        const r = Math.hypot(mesh.positions[v * 3] - ball.centre[0], mesh.positions[v * 3 + 1] - ball.centre[1], mesh.positions[v * 3 + 2] - ball.centre[2]);
        const mean = (ball.radius[0] + ball.radius[1] + ball.radius[2]) / 3;
        ao[base + v] = Math.max(0.35, Math.min(1, 0.8 + 0.2 * ny + 2.2 * (r / mean - 1)));
      }
      for (let i = 0; i < mesh.indices.length; i++) {
        shellTris.push(base + mesh.indices[i]);
        massTris.push(base + mesh.indices[i]);
      }
      base += n;
    }
    const attrs: Record<string, THREE.BufferAttribute> = {
      position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nrm, 3), aRoot: new THREE.BufferAttribute(root, 3),
      aComb: new THREE.BufferAttribute(comb, 3), aLen: new THREE.BufferAttribute(len, 1), aAO: new THREE.BufferAttribute(ao, 1),
    };
    const sg = new THREE.InstancedBufferGeometry(), mg = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(attrs)) {
      sg.setAttribute(name, attr);
      mg.setAttribute(name, attr);
    }
    sg.setAttribute('aShell', this.shellLayers);
    sg.setIndex(new THREE.BufferAttribute(new Uint32Array(shellTris), 1));
    mg.setIndex(new THREE.BufferAttribute(new Uint32Array(massTris), 1));
    sg.boundingSphere = mg.boundingSphere = this.headSphere;
    this.shellGeometry.dispose();
    this.massGeometry.dispose();
    this.shellGeometry = sg;
    this.massGeometry = mg;
    this.shells.geometry = sg;
    this.mass.geometry = this.massShadow.geometry = this.massClay.geometry = this.massWire.geometry = mg;
    this.hasMass = massTris.length > 0;
  }

  /**
   * Every root the head can carry, made once: scattered evenly over each triangle of the
   * head, the same roots every time, so hair stays put while a setting is dragged. They are
   * kept in the order the levels of detail drop them (see STRAND_GROUPS).
   */
  private rootCache(): RootCache {
    if (this.roots) return this.roots;
    const hi = this.headIndex;
    const P = this.headGeometry.getAttribute('position').array as Float32Array;
    const perTri = new Uint16Array(hi.length / 3);
    const tri: number[] = [], data: number[] = [], group: number[] = [];
    const start = new Uint32Array(STRAND_GROUPS + 1);
    for (let i = 0; i < hi.length; i += 3) {
      const a = hi[i], b = hi[i + 1], c = hi[i + 2];
      // Hair never grows below the neck.
      if (P[a * 3 + 1] < -0.2 && P[b * 3 + 1] < -0.2 && P[c * 3 + 1] < -0.2) continue;
      const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
      const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az;
      const vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
      const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      const r = rng(i * 2654435761 + 97);
      const want = area * STRANDS_PER_M2;
      const n = Math.floor(want) + (r() < want - Math.floor(want) ? 1 : 0);
      perTri[i / 3] = n;
      for (let k = 0; k < n; k++) {
        let s = r(), t = r();
        if (s + t > 1) {
          s = 1 - s;
          t = 1 - t;
        }
        const r1 = r(), r2 = r(), r3 = r();
        // The number the strand shader compares with the share of strands a level of detail keeps.
        const f = Math.fround(Math.fround(Math.fround(r3) * Math.fround(7.31)) + Math.fround(Math.fround(r1) * Math.fround(3.7)));
        const g = Math.min(STRAND_GROUPS - 1, Math.floor((f - Math.floor(f)) * STRAND_GROUPS));
        tri.push(i);
        data.push(s, t, r1, r2, r3);
        group.push(g);
        start[g + 1]++;
      }
    }
    for (let g = 0; g < STRAND_GROUPS; g++) start[g + 1] += start[g];
    const at = start.slice(0, STRAND_GROUPS);
    const sortedTri = new Uint32Array(tri.length), sorted = new Float32Array(data.length);
    for (let k = 0; k < tri.length; k++) {
      const o = at[group[k]]++;
      sortedTri[o] = tri[k];
      for (let j = 0; j < 5; j++) sorted[o * 5 + j] = data[k * 5 + j];
    }
    return (this.roots = { tri: sortedTri, data: sorted, start, perTri });
  }

  /** The ribbon a strand is drawn with, by its number of segments. */
  private ribbon(segments: number): { position: THREE.BufferAttribute; index: THREE.BufferAttribute } {
    let ribbon = this.ribbons.get(segments);
    if (!ribbon) {
      const rb = strandRibbon(segments);
      ribbon = { position: new THREE.BufferAttribute(rb.position, 3), index: new THREE.BufferAttribute(rb.index, 1) };
      this.ribbons.set(segments, ribbon);
    }
    return ribbon;
  }

  /** Strands get fewer segments at a coarser level of detail: far away, a hair is a line. */
  private applySegments(lod: number) {
    const set = (g: THREE.InstancedBufferGeometry, mesh: THREE.Mesh, segments: number) => {
      const ribbon = this.ribbon(segments);
      if (g.getAttribute('position') !== ribbon.position) {
        g.setAttribute('position', ribbon.position);
        g.setIndex(ribbon.index);
      }
      (mesh.material as THREE.ShaderMaterial).uniforms.uSegments.value = segments;
    };
    this.strandSegments = lodSegments(this.strandDetail, lod);
    this.faceSegments = lodSegments(this.faceDetail, lod);
    set(this.strandGeometry, this.strands, this.strandSegments);
    set(this.faceStrandGeometry, this.faceStrands, this.faceSegments);
    (this.faceStrands.material as THREE.ShaderMaterial).uniforms.uFaceTurns.value = this.faceSegments / 6;
  }

  /**
   * How many of the strands are drawn (1: all). Fewer are drawn wider, so the hair keeps its
   * weight; the ones left out are the last in the buffers, so they are not sent at all.
   */
  private setStrandKeep(keep: number) {
    if (keep !== this.strandKeep) {
      this.strandKeep = keep;
      const groups = Math.min(STRAND_GROUPS, Math.ceil(keep * STRAND_GROUPS));
      (this.strands.material as THREE.ShaderMaterial).uniforms.uStrandKeep.value = Math.max(keep, 0.01);
      (this.faceStrands.material as THREE.ShaderMaterial).uniforms.uStrandKeep.value = Math.max(keep, 0.01);
      this.strandGeometry.instanceCount = this.strandCum[groups];
      this.faceStrandGeometry.instanceCount = keep > 0 ? this.faceCum[groups] : 0;
    }
    const on = this.hairVisibleValue && keep > 0;
    this.strands.visible = on && this.strandGeometry.instanceCount > 0;
    this.faceStrands.visible = this.faceStrandShadow.visible = on && this.faceStrandGeometry.instanceCount > 0;
    (this.head.material as THREE.ShaderMaterial).uniforms.uStrandsOn.value = this.strands.visible || this.faceStrands.visible ? 1 : 0;
  }

  /**
   * The strands: one for every root on a triangle of the head that has hair on the skin (not
   * under the body of a mass). What the scalp map says at each root (the outline, the hair's
   * length, how many follicles carry a hair) is read here and goes with the strand, and a
   * root with no hair is left out, so the GPU only ever sees strands that are drawn. A
   * facial hair carries its own length (a beard may be far longer than the map can hold) and
   * says which part it is.
   */
  private buildStrands(style: HairStyle, face: FaceConfig, scalpOn: ScalpShown, hairy: Uint8Array, body: Float32Array, facial: Uint8Array, gatherV: Uint8Array) {
    const R = this.rootCache();
    const hi = this.headIndex;
    const P = this.headGeometry.getAttribute('position').array as Float32Array;
    const Nn = this.headGeometry.getAttribute('normal').array as Float32Array;
    const C = this.headGeometry.getAttribute('aComb').array as Float32Array;
    // Triangles with strands: 1 the head's hair; 2 hair that may be a part of its own (each root asks the field which).
    // +4: hair here may be drawn in to a rope or a braid, or be root hair under longer hair (each root asks the style).
    const flag = new Uint8Array(hi.length / 3);
    let most = 0, mostFace = 0;
    for (let i = 0, t = 0; i < hi.length; i += 3, t++) {
      const a = hi[i], b = hi[i + 1], c = hi[i + 2];
      if (!(hairy[a] || hairy[b] || hairy[c])) continue;
      if (Math.min(body[a], body[b], body[c]) > 0.002) continue;
      flag[t] = (facial[a] || facial[b] || facial[c] ? 2 : 1) | (gatherV[a] || gatherV[b] || gatherV[c] ? 4 : 0);
      most += R.perTri[t];
      if (flag[t] & 2) mostFace += R.perTri[t];
    }
    const lashes = lashRoots(face.lashes);
    mostFace += lashes.length;
    const root = new Float32Array(most * 3), nrm = new Float32Array(most * 3), comb = new Float32Array(most * 3), rnd = new Float32Array(most * 4);
    const gathered = new Float32Array(most), map = new Float32Array(most * 3);
    const fRoot = new Float32Array(mostFace * 3), fNrm = new Float32Array(mostFace * 3), fComb = new Float32Array(mostFace * 3), fRnd = new Float32Array(mostFace * 4);
    const fLen = new Float32Array(mostFace), fLift = new Float32Array(mostFace), fPull = new Float32Array(mostFace * 3), fMap = new Float32Array(mostFace * 3);

    // Eyelashes first: they are always drawn, whatever the level of detail.
    let fn = 0;
    for (const lash of lashes) {
      fRoot.set([lash.x, lash.y, lash.z], fn * 3);
      // A lash goes the way it was set: that way is its "normal", and it stands straight along it.
      fNrm.set([lash.dx, lash.dy, lash.dz], fn * 3);
      fComb.set([0, lash.lower ? -1 : 1, 0], fn * 3);
      fLen[fn] = lash.length;
      const r = rng((fn + 1) * 7919 + 13);
      fRnd.set([r(), r() * 0.99, r(), lash.lower ? 6 : 5], fn * 4);
      fMap.set([1.5, 0, 1], fn * 3);
      fn++;
    }
    this.faceCum[0] = fn;

    const chinShape = face.beard.chinShape;
    const brushed: FaceGroom = { length: 1, lift: 0, dx: 0, dy: 0, dz: 0 };
    const gs: GatherSample = { dx: 0, dy: 0, dz: 0, length: 0, part: 1 };
    const sample = emptyFieldSample();
    const m = [0, 0, 0, 0];
    const edgeNoise = edgeUnevenness();
    let n = 0;
    for (let g = 0; g < STRAND_GROUPS; g++) {
      for (let k = R.start[g]; k < R.start[g + 1]; k++) {
        const i = R.tri[k], f = flag[i / 3];
        if (!f) continue;
        const a = hi[i] * 3, b = hi[i + 1] * 3, c = hi[i + 2] * 3;
        const s = R.data[k * 5], t = R.data[k * 5 + 1], w = 1 - s - t;
        const r1 = R.data[k * 5 + 2], r2 = R.data[k * 5 + 3], r3 = R.data[k * 5 + 4];
        const px = P[a] * w + P[b] * s + P[c] * t, py = P[a + 1] * w + P[b + 1] * s + P[c + 1] * t, pz = P[a + 2] * w + P[b + 2] * s + P[c + 2] * t;
        // On the face, the field itself says whether this root is beard, moustache or the head's hair, and how long its hair is.
        const part = f & 2 ? hairField(style, face, px, py, pz, sample, true, scalpOn, false).part : 0;
        if (part > 0) {
          // Fewer follicles carry a hair where the hair is thin; none do outside the outline.
          const edge = Math.min(1.5, Math.max(-1, sample.edge)), density = Math.min(1, Math.max(0, sample.density));
          if (r2 >= density || edge + edgeNoise <= -0.2 || !(sample.shell > 0.0001)) continue;
          // The brushes act hair by hair: its length, its direction, how far it stands off the skin.
          const gr = part < 4 ? faceGroomAt(face.groom, px, py, pz, brushed) : null;
          const dl = Math.hypot(sample.dx, sample.dy, sample.dz) || 1;
          const o = fn * 3;
          fRoot[o] = px;
          fRoot[o + 1] = py;
          fRoot[o + 2] = pz;
          fNrm[o] = Nn[a] * w + Nn[b] * s + Nn[c] * t;
          fNrm[o + 1] = Nn[a + 1] * w + Nn[b + 1] * s + Nn[c + 1] * t;
          fNrm[o + 2] = Nn[a + 2] * w + Nn[b + 2] * s + Nn[c + 2] * t;
          fComb[o] = sample.dx / dl + (gr?.dx ?? 0);
          fComb[o + 1] = sample.dy / dl + (gr?.dy ?? 0);
          fComb[o + 2] = sample.dz / dl + (gr?.dz ?? 0);
          const len = sample.shell * (gr?.length ?? 1);
          fLen[fn] = len;
          fLift[fn] = gr?.lift ?? 0;
          // A long beard's hair is drawn to a point, to two (a fork), or cut to a flat bottom: the more so the lower on the face it grows.
          if (part === 1 && chinShape !== 'round' && len > 0.012) {
            let ux = 0, uy = 0, uz = 0;
            const tipX = px + (sample.dx / dl) * len * 0.7, tipY = py + (sample.dy / dl) * len * 0.7 - 4.5 * len * len, tipZ = pz + (sample.dz / dl) * len * 0.7;
            const bottom = FACE_LANDMARKS.chinY - len * 0.75;
            if (chinShape === 'square') uy = Math.max(0, FACE_LANDMARKS.chinY - len * 0.5 - tipY);
            else {
              ux = (chinShape === 'fork' ? Math.sign(px) * 0.017 : 0) - tipX;
              uy = bottom - tipY;
              uz = 0.068 - tipZ;
            }
            const wt = Math.min(1, Math.max(0, (-0.062 - py) / 0.04)) * Math.min(1, (len - 0.012) / 0.015);
            const kk = wt * Math.min(1, (0.8 * len) / (Math.hypot(ux, uy, uz) || 1));
            fPull[o] = ux * kk;
            fPull[o + 1] = uy * kk;
            fPull[o + 2] = uz * kk;
          }
          fRnd[fn * 4] = r1;
          fRnd[fn * 4 + 1] = r2;
          fRnd[fn * 4 + 2] = r3;
          fRnd[fn * 4 + 3] = part;
          fMap[o] = edge;
          fMap[o + 2] = density;
          fn++;
          continue;
        }
        // The head's hair: what the map holds here (as the skin and the coat read it).
        this.scalpMap.sample(px, py, pz, m);
        if (r2 >= m[3] || m[0] + edgeNoise <= -0.2) continue;
        // Hair drawn in to a rope or a braid: its own direction and length, strand by strand.
        const drawnIn = f & 4 ? style.gatherAt?.(px, py, pz, gs) : false;
        if (!drawnIn && m[1] < 0.0001) continue;
        const o = n * 3;
        root[o] = px;
        root[o + 1] = py;
        root[o + 2] = pz;
        nrm[o] = Nn[a] * w + Nn[b] * s + Nn[c] * t;
        nrm[o + 1] = Nn[a + 1] * w + Nn[b + 1] * s + Nn[c + 1] * t;
        nrm[o + 2] = Nn[a + 2] * w + Nn[b + 2] * s + Nn[c + 2] * t;
        if (drawnIn) {
          comb[o] = gs.dx;
          comb[o + 1] = gs.dy;
          comb[o + 2] = gs.dz;
          gathered[n] = Math.max(1e-4, gs.length) * (gs.cover ? -1 : 1);
        } else {
          comb[o] = C[a] * w + C[b] * s + C[c] * t;
          comb[o + 1] = C[a + 1] * w + C[b + 1] * s + C[c + 1] * t;
          comb[o + 2] = C[a + 2] * w + C[b + 2] * s + C[c + 2] * t;
        }
        rnd[n * 4] = r1;
        rnd[n * 4 + 1] = r2;
        rnd[n * 4 + 2] = r3;
        map[o] = m[0];
        map[o + 1] = m[1];
        map[o + 2] = m[3];
        n++;
      }
      this.strandCum[g + 1] = n;
      this.faceCum[g + 1] = fn;
    }

    const instanced = (array: Float32Array, count: number, size: number) => new THREE.InstancedBufferAttribute(array.subarray(0, count * size), size);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('aRoot', instanced(root, n, 3));
    g.setAttribute('aNrm', instanced(nrm, n, 3));
    g.setAttribute('aComb', instanced(comb, n, 3));
    g.setAttribute('aRnd', instanced(rnd, n, 4));
    g.setAttribute('aGather', instanced(gathered, n, 1));
    g.setAttribute('aMap', instanced(map, n, 3));
    g.boundingSphere = this.headSphere;
    this.strandGeometry.dispose();
    this.strandGeometry = g;
    this.strands.geometry = g;

    // Straight, short facial hair needs few segments; hair long enough to hang needs more, and coils the most.
    const longest = Math.max(face.beard.length, face.moustache.length);
    const clumps = (face.beard.length > 0 && face.beard.clump > 0) || (face.moustache.length > 0 && face.moustache.clump > 0);
    const coiled = (face.beard.length > 0 && face.beard.coil) || (face.moustache.length > 0 && face.moustache.coil) || (face.brows.density > 0 && face.brows.hairLength > 0 && face.brows.coil) || activeScalp().sideburns.coil;
    this.faceDetail = FACE_SEGMENTS[coiled ? 3 : longest > 0.03 ? 2 : longest > 0.014 || clumps ? 1 : 0];
    // Hair drawn in to a braid may wave on its way there.
    this.strandDetail = (style.braids?.baseWave ?? 0) > 0 ? WAVY_STRAND_SEGMENTS : STRAND_SEGMENTS;
    const fg = new THREE.InstancedBufferGeometry();
    fg.setAttribute('aRoot', instanced(fRoot, fn, 3));
    fg.setAttribute('aNrm', instanced(fNrm, fn, 3));
    fg.setAttribute('aComb', instanced(fComb, fn, 3));
    fg.setAttribute('aRnd', instanced(fRnd, fn, 4));
    fg.setAttribute('aLen', instanced(fLen, fn, 1));
    fg.setAttribute('aLift', instanced(fLift, fn, 1));
    fg.setAttribute('aPull', instanced(fPull, fn, 3));
    fg.setAttribute('aMap', instanced(fMap, fn, 3));
    fg.boundingSphere = this.headSphere;
    this.faceStrandGeometry.dispose();
    this.faceStrandGeometry = fg;
    this.faceStrands.geometry = this.faceStrandShadow.geometry = fg;
    // (The ribbons, and how many strands are drawn, follow from the level of detail: selectLod.)
    this.strandKeep = -1;
  }

  /**
   * The hair that is drawn strand by strand (short hair on the scalp, beard, moustache,
   * brows, sideburns, lashes) as polylines with each one's colour, for the glTF export.
   */
  exportStrands(): Array<StrandLines & { color: [number, number, number] }> {
    const style = this.asset?.style;
    if (!style || !this.hairVisibleValue) return [];
    const on = this.parts, f = this.face;
    const face: FaceConfig = {
      beard: on.beard ? f.beard : { ...f.beard, length: 0 }, moustache: on.moustache ? f.moustache : { ...f.moustache, length: 0 },
      brows: on.brows ? f.brows : { ...f.brows, density: 0 }, lashes: f.lashes, groom: f.groom,
    };
    const scalpOn: ScalpShown = on.hair ? (on.sideburns ? true : 'hair') : on.sideburns ? 'sideburns' : false;
    const s = emptyFieldSample();
    const lines = strandLines(this.strandGeometry, this.faceStrandGeometry, (this.faceStrands.material as THREE.ShaderMaterial).uniforms, (x, y, z) => {
      hairField(style, face, x, y, z, s, false, scalpOn, false);
      return { edge: s.edge, density: s.density, shell: s.shell };
    }, style.shell?.lean ?? 0.9, (this.strands.material as THREE.ShaderMaterial).uniforms.uStrandBend.value as number);
    const hairColor = hairBaseColor(this.color);
    return lines.map((l) => {
      const i = STRAND_PARTS.indexOf(l.name as (typeof STRAND_PARTS)[number]);
      const own = i >= 0 && this.partColors[i].w > 0.5 ? ([this.partColors[i].x, this.partColors[i].y, this.partColors[i].z] as [number, number, number]) : hairColor;
      // (Lashes are dark whatever the hair's colour.)
      const k = l.name === 'lashes' || l.name === 'lowerLashes' ? 0.3 : 1;
      return { ...l, color: [own[0] * k, own[1] * k, own[2] * k] };
    });
  }

  /**
   * A card mesh on the GPU. The hair's own cards are stored in fourteen orders, one per view
   * direction (a draw range picks one each frame: no sorting, no upload). Stand-in cards
   * (`tint` given: their colour per vertex) are short and many, and keep the one order they have.
   */
  private uploadLod(d: CardMeshData, tint?: Uint8Array): LodGpu {
    const attrs: Record<string, THREE.BufferAttribute> = {
      position: new THREE.BufferAttribute(d.position, 3),
      hNormal: new THREE.BufferAttribute(d.normal, 4, true),
      hTangent: new THREE.BufferAttribute(d.tangent, 4, true),
      uv: new THREE.BufferAttribute(d.uv, 2),
      hData: new THREE.BufferAttribute(d.data, 4, true),
      hSwing: new THREE.BufferAttribute(d.swing, 4, true),
      hHeld: new THREE.BufferAttribute(d.held, 4, true),
      hRide: new THREE.BufferAttribute(d.ride, 4, true),
      hRest: new THREE.BufferAttribute(d.rest, 1, true),
    };
    if (tint) attrs.hTint = new THREE.BufferAttribute(tint, 4, true);
    const perOrder = d.index.length;
    const orders = tint ? 1 : SORT_DIRS.length;
    let index: THREE.BufferAttribute;
    if (orders === 1) index = new THREE.BufferAttribute(d.index, 1);
    else {
      // All view orders in one index buffer; a draw range picks one.
      const wide = d.index instanceof Uint32Array;
      const all = wide ? new Uint32Array(perOrder * orders) : new Uint16Array(perOrder * orders);
      // Each card's distance along the view direction and its number, packed into one number, so the
      // built-in sort of plain numbers orders the cards (many times faster than a comparison function).
      const packed = new Float64Array(d.cards);
      const SLOTS = 2 ** 21;
      SORT_DIRS.forEach((dir, k) => {
        for (let c = 0; c < d.cards; c++) {
          const key = d.centroids[c * 3] * dir.x + d.centroids[c * 3 + 1] * dir.y + d.centroids[c * 3 + 2] * dir.z;
          // Far to near along the view direction: the larger the key, the earlier (to a hundredth of a millimetre).
          packed[c] = Math.round((2 - key) * 1e5) * SLOTS + c;
        }
        packed.sort();
        let o = k * perOrder;
        for (let i = 0; i < d.cards; i++) {
          const c = packed[i] % SLOTS;
          const start = d.ranges[c * 2], count = d.ranges[c * 2 + 1];
          all.set(d.index.subarray(start, start + count), o);
          o += count;
        }
      });
      index = new THREE.BufferAttribute(all, 1);
    }
    const make = () => {
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(attrs)) g.setAttribute(name, a);
      g.setIndex(index);
      g.setDrawRange(0, perOrder);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 0.3);
      return g;
    };
    return { opaque: make(), blend: make(), orders, triangles: d.triangles, cards: d.cards, indicesPerOrder: perOrder };
  }

  private selectLod(lod: number, force = false) {
    if (!force && lod === this.currentLod) return;
    this.version++;
    this.currentLod = lod;
    const l = this.lods[lod];
    if (!l) return;
    const cards = this.debugValue === CARDS_VIEW;
    this.hairOpaque.geometry = l.opaque;
    this.hairBlend.geometry = l.blend;
    this.hairShadowMesh.geometry = l.opaque;
    // Cards stand in for the strands and the coat layers at the coarse levels (or at every level,
    // when the hair is drawn as cards). The cards view shows them at any level: they are the cards there are to show.
    const standing = this.standsIn(lod) && this.hairVisibleValue;
    const stand = standing || cards ? this.standIn(lod) : null;
    const standCards = !!stand && stand.cards > 0 && this.hairVisibleValue;
    // Coarser LODs keep the same height range with fewer, thicker steps. Steps are
    // closer together near the skin, where short stubble needs them.
    const shells = Math.round((this.shellBudget * SHELLS_PER_LOD[lod]) / SHELLS_PER_LOD[0]);
    this.shellGeometry.instanceCount = this.faceShellGeometry.instanceCount = shells;
    // The head's hair (cards, mass, coat) shows with the hair as a whole and as a part of its own.
    const headHair = this.hairVisibleValue && this.parts.hair;
    this.hairOpaque.visible = this.hairBlend.visible = headHair && !cards;
    this.hairShadowMesh.visible = headHair;
    this.mass.visible = headHair && this.hasMass && !cards;
    this.massShadow.visible = headHair && this.hasMass;
    const h = this.shellLayers;
    for (let i = 0; i < h.count; i++) h.setX(i, shells > 0 ? Math.pow(Math.min(1, (i + 1) / shells), 1.3) : 0);
    h.needsUpdate = true;
    this.applySegments(lod);
    // (In the cards view the strands still show as ribbons where no card stands in for them: hair too short for a card.)
    this.strandsHidden = standing || (cards && !!stand && stand.fur > 0);
    this.setStrandKeep(this.strandsHidden ? 0 : this.lodOverrideValue !== null ? STRAND_KEEP[lod] : lod >= 3 ? 0 : this.autoKeep);
    this.shells.visible = headHair && !cards && !standing && shells > 0 && (this.shellGeometry.getIndex()?.count ?? 0) > 0;
    this.faceShells.visible = this.hairVisibleValue && !cards && !standing && shells > 0 && (this.faceShellGeometry.getIndex()?.count ?? 0) > 0;
    this.standOpaque.visible = this.standBlend.visible = this.standShadow.visible = standing && standCards && !cards;
    (this.head.material as THREE.ShaderMaterial).uniforms.uStandIn.value = standing ? 1 : 0;
    if (stand) {
      this.standOpaque.geometry = this.standShadow.geometry = stand.opaque;
      this.standBlend.geometry = stand.blend;
    }
    // The cards view draws the same geometry plain, with its polygons outlined.
    this.head.visible = this.headVisibleValue && !cards;
    this.headClay.visible = this.headWire.visible = this.headVisibleValue && cards;
    this.massClay.visible = this.massWire.visible = cards && headHair && this.hasMass;
    this.cardFill.visible = this.cardWire.visible = cards && headHair && l.cards > 0;
    this.standFill.visible = this.standWire.visible = cards && standCards;
    if (cards) {
      l.wire ??= lineGeometry(l.opaque, quadEdges(l.opaque.getIndex()!.array, l.indicesPerOrder), l.opaque.boundingSphere);
      this.cardFill.geometry = l.opaque;
      this.cardWire.geometry = l.wire;
      if (stand) {
        stand.wire ??= lineGeometry(stand.opaque, quadEdges(stand.opaque.getIndex()!.array, stand.indicesPerOrder), stand.opaque.boundingSphere);
        this.standFill.geometry = stand.opaque;
        this.standWire.geometry = stand.wire;
      }
      if (!this.headWire.geometry.getIndex()) {
        const hp = this.headGeometry.getAttribute('position') as THREE.BufferAttribute;
        this.headWire.geometry = lineGeometry(this.headGeometry, shortEdges(this.headIndex, hp.array), this.headGeometry.boundingSphere);
      }
    }
    this.currentDir = -1;
    this.shadow.dirty = true;
  }

  /** Call once per frame before rendering. */
  update(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, time: number) {
    if (!this.lods.length) return;
    // LOD from projected head size, with 10% hysteresis.
    const dist = camera.position.distanceTo(this.group.position);
    const px = (HEAD_RADIUS * 2) / (dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * (renderer.domElement.height / 2);
    this.lastPixels = px;
    const lod = this.lodOverride ?? this.lodFor(px);
    // Strands thin out smoothly as the head gets smaller on screen (none are drawn at the coarsest level: the skin's painted hair stands in).
    this.autoKeep = Math.min(1, Math.max(0.12, Math.pow(px / LOD_PIXELS[0], 1.2)));
    this.selectLod(lod);
    if (this.lodOverrideValue === null && !this.strandsHidden) this.setStrandKeep(lod >= 3 ? 0 : this.autoKeep);

    // Pick the pre-sorted order closest to the current view direction.
    const view = this.scratch.subVectors(this.group.position, camera.position).normalize();
    let best = 0, bestDot = -Infinity;
    SORT_DIRS.forEach((d, k) => {
      const s = d.dot(view);
      if (s > bestDot) {
        bestDot = s;
        best = k;
      }
    });
    if (best !== this.currentDir) {
      this.currentDir = best;
      const l = this.lods[this.currentLod];
      // Blend: back to front. Opaque: front to back (the opposite direction's order).
      l.blend.setDrawRange(best * l.indicesPerOrder, l.indicesPerOrder);
      l.opaque.setDrawRange((best ^ 1) * l.indicesPerOrder, l.indicesPerOrder);
    }

    (this.strands.material as THREE.ShaderMaterial).uniforms.uViewHeight.value = renderer.domElement.height;
    (this.faceStrands.material as THREE.ShaderMaterial).uniforms.uViewHeight.value = renderer.domElement.height;
    const u = this.materials.uniforms;
    const speed = Math.max(0, this.windSpeed);
    this.windClock += (this.windTime < 0 ? 0 : Math.min(0.1, Math.max(0, time - this.windTime))) * speed;
    this.windTime = time;
    u.uTime.value = this.windClock;
    const blow = this.windEnabled ? Math.pow(speed, 0.75) : 0;
    (u.uWind.value as THREE.Vector3).set(0.004 * blow, 0, 0.0025 * blow);
    this.swingTo(time);
    this.shadow.update(renderer, this.lights.keyDirection, this.windEnabled);
  }

  /** Where the hair is to hang: gravity's pull in the head's own space (straight down the head when the hair does not answer to gravity). */
  private hangTarget(out: THREE.Vector3): THREE.Vector3 {
    if (!this.gravityEnabled || this.down.lengthSq() < 1e-12) return out.set(0, -1, 0);
    return out.copy(this.down).normalize();
  }

  /** Whether the hair is still swinging towards where it hangs, or round to where the head has turned (a viewer that draws on demand keeps drawing while it is). */
  get moving(): boolean {
    return this.hang.distanceToSquared(this.hangTarget(this.scratch)) > 0 || this.hangSpeed.lengthSq() > 0 || this.turnFollowed !== this.turn || this.turnSpeed !== 0;
  }

  /** Put the hair where it hangs at once, without the swing (for a still picture, or before picking on the hair). */
  settle() {
    this.hang.copy(this.hangTarget(this.scratch));
    this.hangSpeed.set(0, 0, 0);
    this.turnFollowed = this.turn;
    this.turnSpeed = 0;
    this.applySwing();
  }

  /**
   * The hair's swing, a step on: where it hangs follows gravity's pull as a damped spring on
   * the sphere of directions, so hair swings past where it will hang and settles there. Loose
   * hair follows the head's turn on the shoulders the same way.
   */
  private swingTo(time: number) {
    // The swing keeps to the clock however slowly frames come (up to half a second a frame).
    // (The first frame, and a clock that went back, take no time. Hair that was at rest starts
    // from this frame: the time it spent waiting for a reason to move does not count.)
    let dt = this.swingTime < 0 ? 0 : Math.min(this.swinging ? 0.5 : 1 / 30, Math.max(0, time - this.swingTime));
    this.swingTime = time;
    // (Hair that does not answer to gravity has no weight to be left behind with: it goes with the head.)
    if (!this.gravityEnabled) {
      this.turnFollowed = this.turn;
      this.turnSpeed = 0;
    }
    const h = this.hang, v = this.hangSpeed, target = this.hangTarget(this.scratch);
    this.swinging = this.moving;
    if (!this.swinging && (this.swing.uTurn.value as THREE.Vector2).x === this.turn) return;
    const RATE = 9, DAMPING = 0.5;
    while (dt > 1e-6) {
      const step = Math.min(dt, 1 / 120);
      dt -= step;
      let ax = (target.x - h.x) * RATE * RATE - v.x * 2 * DAMPING * RATE;
      let ay = (target.y - h.y) * RATE * RATE - v.y * 2 * DAMPING * RATE;
      let az = (target.z - h.z) * RATE * RATE - v.z * 2 * DAMPING * RATE;
      if (h.dot(target) < -0.9995) {
        // Straight overhead there is no shorter way round: go on the way it was last turning.
        const k = this.swingAxis;
        ax += (k.y * h.z - k.z * h.y) * RATE * RATE * 0.05;
        ay += (k.z * h.x - k.x * h.z) * RATE * RATE * 0.05;
        az += (k.x * h.y - k.y * h.x) * RATE * RATE * 0.05;
      }
      v.x += ax * step;
      v.y += ay * step;
      v.z += az * step;
      h.addScaledVector(v, step).normalize();
      // (Speed stays along the sphere.)
      v.addScaledVector(h, -v.dot(h));
      this.turnSpeed += ((this.turn - this.turnFollowed) * RATE * RATE - this.turnSpeed * 2 * DAMPING * RATE) * step;
      this.turnFollowed += this.turnSpeed * step;
    }
    // Close enough and slow enough: it has settled.
    if (h.distanceToSquared(target) < 1e-8 && v.lengthSq() < 1e-6) {
      h.copy(target);
      v.set(0, 0, 0);
    }
    if (Math.abs(this.turn - this.turnFollowed) < 1e-4 && Math.abs(this.turnSpeed) < 1e-3) {
      this.turnFollowed = this.turn;
      this.turnSpeed = 0;
    }
    this.applySwing();
  }

  /** Hand the swing to the shaders: the turn that takes the head's own "down" to where the hair hangs, and the head's turn on the shoulders. */
  private applySwing() {
    const t = this.swing.uTurn.value as THREE.Vector2;
    // (Hair never trails by more than a quarter turn: beyond that it is not the same turn any more.)
    const trail = Math.max(-TRAIL_MOST, Math.min(TRAIL_MOST, this.turn - this.turnFollowed));
    if (t.x !== this.turn || t.y !== trail) {
      t.set(this.turn, trail);
      this.shadow.dirty = true;
    }
    const h = this.hang, u = this.swing.uSwing.value as THREE.Vector4;
    // down × hang, with down = (0, −1, 0).
    const kx = -h.z, kz = h.x, sin = Math.hypot(kx, kz);
    if (sin > 1e-6) this.swingAxis.set(kx / sin, 0, kz / sin);
    const angle = sin > 1e-6 || h.y > 0 ? Math.atan2(sin, -h.y) : 0;
    if (u.w === angle && u.x === this.swingAxis.x && u.z === this.swingAxis.z) return;
    u.set(this.swingAxis.x, this.swingAxis.y, this.swingAxis.z, angle);
    this.swing.uSwingFree.value = supportLost(angle);
    (this.swing.uHang.value as THREE.Vector3).copy(h);
    this.shadow.dirty = true;
  }

  /** What each level of detail draws, coarsest last (for the level-of-detail table and for budgets). */
  get lodStats(): LodStats[] {
    const shellTris = (this.shellGeometry.getIndex()?.count ?? 0) / 3, massTris = this.hasMass ? (this.massGeometry.getIndex()?.count ?? 0) / 3 : 0;
    return this.lods.map((l, lod) => {
      const standIn = this.standsIn(lod);
      const stand = standIn ? this.standIn(lod) : null;
      const keep = standIn ? 0 : STRAND_KEEP[lod], groups = Math.min(STRAND_GROUPS, Math.ceil(keep * STRAND_GROUPS));
      const scalp = keep > 0 ? this.strandCum[groups] : 0, face = keep > 0 ? this.faceCum[groups] : 0;
      const layers = standIn ? 0 : Math.round((this.shellBudget * SHELLS_PER_LOD[lod]) / SHELLS_PER_LOD[0]);
      return {
        standIn,
        cards: l.cards + (stand?.cards ?? 0),
        cardTriangles: l.triangles + (stand?.triangles ?? 0),
        strands: scalp + face,
        strandTriangles: scalp * lodSegments(this.strandDetail, lod) * 2 + face * lodSegments(this.faceDetail, lod) * 2,
        coatLayers: shellTris > 0 ? layers : 0,
        coatTriangles: shellTris * layers + massTris,
        fromPixels: lod === 0 ? LOD_PIXELS[0] : lod < 3 ? LOD_PIXELS[lod] : 0,
      };
    });
  }

  /**
   * The cards that stand in for strands and coat layers, for every level of detail, and the
   * body of a mass of hair (null if the style has none): what a game engine needs besides
   * the hair's own cards.
   */
  exportStandIns(): { lods: Array<{ geometry: THREE.BufferGeometry; cards: number }>; body: THREE.BufferGeometry | null } {
    const lods = this.lods.map((_, lod) => {
      const s = this.standIn(lod);
      return { geometry: s ? s.opaque : new THREE.BufferGeometry(), cards: s?.cards ?? 0 };
    });
    return { lods, body: this.hasMass && this.hairVisibleValue && this.parts.hair ? this.massGeometry : null };
  }

  get stats(): HairStats {
    const l = this.lods[this.currentLod];
    const strands = (this.strands.visible ? this.strandGeometry.instanceCount : 0) + (this.faceStrands.visible ? this.faceStrandGeometry.instanceCount : 0);
    const shellTris =
      (this.strands.visible ? this.strandGeometry.instanceCount * this.strandSegments * 2 : 0) +
      (this.faceStrands.visible ? this.faceStrandGeometry.instanceCount * this.faceSegments * 2 : 0) +
      (this.shells.visible ? ((this.shellGeometry.getIndex()?.count ?? 0) / 3) * this.shellGeometry.instanceCount : 0) +
      (this.faceShells.visible ? ((this.faceShellGeometry.getIndex()?.count ?? 0) / 3) * this.faceShellGeometry.instanceCount : 0);
    const stand = this.standOpaque.visible || this.standFill.visible ? this.standIns[this.currentLod] : null;
    return {
      lod: this.currentLod,
      cards: (l?.cards ?? 0) + (stand?.cards ?? 0),
      strands,
      hairTriangles: (l?.triangles ?? 0) + (stand?.triangles ?? 0),
      shellTriangles: shellTris,
      headTriangles: (this.headGeometry.getIndex()?.count ?? 0) / 3,
      vertices: (l?.opaque.getAttribute('position')?.count ?? 0),
      generationMs: this.asset?.millis ?? 0,
    };
  }
}
