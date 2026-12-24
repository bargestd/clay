// The physics playgrounds' ground (src/playground/main.tsx): flat grass 2.5 km across with no city on it, a road
// along its middle (east to west, 10 m wide), north of the road a kerb course (pavements behind kerbs of 10, 15, 20,
// 25 and 30 cm), south of it ramps of 15, 25, 35, 45 and 55 degrees up to a 3 m platform. The same shapes are drawn
// and are the collision the game worker is handed in place of the city's (as src/gen/collide.ts would build it: a
// 500 m chunk's heightfield, its decks and kerbs as triangle meshes, its carriageways for the tyres' soft ground).
// The moves page has a course of its own, all of it on the north side but the drops, which are on the south (COURSE: a
// row of boxes to vault, blocks to climb onto and walls to climb, a bar to crouch under, two ladders up to platforms,
// ledges to jump and dive down from, a gap to jump): src/playground/subjects.ts `course`.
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

/** a box-like solid as a profile (z, height pairs, going round) pushed along x from x0 to x1; `over`: it is overhead, not
 *  ground to stand on (arenaHeight) */
interface Prism { x0: number; x1: number; profile: [number, number][]; over?: boolean }
type Kind = 'kerb' | 'ramp' | 'box' | 'wall';

/** what of the test ground a page has besides the grass and the road */
export interface ArenaParts { kerbs: boolean; ramps: boolean; course?: boolean }
export const ALL_PARTS: ArenaParts = { kerbs: true, ramps: true };

/** The moves page's course: each thing's name, its middle in x, its near face in z (they are met going north, but the drops,
 *  left going south), its width, depth and height. */
export interface CourseItem { id: string; name: string; x: number; z: number; w: number; d: number; h: number; kind: 'box' | 'wall' | 'bar' | 'drop' | 'ladder'; lean?: number }
const COURSE_Z = -14;
const vault = (id: string, x: number, h: number, d: number): CourseItem => ({ id, name: `${Math.round(h * 100)} cm${d > 0.6 ? `, ${d.toFixed(1)} m deep` : ''}`, x, z: COURSE_Z, w: 2.6, d, h, kind: 'box' });
const wall = (x: number, h: number): CourseItem => ({ id: `wall${h * 10}`, name: `${h.toFixed(1)} m`, x, z: COURSE_Z, w: 3.4, d: 4, h, kind: 'wall' });
const drop = (x: number, h: number): CourseItem => ({ id: `drop${h * 10}`, name: `${h.toFixed(1)} m`, x, z: 12, w: 3.4, d: 5, h, kind: 'drop' });
export const COURSE: CourseItem[] = [
  vault('v43', -40, 0.43, 0.43), vault('v62', -36, 0.62, 0.43), vault('v81', -32, 0.81, 0.43), vault('v98', -28, 0.98, 0.65),
  vault('on62', -23, 0.62, 2.4), vault('on86', -19, 0.86, 2.4), vault('on110', -15, 1.1, 3),
  wall(-9, 1.5), wall(-5, 2), wall(-1, 2.5), wall(3, 3.5), wall(7, 5),
  { id: 'bar', name: '1.3 m bar', x: 12, z: COURSE_Z, w: 3, d: 3, h: 1.3, kind: 'bar' },
  { id: 'ladderUp', name: 'Upright ladder, 3.6 m', x: 18, z: COURSE_Z, w: 4, d: 5, h: 3.6, kind: 'ladder', lean: 0 },
  { id: 'ladderLean', name: 'Leaning ladder, 3.6 m', x: 24, z: COURSE_Z, w: 4, d: 5, h: 3.6, kind: 'ladder', lean: 14 },
  drop(-40, 1), drop(-35, 1.5), drop(-30, 2), drop(-25, 3), drop(-20, 4),
  // (a gap: two decks 0.9 m up, 1.6 m and then 2.4 m apart, going south)
  { id: 'gapA', name: 'Gap, from', x: -12, z: 12, w: 3, d: 4, h: 0.9, kind: 'box' }, { id: 'gapB', name: 'Gap, 1.6 m on', x: -12, z: 17.6, w: 3, d: 3, h: 0.9, kind: 'box' },
  { id: 'gapC', name: 'Gap, 2.4 m on', x: -12, z: 23, w: 3, d: 4, h: 0.9, kind: 'box' },
];
/** a ladder's foot on the ground (three.js x, z), the way it is climbed (degrees clockwise from north), its lean and its top */
export const LADDERS = COURSE.filter((c) => c.kind === 'ladder').map((c) => ({ x: c.x, z: c.z + c.h * Math.tan(((c.lean ?? 0) * Math.PI) / 180) + 0.04, heading: 0, lean: c.lean ?? 0, h: c.h }));
/** a ladder's rungs (wasm/accra-phys traverse.rs RUNG0, RUNG) */
const RUNG0 = 0.3, RUNG = 0.27;

/** the course as solids: things north of the road stand from their near face back (z less), those south of it forward */
function course(): { p: Prism; kind: Kind }[] {
  const out: { p: Prism; kind: Kind }[] = [];
  for (const c of COURSE) {
    const x0 = c.x - c.w / 2, x1 = c.x + c.w / 2, z0 = c.z < 0 ? c.z - c.d : c.z, z1 = z0 + c.d;
    if (c.kind === 'bar') {
      out.push({ p: { x0, x1, profile: [[z0, c.h], [z0, c.h + 0.15], [z1, c.h + 0.15], [z1, c.h]], over: true }, kind: 'wall' });
      for (const x of [x0, x1 - 0.15]) out.push({ p: { x0: x, x1: x + 0.15, profile: [[z0, 0], [z0, c.h], [z1, c.h], [z1, 0]] }, kind: 'wall' });
      continue;
    }
    out.push({ p: { x0, x1, profile: [[z0, 0], [z0, c.h], [z1, c.h], [z1, 0]] }, kind: c.kind === 'box' ? 'box' : 'wall' });
  }
  return out;
}

const made = new Map<string, { prisms: Prism[]; kind: Kind[] }>();
function solids(parts: ArenaParts): { prisms: Prism[]; kind: Kind[] } {
  const key = `${+parts.kerbs}${+parts.ramps}${+(parts.course === true)}`;
  const had = made.get(key);
  if (had) return had;
  const prisms: Prism[] = [], kind: Kind[] = [];
  if (parts.course) for (const c of course()) { prisms.push(c.p); kind.push(c.kind); }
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
  const box = new THREE.MeshStandardMaterial({ color: 0xa8845c, roughness: 0.8 }), wallMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.9 });
  const mats: Record<Kind, THREE.Material> = { kerb, ramp, box, wall: wallMat };
  prisms.forEach((p, k) => {
    const t = triangles(p);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3));
    geo.setIndex(t.idx);
    const flat = geo.toNonIndexed();
    flat.computeVertexNormals();
    const mesh = new THREE.Mesh(flat, mats[kind[k]]);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  });
  if (parts.course) g.add(ladders());
  return g;
}

/** the course's ladders drawn: two rails and the rungs, where the physics climbs them */
function ladders(): THREE.Object3D {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x7a5a34, roughness: 0.7 });
  for (const l of LADDERS) {
    const one = new THREE.Group(), len = (l.h + 0.75) / Math.cos((l.lean * Math.PI) / 180);
    for (const x of [-0.25, 0.25]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, len, 0.07), mat);
      rail.position.set(x, len / 2, 0);
      one.add(rail);
    }
    for (let h = RUNG0; h < l.h + 0.65; h += RUNG) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.5, 8).rotateZ(Math.PI / 2), mat);
      rung.position.set(0, h / Math.cos((l.lean * Math.PI) / 180), 0);
      one.add(rung);
    }
    // (it leans north: away from whoever climbs it)
    one.rotation.x = (-l.lean * Math.PI) / 180;
    one.position.set(l.x, 0, l.z);
    one.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    g.add(one);
  }
  return g;
}

/** the ground's height under (east, north): the kerbs' pavements and the ramps where they stand, else 0 */
export function arenaHeight(east: number, north: number, parts: ArenaParts = ALL_PARTS): number {
  const xz = [east, -north] as const;
  let h = 0;
  const { prisms } = solids(parts);
  for (const p of prisms) {
    if (p.over || xz[0] < p.x0 || xz[0] > p.x1) continue;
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
  if (parts.course) {
    const on = COURSE.find((c) => Math.abs(x - c.x) <= c.w / 2 && (c.z < 0 ? z <= c.z && z >= c.z - c.d : z >= c.z && z <= c.z + c.d));
    if (on) return on.kind === 'bar' ? 'under the bar' : `on the ${on.name.toLowerCase()} ${on.kind === 'wall' ? 'wall' : on.kind === 'drop' ? 'ledge' : on.kind === 'ladder' ? "ladder's platform" : 'block'}`;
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
