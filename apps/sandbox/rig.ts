// The rig's sandbox page (PLAN.md Phase 3's acceptance): Clay's clips on an Adam body, on the street's 18 bones,
// beside today's person. Today's person is drawn by Clay's own people viewer (src/editor/peoplePreview.ts PeopleStage,
// imported, unchanged). The Adam body comes from the accra-human worker, baked in the street rig's rest
// (rig.rs), and is skinned with Clay's formula (src/npc/materials.ts skinGlsl: linear blend skinning of 3 x 4
// matrices, normals by the same matrices) on the CPU, from the same clip texture: each frame's rig matrices
// (clipMatrices, skeleton 0) are moved onto the body's own joints the way the game moves the main character's
// (ownMatrices: the rig's turns, the body's joints). One change: the clips draw the head 6 % larger (a scale baked into
// the head bone for the old people); Adam's head is sized for its age (ADR-0007), so the scale is taken out.
// The skin picker poses the body on the full rig instead (the worker's 'pose': wasm/accra-human/src/pose.rs, ADR-0003):
// its twist bones, its pose-space correctives, or dual quaternions, from the same 18 matrices.
//
// window.__rig: { ready, sheet(opts) } for tools/human/rig_shots.mjs.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PeopleStage } from '../../src/editor/peoplePreview';
import { clipMatrices, ownMatrices } from '../../src/editor/rig/skeleton';
import type { PeopleModels } from '../../src/npc/assets';
import { B, N_BONE } from '../../src/npc/pose';
import type { Bake, DnaReport, HumanReply, HumanRequest, Posed, Skin, Topology } from '../../src/human/protocol';

const PACK = '/data/v1/npc/human/';
const PEOPLE = '/data/v1/npc/';
/** the bodies shown: today's Sketchfab people and Adam adults of the same sex */
const BODIES = {
  male: { today: 'lp_m_tee', dna: '{"schemaVersion":1,"body":{"age":30,"sex":1}}' },
  female: { today: 'lp_f_casual', dna: '{"schemaVersion":1,"body":{"age":30,"sex":0}}' },
} as const;
type Sex = keyof typeof BODIES;
const STREET_ALL = 48;
const TILT = 0.06;
const AIM = 0.92;

// ---- the worker
/** a request without its id (Omit over each member of the union) */
type Ask = HumanRequest extends infer R ? (R extends unknown ? Omit<R, 'id'> : never) : never;
class HumanClient {
  private readonly w = new Worker(new URL('../../src/human/worker.ts', import.meta.url), { type: 'module' });
  private next = 1;
  private readonly wait = new Map<number, (r: HumanReply) => void>();
  constructor() {
    this.w.onmessage = (ev: MessageEvent<HumanReply>) => { this.wait.get(ev.data.id)?.(ev.data); this.wait.delete(ev.data.id); };
  }
  ask(m: Ask): Promise<HumanReply> {
    const id = this.next++;
    return new Promise((ok) => { this.wait.set(id, ok); this.w.postMessage({ ...m, id }); });
  }
}

// ---- the Adam body: a mesh skinned on the CPU
class Body {
  readonly mesh: THREE.Mesh;
  private readonly pos: Float32Array;
  private readonly nrm: Float32Array;
  constructor(readonly topo: Topology, readonly bake: Bake) {
    const g = new THREE.BufferGeometry();
    this.pos = bake.position.slice();
    this.nrm = bake.normal.slice();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(topo.index, 1));
    // the face's parts are groups after the body's (ADR-0009): plain colours here, one lash set
    const skin = new THREE.MeshStandardMaterial({ color: 0xa88c76, roughness: 0.6, metalness: 0 });
    const plain = (kind: string, id: string): THREE.Material => {
      if (kind === 'eyes') return new THREE.MeshStandardMaterial({ color: 0xe9e4dc, roughness: 0.15 });
      if (kind === 'teeth') return new THREE.MeshStandardMaterial({ color: 0xece4d2, roughness: 0.35 });
      if (kind === 'tongue') return new THREE.MeshStandardMaterial({ color: 0xa24f4f, roughness: 0.5 });
      return id === 'lashes-01' ? new THREE.MeshStandardMaterial({ color: 0x231a15, side: THREE.DoubleSide }) : new THREE.MeshBasicMaterial({ visible: false });
    };
    for (let k = 0; k < topo.groups.length / 2; k++) g.addGroup(topo.groups[2 * k], topo.groups[2 * k + 1], k);
    this.mesh = new THREE.Mesh(g, topo.groups.length >= 4 ? [skin, ...topo.parts.map((q) => plain(q.kind, q.id))] : skin);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }
  /** a pose made in the worker on the full rig */
  apply(p: Posed): void {
    this.pos.set(p.position);
    this.nrm.set(p.normal);
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.normal.needsUpdate = true;
  }
  /** the street joints in the rest (Clay's 18 first) */
  get own(): Float32Array { return this.bake.street!; }
  /** pose by 48 bones' 3 x 4 matrices (by rows): p = sum w M p0, n = normalise(sum w M3 n0) (skinGlsl) */
  pose(m: Float32Array): void {
    const { index: si, weight: sw } = this.topo.skin, p0 = this.bake.position, n0 = this.bake.normal;
    for (let v = 0; v < this.topo.vertices; v++) {
      const x = p0[3 * v], y = p0[3 * v + 1], z = p0[3 * v + 2], nx = n0[3 * v], ny = n0[3 * v + 1], nz = n0[3 * v + 2];
      let px = 0, py = 0, pz = 0, qx = 0, qy = 0, qz = 0;
      for (let k = 0; k < 4; k++) {
        const w = sw[4 * v + k];
        if (w === 0) continue;
        const o = si[4 * v + k] * 12;
        px += w * (m[o] * x + m[o + 1] * y + m[o + 2] * z + m[o + 3]);
        py += w * (m[o + 4] * x + m[o + 5] * y + m[o + 6] * z + m[o + 7]);
        pz += w * (m[o + 8] * x + m[o + 9] * y + m[o + 10] * z + m[o + 11]);
        qx += w * (m[o] * nx + m[o + 1] * ny + m[o + 2] * nz);
        qy += w * (m[o + 4] * nx + m[o + 5] * ny + m[o + 6] * nz);
        qz += w * (m[o + 8] * nx + m[o + 9] * ny + m[o + 10] * nz);
      }
      const l = Math.hypot(qx, qy, qz) || 1;
      this.pos[3 * v] = px; this.pos[3 * v + 1] = py; this.pos[3 * v + 2] = pz;
      this.nrm[3 * v] = qx / l; this.nrm[3 * v + 1] = qy / l; this.nrm[3 * v + 2] = qz / l;
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.normal.needsUpdate = true;
  }
}

// ---- a stage for the Adam body, framed as PeopleStage frames its person
class OurStage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  private body: Body | null = null;
  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    this.renderer.toneMappingExposure = 0.85;
    this.scene.background = new THREE.Color(0xe4e0d8);
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(0.45, 0.8, 0.4).multiplyScalar(6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 2.5, bottom: -0.5 });
    this.scene.add(sun, new THREE.HemisphereLight(0xeef2ff, 0x8a8073, 0.5));
    const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.MeshStandardMaterial({ color: 0xbdb5a8, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
  }
  show(b: Body): void {
    if (this.body) this.scene.remove(this.body.mesh);
    this.body = b;
    this.scene.add(b.mesh);
  }
  draw(w: number, h: number, turn: number, zoom = 1): void {
    const pr = Math.min(2, window.devicePixelRatio || 1);
    if (this.renderer.getPixelRatio() !== pr) this.renderer.setPixelRatio(pr);
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) this.renderer.setSize(w, h, false);
    const d = 4.6 / zoom;
    this.camera.aspect = w / h;
    this.camera.position.set(Math.sin(turn) * Math.cos(TILT) * d, AIM + 0.03 + Math.sin(TILT) * d, Math.cos(turn) * Math.cos(TILT) * d);
    this.camera.lookAt(0, AIM, 0);
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  }
}

// ---- the clips on the body's own joints
const rigM = new Float32Array(N_BONE * 12), m0 = new Float32Array(N_BONE * 12), m1 = new Float32Array(N_BONE * 12);
const ownM = new Float32Array(N_BONE * 12), all = new Float32Array(STREET_ALL * 12);

/** clip frame `fr` (fractional, the two nearest frames blended as skinGlsl does) as the 48 bones' matrices for `body` */
function frameFor(ppl: PeopleModels, rigRest: ArrayLike<number>, clip: { row: number; len: number }, fr: number, body: Body): Float32Array {
  const f0 = Math.min(Math.floor(fr), clip.len - 1), f1 = f0 + 1 >= clip.len ? 0 : f0 + 1, ft = fr - f0;
  const animW = ppl.look.animW ?? 0;
  clipMatrices(ppl.anim, animW, 0, clip.row + f0, m0);
  clipMatrices(ppl.anim, animW, 0, clip.row + f1, m1);
  for (let i = 0; i < rigM.length; i++) rigM[i] = m0[i] * (1 - ft) + m1[i] * ft;
  // the head's 6 % out: each turn made a pure rotation again (only the head carries a scale)
  for (let b = 0; b < N_BONE; b++) {
    const o = b * 12, s = Math.cbrt(Math.abs(det3(rigM, o)));
    if (s > 1e-6 && Math.abs(s - 1) > 1e-4) for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) rigM[o + k] /= s;
  }
  ownMatrices(rigM, rigRest, body.own.subarray(0, N_BONE * 3), ownM);
  all.set(ownM);
  // the finger bones move with their hand (Clay's people viewer draws them so too)
  for (let k = 0; k < 30; k++) all.set(ownM.subarray((k < 15 ? B.handL : B.handR) * 12, (k < 15 ? B.handL : B.handR) * 12 + 12), (N_BONE + k) * 12);
  return all;
}

function det3(m: Float32Array, o: number): number {
  return m[o] * (m[o + 5] * m[o + 10] - m[o + 6] * m[o + 9]) - m[o + 1] * (m[o + 4] * m[o + 10] - m[o + 6] * m[o + 8]) + m[o + 2] * (m[o + 4] * m[o + 9] - m[o + 5] * m[o + 8]);
}

// ---- the page
interface SheetOpts { sex: Sex; turn: number; skin?: Skin; at?: number; cols?: number; w?: number; h?: number; zoom?: number; title?: string }
declare global { interface Window { __rig: { ready: Promise<void>; clips: string[]; sheet(o: SheetOpts): Promise<string>; notes: Record<string, unknown> } } }

async function main(): Promise<void> {
  const todayCanvas = document.getElementById('today') as HTMLCanvasElement;
  const oursCanvas = document.getElementById('ours') as HTMLCanvasElement;
  const note = document.getElementById('note')!;
  const stage = new PeopleStage(todayCanvas, PEOPLE);
  const ours = new OurStage(oursCanvas);
  const human = new HumanClient();

  const t0 = performance.now();
  const [, load] = await Promise.all([stage.ready(), human.ask({ type: 'load', url: new URL(PACK, location.href).href })]);
  if (load.type !== 'load') throw new Error(load.type === 'error' ? load.message : `load: ${load.type}`);
  const bodies: Partial<Record<Sex, Body>> = {};
  const reports: Partial<Record<Sex, DnaReport>> = {};
  for (const sex of Object.keys(BODIES) as Sex[]) {
    const r = await human.ask({ type: 'bake', dna: BODIES[sex].dna, pose: 'street' });
    if (r.type !== 'bake') throw new Error(r.type === 'error' ? r.message : `bake: ${r.type}`);
    bodies[sex] = new Body(load.topology, r.bake);
    reports[sex] = r.report;
  }
  const ppl = (stage as unknown as { ppl: PeopleModels }).ppl;
  const rigRest = stage.restOf(-1);
  stage.playing = false;
  stage.moving = false;
  const clips = stage.clips;
  const loadMs = performance.now() - t0;

  const clipSel = document.getElementById('clip') as HTMLSelectElement;
  for (const c of clips) clipSel.add(new Option(c.name, c.name));
  const sexSel = document.getElementById('sex') as HTMLSelectElement;
  const viewSel = document.getElementById('view') as HTMLSelectElement;
  const play = document.getElementById('play') as HTMLInputElement;
  const skinSel = document.getElementById('skin') as HTMLSelectElement;
  const timing = { poses: 0, poseMs: 0, prepareMs: [] as number[] };

  /** one picture of each: clip `name` held `s` seconds in, the camera `turn` about them; the body skinned by `skin` */
  const shoot = async (sex: Sex, name: string, s: number, turn: number, w: number, h: number, zoom = 1, skin: Skin = 'street') => {
    const today = stage.bodies.find((b) => b.name === BODIES[sex].today);
    const clip = clips.find((c) => c.name === name)!;
    const body = bodies[sex]!;
    const m = frameFor(ppl, rigRest, clip, (s * 30) % clip.len, body);
    if (skin === 'street') body.pose(m);
    else {
      const r = await human.ask({ type: 'pose', dna: BODIES[sex].dna, street: m.slice(0, N_BONE * 12), skin });
      if (r.type !== 'pose') throw new Error(r.type === 'error' ? r.message : `pose: ${r.type}`);
      body.apply(r.posed);
      timing.poses++;
      timing.poseMs += r.posed.ms - (r.posed.prepareMs ?? 0);
      if (r.posed.prepareMs !== undefined) timing.prepareMs.push(Math.round(r.posed.prepareMs));
    }
    // both drawn after the pose arrives, in one go (a sheet copies the canvases straight after)
    if (today) {
      stage.show(today.index);
      stage.turn = turn; stage.tilt = TILT; stage.zoom = zoom; stage.aim = AIM;
      stage.hold(name, s);
      stage.draw(w, h, 0);
    }
    ours.show(body);
    // (a turn clip turns the body over it: the viewer's heading, not a bone's)
    body.mesh.rotation.y = today ? stage.yawNow : 0;
    ours.draw(w, h, turn, zoom);
  };

  let t = 0, last = performance.now();
  let busy = false;
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    if (busy) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (play.checked) t += dt;
    const r = todayCanvas.parentElement!.getBoundingClientRect();
    busy = true;
    shoot(sexSel.value as Sex, clipSel.value, t, Number(viewSel.value), Math.max(1, r.width | 0), Math.max(1, r.height | 0), 1, skinSel.value as Skin)
      .catch((e: unknown) => { note.textContent = String(e); })
      .finally(() => { busy = false; });
  };

  const sheet = async (o: SheetOpts): Promise<string> => {
    const cols = o.cols ?? 8, w = o.w ?? 150, h = o.h ?? 270, top = 30, lab = 16;
    const pr = Math.min(2, window.devicePixelRatio || 1);
    const cw = 2 * w * pr, ch = (h + lab) * pr;
    const out = document.getElementById('sheet') as HTMLCanvasElement;
    out.width = cols * cw;
    out.height = top * pr + Math.ceil(clips.length / cols) * ch;
    const g = out.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, out.width, out.height);
    g.fillStyle = '#222';
    g.font = `${13 * pr}px system-ui, sans-serif`;
    g.fillText(o.title ?? '', 10 * pr, 20 * pr);
    for (const [i, c] of clips.entries()) {
      const x = (i % cols) * cw, y = top * pr + Math.floor(i / cols) * ch;
      await shoot(o.sex, c.name, (o.at ?? 0.4) * c.len / 30, o.turn, w, h, o.zoom ?? 1, o.skin ?? 'street');
      g.drawImage(todayCanvas, x, y, w * pr, h * pr);
      g.drawImage(oursCanvas, x + w * pr, y, w * pr, h * pr);
      g.fillStyle = '#222';
      g.font = `${11 * pr}px system-ui, sans-serif`;
      g.fillText(`${c.name}  (today | Adam)`, x + 4 * pr, y + (h + 12) * pr);
    }
    return out.toDataURL('image/jpeg', 0.86);
  };

  window.__rig.clips = clips.map((c) => c.name);
  window.__rig.sheet = sheet;
  window.__rig.notes = {
    loadMs: Math.round(loadMs), clips: clips.length, vertices: load.topology.vertices,
    stature: Object.fromEntries(Object.entries(reports).map(([k, r]) => [k, r!.statureM])),
    /** the full rig in the worker: poses made, the mean pose (ms), each making of a body's full rig (ms) */
    get pose() { return { poses: timing.poses, meanMs: timing.poses ? +(timing.poseMs / timing.poses).toFixed(2) : 0, prepareMs: timing.prepareMs }; },
  };
  note.textContent = `${clips.length} clips; loaded in ${Math.round(loadMs)} ms`;
  requestAnimationFrame(loop);
}

let done!: () => void, fail!: (e: unknown) => void;
window.__rig = { ready: new Promise<void>((a, b) => { done = a; fail = b; }), clips: [], sheet: async () => '', notes: {} };
main().then(done, (e) => { document.getElementById('note')!.textContent = String(e); fail(e); });
