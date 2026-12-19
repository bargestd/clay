// Every landmark model through the worker's builder (src/gen/landmark.ts) and through the loader it replaced
// (./reference.ts: three's GLTFLoader and the old conversion), on the game's own terrain, compared value for value:
// vertex attributes, instance matrices, positions, bounding spheres, triangle counts. Served by a dev server
// (tools/hero/landmark_parity.mjs opens it); the result is in window.__parity.
import * as THREE from 'three';
import { DATA_ROOT, fetchJson, type Manifest } from '../../../src/data/manifest';
import { buildLandmark, type LandmarkPart } from '../../../src/gen/landmark';
import { initGround } from '../../../src/gen/groundKernel';
import { TerrainSampler, type TerrainData } from '../../../src/gen/terrainSampler';
import { LANDMARKS } from '../../../src/hero/landmarks.gen';
import type { WorldInit, WorldResponse } from '../../../src/workers/protocol';
import { referenceLandmark } from './reference';

interface Row { id: string; file: string; ok: boolean; notes: string[]; tris: number; instances: number; newMs: number; oldMs: number }
declare global { interface Window { __parity?: { done: boolean; rows: Row[]; error?: string } } }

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

async function run(): Promise<Row[]> {
  const manifest = await fetchJson<Manifest>('manifest.json');
  await initGround();
  const terrain = new TerrainSampler(await terrainData(manifest));
  const rows: Row[] = [];
  for (const entry of LANDMARKS) {
    for (const file of [entry.file, entry.low].filter((f): f is string => !!f)) {
      const notes: string[] = [];
      const row: Row = { id: entry.id, file, ok: false, notes, tris: 0, instances: 0, newMs: 0, oldMs: 0 };
      rows.push(row);
      try {
        const glb = await (await fetch(DATA_ROOT + file)).arrayBuffer();
        const t0 = performance.now();
        const ref = await referenceLandmark(glb.slice(0), entry, terrain);
        row.oldMs = performance.now() - t0;
        const m = buildLandmark(glb, entry.anchor, entry.ground ?? [0, 0], terrain);
        // timed on a second go, as a worker that has built a model or two runs it
        row.newMs = buildLandmark(glb, entry.anchor, entry.ground ?? [0, 0], terrain).genMs;
        row.tris = m.tris;
        part('opaque', m.opaque, ref.opaque, false, notes);
        part('glass', m.glass, ref.glass, true, notes);
        part('clear', m.clear, ref.clear, false, notes);
        if (m.tris !== ref.tris) notes.push(`triangles: ${m.tris} against ${ref.tris}`);
        if (m.instanced.length !== ref.instanced.length) notes.push(`instanced meshes: ${m.instanced.length} against ${ref.instanced.length}`);
        m.instanced.forEach((inst, k) => {
          const r = ref.instanced[k];
          if (!r) return;
          row.instances += inst.count;
          const tag = `instanced ${k}`;
          if (inst.glass !== r.glass) notes.push(`${tag}: glass on one side only`);
          if (inst.count !== r.count) notes.push(`${tag}: ${inst.count} instances against ${r.count}`);
          part(tag, inst.shape, r.geo, inst.glass, notes);
          for (const d of [differ(`${tag} matrices`, inst.matrices, r.matrices),
            differ(`${tag} position`, [entry.anchor[0], m.g0, -entry.anchor[1]], r.position.toArray()),
            differ(`${tag} sphere`, inst.sphere, [...r.sphere.center.toArray(), r.sphere.radius])]) if (d) notes.push(d);
        });
        row.ok = notes.length === 0;
      } catch (e) {
        notes.push(e instanceof Error ? e.message : String(e));
      }
    }
  }
  return rows;
}

run().then((rows) => {
  window.__parity = { done: true, rows };
  const bad = rows.filter((r) => !r.ok);
  document.getElementById('out')!.textContent = rows.map((r) => `${r.ok ? 'same  ' : 'DIFFER'} ${r.file.padEnd(38)} ${String(r.tris).padStart(8)} tris ${String(r.instances).padStart(6)} inst  `
    + `worker builder ${r.newMs.toFixed(1).padStart(6)} ms, old loader ${r.oldMs.toFixed(1).padStart(6)} ms${r.notes.map((n) => `\n         ${n}`).join('')}`).join('\n')
    + `\n\n${rows.length - bad.length} of ${rows.length} files the same${bad.length ? '' : ': the worker builder matches the old loader value for value'}`;
  if (bad.length) document.getElementById('out')!.className = 'bad';
}).catch((e: unknown) => {
  window.__parity = { done: true, rows: [], error: e instanceof Error ? e.message : String(e) };
  document.getElementById('out')!.textContent = `failed: ${window.__parity.error}`;
});
