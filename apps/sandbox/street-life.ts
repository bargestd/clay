// The street life playground: Adam people made only through the library (src/human/spawn.ts: HumanKit.spawn
// from a DNA), dressed and groomed as the Adam window makes them, walking round a plaza and standing about in
// twos. Nothing of a person is made here: the page writes DNAs (the pack's archetype variants, by their share of the
// population, varied) and places the people the library hands back. The panel (street-panel.tsx, Kobina 7 Dec 2026:
// "I want to see the playground with controls") sets how many walk and how many stand and talk, their level, the
// clock, the steering and the camera, and shows a picked person and the frame's cost.
//
// ?people=<n> (the walkers and the pairs as 1 in 3 stands), ?level=ladder|editor|close|near|middle|far (ladder: the
// six levels by each one's height on the screen, src/human/ladder.ts, capped by the preset's Quality.humanLadder;
// ?q=low|medium|high|ultra, ?qset=humanLadder:1/6/16/160/1300), ?seed=<n>, ?panel=0 (no panel: the shot
// tools). Without them the panel's last settings (this browser's). window.__street for the shot tools.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { HumanKit, crowdView, CLEARANCE, REMESH, LEG_HOLD, UNTANGLE, SHELL, SWITCH_POSE, type Face, type Human, type SpawnOptions } from '../../src/human/spawn';
import { DNA_DEFAULT, type HumanDNA } from '../../src/human/dna.gen';
import type { BodyLevel } from '../../src/human/hair/lod';
import type { Variant } from '../../src/human/archetypes';
import type { LibraryGarment } from '../../src/human/wardrobe/look/library';
import { MAP_LEVELS } from '../../src/human/wardrobe/mapLevels';
import { setGarmentPush } from '../../src/human/wardrobe/look/view';
import { METALS, withJewellery, type JewelIndex, type JewelIndexEntry, type JewelKind, type Spot, type WornJewel } from '../../src/human/wardrobe/jewellery/jewel';
import { JEWEL_CARRY, JEWEL_DRAPE, inPack, jewelleryInTs } from '../../src/human/wardrobe/jewellery/placed';
import { setWind } from '../../src/core/wind';
import { makeWalkKernel, ROW, OUT, WALKER, OTHER, CLIP_STAND, CLIP_GO, type WalkKernel } from './crowdWalk';
import { getQuality, type PresetName } from '../../src/core/quality';
import { CAP, FACE, HIDDEN_LEVEL, LADDER_RANK, LADDER_TS, LEVEL_COUNT, LINES, Ladder, SMALL_SHADOWS, levelForPx } from '../../src/human/ladder';
import { WARM } from '../../src/human/warmPrograms';
import { SHADOW_TWINS } from '../../src/human/shadowTwin';
import { liveClothInTs } from '../../src/human/wardrobe/runtime/liveCloth';
import { HAIR_BODY, HAIR_CLOTH_GAP, HAIR_TURN_AT, hairInTs, hairKeep } from '../../src/human/hair/runtime';
import { lookInTs } from '../../src/human/wardrobe/look/lookWasm';
import { palettesInTs } from '../../src/human/gpuSkin';
import { shoesInTs } from '../../src/human/wardrobe/shoes/shoesWasm';
import { figureInTs } from '../../src/human/figureWasm';
import { HAIR_HEAD } from '../../src/human/figure';
import { PICTURES } from '../../src/human/pictures';
import { HUMAN_QUALITY } from '../../src/human/quality';

const q = new URLSearchParams(location.search);
/** ?finish=0: each pose finished on the page (the shoes' press, the layer's shape, the bounds) and not in the body's
 *  worker (spawn.ts SpawnOptions.finish), for the A/B (tools/human/street_bench.mjs) */
const FINISH = q.get('finish') !== '0';
/** ?finish=ts: the worker's finish in TypeScript (finish.ts), not its Rust port (finish.rs, the same answer to the byte),
 *  for the A/B */
const FINISH_TS = q.get('finish') === 'ts';
/** ?rig=ts: the rigs stepped in TypeScript (rig/controller.ts), not their Rust port (wasm/accra-rig, the same numbers
 *  to the bit), for the A/B */
const RIG_TS = q.get('rig') === 'ts';
/** ?face=ts: the faces' weights a frame made in TypeScript (expressions.ts, spawn.ts faceTick), not by the rig's kernel
 *  (wasm/accra-rig face.rs, the same weights to the bit; with ?rig=ts the face is the TypeScript's anyway), for the A/B */
const FACE_TS = q.get('face') === 'ts';
/** ?palette=ts (and ?face=ts): the GPU skin's palettes laid out by gpuSkin.ts's loops, not by the rig's kernel
 *  (wasm/accra-rig pal.rs, the same floats), for the A/B */
palettesInTs(FACE_TS || q.get('palette') === 'ts');
/** ?clothes=ts: the clothes worker's render copy, normals and wrinkles in TypeScript, not their Rust port
 *  (clothrender.rs, the same answer to the byte), for the A/B */
const CLOTHES_TS = q.get('clothes') === 'ts';
/** ?live=ts: the live cloth stepped by live.ts in its workers, not its Rust port (wasm/accra-live, the same numbers to
 *  the bit; the page then works out the live garments' wrinkles itself, as before), for the A/B */
liveClothInTs(q.get('live') === 'ts');
/** ?hair=ts: the hair's workers bind its strands and cards by fit.ts, not its Rust port (wasm/accra-hair, the same
 *  answers to the bit), for the A/B */
hairInTs(q.get('hair') === 'ts');
/** ?look=ts: the garment view's loops (the folds, the spheres, the colour blocks, the full skin's slots) by view.ts,
 *  detail.ts, recolour.ts and gpuSkin.ts's TypeScript, not their Rust port (wasm/accra-look, the same numbers to the
 *  bit), for the A/B */
lookInTs(q.get('look') === 'ts');
/** ?jewel=ts: the jewellery's frames, placements, chain rests (its worker) and per-pose placing by jewel.ts and
 *  placed.ts's own TypeScript, not their Rust port (wasm/accra-jewel, the same numbers to the bit), for the A/B */
jewelleryInTs(q.get('jewel') === 'ts');
/** ?shoes=ts: the placed shoes' maths (the body's feet measured, the fit stood, each pose's maps, the pairs' geometry,
 *  the page's press) by shoe.ts and placed.ts's own TypeScript, not their Rust port (wasm/accra-shoes, the same numbers
 *  to the bit), for the A/B */
shoesInTs(q.get('shoes') === 'ts');
/** ?figure=ts: the figure's loops (the base layer's form at a switch, here and in the body's workers, its shape on the
 *  page, the far level's normals and colours, the skin's islands, frames and ridges, the measures) by figure.ts,
 *  skin.ts, baseLayer.ts and layerForm.ts's own TypeScript, not their Rust port (wasm/accra-figure, and accra-human's
 *  own shape; the same numbers to the bit), for the A/B */
figureInTs(q.get('figure') === 'ts');
/** the far level skinned on the GPU (src/human/gpuSkin.ts), as the preset's Quality.humanGpuSkin has it; ?gpuskin=0|1
 *  over it, for the A/B */
const gpuSkinOn = (): boolean => q.get('gpuskin') ? q.get('gpuskin') === '1' : getQuality(new URLSearchParams({ q: S.preset, ...(q.get('qset') ? { qset: q.get('qset')! } : {}) })).humanGpuSkin;
/** the near levels skinned on the GPU too (gpuSkin.ts FullPalette), as the preset's Quality.humanGpuSkinNear has it;
 *  ?gpuskinnear=0|1 over it, for the A/B */
const gpuSkinNearOn = (): boolean => q.get('gpuskinnear') ? q.get('gpuskinnear') === '1' : getQuality(new URLSearchParams({ q: S.preset, ...(q.get('qset') ? { qset: q.get('qset')! } : {}) })).humanGpuSkinNear;
/** the shared far body (src/human/farBody.ts): the seconds at the far level before a person is stood in for, as the
 *  preset's Quality.humanSharedFar has it; ?sharedfar=<s> over it (0: never), for the A/B */
/** Adam's hair workers keep their grows to answer one asked again (src/human/hair/grow.ts growCached), as the preset's
 *  Quality.humanHairKeep has it (MB a worker); ?hairkeep=<MB> over it (0: none), ?hairkeepcheck=1: each so answered
 *  grown again and compared to the byte, for the proof. Set as each person is made (its hair workers take it) */
/** ?smallshadows=<level>: the first level whose base layer and jewellery cast no shadow, over Quality.humanSmallShadows
 *  (5: all cast, for the A/B) */
const smallShadowsSet = (): void => { SMALL_SHADOWS.below = q.get('smallshadows') ? Number(q.get('smallshadows')) : getQuality(new URLSearchParams({ q: S.preset, ...(q.get('qset') ? { qset: q.get('qset')! } : {}) })).humanSmallShadows; };
/** ?twins=0|1: Adam's meshes cast through shadow twins (src/human/shadowTwin.ts) or each group drawn, over
 *  Quality.humanShadowTwins */
const twinsSet = (): void => { SHADOW_TWINS.on = q.get('twins') ? q.get('twins') === '1' : getQuality(new URLSearchParams({ q: S.preset, ...(q.get('qset') ? { qset: q.get('qset')! } : {}) })).humanShadowTwins; };
/** ?facepx=<px>: a person's face ticked while its move on screen is at least this many pixels and held below
 *  (src/human/ladder.ts FACE, faceShows); 0: the ladder's per-level face, as before */
if (q.get('facepx') !== null) FACE.px = Number(q.get('facepx'));
/** ?hairhead=street: the hair carried by the street head's map where the full rig skins the scalp, as before 14 Dec
 *  2026 (src/human/figure.ts HAIR_HEAD), for the A/B */
HAIR_HEAD.full = q.get('hairhead') !== 'street';
/** the hair laid on the clothes as drawn and turned back with the shoulders, the jewellery carried by the full rig's
 *  bones (14 Dec 2026: Kobina's items 5 and 6); ?hairpush=0, ?hairturn=0, ?jewelcarry=street: as before, for the A/B */
HAIR_BODY.push = q.get('hairpush') !== '0';
HAIR_BODY.turn = q.get('hairturn') !== '0';
/** ?hairturnat=near: the hair answers the head's turn at near too, not only at close (runtime.ts HAIR_TURN_AT), for the A/B */
if (q.get('hairturnat') === 'near') HAIR_TURN_AT.near = true;
/** ?hairgap=near,middle,far (m): how much further the cards lie off the clothes at those levels (src/human/hair/runtime.ts
 *  HAIR_CLOTH_GAP), for the A/B */
q.get('hairgap')?.split(',').forEach((x, i) => { if (x !== '' && Number.isFinite(Number(x))) HAIR_CLOTH_GAP[2 + i] = Number(x); });
JEWEL_CARRY.full = q.get('jewelcarry') !== 'street';
/** ?jeweldrape=0: a chain drawn whole at its rest, not draped over the chest and the clothes (src/human/wardrobe/jewellery/
 *  placed.ts JEWEL_DRAPE), for the A/B */
JEWEL_DRAPE.on = q.get('jeweldrape') !== '0';
/** ?overclear=0|1|2|3: the clothes fitted over what is under them as before 14 Dec 2026 (0), or with the clearance
 *  from below alone (1), the lines' push-out at every vertex alone (2), or both (3, the default; src/human/spawn.ts
 *  CLEARANCE, wasm wardrobe_set_clearance), for the A/B */
CLEARANCE.mode = q.get('overclear') ? Number(q.get('overclear')) : 3;
/** ?remesh=0: the garments' street levels as they were before Kobina's remesh made them again (src/human/spawn.ts
 *  REMESH, each level's `was` in garment.json), for the A/B */
REMESH.on = q.get('remesh') !== '0';
/** ?leghold=0: a hang's skirt posed without its hold off the legs at the editor and close levels (src/human/spawn.ts
 *  LEG_HOLD, wasm wardrobe skin::hold), for the A/B */
LEG_HOLD.on = q.get('leghold') !== '0';
/** ?untangle=0: a hang's folds left as its skinning makes them at the editor and close levels (src/human/spawn.ts
 *  UNTANGLE, wasm wardrobe skin::untangle), for the A/B */
UNTANGLE.on = q.get('untangle') !== '0';
/** ?shell=0: a hang's inner face posed on its own at the editor and close levels, not carried by its outer face
 *  (src/human/spawn.ts SHELL, wasm wardrobe skin::shell), for the A/B */
SHELL.on = q.get('shell') !== '0';
/** ?levelpush=a,b,c and ?layerpush=a,b,c (mm, near, middle, far): the garments' two stand-offs (view.ts LEVEL_PUSH,
 *  LAYER_PUSH) for the A/B of the remeshed levels */
const pushMm = (k: string): number[] | undefined => (q.get(k) ? q.get(k)!.split(',').map((x) => Number(x) / 1000) : undefined);
setGarmentPush(pushMm('levelpush'), pushMm('layerpush'));
const hairKeepSet = (): void => hairKeep(q.get('hairkeep') ? Number(q.get('hairkeep')) : getQuality(new URLSearchParams({ q: S.preset, ...(q.get('qset') ? { qset: q.get('qset')! } : {}) })).humanHairKeep, q.get('hairkeepcheck') === '1');
const sharedFarAfter = (): number => q.get('sharedfar') ? Number(q.get('sharedfar')) : getQuality(new URLSearchParams({ q: S.preset, ...(q.get('qset') ? { qset: q.get('qset')! } : {}) })).humanSharedFar;
// (?rigpool=<n>: Adam's rig workers, the people's rigs stepped there, not on the page (src/human/rigPool.ts); 0 on the
// page, as before 14 Dec 2026; the preset's Quality.humanRigPool when not given. ?rigpoolcheck=1: each person stepped on
// the page too and every answer compared (window.__street.kit.rigPool.check); =break: one of the page's steps put off by a
// hair, to show the check sees it)
const rigPoolOf = (): number => q.get('rigpool') ? Number(q.get('rigpool')) : getQuality(new URLSearchParams({ q: S.preset, ...(q.get('qset') ? { qset: q.get('qset')! } : {}) })).humanRigPool;
const RIG_POOL_CHECK = q.get('rigpoolcheck') === 'break' ? 'break' as const : q.get('rigpoolcheck') === '1' ? 'on' as const : null;
// (?switchpose=0: a person switching its body's level stands still in its last pose till the switch is shown, as before
// 14 Dec 2026, spawn.ts SWITCH_POSE: the A/B)
if (q.get('switchpose') === '0') SWITCH_POSE.on = false;
if (q.get('switchsoon') === '0') SWITCH_POSE.soon = false;
// (?shadowrank=0: the people seen by their shadow alone ranked for the levels with the rest by their height, as before
// 14 Dec 2026, ladder.ts LADDER_RANK: the A/B)
if (q.get('shadowrank') === '0') LADDER_RANK.shadowLast = false;
// (?linescale=<k>: every level's line divided by k, each level kept out to k times as far, in place of the preset's
// Quality.humanLineScale: ladder.ts LINES, set with the ladder below)
// (?captake=<s>, ?capkeep=<k>, ?capbelow=<b>: a holder of a seat its height asks for keeps it against the caps until one
// asking for that level has been k times taller for s seconds, or one asking for a finer level is b times taller,
// ladder.ts CAP; ?captake=0 the pick before 14 Dec 2026, the A/B. ?ladder=ts: the pick in the TypeScript, not
// accra-ladder's, the A/B)
if (q.has('captake')) CAP.takeS = Math.max(0, Number(q.get('captake')) || 0);
if (q.get('capkeep')) CAP.keep = Number(q.get('capkeep')) || CAP.keep;
if (q.get('capbelow')) CAP.below = Number(q.get('capbelow')) || CAP.below;
if (q.get('ladder') === 'ts') LADDER_TS.on = true;
// (?warmfast=0: a switch's programs first used one a frame, every one its look draws with, as before 14 Dec 2026:
// warmPrograms.ts WARM, the A/B)
if (q.get('warmfast') === '0') WARM.fast = false;
/** the people's maps by level (src/human/wardrobe/mapLevels.ts), as the preset's Quality.humanMapLevels has it;
 *  ?maplevels=0|1 over it, for the A/B. Set as each person is made */
const mapLevelsOn = (): boolean => q.get('maplevels') ? q.get('maplevels') === '1' : getQuality(new URLSearchParams({ q: S.preset, ...(q.get('qset') ? { qset: q.get('qset')! } : {}) })).humanMapLevels;
/** the people's pictures decoded off the page and sent a few a frame (src/human/pictures.ts), at the preset's
 *  Quality.humanPictures (ms of the GPU process a frame); ?pictures=<ms> over it (0: three's TextureLoader), for the A/B */
const picturesSet = (): void => { PICTURES.ms = q.get('pictures') ? Number(q.get('pictures')) : HUMAN_QUALITY[S.preset].humanPictures; };
/** ?switch=page: a switch of a person's body level made on the page, as the window makes one (the hair placed there,
 *  the body's hair grown), not off it (spawn.ts SpawnOptions.switchThere), for the A/B */
const SWITCH_THERE = q.get('switch') !== 'page';
/** ?send=runs: each pose sends the GPU only the runs of the level drawn, not the body's whole arrays (spawn.ts
 *  SpawnOptions.levelRuns, figure.ts sendBody; off by default: worse long frames on ANGLE Metal), for the A/B */
const LEVEL_RUNS = q.get('send') === 'runs';
/** ?cloth=skinned|live: everyone's clothes skinned to the body, or live cloth at every level that has it; left out, the
 *  window's rule (live at the editor's and the close levels; on the ladder, L0 alone), for the A/B of what live cloth
 *  costs (spawn.ts SpawnOptions.cloth) */
const CLOTH = q.get('cloth') === 'skinned' || q.get('cloth') === 'live' ? q.get('cloth') as 'skinned' | 'live' : undefined;
/** ?cull=0: everyone posed and drawn wherever the camera looks (spawn.ts Human.see), for the A/B */
const CULL = q.get('cull') !== '0';
/** ?pick=0: on the ladder, no one's level picked (the shot tools put each at a level of their choosing) */
const PICK = q.get('pick') !== '0';
const note = document.getElementById('pg-note')!;
const canvas = document.getElementById('pg-view') as HTMLCanvasElement;
const PANEL = q.get('panel') !== '0';
if (!PANEL) document.body.classList.add('no-panel');

// ---- the settings: the panel's, kept in this browser; the URL's win
export const LEVELS: (BodyLevel | 'ladder')[] = ['ladder', 'editor', 'close', 'near', 'middle', 'far'];
export const PRESET_NAMES: PresetName[] = ['low', 'medium', 'high', 'ultra'];
export interface Settings {
  /** level: 'ladder' the six levels by the screen (src/human/ladder.ts), or one body level for everyone */
  walkers: number; pairs: number; level: BodyLevel | 'ladder'; seed: number; jewellery: boolean;
  /** the preset whose caps the ladder keeps (Quality.humanLadder), and each person's level shown over them */
  preset: PresetName; showLevels: boolean;
  paused: boolean; speed: number; steer: boolean; clear: number; shadows: boolean; faceLife: boolean;
  camera: 'free' | 'follow'; from: 'behind' | 'front' | 'left' | 'right' | 'face';
  /** the wind here: the one wind's speed (m/s) and the side it comes from (src/core/wind.ts); still air at first */
  wind: number; windFrom: number;
}
const DEFAULTS: Settings = {
  walkers: 4, pairs: 1, level: 'ladder', seed: 7, jewellery: true, preset: 'high', showLevels: false, paused: false, speed: 1, steer: true, clear: 0.85,
  shadows: true, faceLife: true, camera: 'free', from: 'behind', wind: 0, windFrom: 215,
};
const KEEP = 'clay.streetLife.v1';
function loadSettings(): Settings {
  let kept: Partial<Settings> = {};
  if (PANEL) try { kept = JSON.parse(localStorage.getItem(KEEP) ?? '{}') as Partial<Settings>; } catch { /* none */ }
  const st: Settings = { ...DEFAULTS, ...kept };
  if (q.has('people')) {
    // (the old rule: every third person stands, in twos at the spots)
    const n = Math.max(0, Math.min(MAX_WALKERS + 2 * PAIR_SPOTS.length, Number(q.get('people'))));
    let standing = 0;
    for (let i = 0; i < n; i++) if (i % 3 === 2) standing++;
    st.pairs = Math.min(PAIR_SPOTS.length, Math.floor(standing / 2));
    st.walkers = n - st.pairs * 2;
  }
  if (q.has('level') && LEVELS.includes(q.get('level') as BodyLevel)) st.level = q.get('level') as BodyLevel;
  if (q.has('q') && PRESET_NAMES.includes(q.get('q') as PresetName)) st.preset = q.get('q') as PresetName;
  if (q.has('seed')) st.seed = Number(q.get('seed')) || DEFAULTS.seed;
  if (!PANEL) { st.paused = false; st.speed = 1; st.camera = 'free'; }
  return st;
}
/** where the pairs stand (x, z for each of the two) */
const PAIR_SPOTS: [[number, number], [number, number]][] = [
  [[-2.2, 3.2], [-1.3, 2.6]], [[2.6, -3], [3.3, -2.2]], [[-5, -4], [-4.2, -4.8]],
  [[5.6, 3.0], [6.3, 3.7]], [[-6.4, 1.6], [-6.5, 2.6]], [[0.6, -6.6], [1.5, -6.9]],
];
// (Adam, 13 Dec 2026: 19, 30, 60 people and more; was 30 walkers and 40 people)
export const MAX_WALKERS = 120;
export const MAX_PAIRS = PAIR_SPOTS.length;
const S = loadSettings();
/** the preset's caps a level (Quality.humanLadder, with the URL's qset) */
function capsOf(preset: PresetName): readonly number[] {
  return getQuality(new URLSearchParams({ q: preset, ...(q.get('qset') ? { qset: q.get('qset')! } : {}) })).humanLadder;
}
const ladder = new Ladder(capsOf(S.preset));
/** the preset's distances for the levels (Quality.humanLineScale: each level's line divided by it), unless the URL's
 *  ?linescale= sets them (the A/B) */
function linesOf(preset: PresetName): number {
  return q.get('linescale') ? Number(q.get('linescale')) || 1 : getQuality(new URLSearchParams({ q: preset, ...(q.get('qset') ? { qset: q.get('qset')! } : {}) })).humanLineScale;
}
LINES.scale = linesOf(S.preset);
// (the one wind, src/core/wind.ts: still here unless the panel sets it; Kobina, 7 Dec 2026: "turn wind off")
setWind({ speed: S.wind, from: S.windFrom });

function rng(s: number) { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let rnd = rng(S.seed);
const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
const between = (a: number, b: number) => a + (b - a) * rnd();

// ---- the place: a paved plaza with a road along one side, under the afternoon sun
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb6c9);
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
pm.dispose();
scene.environmentIntensity = 0.35;
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.position.set(8, 14, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 40 });
sun.shadow.camera.updateProjectionMatrix();
const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x8a7a66, 0.6);
scene.add(sun, sun.target, hemi);
const paving = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x8d877d, roughness: 0.92 }));
paving.rotation.x = -Math.PI / 2;
paving.receiveShadow = true;
const road = new THREE.Mesh(new THREE.PlaneGeometry(40, 7), new THREE.MeshStandardMaterial({ color: 0x3e3c3a, roughness: 0.95 }));
road.rotation.x = -Math.PI / 2;
road.position.set(0, 0.002, -15.5);
road.receiveShadow = true;
const kerb = new THREE.Mesh(new THREE.BoxGeometry(40, 0.15, 0.25), new THREE.MeshStandardMaterial({ color: 0xb9b3a7, roughness: 0.85 }));
kerb.position.set(0, 0.075, -11.9);
kerb.castShadow = kerb.receiveShadow = true;
scene.add(paving, road, kerb);

const camera = new THREE.PerspectiveCamera(39.6, 1, 0.05, 200);
camera.position.set(0, 1.7, 9);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.1, 0);
controls.update();

// ---- the people's DNAs: an archetype variant by its share, its age range, its sex, its face blend drawn again
const MEN_HAIR = ['curly-top-fade', 'buzz-cut', 'crew-cut', 'high-top-fade', 'waves-360', 'twists-fade', 'afro-taper', 'short-locs-fade', 'braided-fade', 'twa'];
const WOMEN_HAIR = ['afro-puff', 'box-braids', 'twist-out', 'silk-press', 'bantu-knots', 'feed-in-cornrows', 'long-locs', 'tapered-natural', 'curly-afro', 'loc-bob', 'long-twists', 'two-puffs'];

function outfitFor(lib: readonly LibraryGarment[], man: boolean): { id: string; slot: string }[] {
  const mine = (g: LibraryGarment) => g.ageBands.includes('adult') && g.qa !== 'fail' && !g.placed &&
    (man ? /\/(men|unisex)-/.test(g.id) : /\/(women|unisex)-/.test(g.id));
  const of = (cats: string[]) => lib.filter((g) => mine(g) && cats.includes(g.category));
  const wear = (g: LibraryGarment | undefined) => (g ? [{ id: g.id, slot: g.layer }] : []);
  // (the placed shoes, the window's: a man's from the unisex and the men's cuts, a woman's from any but the police's)
  const shoes = lib.filter((g) => !!g.placed && g.ageBands.includes('adult') && !/police/.test(g.id) && (man ? g.placed.cut !== 'women' : true));
  if (!man && rnd() < 0.35) { const d = of(['dress']); if (d.length) return [...wear(pick(d)), ...wear(shoes.length ? pick(shoes) : undefined)]; }
  return [
    ...wear(pick(of(['top.shortSleeve', 'top.longSleeve', 'top.sleeveless']))),
    ...wear(pick(of(man ? ['bottom.trousers', 'bottom.shorts'] : ['bottom.trousers', 'bottom.skirt', 'bottom.shorts']))),
    ...wear(shoes.length ? pick(shoes) : undefined),
  ];
}

/** the jewellery worn (the window's Jewellery tab's pieces): a woman's earrings, a chain, a ring, now and then a
 *  bracelet; gold mostly, silver or white gold else */
function jewelleryFor(pieces: readonly JewelIndexEntry[], man: boolean): WornJewel[] {
  const of = (kind: JewelKind, spot: Spot) => pieces.filter((p) => p.kind === kind && p.wear.includes(spot));
  const metal = (rnd() < 0.7 ? METALS[0] : pick(METALS.filter((m) => m.id === 'silver' || m.id === 'white'))).rgb;
  const out: WornJewel[] = [];
  const ears = [...of('earring', 'lobe'), ...of('stud', 'lobe')];
  if (!man && ears.length && rnd() < 0.75) { const e = pick(ears).id; out.push({ place: 'lobe.L', piece: e, metal }, { place: 'lobe.R', piece: e, metal }); }
  const chains = of('chain', 'neck');
  if (chains.length && rnd() < (man ? 0.3 : 0.45)) out.push({ place: 'neck', piece: pick(chains).id, metal });
  const rings = of('ring', 'finger');
  if (rings.length && rnd() < (man ? 0.35 : 0.5)) out.push({ place: pick(['ring.L', 'middle.R', 'index.R']), piece: pick(rings).id, metal });
  const bracelets = of('bracelet', 'wrist');
  if (!man && bracelets.length && rnd() < 0.2) out.push({ place: 'wrist.L', piece: pick(bracelets).id, metal });
  return out;
}

function personDna(variants: readonly Variant[], lib: readonly LibraryGarment[], pieces: readonly JewelIndexEntry[]): HumanDNA {
  const adults = variants.filter((v) => v.band === 'adult' || v.band === 'older');
  let r = rnd() * adults.reduce((s, v) => s + v.weight, 0), v = adults[0];
  for (const x of adults) { r -= x.weight; if (r <= 0) { v = x; break; } }
  // (the window's New: the default DNA, then the variant's body and face; the variants carry only those)
  const d: HumanDNA = { ...structuredClone(DNA_DEFAULT), ...structuredClone(v.dna) };
  const man = v.sex === 'm';
  d.name = `${v.id} ${Math.floor(rnd() * 1000)}`;
  d.body.age = Math.round(between(v.ages[0], Math.min(v.ages[1], 72)));
  d.body.sex = man ? between(0.9, 1) : between(0, 0.1);
  for (const k of ['height', 'weight', 'muscle', 'bodyFat'] as const) d.body[k] = Math.min(0.85, Math.max(0.15, d.body[k] + between(-0.15, 0.15)));
  const w = d.face.presetBlend.map(() => rnd() ** 2), sum = w.reduce((s, x) => s + x, 0) || 1;
  d.face.presetBlend = d.face.presetBlend.map((p, i) => ({ ...p, weight: +(w[i] / sum).toFixed(3) }));
  d.skin = { ...d.skin, melanin: between(0.62, 0.92), hemoglobin: between(0.4, 0.6) };
  d.hair = { ...d.hair, slot: '', style: pick(man ? MEN_HAIR : WOMEN_HAIR) };
  d.wardrobe = withJewellery(outfitFor(lib, man), S.jewellery ? jewelleryFor(pieces, man) : []);
  return d;
}

// ---- what each person does: walk round the plaza on a circle, stepping aside round whoever is in the way, or stand
// with another and talk, the two taking turns (one talks, the other listens), each clip followed by another
/** a walker: its circle (`r` its radius, `a` where on it, `dir` which way round), how far it has stepped off it (`off`,
 *  m, + outward), the way it faces (`heading`, radians about +y), the clip's travel last frame (`lastZ`) and its walk
 *  (`gait`, the clip it goes back to when let go) */
/** (`latV`: its rate aside now, m/s) */
/** (`slot`: its slot in the walkers' kernel, -1 none; `sp`: its clip's speed now, 0 standing; `vd`, `vt`, `vSet`: its
 *  travel and walking time so far, until its pace has been told to the kernel) */
interface Walker {
  h: Human; kind: 'walk'; r: number; a: number; dir: 1 | -1; lastZ: number; off: number; heading: number; held: string | null; gait: string; latV: number;
  slot: number; sp: number; vd: number; vt: number; vSet: boolean;
}
/** a stander: the clip on now and its length (s), the one it talks with (null: alone), whether it is talking and for
 *  how many more clips */
interface Stander { h: Human; kind: 'stand'; clip: string; len: number; mate: Stander | null; talking: boolean; turns: number; held: string | null }
/** (`held`: the panel's clip, played over and over, the person taken out of the street's life until let go) */
export type Person = Walker | Stander;
const people: Person[] = [];
/** the pairs, by their spot (PAIR_SPOTS' order) */
const pairs: [Stander, Stander][] = [];
const state = { ready: false, spawned: 0, failed: [] as string[], spawnMs: [] as number[], makeMs: [] as Record<string, number>[], making: '' };

/** the clips a stander moves through: the talker's, the listener's, one alone's; each faded into the next over BLEND s.
 *  Left out: listen, idleCrossed, idlePockets and idleHip. Clay's clips are on the people skeleton (no fingers), so a
 *  body's fingers stay at its rest and those four show flat, spread hands where the clip means a grip or a rest: wrists
 *  crossed in front, hands out beside crossed arms, hands flat on the front of the thighs, a hand floating by the hip
 *  (cl2 sheets, 7 Dec). */
const TALK = ['talk', 'talk2'];
const LISTEN = ['idle', 'idleShift'];
const ALONE = ['idle', 'idleShift'];
const BLEND = 0.5;
/** a walker keeps S.clear (m) from anyone in its way, looks this far ahead round its circle (m), steps aside at most
 *  this fast (m/s), turns at this rate (1/s), and keeps at least this far (m) from the plaza's middle and at most OUTER
 *  (m) off its circle */
const AHEAD = 3, SIDE_SPEED = 0.8, TURN_RATE = 6, INNER = 1.5, OUTER = 2.5;
/** (how fast its rate aside may change, m/s²; how far ahead it looks for one coming the other way, m, the two closing
 *  at twice a walk; how far behind it one beside it still counts, m) */
const SIDE_ACCEL = 4, AHEAD_MEET = 4, BEHIND = 0.6;

/** ?walk=rust|ts|old: the walkers stepped by CrowdWalk (apps/sandbox/crowdWalk.ts: no two bodies ever closer than
 *  0.6 m; slowing, stopping, waiting and giving way), in Rust (wasm/accra-crowd's walk.rs, the default) or in its
 *  TypeScript twin, or by walk() below as before 14 Dec 2026 (Kobina: "also people walk through other people"), for
 *  the A/B. If the wasm fails to load, walk() */
const WALK = (['rust', 'ts', 'old'].includes(q.get('walk') ?? '') ? q.get('walk') : 'rust') as 'rust' | 'ts' | 'old';
/** the kernel's room: walkers, and rows a frame (everyone) */
const WALK_CAP = 512;
let walkK: WalkKernel | null = null;
const walkReady: Promise<void> = WALK === 'old' ? Promise.resolve() : makeWalkKernel(WALK, WALK_CAP)
  .then((k) => { walkK = k; })
  .catch((e: unknown) => { console.warn(`walkers' kernel: ${e instanceof Error ? e.message : String(e)}; walk() steps them`); });

/** the walking's main-thread ms the last 240 frames (walk() or crowdStep, the rigs' updates not counted): the A/B's, read
 *  by tools/human/walk_look.mjs as window.__walkMs */
const walkMs: number[] = [];
Object.assign(window, { __walkMs: walkMs });

/** a walk's pace at its clip's full speed (m/s) before its travel shows it: a stride a cycle, the body's legs taken as
 *  its height over 1.75 m (crowdStep tells the kernel the real one after half a second of walking) */
function gaitV(name: string, h: Human): number {
  const k = kitNow, c = k?.clips.clips.find((x) => x.name === name);
  return k && c ? (c.stride / c.len) * k.clips.fps * (h.statureM / 1.75) : 1.2;
}

/** the frame's walkers stepped by the kernel, once every rig has moved (their travel is their clip's this frame): the
 *  rows in the people's order (a walker its slot, travel and whether it is held; anyone else where they stand), one
 *  step, then each walker put where it says, its clip switched (an idle when it stands, its walk again when it goes) or
 *  its clip's speed set to its pace (the stride slows with it: the feet stay planted) */
function crowdStep(dt: number): void {
  const K = walkK!, rows = K.rows();
  let n = 0;
  for (const p of people) {
    if (n >= WALK_CAP) break;
    const b = n * ROW;
    if (p.kind === 'walk' && p.slot >= 0) {
      const z = p.h.root[2], d = z - p.lastZ;
      p.lastZ = z;
      // (its pace at full speed, from its travel over its first half second of walking)
      if (!p.held && !p.vSet && p.sp > 0 && d >= 0 && d < 1) {
        p.vd += d; p.vt += dt * p.sp;
        if (p.vt >= 0.5) { K.setV(p.slot, p.vd / p.vt); p.vSet = true; }
      }
      rows[b] = WALKER; rows[b + 1] = p.slot; rows[b + 2] = d; rows[b + 3] = p.held ? 1 : 0;
    } else {
      const o = p.h.object.position;
      rows[b] = OTHER; rows[b + 1] = o.x; rows[b + 2] = o.z; rows[b + 3] = 0;
    }
    n++;
  }
  K.step(n, dt, S.clear, S.steer);
  const out = K.out();
  for (const p of people) {
    if (p.kind !== 'walk' || p.slot < 0 || p.held) continue;
    const o = p.slot * OUT, clip = out[o + 4], sp = out[o + 3];
    p.h.object.position.set(out[o], 0, out[o + 1]);
    p.h.object.rotation.y = out[o + 2];
    if (clip === CLIP_STAND) { p.h.play(ALONE[p.slot & 1], { blendIn: 0.35, loop: true }); p.sp = 0; }
    else if (clip === CLIP_GO) { p.h.play(p.gait, { blendIn: 0.3, speed: sp }); p.sp = sp; }
    else if (p.sp > 0 && Math.abs(sp - p.sp) > 0.01) { p.h.rig?.anim.setSpeed(sp); p.sp = sp; }
  }
}

function clipLen(name: string): number {
  const k = kitNow, c = k?.clips.clips.find((x) => x.name === name);
  return k && c ? c.len / k.clips.fps : 1;
}

/** a stander's next clip: from its set by its part now, never the one it has just played; the lips talk while it talks */
function nextClip(p: Stander): void {
  const set = p.mate ? (p.talking ? TALK : LISTEN) : ALONE;
  const others = set.filter((c) => c !== p.clip);
  p.clip = pick(others.length ? others : set);
  p.len = clipLen(p.clip);
  p.h.play(p.clip, { blendIn: BLEND, loop: false });
  p.h.setFace({ clip: p.talking ? 'talk' : 'none' });
}

/** a stander at the end of its clip: the next one; a talker whose turn is over hands it to its mate, whose mouth
 *  starts at once while its body finishes the clip it is in (a clip cut short reads as a twitch), so that clip
 *  counts as one of its turns */
function standOn(p: Stander): void {
  if (p.held) return;
  const s = p.h.rig?.anim.state();
  if (!s || s.t < p.len - BLEND) return;
  if (p.talking && p.mate && !p.mate.held && --p.turns <= 0) {
    p.talking = false;
    p.mate.talking = true;
    p.mate.turns = 2 + Math.floor(rnd() * 2);
    p.mate.h.setFace({ clip: 'talk' });
  }
  nextClip(p);
}

/** a walker put where it is on its circle, stepped `off` from it, facing its heading */
function place(p: Walker): void {
  const o = p.h.object, R = p.r + p.off;
  o.position.set(Math.cos(p.a) * R, 0, Math.sin(p.a) * R);
  o.rotation.y = p.heading;
}

/** the lanes beside a walker's way that others block: [from, to] pairs of offsets from its circle (m), CLEAR either side
 *  of each one in its way (walk's scratch) */
const blocked: number[] = [];
function laneFree(x: number, lo: number, hi: number): boolean {
  if (x < lo || x > hi) return false;
  for (let k = 0; k < blocked.length; k += 2) if (x > blocked[k] && x < blocked[k + 1]) return false;
  return true;
}
/** whether going from `off` to `to` crosses a lane another blocks (not one it is in now: it is leaving that) */
function laneCrossed(off: number, to: number): boolean {
  const l = Math.min(off, to), h = Math.max(off, to);
  for (let k = 0; k < blocked.length; k += 2) if (blocked[k] < h && blocked[k + 1] > l && !(off > blocked[k] && off < blocked[k + 1])) return true;
  return false;
}

/** a walker's frame: on along its circle by the clip's own travel (the feet stay planted), stepped aside off its circle
 *  to a lane nobody in its way blocks, and back onto the circle once that is free, turned toward where it is going.
 *  Everyone within AHEAD round its circle (AHEAD_MEET for one coming the other way) blocks CLEAR either side of where
 *  they are; it keeps to its circle if that lane is free and the way back crosses no one, else to its lane now if
 *  free, else to the nearest free edge (on its way's own side when level, so two meeting head on take opposite
 *  sides). Each walker looks at everyone (40 at most: 1,560 pairs, a few µs).
 *  8 Dec 2026: it chose a side afresh each frame, and with two in its way, or one straight ahead, it chose the other
 *  side every other frame and zig-zagged 60° a frame, the shake Kobina saw. And it measured "ahead" and "beside" along
 *  a straight line from where it was: on a circle of 10 m one 4 m ahead on the same circle read as 0.8 m inward, so
 *  two meeting each stepped outward, into each other (fc/sim.mjs: 80 close passes a thousand pair-frames, now 11) */
//  14 Dec 2026: the walk before CrowdWalk, kept for ?walk=old (and for any walker the kernel has no slot for)
function walk(p: Walker, dt: number): void {
  const z = p.h.root[2], d = z - p.lastZ;
  p.lastZ = z;
  const ca = Math.cos(p.a), sa = Math.sin(p.a);
  // (along the way, and out from the middle)
  const tx = -sa * p.dir, tz = ca * p.dir;
  const CLEAR = S.clear, R = p.r + p.off, lo = INNER - p.r, hi = OUTER;
  let want = 0;
  if (S.steer) {
    blocked.length = 0;
    for (const q of people) {
      if (q === p) continue;
      // (round the circle: how far ahead along it, and how far out from it)
      const qx = q.h.object.position.x, qz = q.h.object.position.z, da = Math.atan2(qz, qx) - p.a;
      const ahead = Math.atan2(Math.sin(da), Math.cos(da)) * p.dir * R;
      if (ahead <= -BEHIND || ahead >= (q.kind === 'walk' && q.dir !== p.dir ? AHEAD_MEET : AHEAD)) continue;
      const at = p.off + Math.hypot(qx, qz) - R;
      blocked.push(at - CLEAR, at + CLEAR);
    }
    if (laneFree(0, lo, hi) && !laneCrossed(p.off, 0)) want = 0;
    else if (laneFree(p.off, lo, hi)) want = p.off;
    else {
      // (the nearest free edge of a blocked lane, or a limit; on its way's own side when level)
      let best = p.off, far = Infinity;
      for (let k = 0; k <= blocked.length + 1; k++) {
        const x = k < blocked.length ? blocked[k] + (k % 2 ? 1e-3 : -1e-3) : k === blocked.length ? lo : hi;
        if (!laneFree(x, lo, hi)) continue;
        const dist = Math.abs(x - p.off) + (Math.sign(x - p.off) === p.dir ? 0 : 0.05);
        if (dist < far) { far = dist; best = x; }
      }
      want = best;
    }
  }
  want = Math.max(lo, Math.min(hi, want));
  // (toward where it wants to be, at most SIDE_SPEED, its rate changed by SIDE_ACCEL at most; slowing to stop there)
  const gap = want - p.off, to = Math.sign(gap) * Math.min(SIDE_SPEED, Math.abs(gap) / Math.max(dt, 1e-3), Math.sqrt(2 * SIDE_ACCEL * Math.abs(gap)));
  p.latV += Math.max(-SIDE_ACCEL * dt, Math.min(SIDE_ACCEL * dt, to - p.latV));
  const lat = p.latV * dt;
  p.off += lat;
  const fwd = d > 0 && d < 1 ? d : 0;
  p.a += (fwd / (p.r + p.off)) * p.dir;
  // (facing the way it moves: along the circle, and aside while it steps)
  if (fwd > 1e-4) {
    const h = Math.atan2(tx * fwd + ca * lat, tz * fwd + sa * lat);
    const e = Math.atan2(Math.sin(h - p.heading), Math.cos(h - p.heading));
    p.heading += e * Math.min(1, TURN_RATE * dt);
  }
  place(p);
}

let kitNow: HumanKit | null = null;
let variants: Variant[] = [], pieces: JewelIndexEntry[] = [];

// ---- the crowd, made to the settings a person at a time: more or fewer walkers and pairs as the panel asks; a new
// seed, level or jewellery makes everyone again (a person is made once: its level, its DNA and its pieces are fixed)
/** what the people there now were made with */
let made = { seed: S.seed, level: S.level, jewellery: S.jewellery };
/** bumped when everyone is to be made again: a person still being made for the old crowd is thrown away */
let gen = 0;
let busy = false, again = false;

function walkerCount(): number { let n = 0; for (const p of people) if (p.kind === 'walk') n++; return n; }
function lastWalker(): Walker | null {
  for (let i = people.length - 1; i >= 0; i--) { const p = people[i]; if (p.kind === 'walk') return p; }
  return null;
}

/** a person taken away */
function drop(p: Person): void {
  const i = people.indexOf(p);
  if (i >= 0) people.splice(i, 1);
  if (p.kind === 'walk' && p.slot >= 0) { walkK?.remove(p.slot); p.slot = -1; }
  if (sel === p) select(null);
  p.h.dispose();
}

/** the ladder's level for one about to stand at (x, z): its height on the screen there, within the caps as counted at
 *  the last pick (and those made since) */
function levelAt(x: number, z: number): number {
  camera.updateMatrixWorld();
  const H = renderer.getDrawingBufferSize(_size).y || canvas.clientHeight || 720;
  const d = Math.max(0.3, Math.hypot(x - camera.position.x, 0.85 - camera.position.y, z - camera.position.z));
  const px = (1.7 * H) / (2 * Math.tan((camera.fov * Math.PI) / 360) * d);
  let l = levelForPx(px, HIDDEN_LEVEL);
  while (l < HIDDEN_LEVEL && ladder.counts[l] >= (ladder.caps[l] ?? Infinity)) l++;
  ladder.counts[l]++;
  return l;
}
const _size = new THREE.Vector2();

/** a person made from a new DNA, put in the scene; null if it failed or the crowd was remade meanwhile */
async function make(at: [number, number] = [0, 0]): Promise<Human | null> {
  const k = kitNow!, g = gen;
  const dna = personDna(variants, k.library, pieces);
  state.making = `${dna.name} (${dna.wardrobe?.map((w) => w.id.split('/').pop()).join(', ')})`;
  note.textContent = `Making ${state.making}…`;
  bump();
  const t0 = performance.now();
  let h: Human;
  const lv = made.level === 'ladder' ? { ladder: levelAt(at[0], at[1]) } : { level: made.level };
  MAP_LEVELS.on = mapLevelsOn();
  picturesSet();
  hairKeepSet();
  smallShadowsSet();
  twinsSet();
  try { h = await k.spawn(dna, { ...lv, finish: FINISH, finishTs: FINISH_TS, rigTs: RIG_TS, faceTs: FACE_TS, clothesTs: CLOTHES_TS, gpuSkin: gpuSkinOn(), gpuSkinNear: gpuSkinNearOn(), sharedFar: sharedFarAfter(), warmSwitch: q.get('warm') !== '0', switchThere: SWITCH_THERE, levelRuns: LEVEL_RUNS, ...(CLOTH ? { cloth: CLOTH } : {}) }); } catch (e) {
    state.failed.push(`${dna.name}: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
  if (g !== gen) { h.dispose(); return null; }
  state.spawnMs.push(performance.now() - t0);
  state.makeMs.push({ ...h.makeMs });
  scene.add(h.object);
  h.light([sun], hemi);
  // (idle life: blinks, glances, breath)
  h.setFace({ idle: S.faceLife });
  return h;
}

async function addWalker(): Promise<boolean> {
  await walkReady;
  // (its place drawn first: the ladder's level is its height on the screen there)
  // (the ring widens with the crowd, so 60 walkers have room as 19 do; the gait drawn before the person is made, so
  // the seed's crowd is the same however many are made at once)
  const a = between(0, Math.PI * 2), dir = rnd() < 0.5 ? 1 : -1, r = between(3, 9 + Math.max(0, S.walkers - 30) * 0.12), gaitAt = rnd();
  const h = await make([Math.cos(a) * r, Math.sin(a) * r]);
  if (!h) return false;
  const man = h.dna.body.sex > 0.5;
  const gaits = man ? ['walk', 'walkStroll', 'walkBrisk'] : ['walkF', 'walkFQuick', 'walkStroll'];
  // (facing along the circle: the body walks along its own +Z)
  const p: Walker = {
    h, kind: 'walk', r, a, dir, lastZ: 0, off: 0, heading: Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), held: null, gait: '', latV: 0,
    slot: -1, sp: 1, vd: 0, vt: 0, vSet: false,
  };
  p.gait = gaits[Math.min(gaits.length - 1, Math.floor(gaitAt * gaits.length))];
  h.play(p.gait, { blendIn: 0 });
  // (the kernel's: on round its circle from there until clear of everyone)
  p.slot = walkK ? walkK.add(r, a, dir, gaitV(p.gait, h)) : -1;
  if (p.slot >= 0) {
    const out = walkK!.out(), o = p.slot * OUT;
    h.object.position.set(out[o], 0, out[o + 1]);
    h.object.rotation.y = out[o + 2];
  } else place(p);
  p.lastZ = h.root[2];
  people.push(p);
  return true;
}

/** two standing at the next spot, facing each other, the first talking for a clip or two, the other listening */
async function addPair(): Promise<boolean> {
  const spot = PAIR_SPOTS[pairs.length];
  const A = await make(spot[0]);
  if (!A) return false;
  const B = await make(spot[1]);
  if (!B) { A.dispose(); return false; }
  const [[ax, az], [bx, bz]] = spot;
  A.object.position.set(ax, 0, az);
  B.object.position.set(bx, 0, bz);
  A.object.rotation.y = Math.atan2(bx - ax, bz - az);
  B.object.rotation.y = Math.atan2(ax - bx, az - bz);
  const a: Stander = { h: A, kind: 'stand', clip: '', len: 1, mate: null, talking: true, turns: 1 + Math.floor(rnd() * 2), held: null };
  const b: Stander = { h: B, kind: 'stand', clip: '', len: 1, mate: a, talking: false, turns: 0, held: null };
  a.mate = b;
  people.push(a, b);
  pairs.push([a, b]);
  nextClip(a);
  nextClip(b);
  return true;
}

/** the crowd brought to the settings: one at a time (a call while one runs asks it to look again when done) */
async function sync(): Promise<void> {
  if (!kitNow) return;
  if (busy) { again = true; return; }
  busy = true;
  state.ready = false;
  try {
    do {
      again = false;
      if (S.seed !== made.seed || S.level !== made.level || S.jewellery !== made.jewellery) {
        gen++;
        for (const p of [...people]) drop(p);
        pairs.length = 0;
        made = { seed: S.seed, level: S.level, jewellery: S.jewellery };
        rnd = rng(S.seed);
        state.spawnMs.length = 0;
        state.makeMs.length = 0;
        state.failed.length = 0;
      }
      for (let n = walkerCount(); n > S.walkers; n--) drop(lastWalker()!);
      while (pairs.length > S.pairs) { const [a, b] = pairs.pop()!; drop(a); drop(b); }
      // (walkers and pairs in turn, so the plaza fills evenly; a person that fails stops it: no spawning in a loop.
      // Adam, 13 Dec 2026: as many made at once as the kit's pools have workers (kit.makeAtOnce), each its own worker's,
      // not one after another; one pair at a time, as a pair takes the next spot)
      const atOnce = kitNow.makeAtOnce, running = new Set<Promise<void>>();
      let pendW = 0, pendP = 0, failed = false;
      while (!again && !failed) {
        const n = walkerCount() + pendW, moreW = n < S.walkers, moreP = pairs.length + pendP < Math.min(S.pairs, MAX_PAIRS);
        if (!moreW && !moreP) break;
        const pair = moreP && pendP === 0 && (!moreW || n >= 2 * (pairs.length + 1));
        if (running.size >= atOnce || (!pair && !moreW)) { if (!running.size) break; await Promise.race(running); continue; }
        if (pair) pendP++; else pendW++;
        const job: Promise<void> = (pair ? addPair() : addWalker()).then((ok) => {
          if (!ok) failed = true;
          state.spawned = people.length;
          bump();
        }).finally(() => { if (pair) pendP--; else pendW--; running.delete(job); });
        running.add(job);
      }
      await Promise.all(running);
    } while (again);
  } finally {
    busy = false;
    state.making = '';
    state.ready = true;
    if (PANEL) note.textContent = '';
    bump();
  }
}

/** the far crowd in four draws (src/human/farBatch.ts): the most people its batches hold, as the preset's
 *  Quality.humanFarBatch has it; ?farbatch=0|1 over it (1: the preset's), or ?farbatch=<people>, for the A/B. Made once,
 *  with the kit */
const farBatchPeople = (): number => {
  const v = q.get('farbatch'), preset = getQuality(new URLSearchParams({ q: S.preset, ...(q.get('qset') ? { qset: q.get('qset')! } : {}) })).humanFarBatch;
  return v === null ? preset : v === '1' ? (preset || 400) : Number(v) || 0;
};
async function main(): Promise<void> {
  note.textContent = 'Loading the kit (the topology, the garments, the clips)…';
  // (?pool=<n>: the most workers the bodies, and the clothes, share (Adam's pool, src/human/pool.ts); ?pool=0 each
  // person its own workers, as before 13 Dec 2026, for the A/B)
  const kit = await HumanKit.load({ ...(q.has('pool') ? { pool: Number(q.get('pool')) } : {}), rigPool: RIG_TS ? 0 : rigPoolOf(), rigPoolCheck: RIG_POOL_CHECK });
  const arch = await fetch(new URL('archetypes.json', kit.packUrl)).then((r) => r.json() as Promise<{ variants: Variant[] }>);
  variants = arch.variants;
  pieces = await fetch(inPack('index.json')).then((r) => (r.ok ? (r.json() as Promise<JewelIndex>) : { version: 1 as const, pieces: [] })).then((x) => x.pieces);
  kitNow = kit;
  // (a switch to the GPU's skinning has its programs made here first: spawn.ts warmGpu)
  kit.drawnBy(renderer, scene, camera);
  sun.castShadow = S.shadows;
  // (its programs made before anyone is drawn by it, with the sun's shadow as it is)
  const fbPeople = farBatchPeople();
  if (fbPeople > 0) await kit.useFarBatch(fbPeople, Math.min(128, 32 + (fbPeople >> 2)));
  bump();
  await sync();
}

// ---- the settings changed by the panel (kept in this browser), the person picked, a person held to a clip
/** the panel's news: a change it shows (`ver`), the read-out's numbers (`statVer`) */
let ver = 0, statVer = 0;
const subs = new Set<() => void>(), statSubs = new Set<() => void>();
function bump(): void { ver++; for (const f of subs) f(); }

function set(patch: Partial<Settings>): void {
  Object.assign(S, patch);
  if (PANEL) try { localStorage.setItem(KEEP, JSON.stringify(S)); } catch { /* a private window: not kept */ }
  if (S.seed !== made.seed || S.level !== made.level || S.jewellery !== made.jewellery) gen++;
  if ('walkers' in patch || 'pairs' in patch || 'seed' in patch || 'level' in patch || 'jewellery' in patch) void sync();
  if ('shadows' in patch) sun.castShadow = S.shadows;
  if ('preset' in patch) { ladder.caps = capsOf(S.preset); LINES.scale = linesOf(S.preset); }
  if ('showLevels' in patch && !S.showLevels) tags.replaceChildren();
  if ('faceLife' in patch) for (const p of people) p.h.setFace({ idle: S.faceLife });
  if ('wind' in patch || 'windFrom' in patch) setWind({ speed: S.wind, from: S.windFrom });
  bump();
}

let sel: Person | null = null;
const marker = new THREE.Mesh(
  new THREE.RingGeometry(0.42, 0.5, 48),
  new THREE.MeshBasicMaterial({ color: 0xffb547, transparent: true, opacity: 0.9, depthWrite: false }),
);
marker.rotation.x = -Math.PI / 2;
marker.renderOrder = 1;
marker.visible = false;
scene.add(marker);
function select(p: Person | null): void {
  sel = p;
  marker.visible = !!p;
  bump();
}

/** a person held to a clip, over and over, out of the street's life (a walker stops where it is); null lets them go */
function hold(p: Person, clip: string | null): void {
  if (clip) {
    p.held = clip;
    p.h.play(clip, { blendIn: 0.3, loop: true });
    p.h.setFace({ clip: 'none' });
  } else {
    p.held = null;
    if (p.kind === 'walk') { p.h.play(p.gait, { blendIn: 0.3 }); p.lastZ = p.h.root[2]; p.sp = 1; }
    else nextClip(p);
  }
  bump();
}

/** the free camera back on the whole plaza, as the page opens */
function overview(): void {
  if (S.camera !== 'free') set({ camera: 'free' });
  camera.position.set(0, 1.7, 9);
  controls.target.set(0, 1.1, 0);
  controls.update();
}

/** the free camera put on a person, from where it looks now, 3.5 m off */
function goTo(p: Person): void {
  const o = p.h.object.position, d = camera.position.clone().sub(controls.target).setY(0);
  if (d.lengthSq() < 1e-6) d.set(0, 0, 1);
  d.normalize().multiplyScalar(3.5);
  controls.target.set(o.x, 1.1, o.z);
  camera.position.set(o.x + d.x, 1.6, o.z + d.z);
  controls.update();
}

// (a click on a person picks them: the nearest to the click of each one's line from feet to head on the screen, within
// a fifth of that line's length; a drag turns the camera and picks nothing; a click on no one lets the pick go)
const pa = new THREE.Vector3(), pb = new THREE.Vector3();
let downAt: [number, number] | null = null;
canvas.addEventListener('pointerdown', (e) => { downAt = e.button === 0 ? [e.clientX, e.clientY] : null; });
canvas.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  let best: Person | null = null, bestD = Infinity;
  for (const p of people) {
    const o = p.h.object;
    pa.set(0, 0.1, 0).applyMatrix4(o.matrixWorld).project(camera);
    pb.set(0, 1.7, 0).applyMatrix4(o.matrixWorld).project(camera);
    if (pa.z > 1 || pb.z > 1) continue;
    const ax = (pa.x + 1) * r.width / 2, ay = (1 - pa.y) * r.height / 2, bx = (pb.x + 1) * r.width / 2, by = (1 - pb.y) * r.height / 2;
    const vx = bx - ax, vy = by - ay, len2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / len2));
    const d = Math.hypot(x - (ax + vx * t), y - (ay + vy * t));
    if (d < Math.sqrt(len2) * 0.2 + 4 && d < bestD) { bestD = d; best = p; }
  }
  select(best);
});

/** the follow camera's places, in the person's own space (+z ahead, +x their left, +y up): where it stands and what it
 *  looks at */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const VIEWS: Record<Settings['from'], [THREE.Vector3, THREE.Vector3]> = {
  behind: [V(0, 1.7, -2.8), V(0, 1.2, 1)],
  front: [V(0, 1.6, 2.5), V(0, 1.1, 0)],
  left: [V(2.5, 1.5, 0.3), V(0, 1.1, 0)],
  right: [V(-2.5, 1.5, 0.3), V(0, 1.1, 0)],
  face: [V(0, 1.62, 0.75), V(0, 1.55, 0)],
};

// ---- the frame
const frames: number[] = [];
/** the main thread's ms each frame, the last 240: the people's update (their rigs, the walking, the workers' replies
 *  taken) and the render (beforeRender, three's render, afterRender). The profiler's (tools/human/street_bench.mjs) */
const cpuLog = { update: [] as number[], render: [] as number[] };
let last = performance.now(), cpu = 0, step = false;
/** the read-out's numbers (hud) */
const stats = { med: 0, p99: 0, fps: 0, cpu: 0, rig: 0, body: 0, clothes: 0, calls: 0, tris: 0, spawn: 0, seen: 0, levels: '' };
/** the camera carried with one person (`i`: its index in people, -1 none): placed at `at` and looking at `look`, both
 *  in the person's own space (+z ahead, +y up), so a walker is seen from the same side as it goes. The shot tools' (it
 *  wins over the panel's follow) */
const follow = { i: -1, at: new THREE.Vector3(0, 1.6, 2.5), look: new THREE.Vector3(0, 1.1, 0) };
/** the camera's view each frame, for the culling (made once) */
const seeing = crowdView(camera, sun);
/** the people's Humans, for the ladder's pick (refilled each frame, never made again) */
const humans: Human[] = [];
/** each person's level over their head (Show levels): a tag a person, placed each frame */
const tags = document.createElement('div');
tags.id = 'pg-levels';
Object.assign(tags.style, { position: 'fixed', inset: '0', pointerEvents: 'none', font: '600 11px/1 ui-monospace, Menlo, monospace' });
document.body.appendChild(tags);
const TAG_COLOURS = ['#ff5a5a', '#ff9f43', '#ffd84a', '#7bdc6a', '#5aa9ff', '#9a9a9a'];
const tagAt = new THREE.Vector3();
function showTags(w: number, h: number): void {
  const r = canvas.getBoundingClientRect();
  while (tags.children.length < people.length) {
    const t = document.createElement('span');
    Object.assign(t.style, { position: 'absolute', padding: '2px 4px', borderRadius: '3px', color: '#111', transform: 'translate(-50%, -100%)' });
    tags.appendChild(t);
  }
  for (let i = 0; i < tags.children.length; i++) {
    const t = tags.children[i] as HTMLElement, p = people[i];
    if (!p) { t.style.display = 'none'; continue; }
    const l = p.h.ladderLevel, o = p.h.object;
    tagAt.set(0, p.h.statureM + 0.12, 0).applyMatrix4(o.matrixWorld).project(camera);
    if (tagAt.z > 1 || !p.h.inView) { t.style.display = 'none'; continue; }
    t.style.display = '';
    t.style.left = `${r.left + ((tagAt.x + 1) * w) / 2}px`;
    t.style.top = `${r.top + ((1 - tagAt.y) * h) / 2}px`;
    const label = l < 0 ? p.h.level : `L${l}${p.h.ladderLow ? '-' : ''}${p.h.level !== levelBody(l) ? '…' : ''}`;
    if (t.textContent !== label) t.textContent = label;
    t.style.background = l < 0 ? '#ddd' : TAG_COLOURS[l];
  }
}
/** the body level a ladder level draws */
function levelBody(l: number): BodyLevel { return (['editor', 'close', 'near', 'middle', 'far', 'far'] as const)[l]; }
function frame(now: number): void {
  let dt = Math.min(0.1, (now - last) / 1000);
  frames.push(now - last);
  if (frames.length > 240) frames.shift();
  last = now;
  const w = canvas.clientWidth, h = canvas.clientHeight, pr = Math.min(2, devicePixelRatio || 1);
  if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
  const size = renderer.getSize(new THREE.Vector2());
  if (size.x !== w || size.y !== h) { renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); }
  const t0 = performance.now();
  // (held: nothing moves, but a step of a 60th of a second when asked)
  const run = !S.paused || step;
  dt = S.paused ? 1 / 60 : dt * S.speed;
  step = false;
  // (who the camera sees, or whose shadow it sees, from where it was last frame (the follow camera is placed after the
  // people move): nothing for the rest but their rigs)
  const view = CULL ? crowdView(camera, sun, seeing) : null;
  if (run) for (const p of people) p.h.see(view);
  // (each one's level by its height on the screen, the tallest first into the levels the caps leave: src/human/ladder.ts)
  if (run && PICK && made.level === 'ladder') {
    humans.length = 0;
    for (const p of people) humans.push(p.h);
    ladder.pick(humans, camera, h * pr, dt);
  }
  // (held, the ones not yet drawn posed once where they stand: a person is drawn with its first pose, spawn.ts make)
  if (!run) for (const p of people) if (p.h.waitingToShow) p.h.update(0);
  let wMs = 0;
  if (run) for (const p of people) {
    p.h.update(dt);
    if (p.held) { if (p.kind === 'walk' && !(walkK && p.slot >= 0)) p.lastZ = p.h.root[2]; }
    else if (p.kind === 'walk') { if (!walkK || p.slot < 0) { const w0 = performance.now(); walk(p, dt); wMs += performance.now() - w0; } }
    else standOn(p);
  }
  if (run && walkK) { const w0 = performance.now(); crowdStep(dt); wMs += performance.now() - w0; }
  if (run) { walkMs.push(wMs); if (walkMs.length > 240) walkMs.shift(); }
  const t1 = performance.now();
  const f = people[follow.i] ?? (S.camera === 'follow' ? sel : null);
  if (f) {
    const o = f.h.object, [at, look] = follow.i >= 0 ? [follow.at, follow.look] : VIEWS[S.from];
    o.updateMatrixWorld();
    camera.position.copy(at).applyMatrix4(o.matrixWorld);
    controls.target.copy(look).applyMatrix4(o.matrixWorld);
  }
  if (sel) marker.position.set(sel.h.object.position.x, 0.012, sel.h.object.position.z);
  controls.update();
  for (const p of people) p.h.beforeRender(camera);
  renderer.render(scene, camera);
  for (const p of people) p.h.afterRender();
  cpu = performance.now() - t0;
  if (S.showLevels) showTags(w, h);
  cpuLog.update.push(t1 - t0);
  cpuLog.render.push(cpu - (t1 - t0));
  if (cpuLog.update.length > 240) { cpuLog.update.shift(); cpuLog.render.shift(); }
  if (frames.length % 15 === 0) hud();
  requestAnimationFrame(frame);
}

/** how many at each ladder level, e.g. "L0 1 · L1 6 · L2 9" */
function levelCounts(): string {
  const n = new Array<number>(LEVEL_COUNT).fill(0);
  for (const p of people) if (p.h.ladderLevel >= 0) n[p.h.ladderLevel]++;
  return n.map((c, l) => (c ? `L${l} ${c}` : '')).filter(Boolean).join(' · ');
}

function hud(): void {
  const s = [...frames].sort((a, b) => a - b), med = s[Math.floor(s.length / 2)] ?? 0, p99 = s[Math.floor(s.length * 0.99)] ?? 0;
  const info = renderer.info.render, mean = (k: 'body' | 'clothes' | 'rig') => people.length ? people.reduce((a, p) => a + p.h.ms[k], 0) / people.length : 0;
  Object.assign(stats, {
    med, p99, fps: 1000 / Math.max(1e-3, med), cpu, rig: mean('rig') * people.length, body: mean('body'), clothes: mean('clothes'),
    calls: info.calls, tris: info.triangles, seen: people.reduce((a, p) => a + (p.h.inView ? 1 : 0), 0), levels: levelCounts(),
    spawn: state.spawnMs.length ? state.spawnMs.reduce((a, b) => a + b, 0) / state.spawnMs.length : 0,
  });
  statVer++;
  for (const fn of statSubs) fn();
  if (PANEL) return;
  note.textContent = [
    state.ready ? `${people.length} people, made by HumanKit.spawn (level ${made.level}${made.level === 'ladder' ? `, ${S.preset}` : ''}), ${stats.seen} in view` : note.textContent?.split('\n')[0] ?? '',
    made.level === 'ladder' ? `levels: ${stats.levels}` : '',
    `frame ${med.toFixed(1)} ms median, ${p99.toFixed(1)} ms p99 (${stats.fps.toFixed(0)} fps)`,
    `main thread ${cpu.toFixed(2)} ms: the rigs ${stats.rig.toFixed(2)} ms, the render's submission the rest`,
    `workers a person: body pose ${stats.body.toFixed(2)} ms, clothes ${stats.clothes.toFixed(2)} ms`,
    `draw calls ${info.calls}, triangles ${(info.triangles / 1000).toFixed(0)}k`,
    state.spawnMs.length ? `spawn ${Math.round(stats.spawn)} ms a person (median of ${state.spawnMs.length})` : '',
    ...state.failed.map((f) => `failed: ${f}`),
  ].filter(Boolean).join('\n');
}

// (the shot tools: one person spawned from a DNA at the origin, standing, for the side by side with the window)
async function spawnOne(dna: HumanDNA, level: BodyLevel = 'editor', clip = 'idle', o: SpawnOptions = {}): Promise<Human> {
  while (!kitNow) await new Promise((r) => setTimeout(r, 100));
  const h = await kitNow.spawn(dna, { level, ...o });
  scene.add(h.object);
  h.light([sun], hemi);
  h.play(clip, { blendIn: 0 });
  people.push({ h, kind: 'stand', clip, len: 1e9, mate: null, talking: false, turns: 0, held: clip });
  return h;
}

/** what the panel (street-panel.tsx) reads and calls */
export const street = {
  S, state, stats, people, pairs, VIEWS,
  get kit() { return kitNow; },
  get sel() { return sel; },
  get made() { return made; },
  get busy() { return busy; },
  set, select, hold, goTo, overview, sync,
  /** a DNA as the crowd makes them (the seed's draw: the shot tools') */
  dna(): HumanDNA { return personDna(variants, kitNow!.library, pieces); },
  step() { step = true; },
  /** the selected person's face (the window's Expr panel's: a preset at an intensity, the mouth's clip) */
  face(f: Partial<Face>) { if (sel) { sel.h.setFace(f); bump(); } },
  subscribe(fn: () => void) { subs.add(fn); return () => { subs.delete(fn); }; },
  version: () => ver,
  subscribeStats(fn: () => void) { statSubs.add(fn); return () => { statSubs.delete(fn); }; },
  statVersion: () => statVer,
};
Object.assign(window, { __street: { state, people, camera, controls, renderer, scene, spawnOne, follow, frames, cpuLog, THREE, street, ladder, FACE, get kit() { return kitNow; } } });
requestAnimationFrame(frame);
main().catch((e: unknown) => { note.textContent = `failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}`; console.error(e); });
if (PANEL) void import('./street-panel');
