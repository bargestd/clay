// The impact playground: general rigid-body physics on a plain floor, each scene a test of one thing (how materials
// bounce and slide, whether stacks stand, how momentum passes on, what breaks), every number that matters on a slider,
// and read-outs that can be checked against the textbook (a bounce of e^2 h, a block that slides past atan(mu)).
import * as THREE from 'three';
import { createStage, type Stage } from './stage';
import { EV, EV_REC, J, MAT, MATERIALS, MATERIAL_PROPS, P, prim, type BodySpec } from '../src/protocol';
import { hashScene, sceneFromHash } from './pages';

const stage = await createStage('Impact physics', 'Rigid bodies, materials, joints that break, explosions. Click a scene, change its numbers, Reset (R).');
const { client, panel, dummies } = stage;

type Params = Record<string, number>;
interface Slider { key: string; label: string; min: number; max: number; step: number; value: number; unit?: string; doc?: string }
interface Scene {
  name: string;
  doc: string;
  sliders: Slider[];
  camera: [[number, number, number], [number, number, number]];
  build(p: Params): Promise<void>;
  frame?(p: Params): void;
}

const q = (axis: [number, number, number], angle: number): [number, number, number, number] => {
  const t = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis), angle);
  return [t.x, t.y, t.z, t.w];
};
const spawn = (b: BodySpec) => client.spawn(b);
const box = (h: [number, number, number], pos: [number, number, number], material: number, more: Partial<BodySpec> = {}) =>
  spawn({ prims: [prim(P.box, h)], material, pos, ...more });

// ---- read-outs shared by the scenes
let watched: { id: number; label: string; r: number; e: number; phase: number; top: number; bounce: number; prev: number }[] = [];
let floorMaterial = MAT.concrete;

const scenes: Scene[] = [
  {
    name: 'Materials',
    doc: 'A ball of each material dropped on the floor. Each bounces to e^2 x the drop height, e being the larger restitution of ball and floor.',
    sliders: [
      { key: 'h', label: 'Drop height', min: 0.5, max: 10, step: 0.1, value: 2, unit: 'm' },
      { key: 'r', label: 'Ball radius', min: 0.05, max: 0.5, step: 0.01, value: 0.15, unit: 'm' },
    ],
    camera: [[0, 3, 14], [0, 1.2, 0]],
    async build(p) {
      watched = [];
      const mats = MATERIALS.map((m, i) => ({ m, i })).filter(({ m }) => m !== 'crush');
      for (let k = 0; k < mats.length; k++) {
        const { m, i } = mats[k];
        const x = (k - (mats.length - 1) / 2) * Math.max(0.6, p.r * 3);
        const id = await spawn({ prims: [prim(P.sphere, [p.r])], material: i, pos: [x, p.h + p.r, 0] });
        watched.push({ id, label: m, r: p.r, e: Math.max(MATERIAL_PROPS[i][2], MATERIAL_PROPS[floorMaterial][2]), phase: 0, top: 0, bounce: 0, prev: 1e9 });
      }
    },
    frame(p) {
      const v = new THREE.Vector3();
      const now = client.cur[0];
      for (const w of watched) {
        if (!dummies.poseOf(client.cur, w.id, v)) continue;
        const y = v.y - w.r;
        // (phase 0 falling to the floor, 1 rising after the first bounce, 2 done; `bounce` holds when phase 1 began)
        if (w.phase === 0) {
          // (rising after having come down to the floor: a fast rebound is already well up by the next frame; `top`
          // holds the lowest it came while falling)
          if (w.prev === 1e9) w.top = y;
          w.top = Math.min(w.top, y);
          if (w.top < 0.02 && y > w.prev + 1e-4) { w.phase = 1; w.top = y; w.bounce = now; }
          else if (y < 0.003 && w.prev < 0.003 && now > 0.2 + Math.sqrt((2 * p.h) / 9.81)) { w.phase = 2; w.bounce = 0; }
        } else if (w.phase === 1) {
          if (y > w.top) w.top = y;
          else if (w.top - y > 0.005 || now - w.bounce > 1.5) { w.bounce = w.top; w.phase = 2; }
        }
        w.prev = y;
      }
      table.rows(watched.map((w) => [w.label, w.e.toFixed(2), (w.e * w.e * p.h).toFixed(2), w.phase === 2 ? w.bounce.toFixed(2) : w.phase === 1 ? w.top.toFixed(2) + '..' : '-']));
    },
  },
  {
    name: 'Stack',
    doc: 'A tower of boxes. Push it, shoot it, or turn the solver down until it will not stand.',
    sliders: [
      { key: 'n', label: 'Boxes', min: 1, max: 40, step: 1, value: 12 },
      { key: 's', label: 'Box size', min: 0.1, max: 1.5, step: 0.05, value: 0.5, unit: 'm' },
      { key: 'm', label: 'Material', min: 0, max: MATERIALS.length - 1, step: 1, value: MAT.wood, doc: MATERIALS.join(', ') },
    ],
    camera: [[6, 4, 10], [0, 2.5, 0]],
    async build(p) {
      for (let i = 0; i < p.n; i++) await box([p.s / 2, p.s / 2, p.s / 2], [0, p.s / 2 + i * p.s, 0], p.m);
    },
  },
  {
    name: 'Wall',
    doc: 'A brick wall and a ball fired into it.',
    sliders: [
      { key: 'rows', label: 'Rows', min: 1, max: 20, step: 1, value: 8 },
      { key: 'cols', label: 'Bricks a row', min: 2, max: 20, step: 1, value: 10 },
      { key: 'v', label: 'Ball speed', min: 1, max: 80, step: 1, value: 25, unit: 'm/s' },
      { key: 'mass', label: 'Ball mass', min: 1, max: 500, step: 1, value: 60, unit: 'kg' },
    ],
    camera: [[14, 4, 10], [0, 1.5, 0]],
    async build(p) {
      const bw = 0.4, bh = 0.2, bd = 0.2;
      for (let r = 0; r < p.rows; r++) {
        const off = r % 2 ? bw / 2 : 0;
        for (let c = 0; c < p.cols; c++) await box([bw / 2 - 0.002, bh / 2, bd / 2], [(c - p.cols / 2) * bw + off, bh / 2 + r * bh, 0], MAT.concrete, { mass: 3 });
      }
      const rad = Math.cbrt((p.mass / 7850) * 3 / (4 * Math.PI));
      await spawn({ prims: [prim(P.sphere, [rad])], material: MAT.steel, mass: p.mass, ccd: true, pos: [0, Math.min(p.rows * bh * 0.6, 1.5), 12], vel: [0, 1.2, -p.v] });
    },
  },
  {
    name: 'Dominoes',
    doc: 'A curve of dominoes; the first is pushed over.',
    sliders: [
      { key: 'n', label: 'Dominoes', min: 3, max: 120, step: 1, value: 50 },
      { key: 'gap', label: 'Spacing', min: 0.15, max: 0.7, step: 0.01, value: 0.32, unit: 'm' },
      { key: 'h', label: 'Height', min: 0.2, max: 1.5, step: 0.05, value: 0.5, unit: 'm' },
    ],
    camera: [[0, 7, 12], [0, 0, 2]],
    async build(p) {
      const ids: number[] = [];
      for (let i = 0; i < p.n; i++) {
        const a = (i / p.n) * Math.PI * 1.4 - 0.7 * Math.PI, R = (p.n * p.gap) / (Math.PI * 1.4);
        const x = Math.sin(a) * R, z = -Math.cos(a) * R + R * 0.6;
        ids.push(await box([p.h * 0.08, p.h / 2, p.h * 0.25], [x, p.h / 2, z], MAT.wood, { rot: q([0, 1, 0], -a) }));
      }
      setTimeout(() => client.kick(ids[0], [Math.cos(-0.7 * Math.PI) * 1.2, 0, Math.sin(-0.7 * Math.PI) * 1.2]), 600);
    },
  },
  {
    name: "Newton's cradle",
    doc: 'Hardened steel balls on pivots. Lift one or more and let go: momentum and energy pass along the row.',
    sliders: [
      { key: 'n', label: 'Balls', min: 2, max: 9, step: 1, value: 5 },
      { key: 'lift', label: 'Lifted', min: 1, max: 4, step: 1, value: 1 },
      { key: 'a', label: 'Lift angle', min: 5, max: 80, step: 1, value: 35, unit: 'deg' },
      { key: 'mat', label: 'Ball material', min: 0, max: MATERIALS.length - 1, step: 1, value: MAT.bearing, doc: MATERIALS.join(', ') },
    ],
    camera: [[0, 1.8, 4.5], [0, 1.0, 0]],
    async build(p) {
      const r = 0.12, L = 1.0, top = 2.0;
      const beam = await box([p.n * r + 0.3, 0.04, 0.04], [0, top + 0.04, 0], MAT.steel, { fixed: true });
      for (let i = 0; i < p.n; i++) {
        const x = (i - (p.n - 1) / 2) * 2 * r * 1.001;
        const lifted = i < p.lift;
        const ang = lifted ? (p.a * Math.PI) / 180 : 0;
        const pivot: [number, number, number] = [x, top, 0];
        const at: [number, number, number] = [x - Math.sin(ang) * L, top - Math.cos(ang) * L, 0];
        const ball = await spawn({ prims: [prim(P.sphere, [r]), prim(P.cylinder, [L / 2 - r / 2, 0.006], [0, L / 2 + r / 2, 0], [0, 0, 0, 1], 2)], material: p.mat, pos: at, rot: q([0, 0, 1], -ang), angularDamping: 0, linearDamping: 0 });
        await client.joint(J.ball, beam, ball, pivot, [0, 0, 1]);
      }
    },
  },
  {
    name: 'Wrecking ball',
    doc: 'A heavy ball on a chain swings into a stack.',
    sliders: [
      { key: 'mass', label: 'Ball mass', min: 50, max: 5000, step: 10, value: 1200, unit: 'kg' },
      { key: 'L', label: 'Chain length', min: 2, max: 14, step: 0.5, value: 8, unit: 'm' },
      { key: 'a', label: 'Release angle', min: 10, max: 89, step: 1, value: 60, unit: 'deg' },
    ],
    camera: [[16, 7, 14], [0, 3, 0]],
    async build(p) {
      for (let y = 0; y < 6; y++) for (let x = 0; x < 3; x++) await box([0.5, 0.5, 0.5], [x - 1, 0.5 + y, 0], MAT.wood, { mass: 40 });
      const top = p.L + 1.6, ang = (p.a * Math.PI) / 180;
      const anchor = await box([0.2, 0.2, 0.2], [0, top, 2.2], MAT.steel, { fixed: true });
      const rad = Math.cbrt((p.mass / 7850) * 3 / (4 * Math.PI));
      const ball = await spawn({ prims: [prim(P.sphere, [rad])], material: MAT.steel, mass: p.mass, pos: [0, top - Math.cos(ang) * p.L, 2.2 + Math.sin(ang) * p.L], linearDamping: 0, angularDamping: 0.1 });
      await client.joint(J.rope, anchor, ball, [0, top, 2.2], [1, 0, 0], [0, p.L]);
    },
  },
  {
    name: 'Projectiles',
    doc: 'Fast balls at a thin board. Swept (CCD) bodies never pass through; plain ones can at high speed.',
    sliders: [
      { key: 'v', label: 'Speed', min: 5, max: 600, step: 5, value: 200, unit: 'm/s' },
      { key: 'mass', label: 'Mass', min: 0.01, max: 20, step: 0.01, value: 0.5, unit: 'kg' },
      { key: 'ccd', label: 'Swept (CCD)', min: 0, max: 1, step: 1, value: 1 },
      { key: 't', label: 'Board thickness', min: 0.01, max: 0.3, step: 0.01, value: 0.03, unit: 'm' },
    ],
    camera: [[8, 2.5, 6], [0, 1.2, 0]],
    async build(p) {
      await box([1.5, 1.2, p.t / 2], [0, 1.2, 0], MAT.wood, { fixed: true });
      const rad = Math.max(0.02, Math.cbrt((p.mass / 7850) * 3 / (4 * Math.PI)));
      for (let i = 0; i < 5; i++) {
        setTimeout(() => void spawn({ prims: [prim(P.sphere, [rad])], material: MAT.steel, mass: p.mass, ccd: p.ccd > 0, pos: [(i - 2) * 0.5, 1.2, 6], vel: [0, 0, -p.v] }), 300 + i * 400);
      }
    },
  },
  {
    name: 'Explosion',
    doc: 'A pyramid of crates and a blast at its foot a second in. Click anywhere with Explode for more.',
    sliders: [
      { key: 'power', label: 'Power', min: 50, max: 5000, step: 10, value: 1200, unit: 'N s' },
      { key: 'radius', label: 'Radius', min: 1, max: 20, step: 0.5, value: 7, unit: 'm' },
      { key: 'n', label: 'Pyramid base', min: 2, max: 10, step: 1, value: 6 },
    ],
    camera: [[12, 6, 14], [0, 2, 0]],
    async build(p) {
      for (let y = 0; y < p.n; y++) for (let x = 0; x < p.n - y; x++) for (let z = 0; z < p.n - y; z++)
        await box([0.4, 0.4, 0.4], [(x - (p.n - y - 1) / 2) * 0.82, 0.4 + y * 0.8, (z - (p.n - y - 1) / 2) * 0.82], MAT.wood, { mass: 25 });
      setTimeout(() => void client.explode([0.3, 0.2, 2.2], p.radius, p.power), 1000);
    },
  },
  {
    name: 'Bridge',
    doc: 'Planks hinged end to end between two piers; each hinge breaks past its strength. Weights fall on it.',
    sliders: [
      { key: 'n', label: 'Planks', min: 3, max: 30, step: 1, value: 12 },
      { key: 'break', label: 'Hinge strength', min: 500, max: 60000, step: 500, value: 9000, unit: 'N' },
      { key: 'w', label: 'Weight', min: 10, max: 2000, step: 10, value: 300, unit: 'kg' },
    ],
    camera: [[0, 5, 14], [0, 2.5, 0]],
    async build(p) {
      const len = 0.8, y = 3, span = p.n * len;
      const left = await box([0.5, y / 2, 1], [-span / 2 - 0.5, y / 2, 0], MAT.concrete, { fixed: true });
      const right = await box([0.5, y / 2, 1], [span / 2 + 0.5, y / 2, 0], MAT.concrete, { fixed: true });
      let prev = left;
      for (let i = 0; i < p.n; i++) {
        const x = -span / 2 + len / 2 + i * len;
        const id = await box([len / 2 - 0.01, 0.05, 0.8], [x, y - 0.05, 0], MAT.wood, { mass: 15 });
        await client.joint(J.hinge, prev, id, [x - len / 2, y - 0.05, 0], [0, 0, 1], [-1.2, 1.2], p.break);
        prev = id;
      }
      await client.joint(J.hinge, prev, right, [span / 2, y - 0.05, 0], [0, 0, 1], [-1.2, 1.2], p.break);
      for (let k = 0; k < 3; k++) setTimeout(() => void box([0.3, 0.3, 0.3], [(k - 1) * span * 0.3, y + 4 + k, 0], MAT.steel, { mass: p.w }), 800 + k * 900);
    },
  },
  {
    name: 'Friction ramp',
    doc: 'Blocks of each material on a tilting ramp. A block slides once the ramp is steeper than atan(mu), mu the smaller friction of block and ramp.',
    sliders: [
      { key: 'a', label: 'Ramp angle', min: 0, max: 60, step: 0.5, value: 22, unit: 'deg' },
      { key: 'm', label: 'Ramp material', min: 0, max: MATERIALS.length - 1, step: 1, value: MAT.concrete, doc: MATERIALS.join(', ') },
    ],
    camera: [[0, 5, 12], [0, 2, 0]],
    async build(p) {
      const ang = (p.a * Math.PI) / 180, L = 10, W = 10;
      const rot = q([1, 0, 0], ang);
      const c: [number, number, number] = [0, Math.sin(ang) * L / 2 + 0.2, 0];
      await box([W / 2, 0.1, L / 2], c, p.m, { fixed: true, rot });
      watched = [];
      const mats = MATERIALS.map((m, i) => ({ m, i })).filter(({ m }) => !['crush', 'foam', 'mud'].includes(m));
      for (let k = 0; k < mats.length; k++) {
        const { m, i } = mats[k];
        const local = new THREE.Vector3((k - (mats.length - 1) / 2) * (W / mats.length), 0.1 + 0.2, -L * 0.3).applyQuaternion(new THREE.Quaternion(...rot));
        const id = await box([0.15, 0.15, 0.2], [c[0] + local.x, c[1] + local.y + 0.02, c[2] + local.z], i, { rot });
        const mu = Math.min(MATERIAL_PROPS[i][1], MATERIAL_PROPS[p.m][1]);
        watched.push({ id, label: m, r: 0, e: mu, phase: 0, top: 0, bounce: 0, prev: 1e9 });
      }
    },
    frame(p) {
      const v = new THREE.Vector3();
      table.rows(watched.map((w) => {
        const slides = Math.atan(w.e) * 180 / Math.PI;
        const moving = dummies.poseOf(client.cur, w.id, v) && v.y < 0.5;
        return [w.label, w.e.toFixed(2), slides.toFixed(1), p.a > slides ? 'slides' : 'holds', moving ? 'off' : ''];
      }));
    },
  },
  {
    name: 'Momentum',
    doc: 'A sliding block hits a resting one on ice. Equal masses swap speeds (if elastic); a heavy one carries a light one on.',
    sliders: [
      { key: 'm1', label: 'Moving mass', min: 1, max: 5000, step: 1, value: 1000, unit: 'kg' },
      { key: 'm2', label: 'Resting mass', min: 1, max: 5000, step: 1, value: 10, unit: 'kg' },
      { key: 'v', label: 'Speed', min: 0.5, max: 30, step: 0.5, value: 8, unit: 'm/s' },
      { key: 'mat', label: 'Material', min: 0, max: MATERIALS.length - 1, step: 1, value: MAT.bearing, doc: MATERIALS.join(', ') },
    ],
    camera: [[0, 4, 14], [0, 0.5, -2]],
    async build(p) {
      await box([2, 0.05, 30], [0, 0.05, -10], MAT.ice, { fixed: true });
      const a = await box([0.5, 0.5, 0.5], [0, 0.61, 6], p.mat, { mass: p.m1, vel: [0, 0, -p.v], linearDamping: 0 });
      const b = await box([0.5, 0.5, 0.5], [0, 0.61, 0], p.mat, { mass: p.m2, linearDamping: 0 });
      watched = [{ id: a, label: 'moving', r: p.m1, e: 0, phase: 0, top: 0, bounce: 0, prev: 1e9 }, { id: b, label: 'resting', r: p.m2, e: 0, phase: 0, top: 0, bounce: 0, prev: 1e9 }];
    },
    frame() {
      void Promise.all(watched.map((w) => client.info(w.id))).then((infos) => {
        table.rows(watched.map((w, i) => {
          const f = infos[i];
          return [w.label, w.r.toFixed(0), f ? (-f.vel[2]).toFixed(2) : '-', f ? (f.mass * -f.vel[2]).toFixed(0) : '-', f ? f.ke.toFixed(0) : '-'];
        }));
      });
    },
  },
];

// ---- the panel
let current = scenes[0];
const params: Record<string, Params> = {};
for (const s of scenes) params[s.name] = Object.fromEntries(s.sliders.map((x) => [x.key, x.value]));

const pick = panel.section('Scene');
for (const s of scenes) pick.button(s.name, () => void choose(s));
const docLine = pick.note('');
const sceneSec = panel.section('Numbers');
const world = panel.section('World');
world.slider({ label: 'Gravity', min: 0, max: 30, step: 0.01, value: 9.81, unit: 'm/s2', onChange: (v) => client.setGravity(v) });
world.slider({ label: 'Solver substeps', min: 1, max: 16, step: 1, value: 4, doc: 'Rapier solver iterations a 1/120 s step', onChange: (v) => client.setSolver(v) });
world.select({ label: 'Floor', options: MATERIALS.filter((m) => m !== 'crush'), value: 'concrete', onChange: (v) => { floorMaterial = MAT[v]; void stage.reset(); } });
const tools = panel.section('Tools');
tools.slider({ label: 'Push', min: 1, max: 2000, step: 1, value: stage.power.push, unit: 'N s', onChange: (v) => { stage.power.push = v; } });
tools.slider({ label: 'Shot speed', min: 1, max: 400, step: 1, value: stage.power.shot, unit: 'm/s', onChange: (v) => { stage.power.shot = v; } });
tools.slider({ label: 'Shot mass', min: 0.01, max: 100, step: 0.01, value: stage.power.shotMass, unit: 'kg', onChange: (v) => { stage.power.shotMass = v; } });
tools.slider({ label: 'Blast', min: 10, max: 8000, step: 10, value: stage.power.blast, unit: 'N s', onChange: (v) => { stage.power.blast = v; } });
tools.slider({ label: 'Blast radius', min: 0.5, max: 30, step: 0.5, value: stage.power.blastRadius, unit: 'm', onChange: (v) => { stage.power.blastRadius = v; } });
tools.select({ label: 'Drop', options: ['box', 'ball', 'capsule'], value: 'box', onChange: (v) => { stage.power.drop = v; } });
const read = panel.section('Read-outs');
const keOut = read.readout('Kinetic energy');
const pOut = read.readout('Momentum');
const hitOut = read.readout('Last hard hit');
const breakOut = read.readout('Breaks');
let table = read.table(['', '', '', '']);
let breaks = 0;

const TABLE_HEADS: Record<string, string[]> = {
  Materials: ['material', 'e', 'e2 h', 'bounce'],
  'Friction ramp': ['block', 'mu', 'slides past', 'now', ''],
  Momentum: ['block', 'kg', 'v m/s', 'p N s', 'KE J'],
};

async function choose(s: Scene): Promise<void> {
  current = s;
  hashScene(s.name);
  docLine.textContent = s.doc;
  sceneSec.body.replaceChildren();
  const p = params[s.name];
  for (const x of s.sliders) sceneSec.slider({ label: x.label, min: x.min, max: x.max, step: x.step, value: p[x.key], unit: x.unit, doc: x.doc, onChange: (v) => { p[x.key] = v; } });
  sceneSec.button('Reset', () => void stage.reset(), 'pp-primary');
  read.body.querySelector('table')?.remove();
  table = read.table(TABLE_HEADS[s.name] ?? []);
  stage.look(...s.camera);
  await stage.reset();
}

stage.setReset(async () => {
  watched = [];
  breaks = 0;
  breakOut.set('0');
  await stage.clearWorld(floorMaterial);
  await current.build(params[current.name]);
});

client.onEvents((d) => {
  for (let i = 0; i < d.length; i += EV_REC) {
    if (d[i] === EV.impact && d[i + 10] > 3) hitOut.set(`${d[i + 3].toFixed(1)} N s, ${d[i + 10].toFixed(1)} m/s`);
    else if (d[i] === EV.break) breakOut.set(String(++breaks));
  }
});

let since = 0;
stage.onFrame((dt) => {
  current.frame?.(params[current.name]);
  since += dt;
  if (since > 0.25) {
    since = 0;
    void client.energy().then((e) => {
      keOut.set(`${e.ke.toFixed(0)} J`);
      pOut.set(`${Math.hypot(...e.momentum).toFixed(0)} N s`);
    });
  }
});

await choose(sceneFromHash(scenes));
addEventListener('hashchange', () => { const s = sceneFromHash(scenes); if (s !== current) void choose(s); });
// (for the checks: engine/physics/tools/shots.mjs)
(window as unknown as { __pg: unknown }).__pg = {
  scenes: scenes.map((s) => s.name),
  choose: (name: string) => choose(scenes.find((s) => s.name === name) ?? scenes[0]),
  table: () => [...document.querySelectorAll('.pp-table tr')].map((r) => [...r.children].map((c) => c.textContent)),
  stage,
};
