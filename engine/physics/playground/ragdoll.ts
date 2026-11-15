// The ragdoll playground: the engine's creatures (a dummy human, or a dog, goat or cow) on a plain floor, on their
// muscles under their nervous system, one scene at a time (Kobina, 27 Oct 2026: "Build the engine's ragdoll page first
// so I can watch and tune the standing and pushes myself"):
//   Standing        a human stands on its own (or, as a check, as a statue: every joint held, no balance)
//   Pushes          a human shoved at a part, from a side, as hard as asked; or the whole push battery
//   Falls           dropped from a height, moving or not
//   Getting up      laid on its back, front or side, it gets up (Mixamo's get-ups through its muscles, a capped helper)
//   Hit             something flung at it
//   Animals         a dog, goat or cow standing, shoved; knocked down, they scramble up
// Each scene shows only the nervous system's numbers that act on it (crate/src/creature/nerves/params.rs, by group),
// kept in this browser for every creature made after; the balance is drawn on the floor (the support polygon, the
// centre of mass over it, the capture point, the swinging foot's target), and the read-out says what the nervous
// system is doing (its mode, the body's lean, how far the capture point is inside the feet, the steps).
import * as THREE from 'three';
import { createStage } from './stage';
import { CLIP_USE, CR, EV, EV_REC, JOINT_REC, MAT, MODES, O, P, prim, VEHICLE, VEHICLE_FRONT, type NerveDef } from '../src/protocol';
import { hashScene, sceneFromHash } from './pages';

const stage = await createStage('Ragdoll', 'Creatures on their muscles under a nervous system. Pick a scene, tune its numbers, Reset (R), act (Enter).');
const { client, panel, dummies, scene: world3d } = stage;

type Params = Record<string, number>;
interface Slider { key: string; label: string; min: number; max: number; step: number; value: number; unit?: string; doc?: string }
interface Scene {
  name: string;
  doc: string;
  sliders: Slider[];
  /** the nervous system's groups that act on this scene */
  groups: string[];
  camera: [[number, number, number], [number, number, number]];
  build(p: Params): Promise<void>;
  /** the scene's action (Enter) */
  act?: { label: string; run(p: Params): void };
}

// ---- the creatures made, their parts' items, and the nervous system's numbers
let creatures: number[] = [];
let names: string[] = [];
const partItem = new Map<string, number>();
client.onItems(({ added, removed }) => {
  for (const r of removed) for (const [k, v] of partItem) if (v === r) partItem.delete(k);
  for (const a of added) if (a.okind === O.creature) partItem.set(`${a.owner}:${a.part}`, a.id);
});
const defs: NerveDef[] = await client.nerveDefs();
const KEEP = 'engine.ragdoll.nerves.v1';
let tuned: Record<string, number> = {};
try { tuned = JSON.parse(localStorage.getItem(KEEP) ?? '{}') as Record<string, number>; } catch { /* a private window: nothing kept */ }
const keep = () => { try { localStorage.setItem(KEEP, JSON.stringify(tuned)); } catch { /* not kept */ } };
const nerve = (key: string) => tuned[key] ?? defs.find((d) => d.key === key)?.def ?? 0;
let extraPasses = 0;
let noFF = false;

// ---- the get-up clips (engine/physics/tools/clip_bake.mjs: Mixamo's, so in public/data, out of git), loaded once
// into the worker for every creature; without them a person stays down
interface ClipsJson { fps: number; parts: number; rec: number; clips: { name: string; use: string; row: number; len: number; loop?: number; tx?: number; tz?: number }[] }
let clipsNote = '';
try {
  const [j, b] = await Promise.all([fetch('/data/v1/engine/clips.json'), fetch('/data/v1/engine/clips.bin')]);
  if (!j.ok || !b.ok) throw new Error('missing');
  const meta = (await j.json()) as ClipsJson;
  const all = new Float32Array(await b.arrayBuffer());
  const per = Math.floor(4096 / meta.rec);
  for (const c of meta.clips) {
    const k = Number((await client.call('clip_add', [CLIP_USE[c.use] ?? 255, meta.parts, meta.fps, c.len])).value);
    for (let f = 0; f < c.len; f += per) {
      const n = Math.min(per, c.len - f);
      await client.call('clip_frames', [k, f, n], all.subarray((c.row + f) * meta.rec, (c.row + f + n) * meta.rec));
    }
    if (c.loop) await client.call('clip_loop', [k, c.tx ?? 0, c.tz ?? 0]);
  }
  clipsNote = `${meta.clips.length} clips loaded (${meta.clips.map((c) => c.name).join(', ')}).`;
} catch {
  clipsNote = 'No get-up clips: run node engine/physics/tools/clip_bake.mjs (Mixamo\'s files in tools/npc/mixamo/fbx). People stay down without them.';
}

/** a creature made: every tuned number set on it, its solver passes, its part names */
async function made(id: number): Promise<number> {
  if (id < 0) return id;
  creatures.push(id);
  defs.forEach((d, k) => { if (d.key in tuned) client.setNerve(id, k, tuned[d.key]); });
  if (extraPasses) client.creatureSolver(id, extraPasses);
  if (noFF) void client.call('creature_no_ff', [id, 1]);
  names = await client.partNames(id);
  return id;
}

/** where a part of a creature is now (the snapshot) */
const tmp = new THREE.Vector3();
function partPos(id: number, part: number): [number, number, number] | null {
  const item = partItem.get(`${id}:${part}`);
  if (item === undefined || !dummies.poseOf(client.cur, item, tmp)) return null;
  return [tmp.x, tmp.y, tmp.z];
}

// ---- pushes: from a side of the body (it faces +z; its left is +x), at a part
const SIDES = ['from behind', 'from the front', 'from its right', 'from its left'] as const;
const sideDir = (s: number): [number, number, number] => [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]][s] as [number, number, number];
const PARTS = ['chest', 'pelvis', 'head', 'upper_arm_l', 'thigh_l'];
function push(id: number, part: string, side: number, ns: number, up = 0, heading = 0): boolean {
  const k = Math.max(0, names.indexOf(part));
  const at = partPos(id, k);
  if (!at) return false;
  // (its sides as it faces: turned by its heading)
  const f = sideDir(side), c = Math.cos(heading), s = Math.sin(heading);
  const d: [number, number, number] = [f[0] * c + f[2] * s, 0, f[2] * c - f[0] * s];
  client.creaturePush(id, k, [d[0] * ns, up * ns, d[2] * ns], [at[0], at[1] + (part === 'chest' ? 0.1 : 0), at[2]]);
  return true;
}

const human = (p: Params, x = 0, z = 0) => client.human(x, z, 0, p.height ?? 1.75, p.mass ?? 75, p.female ?? 0, p.strength ?? 1).then(made);
const BUILD: Slider[] = [
  { key: 'height', label: 'Height', min: 1.0, max: 2.2, step: 0.01, value: 1.75, unit: 'm' },
  { key: 'mass', label: 'Mass', min: 30, max: 160, step: 1, value: 75, unit: 'kg' },
  { key: 'strength', label: 'Strength', min: 0.3, max: 2, step: 0.05, value: 1, doc: 'Against an average adult of that size' },
  { key: 'female', label: 'Build (male 0, female 1)', min: 0, max: 1, step: 0.05, value: 0, doc: "de Leva's two tables, blended" },
];

const scenes: Scene[] = [
  {
    name: 'Standing',
    doc: 'A human standing on its own: the balance (ankles, hips, stepping) keeps its centre of mass over its feet. Statue (in Checks) holds every joint at the standing pose with no balance at all.',
    sliders: BUILD,
    groups: ['Body', 'Balance', 'Checks'],
    camera: [[-3.2, 1.5, 2.6], [0, 0.95, 0]],
    async build(p) { await human(p); },
  },
  {
    name: 'Pushes',
    doc: 'A human shoved: at a part, from a side, as hard as asked (Enter). 100 N s at the chest moves a 75 kg body at about 1.3 m/s. Battery: every strength from every side, the outcome of each in the table.',
    sliders: [
      ...BUILD,
      { key: 'ns', label: 'Push', min: 5, max: 300, step: 5, value: 60, unit: 'N s' },
      { key: 'side', label: 'From (behind, front, right, left)', min: 0, max: 3, step: 1, value: 0 },
      { key: 'part', label: 'At (chest, pelvis, head, shoulder, thigh)', min: 0, max: 4, step: 1, value: 0 },
      { key: 'up', label: 'Upwards (share)', min: 0, max: 1, step: 0.05, value: 0 },
    ],
    groups: ['Balance', 'Staggering', 'Nerves', 'Reactions', 'Body'],
    camera: [[-4.2, 1.6, 1.5], [0, 0.9, 0.6]],
    async build(p) { await human(p); },
    act: { label: 'Push', run(p) { const id = creatures[0]; if (id !== undefined) push(id, PARTS[p.part] ?? 'chest', p.side, p.ns, p.up); } },
  },
  {
    name: 'Falls',
    doc: 'Dropped from a height, standing, moving forward or not: in the air it flails and readies a landing; past the reaction time a fall is caught on the hands, or the head protected.',
    sliders: [
      ...BUILD,
      { key: 'h', label: 'Drop height', min: 0, max: 15, step: 0.1, value: 2, unit: 'm' },
      { key: 'v', label: 'Moving forward', min: 0, max: 10, step: 0.1, value: 0, unit: 'm/s' },
    ],
    groups: ['Airborne', 'Falling', 'On the ground', 'Body'],
    camera: [[-6, 2.5, 4], [0, 1.2, 1]],
    async build(p) {
      const id = await human(p);
      if (id < 0) return;
      // (made standing on the ground, then lifted and let go)
      if (p.h > 0) await client.call('creature_lift', [id, p.h]);
      if (p.v > 0) client.creatureVelocity(id, [0, 0, p.v]);
    },
    act: { label: 'Drop again', run() { void stage.reset(); } },
  },
  {
    name: 'Getting up',
    doc: 'A human laid on its back, front or side (Enter lays it down again): after the stay it gets up, Mixamo\'s get-up from the back or the front played through its muscles, a capped helper at its pelvis and chest keeping it on the clip\'s path, then balance takes it.',
    sliders: [
      ...BUILD,
      { key: 'how', label: 'Lies (back, front, side)', min: 0, max: 2, step: 1, value: 0 },
    ],
    groups: ['On the ground', 'Getting up', 'Body'],
    camera: [[-3.4, 1.6, 2.4], [0, 0.6, 0]],
    async build(p) {
      const id = await human(p);
      if (id >= 0) await client.call('creature_lay', [id, p.how]);
    },
    act: { label: 'Lay down again', run(p) { const id = creatures[0]; if (id !== undefined) void client.call('creature_lay', [id, p.how]); } },
  },
  {
    name: 'Walking',
    doc: 'A human walking or running by motion capture (Mixamo\'s walk or run through its muscles, its pelvis and chest pinned to its path) round a route. Shove it (Enter): the pins hold what they can; knocked further off its path, or running and struck at all hard, it stumbles on, its feet landing where the knock takes it and its arms flailing; harder, its balance takes it as it is, moving: it staggers or falls (running, it dives for its hands), gets up, and goes on. A runner turns no faster than a walker\'s turn pulls it round, so its routes are four times the size.',
    sliders: [
      ...BUILD,
      { key: 'gait', label: 'Gait (walk, run)', min: 0, max: 1, step: 1, value: 0, doc: 'Mixamo\'s Standard Walk (1.47 m/s) or Medium Run (4.38 m/s)' },
      { key: 'route', label: 'Route (square, there and back, straight on)', min: 0, max: 2, step: 1, value: 0 },
      { key: 'tier', label: 'Kinematic when calm', min: 0, max: 1, step: 1, value: 1, doc: 'Walking calmly, its parts follow the clip exactly (about 3 us a step against 35 simulated); anything coming near wakes it first' },
      { key: 'ns', label: 'Shove', min: 5, max: 300, step: 5, value: 60, unit: 'N s' },
      { key: 'side', label: 'From (behind, front, right, left)', min: 0, max: 3, step: 1, value: 2 },
      { key: 'part', label: 'At (chest, pelvis, head, shoulder, thigh)', min: 0, max: 4, step: 1, value: 0 },
    ],
    groups: ['Moving', 'Staggering', 'Balance', 'Reactions', 'Body'],
    camera: [[-4.5, 2.2, -1.5], [0, 0.9, 1.5]],
    async build(p) {
      const id = await human(p);
      walk.leg = 0;
      walk.heading = 0;
      walk.at = null;
      if (id >= 0 && !(await client.creatureMove(id, gait(), 0))) walk.note = 'No walk or run clip: run node engine/physics/tools/clip_bake.mjs.';
      else walk.note = '';
      if (id >= 0) client.creatureTier(id, p.tier > 0);
    },
    act: { label: 'Shove', run(p) { const id = creatures[0]; if (id !== undefined) push(id, PARTS[p.part] ?? 'chest', p.side, p.ns, 0, walk.heading); } },
  },
  {
    name: 'Ground',
    doc: 'A human on uneven ground: slopes, a kerb, stairs, a ledge. It feels the ground under each foot and where a foot will come down: standing, its soles lie along the slope and its hips are set from the lower foot; stepping, the foot lands at the ground\'s height there and lifts over what lies between; walking, each foot is laid on its own floor and the hips follow the ground. Shove it (Enter). Up a ramp or stairs it still lets go of its walk (stairs want a stair clip).',
    sliders: [
      ...BUILD,
      { key: 'ground', label: 'Ground (slope 10, slope 20, kerb, stairs up, stairs down, ledge, ramp up)', min: 0, max: 6, step: 1, value: 0 },
      { key: 'walk', label: 'Walks (0 stands, 1 walks)', min: 0, max: 1, step: 1, value: 0 },
      { key: 'face', label: 'Faces (up, across, down)', min: 0, max: 2, step: 1, value: 0, doc: 'Standing on a slope: the way it faces' },
      { key: 'ns', label: 'Shove', min: 5, max: 300, step: 5, value: 60, unit: 'N s' },
      { key: 'side', label: 'From (behind, front, right, left)', min: 0, max: 3, step: 1, value: 2 },
    ],
    groups: ['Balance', 'Moving', 'Staggering', 'Body'],
    camera: [[-4.5, 2.4, -1.5], [0, 0.9, 1.5]],
    async build(p) {
      await groundFor(p.ground);
      const heading = p.walk > 0 ? 0 : [0, Math.PI / 2, Math.PI][p.face] ?? 0;
      const id = await client.human(0, 0, heading, p.height, p.mass, p.female, p.strength).then(made);
      walk.at = null;
      walk.heading = heading;
      if (id >= 0 && p.walk > 0) {
        if (!(await client.creatureMove(id, CLIP_USE.walk, 0))) walk.note = 'No walk clip: run node engine/physics/tools/clip_bake.mjs.';
      }
    },
    act: { label: 'Shove', run(p) { const id = creatures[0]; if (id !== undefined) push(id, 'chest', p.side, p.ns, 0, walk.heading); } },
  },
  {
    name: 'Crowd',
    doc: 'People walking back and forth on lanes by motion capture. Kinematic when calm: their parts follow the clip exactly, nearly free; anything coming near wakes one first, and it takes the blow on its muscles, staggers or falls, gets up, walks on, and goes kinematic again. Enter rolls a ball across the lanes.',
    sliders: [
      { key: 'n', label: 'People', min: 1, max: 40, step: 1, value: 16 },
      { key: 'gap', label: 'Lanes apart', min: 2, max: 6, step: 0.5, value: 3, unit: 'm' },
      { key: 'tier', label: 'Kinematic when calm', min: 0, max: 1, step: 1, value: 1 },
      { key: 'm', label: 'Ball mass', min: 1, max: 80, step: 1, value: 20, unit: 'kg' },
      { key: 'speed', label: 'Ball speed', min: 2, max: 20, step: 0.5, value: 6, unit: 'm/s' },
    ],
    groups: ['Moving', 'Staggering', 'Balance', 'Body'],
    camera: [[-14, 12, -16], [10, 0.5, 0]],
    async build(p) {
      for (let i = 0; i < p.n; i++) {
        const x = i * p.gap, z = -8 + ((i * 3.7) % 16);
        const id = await made(await client.human(x, z, 0));
        if (id < 0) continue;
        await client.creatureRoute(id, CLIP_USE.walk, x, 10, x, -10);
        client.creatureTier(id, p.tier > 0);
      }
    },
    act: {
      label: 'Roll a ball',
      run(p) {
        // (across every lane at chest height, at a place along them chosen at random)
        const z = -7 + Math.random() * 14;
        void client.spawn({ prims: [prim(P.sphere, [0.15])], material: MAT.rubber, pos: [-3, 1.2, z], mass: p.m, vel: [p.speed, 0, 0], ccd: true });
      },
    },
  },
  {
    name: 'Hit',
    doc: 'Something flung at a standing human (Enter): its mass, speed and the height it comes at. The nervous system feels the blow: a flinch, pain where it hit, a stagger or a fall.',
    sliders: [
      ...BUILD,
      { key: 'm', label: 'Mass thrown', min: 0.2, max: 80, step: 0.1, value: 6, unit: 'kg' },
      { key: 'speed', label: 'Its speed', min: 1, max: 40, step: 0.5, value: 10, unit: 'm/s' },
      { key: 'at', label: 'Height it comes at', min: 0.2, max: 2, step: 0.05, value: 1.3, unit: 'm' },
      { key: 'r', label: 'Its radius', min: 0.05, max: 0.6, step: 0.01, value: 0.15, unit: 'm' },
    ],
    groups: ['Reactions', 'Staggering', 'Nerves', 'Falling', 'Body'],
    camera: [[-5, 1.8, 2.5], [0, 1, 0]],
    async build(p) { await human(p); },
    act: {
      label: 'Throw',
      run(p) {
        // (from 4 m in front of it, straight at it)
        void client.spawn({ prims: [prim(P.sphere, [p.r])], material: MAT.rubber, pos: [0, p.at, 4], mass: p.m, vel: [0, 0, -p.speed], ccd: true });
      },
    },
  },
  {
    name: 'Car',
    doc: 'A human struck by a car (Enter): a saloon, which the person wraps over, its head coming down on the bonnet or the windscreen, or a van, whose flat front throws the person ahead of it; driven at the speed set, and braked hard by its driver the time set after it strikes someone. The person stands, or walks or runs across the road. Struck by a blow no muscle can answer, its muscles go slack until it can react; then it covers its head or reaches for the ground. Measured against crash reconstructions (examples/carhit.rs): thrown about 3, 6, 10 and 15 m at 20, 30, 40 and 50 km/h, the head striking the car at about the car\'s speed.',
    sliders: [
      ...BUILD,
      { key: 'car', label: 'Vehicle (saloon, van)', min: 0, max: 1, step: 1, value: 0 },
      { key: 'kmh', label: 'Speed', min: 5, max: 80, step: 5, value: 40, unit: 'km/h' },
      { key: 'brake', label: 'Driver brakes after striking (2: drives on)', min: 0, max: 2, step: 0.1, value: 0, unit: 's' },
      { key: 'moving', label: 'The person (stands, walks across, runs across)', min: 0, max: 2, step: 1, value: 0 },
      { key: 'face', label: 'Standing, it faces (across, the car, away)', min: 0, max: 2, step: 1, value: 0 },
      { key: 'at', label: 'Struck where across the front', min: -0.8, max: 0.8, step: 0.1, value: 0, unit: 'm', doc: '+ the car\'s left' },
    ],
    groups: ['Nerves', 'Falling', 'Reactions', 'Body'],
    camera: [[-7.5, 2.6, 2.5], [0, 0.8, 1]],
    async build(p) {
      car.id = -1;
      car.pending = false;
      car.from = null;
      // (it stands on the car's way, or sets off across it from the right, far enough back to be at speed)
      const across = p.moving > 0;
      const back = p.moving === 2 ? 16 : 6;
      const heading = across ? Math.PI / 2 : [Math.PI / 2, Math.PI, 0][p.face] ?? 0;
      const id = await client.human(across ? p.at - back : p.at, 0, heading, p.height, p.mass, p.female, p.strength).then(made);
      if (id >= 0 && across) await client.creatureMove(id, p.moving === 2 ? CLIP_USE.run : CLIP_USE.walk, heading);
    },
    act: { label: 'Drive', run() { if (car.id < 0) car.pending = true; } },
  },
  {
    name: 'Holding on',
    doc: 'A human shoved (Enter) towards a wall, a rail, a post or the drop of a ledge. Staggering past what its steps can catch, or falling, its arms go for what is within reach the way it goes: the palms flat on a wall, the arms straight, taking its weight and pushing it off again; a hand closing round a rail or a post and holding on, only as hard as a grip holds, the hold helping it stand until it is steady and lets go. At a ledge it will not step over the edge: it teeters on its ankles and hips, the arms windmilling, and goes over only when it cannot hold on. Measured (examples/reach.rs): at a 2 m ledge it stood to 90 N s and went over from 120 (stepping off from 60 without); hands met the wall first in 13 of 24 shoves (8 without). Holding on: the Holding on group below.',
    sliders: [
      ...BUILD,
      { key: 'thing', label: 'Next to it (wall, rail, post, ledge)', min: 0, max: 3, step: 1, value: 0 },
      { key: 'd', label: 'How far', min: 0.02, max: 1.5, step: 0.01, value: 0.8, unit: 'm', doc: 'from its middle to the wall, the rail or the post; a ledge: from its toes to the edge' },
      { key: 'ns', label: 'Shove', min: 10, max: 300, step: 5, value: 120, unit: 'N s' },
      { key: 'side', label: 'It stands (ahead, to its left)', min: 0, max: 1, step: 1, value: 0, doc: 'a ledge is always ahead' },
      { key: 'h', label: 'Ledge height', min: 0.5, max: 6, step: 0.1, value: 2, unit: 'm' },
    ],
    groups: ['Holding on', 'Balance', 'Staggering', 'Falling', 'Nerves'],
    camera: [[-4.5, 1.8, 0.8], [0, 1, 0.6]],
    async build(p) {
      // (the body faces +z; ahead is +z, its left +x)
      const left = p.side === 1 && p.thing !== 3;
      const at = (along: number, up: number, across = 0): [number, number, number] => (left ? [along, up, across] : [across, up, along]);
      const half = (along: number, up: number, across: number): [number, number, number] => (left ? [along, up, across] : [across, up, along]);
      const fixed = (pr: ReturnType<typeof prim>, pos: [number, number, number], mat: number, rot: [number, number, number, number] = [0, 0, 0, 1]) =>
        client.spawn({ prims: [pr], material: mat, fixed: true, pos, rot });
      const s = Math.SQRT1_2;
      // (on a ledge the camera looks at the body on top of it, from below the edge's side)
      const up = p.thing === 3 ? p.h : 0;
      stage.look([-4.5, up + 1.8, 0.8 + (up ? 1.5 : 0)], [0, up + 0.8, 0.6]);
      if (p.thing === 0) await fixed(prim(P.box, half(0.1, 1.25, 2)), at(p.d + 0.1, 1.25), MAT.concrete);
      else if (p.thing === 1) {
        await fixed(prim(P.capsule, [2, 0.025]), at(p.d, 1), MAT.steel, left ? [s, 0, 0, s] : [0, 0, s, s]);
        for (const e of [-1.9, 1.9]) await fixed(prim(P.box, [0.03, 0.5, 0.03]), at(p.d, 0.5, e), MAT.steel);
      } else if (p.thing === 2) await fixed(prim(P.capsule, [1.2, 0.04]), at(p.d, 1.25), MAT.steel);
      else {
        // (a platform whose edge is d ahead of the toes, the body on it)
        const edge = 0.152 * (p.height ?? 1.75) * 0.75 + p.d;
        await fixed(prim(P.box, [3, p.h / 2, 3]), [0, p.h / 2, edge - 3], MAT.concrete);
      }
      await human(p);
    },
    act: {
      label: 'Shove',
      run(p) {
        const id = creatures[0];
        if (id !== undefined) push(id, 'chest', p.side === 1 && p.thing !== 3 ? 2 : 0, p.ns);
      },
    },
  },
  {
    name: 'Riding',
    doc: 'A human riding a bicycle or a motorbike (Enter sets off): struck from the side by a saloon, ridden into the side of a parked saloon, or just ridden (the rider steering for its heading, leaning for its turns). While nothing is near, the rider sits still on the bike, its weight part of the bike\'s, its legs going round with the pedals; once anything may touch it, or the bike is jolted, it is simulated, held to the saddle, the grips and the pedals or pegs only as hard as a rider holds on, so a crash throws it off. Measured (examples/ride.rs): struck from the side a motorcyclist is thrown about as far as a pedestrian, a cyclist a little less; ridden into a car\'s doors the rider\'s head meets the roof\'s edge, into its front wing it goes over the bonnet.',
    sliders: [
      ...BUILD,
      { key: 'bike', label: 'Bike (bicycle, motorbike)', min: 0, max: 1, step: 1, value: 1 },
      { key: 'kmh', label: 'Its speed', min: 5, max: 80, step: 5, value: 30, unit: 'km/h' },
      { key: 'crash', label: 'Crash (struck from the side, into a parked car, none)', min: 0, max: 2, step: 1, value: 0 },
      { key: 'car', label: 'The saloon\'s speed (struck)', min: 10, max: 80, step: 5, value: 40, unit: 'km/h' },
      { key: 'at', label: 'Where along it is struck or strikes', min: -1, max: 1.5, step: 0.1, value: 0, unit: 'm', doc: 'struck: the car\'s front this far ahead of the bike\'s middle; into: the bike\'s front wheel this far ahead of the car\'s middle (-0.6 the back door, 0.4 the front door, 1.5 the front wing)' },
      { key: 'brake', label: 'Driver brakes after striking (2: drives on)', min: 0, max: 2, step: 0.1, value: 0, unit: 's' },
      { key: 'turn', label: 'Ridden on, it turns every 4 s by', min: -3, max: 3, step: 0.1, value: 1.6, unit: 'rad' },
    ],
    groups: ['Nerves', 'Falling', 'Reactions', 'Body'],
    camera: [[-7, 2.4, -2], [0, 0.9, 3]],
    async build(p) {
      bike.id = -1;
      bike.car = -1;
      bike.going = false;
      bike.from = null;
      // (the rider on its bike, standing still, where Enter sets it off from)
      const id = await client.human(0, 0, 0, p.height, p.mass, p.female, p.strength).then(made);
      if (id < 0) return;
      const start = rideStart(p, 0);
      bike.id = await client.vehicle(VEHICLE.bicycle + p.bike, start[0], start[1], start[2], 0, -1);
      if (bike.id >= 0) await client.ride(id, bike.id);
    },
    act: {
      label: 'Set off',
      async run(p) {
        const id = creatures[0];
        if (id === undefined || bike.going) return;
        bike.going = true;
        // (set off again at speed: the standing bike taken away, a moving one in its place, the rider seated on it)
        const v = p.kmh / 3.6;
        const start = rideStart(p, v);
        if (bike.id >= 0) client.vehicleRemove(bike.id);
        bike.id = await client.vehicle(VEHICLE.bicycle + p.bike, start[0], start[1], start[2], v, -1);
        if (bike.id < 0 || !(await client.ride(id, bike.id))) return;
        bike.t = 0;
        const lead = 2.5;
        if (p.crash === 0) {
          const vc = p.car / 3.6;
          bike.car = await client.vehicle(VEHICLE.saloon, 0, -VEHICLE_FRONT[0] - 0.06 - vc * lead, 0, vc, p.brake >= 2 ? -1 : p.brake);
        } else if (p.crash === 1) {
          bike.car = await client.vehicle(VEHICLE.saloon, -p.at, v * lead + VEHICLE_FRONT[2 + p.bike] + 0.89, Math.PI / 2, 0, -1);
          if (bike.car >= 0) client.vehicleDrive(bike.car, -1, 1);
        }
      },
    },
  },
  {
    name: 'Animals',
    doc: 'A dog, goat and cow standing on their four legs, each shoved from the side (Enter; the cow six times as hard). Knocked down, or sunk and staying so, each rolls onto its belly with its legs tucked and pushes up, a capped helper turning it upright.',
    sliders: [{ key: 'ns', label: 'Push', min: 5, max: 400, step: 5, value: 40, unit: 'N s' }],
    groups: ['Body', 'Balance', 'On the ground', 'Getting up'],
    camera: [[-1, 2.6, 7.5], [1.5, 0.5, 0]],
    async build() {
      await made(await client.animal(0, -1.5, 0, Math.PI / 2, 30));
      await made(await client.animal(1, 1.0, 0, Math.PI / 2, 45));
      await made(await client.animal(2, 4.0, 0, Math.PI / 2, 550));
    },
    act: {
      label: 'Push them',
      run(p) {
        for (const id of creatures) {
          const at = partPos(id, 0);
          if (at) client.creaturePush(id, 0, [0, 0, p.ns * (id === creatures[2] ? 6 : 1)], at);
        }
      },
    },
  },
];

// ---- the Ground scene's ground: fixed concrete boxes on the floor (a slope is a box turned), the person at the origin
// facing +z (as examples/ground.rs builds them)
async function groundFor(kind: number): Promise<void> {
  const slab = (pos: [number, number, number], half: [number, number, number], ax = 0) =>
    client.spawn({ prims: [prim(P.box, half)], material: MAT.concrete, fixed: true, pos, rot: [Math.sin(ax / 2), 0, 0, Math.cos(ax / 2)] });
  // (a level block whose top runs from z0 to z1 at height top)
  const block = (z0: number, z1: number, top: number) => slab([0, top / 2, (z0 + z1) / 2], [4, top / 2, (z1 - z0) / 2]);
  // (a slope rising towards +z by deg degrees, its top through (0, y0, z0), running len m)
  const slope = (deg: number, z0: number, y0: number, len: number) => {
    const a = (-deg * Math.PI) / 180;
    const n = [0, Math.cos(a), Math.sin(a)], along = [0, -Math.sin(a), Math.cos(a)];
    return slab([0, y0 + along[1] * (len / 2) - n[1] * 0.5, z0 + along[2] * (len / 2) - n[2] * 0.5], [4, 0.5, len / 2], a);
  };
  const rise = 0.17, going = 0.28, steps = 5;
  switch (kind) {
    case 0: await slope(10, -12, -12 * Math.tan(Math.PI / 18), 24); break;
    case 1: await slope(20, -12, -12 * Math.tan(Math.PI / 9), 24); break;
    case 2: await block(0.3, 12, 0.15); break;
    case 3: for (let i = 0; i < steps; i++) await block(1.2 + i * going, 1.2 + (i + 1) * going + (i + 1 === steps ? 4 : 0), (i + 1) * rise); break;
    case 4:
      await block(-4, 1.2, steps * rise);
      for (let i = 1; i < steps; i++) await block(1.2 + (i - 1) * going, 1.2 + i * going, (steps - i) * rise);
      break;
    case 5: await block(-4, 1.5, 0.3); break;
    case 6: await slope(10, 1, 0, 16); break;
  }
}

// ---- the car scene: the car sets off once the person will be where it is struck 1.5 s on (a walker or runner crossing
// is caught where the slider says), its driver braking as set; the read-out follows it
const car = { id: -1, pending: false, from: null as [number, number] | null, struckAt: 0 };
function carTick(r: Float32Array): void {
  const p = params.Car;
  if (!car.pending || car.id >= 0) return;
  const v = p.kmh / 3.6;
  const lead = p.moving > 0 ? (r[CR.velX] > 0.3 ? (p.at - r[CR.comX]) / r[CR.velX] : 99) : 1.5;
  if (lead > 1.5) return;
  car.pending = false;
  const z0 = r[CR.comZ] - 0.2 - VEHICLE_FRONT[p.car] - v * Math.max(0, lead);
  car.id = 0;
  void client.vehicle(p.car, 0, z0, 0, v, p.brake >= 2 ? -1 : p.brake).then((id) => { car.id = id; });
}

// ---- the riding scene: where the bike sets off (x, z, heading): struck, it crosses the car's way towards +x, its middle
// where the slider says 2.5 s on; else it goes along +z from the origin. Ridden on, it turns every 4 s
const bike = { id: -1, car: -1, going: false, from: null as [number, number] | null, t: 0, heading: 0 };
function rideStart(p: Record<string, number>, v: number): [number, number, number] {
  if (p.crash === 0) return [-v * 2.5 - p.at, 0, Math.PI / 2];
  return [0, 0, 0];
}
function rideTick(r: Float32Array, dt: number): void {
  const p = params.Riding;
  if (bike.id < 0) { rideOut.set('-'); return; }
  bike.t += dt;
  if (bike.going && p.crash === 2 && bike.t > 4) {
    bike.t = 0;
    bike.heading = (bike.heading + p.turn) % (Math.PI * 2);
    client.vehicleHeading(bike.id, bike.heading);
  }
  void client.vehicleReport(bike.id).then((c) => {
    if (!c) return;
    const rider = ['off', 'sitting still', 'simulated on its holds'][c[6]] ?? '-';
    if (c[6] === 0 && !bike.from && bike.going) bike.from = [r[CR.comX], r[CR.comZ]];
    const on = bike.from ? `; the rider ${Math.hypot(r[CR.comX] - bike.from[0], r[CR.comZ] - bike.from[1]).toFixed(1)} m on from where it came off` : '';
    rideOut.set(`${(c[0] * 3.6).toFixed(0)} km/h, leaning ${((c[8] * 180) / Math.PI).toFixed(0)} deg${c[7] ? ', down' : ''}; rider ${rider}${on}`);
  });
}

// ---- the walking scene's route: corners in turn (a 6 m square turning left; there and back; straight on; four times
// the size running), the way to the next sent each report; the camera follows
const ROUTES: [number, number][][] = [[[0, 6], [6, 6], [6, 0], [0, 0]], [[0, 8], [0, 0]], [[0, 1000]]];
const walk = { leg: 0, heading: 0, note: '', at: null as [number, number] | null };
/** the walking scene's clip: the walk or the run */
const gait = (): number => (params.Walking.gait > 0 ? CLIP_USE.run : CLIP_USE.walk);
function steer(id: number, x: number, z: number): void {
  const route = ROUTES[params.Walking.route] ?? ROUTES[0];
  const k = params.Walking.gait > 0 ? 4 : 1;
  let [tx, tz] = route[walk.leg % route.length];
  if (Math.hypot(tx * k - x, tz * k - z) < 0.8 * k) {
    walk.leg++;
    [tx, tz] = route[walk.leg % route.length];
  }
  const h = Math.atan2(tx * k - x, tz * k - z);
  if (Math.abs(h - walk.heading) > 1e-3) {
    walk.heading = h;
    void client.creatureMove(id, gait(), h);
  }
}

/** the camera keeps its place relative to the walker: its pelvis as drawn this frame, eased over a quarter second (the
 *  report it used to follow came on its own clock, a step or two ahead of the drawing, so the walker shook in view) */
function follow(id: number, dt: number): void {
  const item = partItem.get(`${id}:0`);
  if (item === undefined || !dummies.drawnAt(item, tmp)) return;
  if (!walk.at) { walk.at = [tmp.x, tmp.z]; return; }
  const k = Math.min(1, dt * 4);
  const dx = (tmp.x - walk.at[0]) * k, dz = (tmp.z - walk.at[1]) * k;
  stage.pan(dx, dz);
  walk.at[0] += dx;
  walk.at[1] += dz;
}

// ---- the overlays: the support polygon, the centre of mass over it, the capture point, the swinging foot's target
const over = new THREE.Group();
world3d.add(over);
const polyGeo = new THREE.BufferGeometry();
polyGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(17 * 3), 3));
const polyLine = new THREE.Line(polyGeo, new THREE.LineBasicMaterial({ color: 0x2a7de1 }));
const disc = (color: number, r: number) => {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 }));
  m.renderOrder = 10;
  return m;
};
const comDot = disc(0x1f9d55, 0.035), cpDot = disc(0xe0632a, 0.03), target = disc(0x2a7de1, 0.06);
const comGeo = new THREE.BufferGeometry();
comGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
const comLine = new THREE.Line(comGeo, new THREE.LineBasicMaterial({ color: 0x1f9d55 }));
over.add(polyLine, comDot, cpDot, target, comLine);

// ---- the panel
let current = scenes[0];
const params: Record<string, Params> = {};
for (const s of scenes) params[s.name] = Object.fromEntries(s.sliders.map((x) => [x.key, x.value]));

const pick = panel.section('Scene');
for (const s of scenes) pick.button(s.name, () => void choose(s));
const docLine = pick.note('');
const sceneSec = panel.section('Its settings');
const read = panel.section('Read-out');
const modeOut = read.readout('Mode');
const leanOut = read.readout('Lean (body / chest)');
const cpOut = read.readout('Capture point inside the feet by');
const stepOut = read.readout('Steps');
const comOut = read.readout('Centre of mass');
const feelOut = read.readout('Conscious / pain');
const helpOut = read.readout('Get-up helper / pins');
const pathOut = read.readout('Off its path / up to speed');
const crowdOut = read.readout('Kinematic / walking / down');
const carOut = read.readout('Car');
const rideOut = read.readout('Bike');
const costOut = read.readout('A step, wall time');
const workOut = read.readout('A step\'s work');
read.button('Measure the work', () => {
  workOut.set('measuring...');
  void client.measure(240).then(([mean, p50, p95]) =>
    workOut.set(`${(mean * 1000).toFixed(0)} us mean, ${(p50 * 1000).toFixed(0)} median, ${(p95 * 1000).toFixed(0)} p95 (240 steps back to back; the world moved on 2 s)`));
});
const log = read.table(['time', 'creature', 'mode']);
const logRows: (string | number)[][] = [];
const nerveSec = panel.section('Its nervous system');
const physSec = panel.section('Physics', false);
physSec.slider({ label: 'Extra solver passes (the creature)', min: 0, max: 15, step: 1, value: 0, doc: 'More inner solver passes for the creature\'s own island: stiffer, dearer (about 13 us each a human)',
  onChange: (v) => { extraPasses = v; for (const id of creatures) client.creatureSolver(id, v); } });
physSec.toggle({ label: 'No gravity torques (a check)', value: false, doc: 'The muscles\' servos alone hold the body up, as before 27 Oct',
  onChange: (v) => { noFF = v; for (const id of creatures) void client.call('creature_no_ff', [id, v ? 1 : 0]); } });
const showSec = panel.section('Show', false);
let showBalance = true, showJoints = false;
showSec.toggle({ label: 'The balance on the floor', value: true, onChange: (v) => { showBalance = v; over.visible = v; } });
showSec.toggle({ label: 'The joints (table below)', value: false, onChange: (v) => { showJoints = v; jointSec.root.style.display = v ? '' : 'none'; } });
const jointSec = panel.section('Joints');
jointSec.root.style.display = 'none';
const jointTable = jointSec.table(['joint', 'now x/y/z', 'aims at', 'effort']);

/** the nervous system's numbers of the scene's groups, each a slider; changed ones marked and kept */
function nerves(s: Scene): void {
  nerveSec.body.replaceChildren();
  const changed = Object.keys(tuned).length;
  nerveSec.note(`${changed} changed from the defaults, kept in this browser for every creature made after.`);
  nerveSec.button('All back to the defaults', () => { tuned = {}; keep(); nerves(current); for (const id of creatures) defs.forEach((d, k) => client.setNerve(id, k, d.def)); });
  nerveSec.button('Copy changed', () => { void navigator.clipboard?.writeText(JSON.stringify(tuned, null, 1)); });
  for (const g of s.groups) {
    const sub = document.createElement('h4');
    sub.className = 'pp-sub';
    sub.textContent = g;
    nerveSec.body.append(sub);
    defs.forEach((d, k) => {
      if (d.group !== g) return;
      const mark = d.key in tuned ? ' •' : '';
      const span = d.max - d.min;
      const step = span <= 1.5 ? 0.01 : span <= 20 ? 0.05 : span <= 100 ? 0.5 : 5;
      nerveSec.slider({ label: d.label + mark, min: d.min, max: d.max, step, value: nerve(d.key), unit: d.unit, doc: `${d.doc} (default ${d.def}${d.unit ? ' ' + d.unit : ''}; ${d.key})`,
        onChange: (v) => {
          if (Math.abs(v - d.def) < 1e-6) delete tuned[d.key]; else tuned[d.key] = v;
          keep();
          for (const id of creatures) client.setNerve(id, k, v);
        } });
    });
  }
}

const battery = { running: false, rows: [] as (string | number)[][] };
async function choose(s: Scene): Promise<void> {
  current = s;
  hashScene(s.name);
  docLine.textContent = s.name === 'Getting up' || s.name === 'Walking' ? `${s.doc} ${clipsNote}` : s.doc;
  sceneSec.body.replaceChildren();
  const p = params[s.name];
  for (const x of s.sliders) sceneSec.slider({ label: x.label, min: x.min, max: x.max, step: x.step, value: p[x.key], unit: x.unit, doc: x.doc, onChange: (v) => { p[x.key] = v; } });
  sceneSec.button('Reset', () => void stage.reset(), 'pp-primary');
  if (s.act) sceneSec.button(`${s.act.label} (Enter)`, () => s.act!.run(p), 'pp-primary');
  if (s.name === 'Pushes') sceneSec.button('Battery', () => void runBattery(p));
  nerves(s);
  stage.look(...s.camera);
  await stage.reset();
}

stage.setReset(async () => {
  creatures = [];
  logRows.length = 0;
  await stage.clearWorld(MAT.concrete);
  await current.build(params[current.name]);
});

addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, select, textarea')) return;
  if (e.key === 'Enter' && current.act) { current.act.run(params[current.name]); e.preventDefault(); }
});

/** every push strength from every side: stood (and its steps), or the mode it fell into and when */
async function runBattery(p: Params): Promise<void> {
  if (battery.running) return;
  battery.running = true;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const speedBefore = client.scale;
  client.setClock(4, false);
  battery.rows = [];
  const tbl = sceneSec.table(['N s', ...SIDES.map((x) => x.replace('from ', ''))]);
  for (const ns of [20, 40, 60, 80, 100, 130, 160]) {
    const row: (string | number)[] = [ns];
    for (let side = 0; side < 4; side++) {
      await stage.reset();
      await wait(250 + 1000 / 4);
      const id = creatures[0];
      push(id, PARTS[p.part] ?? 'chest', side, ns, p.up);
      let fell = '', steps = 0;
      const t0 = performance.now();
      while (performance.now() - t0 < 4000 / 4) {
        await wait(40);
        const r = await client.report(id);
        if (!r) continue;
        steps = Math.max(steps, r[CR.steps]);
        if (!fell && r[CR.mode] !== 0) fell = `${MODES[r[CR.mode]]} ${((performance.now() - t0) * 4 / 1000).toFixed(1)}s`;
      }
      row.push(fell ? `${fell}, ${steps} st` : `stood, ${steps} st`);
      tbl.rows([...battery.rows, row]);
    }
    battery.rows.push(row);
  }
  client.setClock(speedBefore, false);
  battery.running = false;
}

client.onEvents((d) => {
  for (let i = 0; i < d.length; i += EV_REC) {
    if (d[i] !== EV.creature) continue;
    logRows.unshift([`${d[i + 4].toFixed(2)} s`, d[i + 1], `${MODES[d[i + 3]] ?? d[i + 3]} > ${MODES[d[i + 2]] ?? d[i + 2]}`]);
    if (logRows.length > 8) logRows.length = 8;
    log.rows(logRows);
  }
});

// ---- each frame: the first creature's report drawn and read out (one call in flight at most)
let asking = false, since = 0, sinceJ = 0;
const deg = (r: number) => (r * 180) / Math.PI;
stage.onFrame((dt) => {
  since += dt;
  sinceJ += dt;
  const id = creatures[0];
  if ((current.name === 'Walking' || current.name === 'Car' || current.name === 'Riding' || (current.name === 'Ground' && params.Ground.walk > 0)) && id !== undefined) follow(id, dt);
  else walk.at = null;
  if (id === undefined || asking) return;
  asking = true;
  void client.report(id).then((r) => {
    asking = false;
    if (!r) { over.visible = false; return; }
    over.visible = showBalance;
    const gy = r[CR.groundY] + 0.012;
    const n = Math.min(16, r[CR.polyN]);
    const pos = polyGeo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k <= 16; k++) {
      const j = n ? k % n : 0;
      pos.setXYZ(k, r[CR.poly + j * 2], gy, r[CR.poly + j * 2 + 1]);
    }
    pos.needsUpdate = true;
    polyGeo.setDrawRange(0, n ? n + 1 : 0);
    comDot.position.set(r[CR.comX], gy, r[CR.comZ]);
    const cl = comGeo.attributes.position as THREE.BufferAttribute;
    cl.setXYZ(0, r[CR.comX], gy, r[CR.comZ]);
    cl.setXYZ(1, r[CR.comX], r[CR.comY], r[CR.comZ]);
    cl.needsUpdate = true;
    cpDot.position.set(r[CR.cpX], gy, r[CR.cpZ]);
    if (current.name === 'Walking') steer(id, r[CR.comX], r[CR.comZ]);
    if (current.name === 'Car') {
      carTick(r);
      if (car.id >= 0) {
        void client.vehicleReport(car.id).then((c) => {
          if (!c) return;
          if (c[1] >= 0 && !car.from) { car.from = [r[CR.comX], r[CR.comZ]]; car.struckAt = c[2]; }
          const thrown = car.from ? Math.hypot(r[CR.comX] - car.from[0], r[CR.comZ] - car.from[1]) : 0;
          carOut.set(c[1] < 0 ? `${(c[0] * 3.6).toFixed(0)} km/h, coming` : `${(c[0] * 3.6).toFixed(0)} km/h; struck at ${(car.struckAt * 3.6).toFixed(0)} km/h ${c[1].toFixed(1)} s ago; the person ${thrown.toFixed(1)} m on`);
        });
      } else carOut.set(car.pending ? 'waiting for the person' : 'Enter drives it');
    } else carOut.set('-');
    if (current.name === 'Riding') rideTick(r, dt);
    else rideOut.set('-');
    target.visible = Number.isFinite(r[CR.toX]);
    if (target.visible) target.position.set(r[CR.toX], gy, r[CR.toZ]);
    if (since > 0.1) {
      since = 0;
      modeOut.set(`${MODES[r[CR.mode]] ?? r[CR.mode]}, ${r[CR.modeT].toFixed(1)} s${r[CR.swing] >= 0 ? `, stepping (${r[CR.swing] ? 'right' : 'left'})` : ''}`);
      leanOut.set(`${deg(r[CR.lean]).toFixed(1)} / ${deg(r[CR.tilt]).toFixed(1)} deg`);
      cpOut.set(r[CR.cpIn] < -100 ? 'no feet down' : `${(r[CR.cpIn] * 100).toFixed(1)} cm`);
      stepOut.set(`${r[CR.steps]}`);
      comOut.set(`${r[CR.comY].toFixed(2)} m up, ${r[CR.speed].toFixed(2)} m/s`);
      feelOut.set(`${r[CR.conscious].toFixed(2)} / ${r[CR.pain].toFixed(2)}`);
      helpOut.set(MODES[r[CR.mode]] === 'get up' || MODES[r[CR.mode]] === 'move' ? `${(r[CR.help] * 100).toFixed(0)}% of its weight` : '-');
      pathOut.set(r[CR.kin] ? 'kinematic (on its clip exactly)' : MODES[r[CR.mode]] === 'move' ? `${(r[CR.off] * 100).toFixed(0)} cm / ${(r[CR.go] * 100).toFixed(0)}%${r[CR.stumble] > 0.02 ? ', stumbling on' : ''}` : r[CR.wants] ? 'not moving (walks on once it stands steady)' : '-');
      void client.creaturesSummary().then((c) => crowdOut.set(`${c[1]} of ${c[0]} / ${c[2 + 6]} / ${c[2 + 1] + c[2 + 2] + c[2 + 3] + c[2 + 4] + c[2 + 5]}`));
      costOut.set(`${(client.stats.stepMs * 1000).toFixed(0)} us (the whole world; its core idles between steps, so several times the work)`);
    }
  });
  if (showJoints && sinceJ > 0.25) {
    sinceJ = 0;
    void client.joints(id).then((j) => {
      if (!j) return;
      const rows: (string | number)[][] = [];
      for (let k = 0; k * JOINT_REC < j.length; k++) {
        const o = k * JOINT_REC;
        rows.push([names[k + 1] ?? k + 1, `${deg(j[o]).toFixed(0)}/${deg(j[o + 1]).toFixed(0)}/${deg(j[o + 2]).toFixed(0)}`,
          `${deg(j[o + 3]).toFixed(0)}/${deg(j[o + 4]).toFixed(0)}/${deg(j[o + 5]).toFixed(0)}`, `${(j[o + 6] * 100).toFixed(0)}%`]);
      }
      jointTable.rows(rows);
    });
  }
});

await choose(sceneFromHash(scenes));
addEventListener('hashchange', () => { const s = sceneFromHash(scenes); if (s !== current) void choose(s); });
// (for the checks: engine/physics/tools/shots.mjs)
(window as unknown as { __pg: unknown }).__pg = {
  scenes: scenes.map((s) => s.name),
  choose: (name: string) => choose(scenes.find((s) => s.name === name) ?? scenes[0]),
  act: () => current.act?.run(params[current.name]),
  creatures: () => creatures,
  report: () => (creatures[0] === undefined ? null : client.report(creatures[0])),
  measure: (steps = 240) => client.measure(steps),
  /** a number of a scene's own (its next build uses it) */
  set: (scene: string, key: string, value: number) => { if (params[scene]) params[scene][key] = value; },
  table: () => [...document.querySelectorAll('.pp-table tr')].map((r) => [...r.children].map((c) => c.textContent)),
  stage,
};
