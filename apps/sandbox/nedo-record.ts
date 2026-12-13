// A research harness, not part of the game or of Adam (7 Dec 2026, for docs/adam/research/cloth/nedo.md):
// Kobina asked how NeDO (Neural Deformable Optimizer) does against Adam's live cloth. This page makes one person
// through the library as the street-life playground does (src/human/spawn.ts: HumanKit.spawn from a DNA, live cloth
// at the close level), walks it on the spot on a fixed 60 Hz clock, and records every message Adam's live-cloth
// worker is sent and every reply it gives (the outfit as fitted, the body and the skinned garments each pose, each
// step, each step's cloth and its ms). Nothing of Adam is changed or copied: Worker is wrapped before any is made,
// and the person is driven only through its public calls (spawn, play, update). The recording feeds the same garments,
// body and walk to both solvers offline (~/WebstormProjects/nedo-eval/harness).
//
//   /nedo-record.html?variant=man-1&age=30&wear=<garment id>,<garment id>&shoe=shoes/airmax-01&clip=walk
//   window.__rec: ready, error, info; run(n) steps n frames of 1/60 s; shot(view) draws one of the views; dump() downloads
//   the recording (NREC: a JSON header and the typed arrays it names, 16-byte aligned).
//   &play=1: playback. The page fetches /__nedo/play.bin (served by the harness, harness/make_play.py: NeDO's cloth on
//   Adam's render vertices, each frame) and puts it in the worker's frame replies before Adam reads them,
//   so the same person, walk, materials, lights and cameras draw NeDO's cloth.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HumanKit, type Human } from '../../src/human/spawn';
import { DNA_DEFAULT, type HumanDNA } from '../../src/human/dna.gen';
import type { Variant } from '../../src/human/archetypes';
import type { BodyLevel } from '../../src/human/hair/lod';
import { setWind } from '../../src/core/wind';

const q = new URLSearchParams(location.search);
const note = document.getElementById('note')!;

// ---- the capture: the live cloth's worker wrapped as it is made (its URL names liveWorker), every message in order
interface Entry { dir: 'in' | 'out'; t: number; m: unknown }
const log: Entry[] = [];
let recording = true;
const BaseWorker = window.Worker;
window.Worker = class extends BaseWorker {
  constructor(url: string | URL, o?: WorkerOptions) {
    super(url, o);
    if (!String(url).includes('liveWorker')) return;
    const post = this.postMessage.bind(this) as (m: unknown, t?: Transferable[]) => void;
    // (copied before it is sent: the page keeps no claim on what it hands the worker, nor the worker on its replies)
    (this as unknown as { postMessage: (m: unknown, t?: Transferable[]) => void }).postMessage = (m, t) => {
      if (recording) log.push({ dir: 'in', t: performance.now(), m: structuredClone(m) });
      post(m, t);
    };
    // (registered before LiveCloth sets onmessage, so it copies each reply first, and in playback swaps the cloth in it)
    this.addEventListener('message', (ev: MessageEvent) => {
      if (play && ev.data?.type === 'frame') swapIn(ev.data as FrameMsg);
      if (recording) log.push({ dir: 'out', t: performance.now(), m: structuredClone(ev.data) });
    });
  }
} as typeof Worker;

// ---- playback: NeDO's cloth, per frame after the snap, in place of the worker's (see harness/make_play.py)
interface FrameMsg { garments: ({ positions: Float32Array; normals: Float32Array } | null)[] }
interface Play { frames: number; skipped: number; garments: { gi: number; count: number }[]; data: Float32Array }
let play: Play | null = null;
let replies = 0;
let swapped = 0;
async function loadPlay(): Promise<void> {
  const buf = await fetch('/__nedo/play.bin').then((r) => { if (!r.ok) throw new Error(`play.bin: ${r.status}`); return r.arrayBuffer(); });
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x594c504e) throw new Error('play.bin: not an NPLY file');
  const n = dv.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as Omit<Play, 'data'>;
  const start = (8 + n + 15) & ~15;
  play = { ...head, data: new Float32Array(buf, start) };
}
function swapIn(m: FrameMsg): void {
  const k = replies++ - play!.skipped;
  if (k < 0 || k >= play!.frames) return;
  const per = play!.garments.reduce((a, g) => a + g.count * 6, 0);
  let off = k * per;
  for (const g of play!.garments) {
    const slot = m.garments[g.gi];
    const n = g.count * 3;
    if (slot && slot.positions.length === n) {
      slot.positions = play!.data.slice(off, off + n);
      slot.normals = play!.data.slice(off + n, off + 2 * n);
      swapped++;
    }
    off += 2 * n;
  }
}

// ---- the view: the person at the origin facing +Z, a camera that can be put at the named views
const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb6c9);
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
pm.dispose();
scene.environmentIntensity = 0.35;
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.position.set(4, 8, 6);
const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x8a7a66, 0.6);
scene.add(sun, sun.target, hemi);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ color: 0x8d877d, roughness: 0.92 }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
function size(): void {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', size);
size();

/** the views the pictures are taken from (the person's own space: +Z its front, +X its left), the same in the NeDO
 *  renders (harness/render.py reads them from the recording) */
const VIEWS: Record<string, { eye: [number, number, number]; at: [number, number, number] }> = {
  front: { eye: [0, 1.0, 3.6], at: [0, 0.85, 0] },
  back: { eye: [0, 1.0, -3.6], at: [0, 0.85, 0] },
  left: { eye: [3.6, 1.0, 0], at: [0, 0.85, 0] },
  right: { eye: [-3.6, 1.0, 0], at: [0, 0.85, 0] },
  legsFront: { eye: [0.6, 0.55, 1.9], at: [0, 0.55, 0] },
  legsBack: { eye: [-0.6, 0.55, -1.9], at: [0, 0.55, 0] },
  legsRight: { eye: [-1.9, 0.5, 0.35], at: [0, 0.5, 0] },
  below: { eye: [0.3, 0.05, 1.1], at: [0, 0.8, 0] },
  top: { eye: [0.01, 3.2, 0.4], at: [0, 1.0, 0] },
};

// ---- the person: a DNA as the street-life playground writes one, the outfit the URL's
async function make(kit: HumanKit): Promise<Human> {
  const arch = await fetch(new URL('archetypes.json', kit.packUrl)).then((r) => r.json() as Promise<{ variants: Variant[] }>);
  const v = arch.variants.find((x) => x.id === (q.get('variant') ?? 'man-1')) ?? arch.variants[0];
  const d: HumanDNA = { ...structuredClone(DNA_DEFAULT), ...structuredClone(v.dna) };
  const man = v.sex === 'm';
  d.name = `nedo ${v.id}`;
  d.body.age = Number(q.get('age') ?? Math.round((v.ages[0] + Math.min(v.ages[1], 60)) / 2));
  d.body.sex = man ? 0.95 : 0.05;
  d.hair = { ...d.hair, slot: '', style: q.get('hair') ?? (man ? 'buzz-cut' : 'tapered-natural') };
  const lib = (id: string) => kit.garment(id);
  const wear = (q.get('wear') ?? '').split(',').filter(Boolean);
  const items = wear.map((id) => { const g = lib(id); if (!g) throw new Error(`no garment ${id}`); return { id, slot: g.layer }; });
  const shoe = q.get('shoe');
  if (shoe) { const g = lib(shoe); if (g) items.push({ id: shoe, slot: g.layer }); }
  d.wardrobe = items;
  const level = (q.get('level') ?? 'close') as BodyLevel;
  return kit.spawn(d, { level, cloth: 'live', clothWorkers: 1 });
}

type Inner = { posing: boolean; live: { ready: boolean; out: number } | null };
const yieldNow = () => new Promise<void>((r) => setTimeout(r, 0));

/** one frame of 1/60 s, waited out: the rig stepped, the body and the clothes posed, the cloth's step back (a fixed
 *  clock, so both solvers see the same walk at the game's 60 Hz) */
async function frame(h: Human): Promise<number> {
  h.update(1 / 60);
  const x = h as unknown as Inner, t0 = performance.now();
  while (x.posing || (x.live && x.live.out > 0)) {
    if (performance.now() - t0 > 20000) throw new Error('a frame took over 20 s');
    await yieldNow();
  }
  return performance.now() - t0;
}

const rec = {
  ready: false, error: '', steps: 0,
  info: {} as Record<string, unknown>,
  async run(n: number): Promise<number> {
    let worst = 0;
    for (let i = 0; i < n; i++) { worst = Math.max(worst, await frame(person!)); rec.steps++; }
    note.textContent = `${rec.steps} frames`;
    return worst;
  },
  shot(view: string): void {
    const c = VIEWS[view];
    camera.position.set(...c.eye);
    camera.lookAt(new THREE.Vector3(...c.at));
    renderer.render(scene, camera);
  },
  stop(): void { recording = false; },
  played(): { replies: number; swapped: number; frames: number } { return { replies, swapped, frames: play?.frames ?? 0 }; },
  /** the recording downloaded as one file (NREC) */
  dump(name = 'rec.bin'): number {
    recording = false;
    const arrays: ArrayBufferView[] = [];
    const enc = (v: unknown): unknown => {
      if (ArrayBuffer.isView(v)) { arrays.push(v); return { $a: arrays.length - 1, $t: v.constructor.name }; }
      if (Array.isArray(v)) return v.map(enc);
      if (v && typeof v === 'object') { const o: Record<string, unknown> = {}; for (const k of Object.keys(v)) o[k] = enc((v as Record<string, unknown>)[k]); return o; }
      return v;
    };
    const header = enc({ meta: { ...rec.info, views: VIEWS, fov: camera.fov }, log });
    let off = 0;
    const entries = arrays.map((a) => { off = (off + 15) & ~15; const e = { off, bytes: a.byteLength }; off += a.byteLength; return e; });
    const json = new TextEncoder().encode(JSON.stringify({ header, entries }));
    const head = new Uint8Array(8);
    new DataView(head.buffer).setUint32(0, 0x4345524e, true);
    new DataView(head.buffer).setUint32(4, json.length, true);
    const start = (8 + json.length + 15) & ~15;
    const out = new Uint8Array(start + off);
    out.set(head, 0);
    out.set(json, 8);
    arrays.forEach((a, i) => out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), start + entries[i].off));
    const url = URL.createObjectURL(new Blob([out]));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    return out.length;
  },
};
(window as unknown as { __rec: typeof rec }).__rec = rec;

let person: Human | null = null;
async function main(): Promise<void> {
  // (still air: the comparison is the body's walk alone; NeDO has no wind)
  setWind({ speed: 0 });
  if (q.get('play') === '1') await loadPlay();
  const kit = await HumanKit.load();
  note.textContent = 'Making the person…';
  const h = await make(kit);
  person = h;
  scene.add(h.object);
  h.light([sun], hemi);
  // (the live cloth made: its worker's ready reply in)
  const x = h as unknown as Inner, t0 = performance.now();
  while (!x.live?.ready) {
    if (performance.now() - t0 > 600000) throw new Error('the live cloth never became ready (not live at this level?)');
    await new Promise((r) => setTimeout(r, 50));
  }
  const clip = q.get('clip') ?? 'walk';
  if (!h.clips.includes(clip)) throw new Error(`no clip ${clip}: ${h.clips.join(', ')}`);
  h.play(clip, { blendIn: 0 });
  rec.info = { variant: q.get('variant') ?? 'man-1', wear: q.get('wear'), shoe: q.get('shoe'), clip, level: h.level, dna: h.dna };
  rec.ready = true;
  note.textContent = '';
}
main().catch((e: unknown) => { rec.error = e instanceof Error ? `${e.message}\n${e.stack}` : String(e); note.textContent = rec.error; });
