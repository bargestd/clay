// The physics playgrounds' ground (src/playground/main.tsx): flat grass 2.5 km across with no city on it, a road
// along its middle (east to west, 10 m wide), north of the road a kerb course (pavements behind kerbs of 10, 15, 20,
// 25 and 30 cm), south of it ramps of 15, 25, 35, 45 and 55 degrees up to a 3 m platform. The same shapes are drawn
// and are the collision the game worker is handed in place of the city's (as src/gen/collide.ts would build it: a
// 500 m chunk's heightfield, its decks and kerbs as triangle meshes, its carriageways for the tyres' soft ground).
// A page has only the parts its subject needs (src/playground/subjects.ts arena): the kerbs and the ramps are left
// out, drawn and solid alike, where they would only be in the way.
//
// Coordinates: three.js (x east, y up, z south); the collision's are (east, north, height) from a chunk's middle.
import * as THREE from 'three';
import type { CollideChunk } from '../game/shared';
import type { GenResponse } from '../workers/protocol';
import type { Job } from '../workers/pool';
import type { Frame } from '../geo/frame';
import type { Manifest } from '../data/manifest';

/** the playground's chunks: 5 x 5 of 500 m, the middle one on the origin */
const CHUNK = 500, N = 5, HALF = (CHUNK * N) / 2;
/** the road: along x at z 0, this half wide */
export const ROAD_HALF = 5;
/** the kerbs' heights (m), each 12 m along the road with 2 m between, from x KERB_X0 east; their pavements 6 m deep */
export const KERBS = [0.1, 0.15, 0.2, 0.25, 0.3];
const KERB_X0 = -60, KERB_LEN = 12, KERB_GAP = 2, PAVE = 6;
/** the ramps: their angles (degrees), each 6 m wide with 3 m between, from x RAMP_X0 east, rising south from z RAMP_Z0
 *  to RAMP_H, then a platform 3 m long and a sheer back */
export const RAMPS = [15, 25, 35, 45, 55];
const RAMP_X0 = 20, RAMP_W = 6, RAMP_GAP = 3, RAMP_Z0 = 9, RAMP_H = 3, RAMP_TOP = 3;

/** a box-like solid as a profile (z, height pairs, going round) pushed along x from x0 to x1 */
interface Prism { x0: number; x1: number; profile: [number, number][] }

/** what of the test ground a page has besides the grass and the road */
export interface ArenaParts { kerbs: boolean; ramps: boolean }
export const ALL_PARTS: ArenaParts = { kerbs: true, ramps: true };

const made = new Map<string, { prisms: Prism[]; kind: ('kerb' | 'ramp')[] }>();
function solids(parts: ArenaParts): { prisms: Prism[]; kind: ('kerb' | 'ramp')[] } {
  const key = `${+parts.kerbs}${+parts.ramps}`;
  const had = made.get(key);
  if (had) return had;
  const prisms: Prism[] = [], kind: ('kerb' | 'ramp')[] = [];
  if (parts.kerbs) KERBS.forEach((h, k) => {
    const x0 = KERB_X0 + k * (KERB_LEN + KERB_GAP);
    // (north of the road: z from -ROAD_HALF to -ROAD_HALF - PAVE)
    prisms.push({ x0, x1: x0 + KERB_LEN, profile: [[-ROAD_HALF, 0], [-ROAD_HALF, h], [-ROAD_HALF - PAVE, h], [-ROAD_HALF - PAVE, 0]] });
    kind.push('kerb');
  });
  if (parts.ramps) RAMPS.forEach((deg, k) => {
    const x0 = RAMP_X0 + k * (RAMP_W + RAMP_GAP), run = RAMP_H / Math.tan((deg * Math.PI) / 180);
    const z1 = RAMP_Z0 + run, z2 = z1 + RAMP_TOP;
    prisms.push({ x0, x1: x0 + RAMP_W, profile: [[RAMP_Z0, 0], [z1, RAMP_H], [z2, RAMP_H], [z2, 0]] });
    kind.push('ramp');
  });
  const out = { prisms, kind };
  made.set(key, out);
  return out;
}

/** a prism as triangles: its two ends (a fan: the profiles are convex) and its sides; three.js positions */
function triangles(p: Prism): { pos: number[]; idx: number[] } {
  const pos: number[] = [], idx: number[] = [];
  const n = p.profile.length;
  for (const x of [p.x0, p.x1]) for (const [z, h] of p.profile) pos.push(x, h, z);
  for (let k = 1; k + 1 < n; k++) { idx.push(0, k + 1, k); idx.push(n, n + k, n + k + 1); }
  for (let k = 0; k < n; k++) {
    const a = k, b = (k + 1) % n;
    idx.push(a, b, n + b, a, n + b, n + a);
  }
  return { pos, idx };
}

/** the drawn ground: grass, the road, the kerbs and pavements, the ramps */
export function arenaMeshes(parts: ArenaParts = ALL_PARTS): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 'playground_arena';
  // grass, with a 10 m grid faintly in it to read speed and distance by
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#5d7a3a';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(${40 + Math.random() * 60},${70 + Math.random() * 60},${20 + Math.random() * 30},0.35)`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  x.strokeStyle = 'rgba(255,255,255,0.18)';
  x.lineWidth = 2;
  x.strokeRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(HALF * 2 / 10, HALF * 2 / 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  ground.receiveShadow = true;
  g.add(ground);
  // the road, 2 cm over the grass (the collision's road is the ground itself), its edge lines and a dashed middle
  const road = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, ROAD_HALF * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.9 }));
  road.position.y = 0.02;
  road.receiveShadow = true;
  g.add(road);
  const paint = new THREE.MeshBasicMaterial({ color: 0xe8e4d6 });
  for (const z of [-ROAD_HALF + 0.3, ROAD_HALF - 0.3]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 0.15).rotateX(-Math.PI / 2), paint);
    line.position.set(0, 0.03, z);
    g.add(line);
  }
  const dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(3, 0.12).rotateX(-Math.PI / 2), paint, Math.floor((HALF * 2) / 9));
  const m = new THREE.Matrix4();
  for (let i = 0; i < dash.count; i++) dash.setMatrixAt(i, m.makeTranslation(-HALF + 4.5 + i * 9, 0.03, 0));
  g.add(dash);
  // the solids
  const { prisms, kind } = solids(parts);
  const kerb = new THREE.MeshStandardMaterial({ color: 0xb9b5ab, roughness: 0.85 }), ramp = new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.9 });
  prisms.forEach((p, k) => {
    const t = triangles(p);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3));
    geo.setIndex(t.idx);
    const flat = geo.toNonIndexed();
    flat.computeVertexNormals();
    const mesh = new THREE.Mesh(flat, kind[k] === 'kerb' ? kerb : ramp);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  });
  return g;
}

/** the ground's height under (east, north): the kerbs' pavements and the ramps where they stand, else 0 */
export function arenaHeight(east: number, north: number, parts: ArenaParts = ALL_PARTS): number {
  const xz = [east, -north] as const;
  let h = 0;
  const { prisms } = solids(parts);
  for (const p of prisms) {
    if (xz[0] < p.x0 || xz[0] > p.x1) continue;
    // (the profiles here are a rise, a top and a drop along z: the height at z along their upper edges)
    const pr = p.profile;
    for (let k = 0; k + 1 < pr.length; k++) {
      const [z0, h0] = pr[k], [z1, h1] = pr[k + 1];
      const lo = Math.min(z0, z1), hi = Math.max(z0, z1);
      if (xz[1] >= lo && xz[1] <= hi && hi > lo) h = Math.max(h, h0 + ((xz[1] - z0) / (z1 - z0)) * (h1 - h0));
    }
  }
  return h;
}

/** where a point (three.js x, z) is on the test ground, in words: "the 15 cm kerb", "the 25 degree ramp", "the road" */
export function arenaWhere(x: number, z: number, parts: ArenaParts = ALL_PARTS): string {
  if (parts.kerbs && z <= -ROAD_HALF && z >= -ROAD_HALF - PAVE) {
    const k = Math.floor((x - KERB_X0) / (KERB_LEN + KERB_GAP));
    if (k >= 0 && k < KERBS.length && x - KERB_X0 - k * (KERB_LEN + KERB_GAP) <= KERB_LEN) return `on the ${Math.round(KERBS[k] * 100)} cm kerb's pavement`;
  }
  if (parts.ramps && z >= RAMP_Z0) {
    const k = Math.floor((x - RAMP_X0) / (RAMP_W + RAMP_GAP));
    if (k >= 0 && k < RAMPS.length && x - RAMP_X0 - k * (RAMP_W + RAMP_GAP) <= RAMP_W) {
      const run = RAMP_H / Math.tan((RAMPS[k] * Math.PI) / 180);
      if (z <= RAMP_Z0 + run) return `on the ${RAMPS[k]} degree ramp, ${(((z - RAMP_Z0) / run) * RAMP_H).toFixed(1)} m up`;
      if (z <= RAMP_Z0 + run + RAMP_TOP) return `on top of the ${RAMPS[k]} degree ramp`;
    }
  }
  return Math.abs(z) <= ROAD_HALF ? 'on the road' : 'on the grass';
}

// ---- in place of the city: its frame, its packs and the generation workers' collision jobs

/** a frame over the playground's 5 x 5 chunks (only what the game reads of one: src/game/game.ts) */
export const arenaFrame = { detail: [-HALF, -HALF, HALF, HALF], chunksX: N, chunksY: N, chunksPerPack: 1 } as unknown as Frame;
export const arenaManifest = { packs: Array.from({ length: N * N }, (_, k) => ({ i: k % N, j: Math.floor(k / N), file: 'arena', roads: 'arena', walls: '' })) } as unknown as Manifest;

/** chunk (ci, cj)'s part of the collision (0 the ground and the solids; 1 the road's centre line; 2 nothing) */
function chunk(ci: number, cj: number, part: number, parts: ArenaParts): CollideChunk {
  const cx = -HALF + (ci + 0.5) * CHUNK, cy = -HALF + (cj + 0.5) * CHUNK;
  const c: CollideChunk = { key: ci * 4096 + cj + part * (1 << 24), cx, cy, tiles: [], meshes: [], prims: new Float32Array(0), roads: new Float32Array(0), ms: 0 };
  if (part === 0) {
    const n = 65, cell = CHUNK / (n - 1);
    c.tiles.push({ nx: n, nz: n, cell, e0: -CHUNK / 2, n0: CHUNK / 2, h: new Float32Array(n * n) });
    // the solids in the middle chunk, as the ground's kerbs and decks are (kind 0)
    if (ci === 2 && cj === 2) {
      const v: number[] = [], idx: number[] = [];
      for (const p of solids(parts).prisms) {
        const t = triangles(p), base = v.length / 3;
        for (let k = 0; k < t.pos.length; k += 3) v.push(t.pos[k] - cx, -t.pos[k + 2] - cy, t.pos[k + 1]);
        for (const i of t.idx) idx.push(base + i);
      }
      c.meshes.push({ kind: 0, v: new Float32Array(v), i: new Uint32Array(idx) });
    }
  } else if (part === 1) {
    // the road's centre line through this chunk, if it is on it (x0, y0, x1, y1 from the middle, half width, flags)
    if (Math.abs(cy) < CHUNK / 2) c.roads = new Float32Array([-CHUNK / 2, -cy, CHUNK / 2, -cy, ROAD_HALF, 0]);
  }
  return c;
}

/** the generation workers' pool as the game uses it, answering its collision jobs with the playground's */
export class ArenaPool {
  constructor(private readonly parts: ArenaParts = ALL_PARTS) {}
  onResult: (r: GenResponse, job: Job) => void = () => {};
  private next = 1;
  private readonly live = new Set<number>();
  submit(job: Omit<Job, 'id'>): Job {
    const j = { ...job, id: this.next++ } as Job;
    this.live.add(j.id);
    const part = j.file.startsWith('r|') ? 1 : j.file.startsWith('d|') ? 2 : 0;
    setTimeout(() => {
      if (!this.live.delete(j.id)) return;
      this.onResult({ type: 'chunk', id: j.id, ci: j.ci, cj: j.cj, file: j.file, kind: j.kind, collide: chunk(j.ci, j.cj, part, this.parts) } as unknown as GenResponse, j);
    }, 0);
    return j;
  }
  cancel(job: Job): void { this.live.delete(job.id); }
}
