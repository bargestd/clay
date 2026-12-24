// Every landmark model, full, low and what cars hit, and the trains, through the Rust builder the workers use
// (src/gen/landmarkKernel.ts) and the TypeScript one (src/gen/landmark.ts), on the game's own terrain, compared bit for
// bit: vertex attributes, instance matrices, bounding spheres, triangle counts. And the TypeScript's against the loader
// it replaced in Oct 2026 (./reference.ts: three's GLTFLoader and the old conversion), value for value; the looks made
// since then that loader does not know (`later`). Served by a dev server (tools/hero/landmark_parity.mjs opens it); the
// result is in window.__parity. ?bench=<rounds>: the middle time of so many builds each way, too (only when the machine
// is free).
import * as THREE from 'three';
import { DATA_ROOT, fetchJson, type Manifest } from '../../../src/data/manifest';
import { unzipped } from '../../../src/data/unzip';
import { buildLandmark as buildInTs, FIN, landmarkScene, standing, type LandmarkMesh, type LandmarkPart } from '../../../src/gen/landmark';
import { buildLandmark, initLandmarks } from '../../../src/gen/landmarkKernel';
import { useGround } from '../../../src/gen/groundKernel';
import { TerrainSampler, type TerrainData } from '../../../src/gen/terrainSampler';
import { LANDMARKS, type LandmarkEntry } from '../../../src/hero/landmarks.gen';
import * as genKernel from '../../../src/wasm/pkg/accra_gen.js';
import type { WorldInit, WorldResponse } from '../../../src/workers/protocol';
import { referenceLandmark } from './reference';

/** `ok`: the Rust's is the TypeScript's; `old`: the TypeScript's is the old loader's (null: not asked, where the model has
 *  looks made since, and of a train) */
interface Row { file: string; ok: boolean; old: boolean | null; notes: string[]; tris: number; instances: number; rsMs?: number; tsMs?: number }
declare global { interface Window { __parity?: { done: boolean; bad: number; text: string } } }

function terrainData(manifest: Manifest): Promise<TerrainData> {
  return new Promise((resolve, reject) => {
    const world = new Worker(new URL('../../../src/workers/world.worker.ts', import.meta.url), { type: 'module', name: 'world' });
    world.onmessage = (e: MessageEvent) => {
      const m = e.data as WorldResponse;
      if (m.type === 'terrain') resolve(m.data);
      else if (m.type === 'error') reject(new Error(m.message));
    };
    const init: WorldInit = { type: 'init', dataRoot: DATA_ROOT, files: { overview: manifest.files.overview, terrain: manifest.files.terrain, ground: manifest.files.ground },
      nightFar: 512, grade: true };
    world.postMessage(init);
  });
}

/** differing values between two arrays (NaN equals NaN), as a note or null */
function differ(name: string, a: ArrayLike<number> | undefined, b: ArrayLike<number> | undefined): string | null {
  if (!a || !b) return a || b ? `${name}: on one side only` : null;
  if (a.length !== b.length) return `${name}: ${a.length} values against ${b.length}`;
  let n = 0, worst = 0, at = -1;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i] || (a[i] !== a[i] && b[i] !== b[i])) continue;
    n++;
    const d = Math.abs(a[i] - b[i]);
    if (!(d <= worst)) { worst = d; at = i; }
  }
  return n ? `${name}: ${n} of ${a.length} values differ (worst ${worst} at ${at}: ${a[at]} against ${b[at]})` : null;
}

function part(tag: string, p: LandmarkPart | null, g: THREE.BufferGeometry | null, glass: boolean, notes: string[]): void {
  if (!p || !g) { if (p || g) notes.push(`${tag}: on one side only`); return; }
  const arr = (name: string) => (g.getAttribute(name) as THREE.BufferAttribute | undefined)?.array as ArrayLike<number> | undefined;
  const pairs: [string, ArrayLike<number> | undefined, ArrayLike<number> | undefined][] = [
    ['position', p.positions, arr('position')], ['normal', p.normals, arr('normal')], ['uv', p.uvs, arr('uv')], ['aCol', p.colors, arr('aCol')],
    [glass ? 'aRoom' : 'aPbr', p.extra, arr(glass ? 'aRoom' : 'aPbr')], ['aFrame', p.frame, arr('aFrame')],
    ['sphere', p.sphere, [...g.boundingSphere!.center.toArray(), g.boundingSphere!.radius]],
  ];
  for (const [name, a, b] of pairs) { const d = differ(`${tag} ${name}`, a, b); if (d) notes.push(d); }
  if (g.index) notes.push(`${tag}: the reference is indexed`);
}

/** the bits of two lists, as a note or null */
function bits(name: string, a: ArrayBufferView | undefined, b: ArrayBufferView | undefined): string | null {
  if (!a || !b) return a || b ? `${name}: on one side only` : null;
  if (a.byteLength !== b.byteLength) return `${name}: ${b.byteLength} bytes against ${a.byteLength}`;
  const A = new Uint32Array(a.buffer, a.byteOffset, a.byteLength / 4), B = new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4);
  let n = 0, at = -1;
  for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) { n++; if (at < 0) at = i; }
  const v = (x: ArrayBufferView) => (x as unknown as ArrayLike<number>)[x instanceof Uint8Array ? at * 4 : at];
  return n ? `${name}: ${n} of ${A.length} differ (the first at ${at}: ${v(b)} against ${v(a)})` : null;
}

/** the Rust's model `b` against the TypeScript's `a`, to the bit */
function same(a: LandmarkMesh, b: LandmarkMesh, notes: string[]): void {
  const say = (s: string | null) => { if (s) notes.push(s); };
  const list = (name: string, x: ArrayLike<number>, y: ArrayLike<number>) => say(bits(name, Float64Array.from(x), Float64Array.from(y)));
  const mesh = (tag: string, x: LandmarkPart | null, y: LandmarkPart | null) => {
    if (!x || !y) { if (x || y) notes.push(`${tag}: on one side only`); return; }
    for (const k of ['positions', 'normals', 'uvs', 'colors', 'extra', 'frame'] as const) say(bits(`${tag} ${k}`, x[k], y[k]));
    list(`${tag} sphere`, x.sphere, y.sphere);
  };
  mesh('opaque', a.opaque, b.opaque); mesh('glass', a.glass, b.glass); mesh('clear', a.clear, b.clear);
  list('ground and triangles', [a.g0, a.tris], [b.g0, b.tris]);
  for (const k of ['thatch', 'bar'] as const) if (!!a[k] !== !!b[k]) notes.push(`${k}: on one side only`);
  if (a.instanced.length !== b.instanced.length) notes.push(`instanced meshes: ${b.instanced.length} against ${a.instanced.length}`);
  a.instanced.forEach((x, i) => {
    const y = b.instanced[i];
    if (!y) return;
    if (x.glass !== y.glass || x.near !== y.near || x.count !== y.count) notes.push(`instanced ${i}: ${y.count} copies, glass ${y.glass}, near ${y.near} against ${x.count}, ${x.glass}, ${x.near}`);
    mesh(`instanced ${i}`, x.shape, y.shape);
    say(bits(`instanced ${i} matrices`, x.matrices, y.matrices));
    list(`instanced ${i} sphere`, x.sphere, y.sphere);
  });
}

/** the TypeScript's model against the old loader's, value for value */
async function sameAsOld(glb: ArrayBuffer, m: LandmarkMesh, entry: LandmarkEntry, terrain: TerrainSampler, notes: string[]): Promise<void> {
  const ref = await referenceLandmark(glb.slice(0), entry, terrain);
  part('opaque', m.opaque, ref.opaque, false, notes);
  part('glass', m.glass, ref.glass, true, notes);
  part('clear', m.clear, ref.clear, false, notes);
  if (m.tris !== ref.tris) notes.push(`triangles: ${m.tris} against ${ref.tris}`);
  if (m.instanced.length !== ref.instanced.length) notes.push(`instanced meshes: ${m.instanced.length} against ${ref.instanced.length}`);
  m.instanced.forEach((inst, k) => {
    const r = ref.instanced[k];
    if (!r) return;
    const tag = `instanced ${k}`;
    if (inst.glass !== r.glass) notes.push(`${tag}: glass on one side only`);
    if (inst.count !== r.count) notes.push(`${tag}: ${inst.count} instances against ${r.count}`);
    part(tag, inst.shape, r.geo, inst.glass, notes);
    for (const d of [differ(`${tag} matrices`, inst.matrices, r.matrices),
      differ(`${tag} position`, [entry.anchor[0], m.g0, -entry.anchor[1]], r.position.toArray()),
      differ(`${tag} sphere`, inst.sphere, [...r.sphere.center.toArray(), r.sphere.radius])]) if (d) notes.push(d);
  });
}

/** looks and ways of drawing made since the old loader was put away: these finishes and those numbered after them, near
 *  parts, repeated shapes of several looks */
const LATER = new Set(['pitch', 'turf', 'lawn'].map((f) => FIN[f]));
function later(glb: ArrayBuffer): boolean {
  const s = landmarkScene(glb);
  return s.shapes.some((ps) => ps.length > 1 || standing(ps[0].obj).near)
    || [...s.parts, ...s.shapes.flat()].some(({ look: l }) => !l.glass && !l.clear && (l.a >= FIN.gravel || LATER.has(l.a)));
}

/** the trains' models (src/rail/trains.ts), read on level ground */
const TRAIN_FILES = ['pesa-car-g', 'pesa-car-r', 'pesa-car-g-far', 'pesa-car-r-far', 'bogie-1435', 'bogie-1067'];

/** the kernel's memory (bytes) with nothing built yet, and after the last model: what a worker that builds them holds on to */
let held = [0, 0];

async function run(): Promise<Row[]> {
  const manifest = await fetchJson<Manifest>('manifest.json'), rounds = Number(new URLSearchParams(location.search).get('bench') ?? 0);
  await initLandmarks();
  useGround(genKernel, genKernel.wasm_memory() as WebAssembly.Memory);
  const terrain = new TerrainSampler(await terrainData(manifest));
  const rows: Row[] = [], size = (): number => (genKernel.wasm_memory() as WebAssembly.Memory).buffer.byteLength;
  held = [size(), 0];
  const jobs = [...LANDMARKS.flatMap((entry) => [...new Set([entry.file, entry.low, entry.col])].filter((f): f is string => !!f).map((file) => ({ file, entry: entry as LandmarkEntry | null }))),
    ...TRAIN_FILES.map((f) => ({ file: `rail/${f}.glb`, entry: null }))];
  const level = { heightAt: () => 0 } as unknown as TerrainSampler;
  for (const { file, entry } of jobs) {
    const notes: string[] = [], row: Row = { file, ok: false, old: null, notes, tris: 0, instances: 0 };
    rows.push(row);
    document.getElementById('out')!.textContent = `${rows.length} of ${jobs.length}: ${file}`;
    try {
      const glb = await unzipped(await (await fetch(DATA_ROOT + file)).arrayBuffer()), at = entry?.anchor ?? [0, 0] as [number, number], on = entry?.ground ?? [0, 0] as [number, number];
      const ts = (): LandmarkMesh => buildInTs(glb, at, on, entry ? terrain : level), rs = (): LandmarkMesh => buildLandmark(glb, at, on, entry ? terrain : 0);
      const a = ts();
      row.tris = a.tris;
      row.instances = a.instanced.reduce((n, i) => n + i.count, 0);
      same(a, rs(), notes);
      row.ok = !notes.length;
      if (entry && !later(glb)) { const n = notes.length; await sameAsOld(glb, a, entry, terrain, notes); row.old = notes.length === n; }
      if (rounds) for (const [k, f] of [['tsMs', ts], ['rsMs', rs]] as const) row[k] = Array.from({ length: rounds }, () => f().genMs).sort((x, y) => x - y)[rounds >> 1];
    } catch (e) {
      notes.push(e instanceof Error ? e.message : String(e));
    }
  }
  held[1] = size();
  return rows;
}

const line = (r: Row): string => `${r.ok ? 'same  ' : 'DIFFER'} ${r.file.padEnd(38)} ${String(r.tris).padStart(8)} tris ${String(r.instances).padStart(6)} inst  old loader: ${r.old === null ? 'not asked' : r.old ? 'same' : 'DIFFERS'}`
  + `${r.rsMs !== undefined ? `  Rust ${r.rsMs.toFixed(1).padStart(6)} ms, TypeScript ${r.tsMs!.toFixed(1).padStart(6)} ms` : ''}${r.notes.slice(0, 12).map((n) => `\n         ${n}`).join('')}${r.notes.length > 12 ? `\n         ... and ${r.notes.length - 12} more` : ''}`;
run().then((rows) => {
  const bad = rows.filter((r) => !r.ok || r.old === false), text = `${rows.map(line).join('\n')}\n\n${rows.filter((r) => r.ok).length} of ${rows.length} files the same from the Rust and the TypeScript, to the bit; ${rows.filter((r) => r.old).length} of the ${rows.filter((r) => r.old !== null).length} whose looks it knows the same from the old loader; the kernel's memory ${held.map((b) => (b / 1048576).toFixed(1)).join(' -> ')} MB`;
  window.__parity = { done: true, bad: bad.length, text };
  document.getElementById('out')!.textContent = text;
  if (bad.length) document.getElementById('out')!.className = 'bad';
}).catch((e: unknown) => {
  window.__parity = { done: true, bad: 1, text: `failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}` };
  document.getElementById('out')!.textContent = window.__parity.text;
});
