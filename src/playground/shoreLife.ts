// Who touches the sand, on the shore's own page (playground/shore.html, `?life=1` or its panel's switch; dev only): the
// game's own player and a car on Labadi's beach (src/game/game.ts, its physics worker), and a horse, a dog, a goat and a
// hen of the game's (src/animals), with no city or street. Each mark they tell the shore's worker of
// (src/shore/touch.ts, wasm/accra-touch) is drawn where it was told: a sole, a hoof, a paw or a stretch of tyre, pointing the
// way it was told to point. The street's people need the city's paths, so they are proved by their own check
// (wasm/accra-sim examples/touchcheck.rs).
//
// (TypeScript: a test page's glue: three.js objects, the game's own classes, one small loop over the marks that have come.)
import * as THREE from 'three';
import { Animals, type AnimalRecord } from '../animals/animals';
import type { Quality } from '../core/quality';
import { DATA_ROOT, type Manifest } from '../data/manifest';
import { GameMode } from '../game/game';
import { Angling, type AnglingOptions } from '../game/angling';
import { Held } from '../game/held';
import { CraftLink, type CraftOptions } from '../game/craftLink';
import { SeaFeed } from '../game/seaFeed';
import { CHR_CAP, CHR_OFF, CHR_REC, S, type CollideChunk } from '../game/shared';
import { MeshGround, type TerrainData, type TerrainSampler } from '../gen/terrainSampler';
import { Frame } from '../geo/frame';
import { StreetLife } from '../npc/life';
import { SoundMixer } from '../sound/mixer';
import type { SharedUniforms } from '../render/materials';
import { touched, toucher } from '../shore/client';
import type { SPt } from '../shore/settings';
import { Touchers } from '../shore/touch';
import type { GenPool, Job } from '../workers/pool';
import type { GenResponse } from '../workers/protocol';

/** the generation workers' pool as the game asks it for collision, answered with the beach's ground alone */
class BeachPool {
  onResult: (r: GenResponse, job: Job) => void = () => {};
  private next = 1;
  private readonly live = new Set<number>();
  private drawn: MeshGround | null = null;
  constructor(private readonly frame: Frame, private readonly ground: TerrainSampler) {}
  submit(job: Omit<Job, 'id'>): Job {
    const j = { ...job, id: this.next++ } as Job;
    this.live.add(j.id);
    setTimeout(() => {
      if (!this.live.delete(j.id)) return;
      const part = j.file.startsWith('r|') ? 1 : j.file.startsWith('d|') ? 2 : 0, [cx, cy] = this.frame.chunkCentre(j.ci, j.cj), k = this.frame.chunk;
      const c: CollideChunk = { key: j.ci * 4096 + j.cj + part * (1 << 24), cx, cy, tiles: [], meshes: [], prims: new Float32Array(0), roads: new Float32Array(0), ms: 0 };
      if (part === 0) {
        // (the ground as it is drawn, as src/gen/collide.ts has it: the curve through its corners stood up to 7 cm off that, and they stood on the
        // lagoon's bed to half their shoes in it)
        const n = 257, cell = k / (n - 1), h = Float32Array.from((this.drawn ??= new MeshGround(this.ground)).field(cx - k / 2, cy + k / 2, cell, n));
        c.tiles.push({ nx: n, nz: n, cell, e0: -k / 2, n0: k / 2, h });
      }
      this.onResult({ type: 'chunk', id: j.id, ci: j.ci, cj: j.cj, file: j.file, kind: j.kind, collide: c } as unknown as GenResponse, j);
    }, 0);
    return j;
  }
  cancel(job: Job): void { this.live.delete(job.id); }
}

/** one mark as told, world metres (three's x, z) */
export interface Mark { x: number; y: number; z: number; t: number; dir: number; what: number; size: number; flags: number; shape: number; whose: number; press: number; len: number }
/** from the shore's worker's words (wasm/accra-shore touches.rs since): the marks in order, and the number of the next */
export function marksOf(w: Uint32Array): { list: Mark[]; next: number } {
  const f = new Float32Array(w.buffer), d = new Float64Array(w.buffer, 0, 2), list: Mark[] = [];
  for (let k = 1; k <= w[4]; k++) {
    const o = k * 8, q = w[o + 5];
    list.push({ x: d[0] + f[o], z: d[1] + f[o + 1], y: f[o + 2], t: f[o + 3], dir: f[o + 4], what: q & 255, size: ((q >> 8) & 255) / 200, flags: (q >> 16) & 15, shape: (q >> 20) & 15, whose: q >>> 24, press: f[o + 6], len: f[o + 7] });
  }
  return { list, next: w[6] };
}
export const WHAT = ['', 'foot', 'hoof', 'cloven hoof', 'paw', 'claw', 'wheel', 'body'];
const COLOUR = [0xffffff, 0x2f8fff, 0xd0402f, 0xe07820, 0x36b04a, 0xb04ad0, 0xf0c020, 0xffffff];

export interface ShoreLife {
  ready: Promise<void>; game: GameMode; animals: Animals; marks: Mark[]; told: number[];
  /** a frame: the game, the animals, the marks that have come since the last (asked five times a second) */
  update(dt: number): Promise<void> | undefined;
  /** the player on foot (or at the wheel) at a place on the beach, facing `heading` */
  put(what: 'player' | 'drive', x: number, y: number, heading: number): void;
  /** where the player is (east, north, height, heading), once there is one */
  player(): [number, number, number, number] | null;
  /** at a wheel, or on a saddle */
  driving(): boolean;
  show(on: boolean): void;
}

export function shoreLife(o: { scene: THREE.Scene; renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement; q: Quality; shared: SharedUniforms; ground: TerrainSampler; manifest: Manifest;
  sun: () => THREE.Vector3; at: (along: number, inland: number) => SPt; heading: number; tide?: () => number; water?: ConstructorParameters<typeof SeaFeed>[0]; craft?: CraftOptions; angling?: AnglingOptions }): ShoreLife {
  const { scene, renderer, camera, canvas, q, shared, ground, manifest, sun } = o, frame = new Frame(manifest.frame), dir = new THREE.Vector3();
  const height = (x: number, y: number) => ground.heightAt(x, y);
  const life = new StreetLife({ scene, renderer, camera, q, shared, dataRoot: DATA_ROOT, terrain: null as unknown as TerrainData, layer: 0, sun, sceneTarget: () => null, kitOnly: true });
  const game = new GameMode({ scene, camera, canvas, pool: new BeachPool(frame, ground) as unknown as GenPool, frame, manifest, dev: false, free: [], onFree: () => {}, life: () => life, night: () => false, layer: 0,
    debris: () => null, signals: () => null, ground: height, player: q.playerModel, shadows: q.gameShadows, sweat: q.heroSweat, cloth: 0, tiring: false, traffic: false, rage: false, tyres: { marks: 0, smoke: 0, grass: false }, shards: 0, blood: 0, craft: o.craft ? new CraftLink(o.craft) : undefined,
    angling: o.angling && q.angling > 0 ? new Angling(o.angling) : undefined, held: q.heldMarks > 0 ? new Held({ scene, renderer, camera, shared, marks: q.heldMarks }) : undefined });
  // (what the game sounds like here: the rod's reel and line, splashes, a craft's engine. From the first press or key, as in the game)
  if (q.sfxVoices > 0) new SoundMixer(q.engineVoices, q.engineReach, q.sfxVoices, q.splashSounds).attach(game, true);
  const animals = new Animals({ renderer, scene, q, shared, layer: 0, ground: height, detail: frame.detail, root: DATA_ROOT, sun });
  // (round and round at the water's edge: a horse at a trot, out through the wash and back over the wet sand, the rest higher up)
  const loop = (a: number, i: number, w: number, h: number): [number, number][] => [o.at(a - w, i - h), o.at(a + w, i - h), o.at(a + w, i + h), o.at(a - w, i + h)] as [number, number][];
  const walk = (kind: string, a: number, i: number, w: number, h: number, gait: AnimalRecord['gait'] = 'walk'): AnimalRecord => { const p = loop(a, i, w, h); return { kind, x: p[0][0], y: p[0][1], do: 'path', path: p, loop: 'loop', gait }; };
  const recs = [walk('horse', 0, -2.5, 14, 2.5, 'trot'), walk('dog', -3, 9, 6, 2.5), walk('goat', 6, 27, 4, 2), walk('hen', 2, 20, 2.5, 1.2)];
  const touchers = new Touchers(q.shorePrints, toucher);
  // the marks: a flat drop a metre long and wide, its point ahead; a tyre's a plain strip
  const CAP = 4096, flat = (pts: number[][]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry(), v: number[] = [], ix: number[] = [];
    for (const [x, z] of pts) v.push(x, 0, z);
    for (let k = 1; k + 1 < pts.length; k++) ix.push(0, k, k + 1);
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); return g;
  };
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const drop = new THREE.InstancedMesh(flat([[-0.35, -0.5], [0.35, -0.5], [0.5, 0.1], [0, 0.5], [-0.5, 0.1]]), mat, CAP), strip = new THREE.InstancedMesh(flat([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]), mat, CAP);
  // (about the beach's own middle: a mark is a few centimetres at 9 km from the city's)
  const mid = o.at(0, 20), group = new THREE.Group(), m4 = new THREE.Matrix4(), e = new THREE.Euler(), quat = new THREE.Quaternion(), colour = new THREE.Color();
  group.position.set(mid[0], 0, -mid[1]);
  for (const m of [drop, strip]) { m.count = 0; m.frustumCulled = false; m.renderOrder = 30; m.setColorAt(0, colour); group.add(m); }
  scene.add(group);
  const at = [0, 0], marks: Mark[] = [], told: number[] = [];
  let from = 0, asked = 0, clock = 0, busy = false;
  const put = (m: Mark): void => {
    const w = m.what === 6, k = w ? 1 : 0, mesh = w ? strip : drop, i = at[k]++ % CAP;
    // (a stretch rolled or slid lies behind where it was told, and a stretch of tyre is drawn 4 cm short so each shows)
    const s = Math.sin(m.dir), c = Math.cos(m.dir), back = w ? m.len / 2 : 0;
    const long = w ? Math.max(0.03, m.len - 0.04) : m.size, wide = w ? m.size : m.size * (m.what === 1 ? 0.4 : 0.9);
    quat.setFromEuler(e.set(0, m.dir, 0));
    m4.compose(new THREE.Vector3(m.x - s * back - mid[0], m.y + 0.012, m.z - c * back + mid[1]), quat, new THREE.Vector3(wide, 1, long));
    mesh.setMatrixAt(i, m4);
    colour.setHex(COLOUR[m.what] ?? 0xffffff); if (m.flags & 1) colour.offsetHSL(0, 0, 0.18); if (m.flags & 2 && !w) colour.setHex(0xff30c0);
    mesh.setColorAt(i, colour);
    mesh.count = Math.min(CAP, at[k]);
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true;
  };
  const player = (): [number, number, number, number] | null => {
    const c = game.snapshot;
    if (!c) return null;
    for (let i = 0; i < Math.min(CHR_CAP, c[S.nChr]); i++) {
      const p = CHR_OFF + i * CHR_REC;
      if (c[p + 8] === c[S.player]) return [c[p] + c[S.ox], c[S.oy] - c[p + 2], c[p + 1], (((180 - (c[p + 3] * 180) / Math.PI) % 360) + 360) % 360];
    }
    return null;
  };
  const place = (what: 'player' | 'drive', x: number, y: number, heading: number): void => {
    // (one car: asked for again, the last one goes, or the new one stood on it)
    if (what === 'drive') game.pg.scene('clear');
    game.pg.scene(what, { x, z: -y, heading, model: 'sedan' });
  };
  const ready = life.start().then(async () => {
    game.touch((post) => touchers.add('game', post));
    if (o.water) game.setWater(new SeaFeed(o.water));
    game.start();
    game.setView('editor');
    animals.add(recs);
    animals.touch((post) => touchers.add('animals', post));
    for (let k = 0; k < 300 && !(game.snapshot && game.snapshot[3] >= 1); k++) await new Promise((r) => setTimeout(r, 100));
    const p = o.at(-4, 20); place('player', p[0], p[1], o.heading);
  });
  return { ready, game, animals, marks, told, player, put: place,
    driving: () => { const c = game.snapshot; return !!c && (c[S.mode] === 2 || c[S.mode] === 3 || c[S.mode] === 5); },
    show(on) { group.visible = on; },
    update(dt) {
      clock += dt;
      touchers.update(camera.position.x, camera.position.z, true, o.tide?.() ?? 0);
      game.update(dt);
      animals.update(camera, dt, Math.max(0, camera.position.y - height(camera.position.x, -camera.position.z)));
      const k = life.kit;
      if (k) { k.u.uSun.value.copy(dir.copy(sun()).normalize()); k.u.uLifeTime.value += dt; }
      if (busy || clock - asked < 0.2) return;
      asked = clock; busy = true;
      return touched(from).then((r) => {
        busy = false;
        const { list, next } = marksOf(r.data as Uint32Array);
        if (r.told) { from = next; told.splice(0, told.length, ...r.told); }
        for (const m of list) { marks.push(m); put(m); }
        if (marks.length > 20000) marks.splice(0, marks.length - 20000);
      });
    } };
}
