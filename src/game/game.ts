// The game on the page: it starts the game worker (src/workers/game.worker.ts), hands it the input each frame, and
// draws from its snapshots, interpolated between the last two by simulation time. It also has the collision chunks
// the worker asks for built by the generation workers (src/gen/collide.ts) and passes the buffers on: the page does
// no work of the game's itself.
//
// Started at load with `?game=1` (Quality.game); on a page with the editor, by its Play (main.ts `play`). G starts and
// stops it.
//
// Cost (perf-gate), main thread, a frame: the input's dozen numbers into shared memory (or one small message), a
// check of the snapshot's slot and, when a new one is there, a 16 kB copy; then the matrices of what it draws (the
// dev boxes: up to 128). Allocation: none per frame. Per collision chunk (a few a minute while driving) a message on
// and a job submitted.
import './screens';
import { shaking } from '../camera/shake';
import { keyText } from './kit/keys';
import type { MenuHost } from './kit/menus';
import type { ChunkMesh } from '../gen/buildings';
import * as THREE from 'three';
import type { GenPool, Job } from '../workers/pool';
import type { GenResponse } from '../workers/protocol';
import type { Manifest } from '../data/manifest';
import type { Frame } from '../geo/frame';
import { GameInput } from './input';
import { BOX_OFF, BOX_REC, C, CHR_CAP, CHR_OFF, CHR_REC, CHUNK, ERRAND, IN, ROD_OFF, S, SNAP_LEN, STAND, V, VEH_OFF, VEH_REC, canShare, collideTransfer, makeShared, type GameRequest, type GameResponse, type Service, type Shared } from './shared';
import { DATA_ROOT } from '../data/manifest';
import { GameDraw, type Debris } from './draw';
import { DRIVERS } from '../npc/driver';
import { signalPoleSites } from '../traffic/signalPoles';
import { watchFallenCables } from './cables';
import type { Signals } from '../traffic/signals';
import { broken } from './broken';
import { barrierDamage } from './barriers';
import type { StreetLife } from '../npc/life';
import { CMD, CMD_REC, LINK_BYTES } from './link';
import { Shards } from './shards';
import { Blood } from './blood';
import { Blaze, type BlazeAir, type BlazeCaps } from './blaze';
import { GamePlayground } from './playground';
import { Tyres, type Soil } from './tyres';
import type { GroundTerrain } from '../gen/groundKernel';
import type { SoundMsg } from '../sound/bus';
import type { TouchAsk } from '../shore/touch';
import type { SeaFeed } from './seaFeed';
import type { Angling } from './angling';
import type { Held } from './held';
import { IN_WATER } from './water';
import type { CraftLink } from './craftLink';
import { loadHero, type HeroModel } from '../npc/hero';
import { onParam, paramValues, setParam } from './params';
import { GameKit } from './kit';
import { Ask } from './kit/ask';
import { hushEffects } from './kit/settings';
import { fault } from '../core/faults';
import { frozen, setFrozen } from '../core/freeze';

export interface GameOptions {
  /** what photo mode flies and draws with, while it can be had (src/game/kit/menus.ts) */
  photo?(): ReturnType<NonNullable<MenuHost['photo']>>;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  pool: GenPool;
  frame: Frame;
  manifest: Manifest;
  /** the dev drop test is on (`?phys=drop`) */
  dev: boolean;
  /** the page's own camera controls, off while the game's camera follows the player */
  free: { enabled: boolean }[];
  /** the page's camera is the free one again, where the game's left it */
  onFree: () => void;
  /** street life, whose models and materials draw the game's vehicles and people (src/game/draw.ts) */
  life: () => StreetLife | null;
  /** night: the vehicles' lamps on */
  night: () => boolean;
  /** how hard it rains (0 .. 1): it runs the dust off the vehicles; left out: dry */
  rain?: () => number;
  /** the layer street life draws on */
  layer: number;
  /** a mesh of a piece of street furniture's model (its renderer's geometry and material), for what is knocked loose */
  debris: (type: number, variant: number, cap: number) => Debris | null;
  /** the traffic signals once loaded, whose poles stand in the game's collision on every preset, and the ground's height */
  signals: () => Signals | null;
  ground: (x: number, y: number) => number;
  /** the signs the signs' renderer draws from lists of its own (a junction's direction boards, overhead boards and speed
   *  limits, the editor's: High and Ultra, Quality.roadSigns), which stand in the game's collision where they are drawn */
  signs?: () => { version: number; solid(): Float32Array } | null;
  /** the power lines the page draws (the editor's, and the city's runs changed in it: src/render/powerLines.ts), whose
   *  poles stand in the game's collision and lean over or come down as the city's do */
  powerPoles?: () => { version: number; solid(): Float32Array } | null;
  /** the advert stands placed in the editor, solid (src/render/ads/stands.ts solid), again when they change */
  ads?: () => { version: number; solid(): Float32Array } | null;
  /** the telecom masts (src/render/masts.ts), solid to the game */
  masts?: () => { version: number; solid(): Float32Array } | null;
  /** the high-voltage grid's towers (src/render/grid/city.ts), solid to the game */
  grid?: () => { version: number; solid(): Float32Array } | null;
  /** the railway's stations (src/rail/stations.ts), solid to the game, their ticket gates while shut (null: as last told) */
  rail?: () => { version: number; solid(): Float32Array; gates(): Float64Array | null } | null;
  /** its trains near the player (src/rail/city.ts): solid, the one the player is on, and told what vehicle ran into one */
  trains?: () => { solid(now?: boolean): { r: Float64Array; aboard: number } | null; struck(i: number, kg: number, met: number): void } | null;
  /** the mall's inside (src/mall/city.ts): its shut shops' shutters, solid to the game; and what the player does in it (src/mall/play.ts) */
  mall?: () => { version: number; solid(): Float32Array; movers(): Float64Array | null } | null;
  /** `hands`: the hands' buttons (held, just pressed), what is left of them for the hands */
  mallPlay?: { presses(bits: number): number; hands(held: number, pressed: number): boolean; roofed(): boolean };
  /** the workshops (src/services): what of them is solid, stood on its chunk's ground as the city's market stands are; what the player does at a pump or in a bay, which has E there */
  services?: () => { version: number; solid(x0: number, y0: number, x1: number, y1: number): Float32Array; play: { presses(bits: number): number; holds(bits: number): number; frame(dt: number): void } | null } | null;
  /** the market stands placed in the editor (src/render/trade.ts), solid to the game */
  trade?: () => { version: number; cityVersion: number; solid(): Float32Array; citySolid(x0: number, y0: number, x1: number, y1: number): Float32Array; knocked(x: number, y: number): void } | null;
  /** the barriers' damage changed (src/game/barriers.ts) about (east, north) within `r` m: the workers get it and the
   *  walls there are made again */
  barriers?: (x: number, y: number, r: number) => void;
  /** a tree struck (three.js x, z; the push's way; how hard, 0 .. 1), and a piece of furniture or a tree knocked down
   *  (its type, where it stood: three.js x, z): for the vegetation, which shakes the one and takes the other away */
  shake?: (x: number, z: number, dx: number, dz: number, s: number) => void;
  broke?: (type: number, x: number, z: number) => void;
  /** the street and the player meet (Quality.gameTraffic): the game worker and street life's are linked once both run */
  traffic?: boolean;
  /** road rage (Quality.gameRage): the road-rage clips, the watch for near misses and bumps, the player drawn at the wheel */
  rage?: boolean;
  /** the tyres' marks and smoke (Quality.tyreMarks, tyreSmoke: caps), and whether the grass blades show the wear
   *  (src/game/tyres.ts, src/render/grassWear.ts), the terrain they stand on (none: `ground` is asked) */
  tyres?: { marks: number; smoke: number; grass: boolean; terrain?: GroundTerrain };
  /** what the ground under a tyre on soft ground is (src/game/tyres.ts Soil: how dusty, how wet), and the way to the
   *  sun (a unit vector, three.js axes), for the tracks' shading */
  soil?: Soil;
  sun?: () => THREE.Vector3;
  /** broken lamps' and windows' shards at most at once (Quality.gameShards), 0 none */
  shards?: number;
  /** blood pools at most at once (Quality.gameBlood: src/game/blood.ts), 0 none */
  blood?: number;
  /** fire, smoke, explosions and soot (Quality.gameFire: src/game/blaze.ts): how much of it at once, what it is lit by and where it is drawn; left out: none */
  fire?: { caps: BlazeCaps; air: BlazeAir };
  /** the player as the main character (Quality.playerModel: 2 his full level, 1 his light one, 0 the street's Sketchfab
   *  man): src/npc/hero.ts; and his sweat drawn (Quality.heroSweat > 0) */
  player?: number;
  /** the shadows of what the game draws (Quality.gameShadows: src/game/shade.ts): 0 none, 1 a soft patch, 2 their shapes */
  shadows?: number;
  sweat?: number;
  /** his clothes move with the wind (Quality.heroCloth > 0) */
  cloth?: number;
  /** the player tires and sweats (wasm/accra-phys stamina.rs). Off unless asked: the game asks (Kobina, 18 Nov 2026,
   *  once he had tried it on its own page: "Yes, switch on"), and its playground page (src/playground/subjects.ts
   *  `hero`); the other playground pages do not, so a test of paces or kerbs is not cut short by a tired player */
  tiring?: boolean;
  /** the moves kit loaded (src/game/moves.ts; Quality.gameMoves): the game's, and the playground's moves page */
  mocap?: boolean;
  /** the craft on the water: those placed the player may take, and what draws those of the game (src/game/craftLink.ts) */
  craft?: CraftLink;
  /** the fishing rod in the player's hands: what draws it and says what bites (src/game/angling.ts) */
  angling?: Angling;
  /** the phone, the wood, the baton and the guns in the player's hands: what draws them (src/game/held.ts) */
  held?: Held;
  /** a crash's pieces are thrown by the page (src/destruct/pieces.ts, with the walls drawn: Quality.m5) */
  fracture?: boolean;
}

/** what the camera button says it changed to (S.view) */
const SEEN = ['From behind', 'Driver’s view', 'Cinematic view'];
/** whose camera the view is: the game's, following the player, or the editor's, flying free while the game runs on */
export type CameraView = 'game' | 'editor';

export class GameMode {
  readonly input: GameInput;
  /** (Kobina, 25 Oct 2026: "a camera drop up ... for switching between game camera and world editor camera": the
   *  status bar's, src/editor/ui/GameStatus.tsx) with the editor's, the game's keys are off so they fly it */
  private viewMode: CameraView = 'game';
  private readonly viewers = new Set<() => void>();
  private worker: Worker | null = null;
  /** (dev) the game's code and physics as the worker loaded them (their ETags): told when they change under it */
  private built: string | null = null;
  private shared: Shared | null = null;
  private ready = false;
  running = false;
  /** the page's clock for drawing the snapshots (s): real time, run slow with the playground's slow motion and held
   *  while it pauses, so what is drawn moves as smoothly at a tenth of the speed as at full */
  private clockT = performance.now() / 1000;
  private clockAt = performance.now();
  private clock(): number {
    const now = performance.now();
    this.clockT += ((now - this.clockAt) / 1000) * (this.pg.paused ? 0 : this.pg.scale);
    this.clockAt = now;
    return this.clockT;
  }
  /** the last two snapshots and the simulation time's offset from the page's clock (s) */
  private prev = new Float32Array(SNAP_LEN);
  private cur = new Float32Array(SNAP_LEN);
  private have = 0;
  private offset = NaN;
  private lastSeq = -1;
  private readonly fwd = new THREE.Vector3();
  /** collision chunks asked of the generation workers, by key */
  private readonly jobs = new Map<number, Job>();
  private readonly packs = new Map<string, Manifest['packs'][number]>();
  private boxes: THREE.InstancedMesh | null = null;
  private balls: THREE.InstancedMesh | null = null;
  private readonly m4 = new THREE.Matrix4();
  private readonly q0 = new THREE.Quaternion();
  private readonly q1 = new THREE.Quaternion();
  private readonly v0 = new THREE.Vector3();
  private readonly v1 = new THREE.Vector3();
  private readonly sc = new THREE.Vector3();
  /** for the overlay */
  stats = { stepMs: 0, applyMs: 0, applyMax: 0, chunks: 0, want: 0, bodies: 0, colliders: 0, boxes: 0, shared: false, built: 0, street: 0,
    /** ms a collision job of each part (moving average), and the longest */
    buildMs: [0, 0, 0], buildMax: 0 };

  constructor(private readonly o: GameOptions) {
    this.input = new GameInput(o.canvas);
    this.pg.onSet = (key, was, now) => this.kit.touch('tune', key, was, now);
    this.kit = new GameKit({
      eye: () => o.camera.position, send: (m) => this.send(m), up: () => !!this.worker, running: () => this.running, start: () => this.start(), stop: () => this.stop(), hud: (t, s) => this.hud(t, s),
      // (a menu: the physics, the page's clock and the keys stand still)
      hold: (on) => { this.input.enabled = !on && this.running && this.viewMode === 'game' && !this.flown; this.held_(on); },
      // (a panel with the keys while the game goes on)
      keys: (on) => { this.input.enabled = !on && this.running && this.viewMode === 'game' && !this.flown; },
      grab: () => { if (this.viewMode === 'game') this.input.lock(); }, letGo: () => { if (document.pointerLockElement) document.exitPointerLock(); },
      over: o.canvas.parentElement ?? document.body, scene: o.scene, photo: () => o.photo?.() ?? null,
      live: (n) => (n === 'energy' ? this.cur[S.energy] : n === 'speed' ? Math.round(Math.abs(this.cur[S.speed]) * 3.6) : n === 'driving' ? +(this.cur[S.mode] === 2 || this.cur[S.mode] === 3) : this.live[n]?.()), pad: () => this.input.menuPad(),
    });
    this.ask = new Ask(this.input, o.canvas.parentElement ?? document.body);
    if (o.held) o.held.tell = (t, s) => this.hud(t, s);
    if (o.angling) { o.angling.send = (m) => this.send(m); o.angling.tell = (t, s) => this.hud(t, s); }
    for (const p of o.manifest.packs) this.packs.set(`${p.i},${p.j}`, p);
    // the collision jobs' results come back through the pool's one handler, which the streaming owns: take ours first
    const pass = o.pool.onResult;
    o.pool.onResult = (r, job) => (job.kind === 'collide' ? this.onChunk(r, job) : pass(r, job));
    o.canvas.addEventListener('click', () => { if (this.running && this.viewMode === 'game' && !this.flown && !this.kit.holding && !this.kit.loose) this.input.lock(); });
    // (the overhead cables of the utility poles knocked down come down: src/game/cables.ts; from before the first
    // chunk arrives)
    const d = o.frame.detail;
    watchFallenCables(o.ground, (key) => [d[0] + ((key >> 12) + 0.5) * CHUNK, d[1] + ((key & 4095) + 0.5) * CHUNK]);
  }

  /** (dev) the ETags of the physics' wasm, the game worker and the graphs, as the dev server has them now (its own
   *  paths: nothing of this is in a build) */
  private async builtNow(): Promise<string | null> {
    const urls = ['/src/wasm/phys/accra_phys_bg.wasm', '/src/workers/game.worker.ts',
      ...['index', ...this.graphIds.map((g) => g.replace(/[^a-z0-9]+/g, '_'))].map((g) => `/src/game/graphs/generated/${g}.ts`)];
    try {
      const tags = await Promise.all(urls.map((u) => fetch(u, { method: 'HEAD', cache: 'no-store' }).then((r) => r.headers.get('etag') ?? r.headers.get('last-modified') ?? '')));
      return tags.join('|');
    } catch { return null; }
  }

  private boot(): void {
    if (this.worker) return;
    if (import.meta.env.DEV) {
      void fetch('/src/wasm/phys/accra_phys_bg.wasm', { method: 'HEAD', cache: 'no-store' }).then((r) => {
        const t = new Date(r.headers.get('last-modified') ?? '');
        if (!Number.isNaN(t.getTime())) console.info(`physics built ${t.toLocaleString()}`);
      }).catch(() => { /* not told */ });
    }
    fetch(DATA_ROOT + 'npc/people.json').then((r) => r.json()).then((pj) => (this.people = pj)).catch((e: unknown) => console.warn('people.json', e));
    void loadHero(DATA_ROOT + 'npc/', this.o.player ?? 0, (this.o.sweat ?? 0) > 0, (this.o.cloth ?? 0) > 0).then((h) => (this.hero = h));
    fetch(DATA_ROOT + 'npc/vehicles.json').then((r) => r.json()).then((vj: { models: { len?: number; wid?: number; hgt?: number; wheels?: ({ axles: number[]; r: number; track: number } | null)[] }[] }) => {
      if (this.o.craft) this.o.craft.first = vj.models.length;
      this.models = vj.models.map((m) => ({ len: m.len ?? 4.4, wid: m.wid ?? 1.9, hgt: m.hgt ?? 1.45, axleF: m.wheels?.[0]?.axles[0] ?? 1.3,
        axleR: m.wheels?.[0]?.axles[1] ?? -1.3, r: m.wheels?.[0]?.r ?? 0.31, track: m.wheels?.[0]?.track ?? 0.75 }));
    }).catch((e: unknown) => console.warn('vehicles.json', e));
    const w = new Worker(new URL('../workers/game.worker.ts', import.meta.url), { type: 'module', name: 'game' });
    this.worker = w;
    this.shared = canShare() ? makeShared() : null;
    this.stats.shared = !!this.shared;
    w.onmessage = (e: MessageEvent) => this.onMessage(e.data as GameResponse);
    w.onerror = (e) => console.error('game worker', e.message);
    const f = this.o.frame;
    this.send({ type: 'init', sab: this.shared?.sab ?? null, detail: [f.detail[0], f.detail[1]], chunksX: f.chunksX, chunksY: f.chunksY, dataRoot: DATA_ROOT, rage: this.o.rage !== false, fracture: this.o.fracture === true, tiring: this.o.tiring === true, mocap: this.o.mocap === true,
      log: new URLSearchParams(location.search).has('gamelog'),
      lag: import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('gamelag')) || 0 : 0 });
    if (this.soundMsg) this.send(this.soundMsg);
    this.touchers?.((m, t) => this.send(m, t));
    this.water?.join((m, t) => this.send(m, t));
    // (the page's live values for the graphs' param.get, and each change after: src/game/params.ts)
    this.send({ type: 'params', values: paramValues() });
    onParam((key, value) => this.send({ type: 'params', values: { [key]: value } }));
    this.kit.joined();
  }

  /** The sound bus (src/sound/mixer.ts): the worker writes the game's engines and one-shots into it (null: stops) */
  private soundMsg: SoundMsg | null = null;
  sound(m: SoundMsg): void {
    this.soundMsg = m;
    this.send(m);
  }

  /** the marks its feet and tyres leave asked for (src/shore/touch.ts Touchers; Quality.shorePrints): told each time a
   *  worker is made */
  private touchers: ((post: (m: TouchAsk, t: Transferable[]) => void) => void) | null = null;
  /** the water the page draws, for whoever is in it (src/game/seaFeed.ts): from now on the physics is told of it */
  setWater(w: SeaFeed): void { this.water = w; if (this.worker) w.join((m, t) => this.send(m, t)); }
  private water: SeaFeed | null = null;
  private readonly asks = { time: 0, want: 0, x: 0, z: 0 };
  /** a frame, once its water is drawn */
  told(): void {
    const c = this.cur, a = this.asks;
    if (!this.water || !this.running || this.have < 2) return;
    a.time = this.drawnAt; a.want = c[S.sea]; a.x = c[S.focusX]; a.z = c[S.focusZ];
    this.water.frame(a);
  }
  /** the physics' time that was drawn last */
  drawnAt = 0;
  /** (checks) the water as the physics has it at world places (x, z each): its time, then eight numbers a place (wasm/accra-phys water.rs waters_here) */
  waterAt(at: number[]): Promise<Float32Array> { return new Promise((r) => { this.waterAsked.push(r); this.send({ type: 'waterAsk', at: Float64Array.from(at) }); }); }
  private readonly waterAsked: ((v: Float32Array) => void)[] = [];

  touch(join: (post: (m: TouchAsk, t: Transferable[]) => void) => void): void {
    this.touchers = join;
    if (this.worker) join((m, t) => this.send(m, t));
  }

  private send(m: GameRequest, t: Transferable[] = []): void { this.worker?.postMessage(m, t); }
  /** the keys and the pointer are a jet's while the player is in one (src/airport/cityJets.ts) */
  private flown = false;
  fly(on: boolean): void { this.flown = on; this.input.enabled = !on && this.running && this.viewMode === 'game' && !this.kit.holding && !this.kit.keyed; }
  /** at a jet's controls Esc and a mouse let go are its own, not the pause menu's (src/game/kit/wire.ts) */
  pilot: (() => boolean) | null = null;
  /** the trains told to the physics; `now`: even if nothing of them moved (somebody gets on or off) */
  trainsNow(now = true): void { const t = this.worker ? this.o.trains?.()?.solid(now) : null; if (t) this.send({ type: 'trains', r: t.r, aboard: t.aboard }, [t.r.buffer as ArrayBuffer]); }

  /** a crash's pieces thrown (src/destruct/pieces.ts): false when the game is not running to throw them */
  throwPieces(bodies: Float32Array, boxes: Float32Array, walls?: ChunkMesh['fractureWalls']): boolean {
    if (!this.worker || !this.ready || !this.running) return false;
    this.send({ type: 'pieces', bodies, boxes, walls }, [bodies.buffer, boxes.buffer, ...(walls?.meshes ?? []).flatMap((q) => [q.v.buffer, q.i.buffer, ...(q.m ? [q.m.buffer] : [])])]);
    return true;
  }
  /** the signals' version whose poles the worker has */
  private polesV = -1;
  private signsV = -1;
  private powerV = -1;
  private adsV = -1;
  private mastsV = -1;
  private gridV = -1; private railV = 0;
  private mallV = 1;
  private tradeV = -1;
  private standsV = 0;
  private yardsV = 0;
  private craftV = -1;

  start(): void {
    // (dev: the worker is made once a page and kept through stop and start, so a physics or graphs rebuilt since the page
    // was opened is not played until it is reloaded: Kobina, 5 Nov 2026, "it doesn't look like your handling and braking
    // changes are in", in a tab opened before them. Said on the screen at each start)
    if (import.meta.env.DEV && this.worker) void this.builtNow().then((b) => {
      if (b && this.built && b !== this.built) {
        console.warn('[game] the physics or the graphs were rebuilt since this page was opened: reload it to play them');
        this.hud('The game was rebuilt since this page opened: reload the page (⌘R) to play the new one', 8);
      }
    });
    this.boot();
    this.kit.touched.clear();
    this.running = true;
    this.input.enabled = this.viewMode === 'game';
    if (this.ready) this.sendStart();
    for (const f of this.viewers) f();
  }

  private seenFrom = -1;
  get view(): CameraView { return this.viewMode; }
  /** the view is the driver's own (the camera button, C; wasm/accra-phys camera.rs): the roof and the pillar are a hand from the eye */
  get eyes(): boolean { return this.following && this.cur[S.eyes] > 0; }
  /** the design whose screens the player's own vehicle has, once its whole inside is drawn (src/ui/instruments.ts puts what they show on them) */
  get screens(): string | null { return this.draw?.screens ?? null; }
  setView(v: CameraView): void {
    if (v === this.viewMode) return;
    this.viewMode = v;
    this.input.enabled = this.running && v === 'game' && !this.flown;
    if (v === 'editor' && document.pointerLockElement) document.exitPointerLock();
    for (const f of this.viewers) f();
  }
  /** told when the view changes, and when the game starts or stops; returns the way to stop being told */
  onView(f: () => void): () => void {
    this.viewers.add(f);
    return () => { this.viewers.delete(f); };
  }

  stop(): void {
    this.running = false;
    this.input.enabled = false;
    this.kit.clear();
    this.o.angling?.hide();
    this.o.held?.hide();
    if (document.pointerLockElement) document.exitPointerLock();
    this.send({ type: 'stop' });
    for (const f of this.viewers) f();
  }

  private sendStart(): void {
    const c = this.o.camera.position;
    this.send({ type: 'start', x: c.x, y: c.y, z: c.z, yaw: this.o.camera.rotation.y });
  }

  private onMessage(m: GameResponse): void {
    if (m.type === 'pgInfo' || m.type === 'pgStatus' || m.type === 'pgScene') { this.pg.hear(m); return; }
    if (m.type === 'kit') { this.kit.hear(m); return; }
    if (m.type === 'seaBack') { this.water?.back(m.buf); return; }
    if (m.type === 'waterHere') { this.waterAsked.shift()?.(m.v); return; }
    if (m.type === 'ready') {
      this.pg.ready();
      this.ready = true;
      console.log(`game worker ready in ${m.ms} ms (${this.shared ? 'shared memory' : 'messages'})`);
      if (this.running) this.sendStart();
    } else if (m.type === 'snap') {
      this.take(new Float32Array(m.buf));
      this.send({ type: 'snapBack', buf: m.buf }, [m.buf]);
    } else if (m.type === 'want') {
      this.want(m.keys);
    } else if (m.type === 'error') {
      fault('the game worker', m.message);
      console.error('game worker:', m.message);
    } else if (m.type === 'cameraShake') {
      shaking.kick(m.strength);
    } else if (m.type === 'hud') {
      this.hud(m.text, m.seconds);
    } else if (m.type === 'param') {
      // (a graph set one of the live values: src/game/params.ts writes it into its system)
      setParam(m.key, m.value, 'game');
    } else if (m.type === 'sound') {
      this.onSound?.(m.sound, m.x, m.y, m.z, m.volume);
    } else if (m.type === 'graphs') {
      this.graphIds = m.ids;
      // (dev: the game's code and physics as this worker loaded them, to tell at a later start when they change)
      if (import.meta.env.DEV) void this.builtNow().then((b) => { this.built = b; });
    } else if (m.type === 'broke') {
      broken.add(m.x, -m.z);
      if (m.prop === STAND) this.o.trade?.()?.knocked(m.x, -m.z);
      this.o.broke?.(m.prop, m.x, m.z);
    } else if (m.type === 'damage') {
      // (a wall or a jersey unit cracked, holed, broken off or broken through: drawn so from now on, src/game/barriers.ts)
      // (none where it landed inside an earlier break: nothing to make again)
      if (barrierDamage.damaged(m.x, -m.z, m.y, m.dx, -m.dz, m.code, m.kJ) >= 0) this.o.barriers?.(m.x, -m.z, 8);
    } else if (m.type === 'trainHit') {
      this.o.trains?.()?.struck(m.train, m.kg, m.met);
    } else if (m.type === 'bend') {
      // (a guard rail bent by a blow: drawn bent from now on, src/game/barriers.ts)
      barrierDamage.bend(m.x, -m.z, m.dx, -m.dz, m.depth, m.reach);
      this.o.barriers?.(m.x, -m.z, m.reach + 4);
    } else if (m.type === 'lean') {
      broken.lean(m.x, -m.z, m.dx, -m.dz, m.a);
    } else if (m.type === 'shake') {
      this.o.shake?.(m.x, m.z, m.dx, m.dz, m.s);
    } else if (m.type === 'blood') {
      // (on the drawn ground: a road is laid a few centimetres over the terrain the physics may stand on, as the tyres'
      // marks are: src/game/tyres.ts)
      const g = this.o.ground(m.x, -m.z);
      this.blood?.add(m.x, Number.isFinite(g) ? Math.max(m.y, g + 0.05) : m.y, m.z, m.amount);
    } else if (m.type === 'needMesh') {
      this.sendBase(m.model);
    } else if (m.type === 'streetTaken') {
      // (a car or a person the game took: the street's copy out of the last snapshot until the next leaves it out)
      const life = this.o.life(), c = m.c;
      for (let o = 0; o + CMD_REC <= c.length; o += CMD_REC) if (c[o] === CMD.takeCar || c[o] === CMD.takePerson) life?.hideAt(c[o + 3], -c[o + 4], c[o] === CMD.takePerson);
    } else if (m.type === 'rod') {
      this.o.angling?.said(m);
    } else if (m.type === 'held') {
      this.o.held?.said(m);
    } else if (m.type === 'errand') {
      this.onErrand?.(m);
    } else if (m.type === 'craftTaken') {
      this.o.craft?.take(m.id, m.slot);
      // (the fishing boat: what there is to do on her)
      if (this.o.craft?.kindOf(m.id) === 8) this.hud('{key:use} at the wheel takes her out. {key:rod} takes her fishing rod', 6);
    } else if (m.type === 'craftLeft') {
      this.o.craft?.leave(m.id, m.x, m.z, m.heading, m.water);
    } else if (m.type === 'dented') {
      this.draw?.dent(m.slot, m.model, m.pos, m.nrm, m.broken);
    } else if (m.type === 'mirror') {
      this.draw?.mirrorBroke(m.x, m.y, m.z);
    } else if (m.type === 'blast') {
      this.blaze?.blast(m.x, m.y, -m.z, m.strength, m.slot, m.walls);
      const q = this.o.camera.position; shaking.add(m.strength, Math.max(0.01, Math.hypot(m.x - q.x, m.y - q.y, m.z - q.z)), 19, 'blast');
    } else if (m.type === 'caught') {
      // (a vehicle's record says it burns; spilt petrol has none)
      if (m.slot < 0) this.blaze?.catchFire(m.x, m.y, -m.z);
    } else if (m.type === 'spark') {
      this.blaze?.spark(m.x, m.y, -m.z, m.dx, m.dz, m.hard);
    } else if (m.type === 'knock') {
      this.draw?.knock(m.slot, m.x, m.y, m.z, m.dv);
    }
  }

  /** a vehicle model's own vertices to the worker, for its dents (asked for at its first; again when the player's car has its full inside: src/game/draw.ts) */
  private sendBase(model: number): void {
    const b = this.draw?.baseOf(model);
    if (b) this.send({ type: 'mesh', model, ...b }, [b.pos.buffer, b.nrm.buffer, b.idx.buffer, b.wheel.buffer] as ArrayBuffer[]);
  }

  // ---- collision chunks, built by the generation workers
  private want(keys: number[]): void {
    const wanted = new Set(keys);
    for (const [k, job] of this.jobs) if (!wanted.has(k)) { this.o.pool.cancel(job); this.jobs.delete(k); }
    const per = this.o.frame.chunksPerPack;
    for (const k of keys) {
      if (this.jobs.has(k)) continue;
      // (a chunk's three parts, part k keyed k << 24 on: the ground, buildings and walls; the road base's decks; the
      // street detail's sidewalks, kerbs and furniture)
      const part = Math.floor(k / (1 << 24)), ci = (k % (1 << 24)) >> 12, cj = k & 4095;
      const p = this.packs.get(`${Math.floor(ci / per)},${Math.floor(cj / per)}`);
      // (no city there, the open sea: said so, or whoever waits for the ground round them waits for good: a game saved out at sea, a trip there from the map)
      if (!p) { this.none(k, ci, cj); continue; }
      const file = part === 4 ? `s|${p.roads ?? ''}` : part === 1 ? `r|${p.roads ?? ''}` : part === 2 ? `d|${p.roads ?? ''}` : `b|${p.file}|${p.walls ?? ''}|veg/v_${ci >> 2}_${cj >> 2}.bin|${p.roads ?? ''}`;
      // before the drawing's jobs (the game cannot go where its ground is not), the ground first
      let stands: Float32Array | undefined;
      if (part === 4) {
        // (the city's market stands, which the page knows: the job stands them on the chunk's ground)
        const b = this.o.frame.detail, s = this.o.frame.chunk, x = b[0] + ci * s, y = b[1] + cj * s;
        stands = this.o.trade?.()?.citySolid(x, y, x + s, y + s);
        const yards = this.o.services?.()?.solid(x, y, x + s, y + s);
        if (yards?.length) { const both = new Float32Array((stands?.length ?? 0) + yards.length); if (stands) both.set(stands); both.set(yards, both.length - yards.length); stands = both; }
        if (!stands?.length) { this.none(k, ci, cj); continue; }
      }
      this.jobs.set(k, this.o.pool.submit({ ci, cj, file, kind: 'collide', affinity: p.j * 64 + p.i, priority: part - 3, ...(stands && { stands }) }));
    }
  }

  /** a chunk's part with nothing solid in it */
  private none(key: number, ci: number, cj: number): void {
    const b = this.o.frame.detail, s = this.o.frame.chunk;
    this.send({ type: 'chunk', key, data: { key, cx: b[0] + (ci + 0.5) * s, cy: b[1] + (cj + 0.5) * s, tiles: [], meshes: [], prims: new Float32Array(0), roads: new Float32Array(0), ms: 0 } });
  }

  private onChunk(r: GenResponse, job: Job): void {
    const k = job.ci * 4096 + job.cj + (job.file.startsWith('r|') ? 1 : job.file.startsWith('d|') ? 2 : job.file.startsWith('s|') ? 4 : 0) * (1 << 24);
    if (this.jobs.get(k) !== job) return;
    this.jobs.delete(k);
    if (r.type !== 'chunk') {
      if (r.type === 'error') console.error(`collision chunk ${job.ci},${job.cj}: ${r.message}`);
      return;
    }
    const c = r.collide ?? null;
    if (c) {
      const b = this.stats.buildMs, i = Math.floor(k / (1 << 24));
      b[i] = b[i] ? b[i] + (c.ms - b[i]) * 0.3 : c.ms;
      this.stats.buildMax = Math.max(this.stats.buildMax, c.ms);
      this.stats.built++;
    }
    this.send({ type: 'chunk', key: k, data: c }, collideTransfer(c));
  }

  // ---- snapshots
  /** a new snapshot: the current becomes the previous */
  private take(src: Float32Array): void {
    const t = this.prev;
    this.prev = this.cur;
    this.cur = t;
    this.cur.set(src);
    this.have = Math.min(2, this.have + 1);
    const off = this.clock() - this.cur[S.time];
    // the offset follows the earliest arrival (the least delayed), drifting up slowly if arrivals become later
    this.offset = this.offset === this.offset ? Math.min(this.offset + 0.002, off) : off;
  }

  /** the newest snapshot in shared memory, when it is newer than the last taken and was not being written */
  private poll(): void {
    const sh = this.shared;
    if (!sh) return;
    const slot = Atomics.load(sh.ctl, C.latest);
    const seq = Atomics.load(sh.ctl, C.seq + slot);
    const id = slot * 1e9 + seq;
    if (seq === 0 || seq & 1 || id === this.lastSeq) return;
    const t = this.prev;
    t.set(sh.slots[slot]);
    if (Atomics.load(sh.ctl, C.seq + slot) !== seq) return;      // overwritten while copying: the next frame takes it
    this.lastSeq = id;
    this.prev = this.cur;
    this.cur = t;
    this.have = Math.min(2, this.have + 1);
    const off = this.clock() - this.cur[S.time];
    this.offset = this.offset === this.offset ? Math.min(this.offset + 0.002, off) : off;
  }

  /** once a frame, after the free camera has moved. `last`: who may still move the camera, asked before what lies in the view is worked out */
  update(dt: number, last?: (dt: number) => void): void {
    if (!this.running) return;
    const inp = this.input, cam = this.o.camera;
    inp.poll(dt);
    const a = inp.axes;
    cam.getWorldDirection(this.fwd);
    a[IN.camX] = cam.position.x; a[IN.camY] = cam.position.y; a[IN.camZ] = cam.position.z; a[IN.camYaw] = cam.rotation.y;
    a[IN.camDx] = this.fwd.x; a[IN.camDy] = this.fwd.y; a[IN.camDz] = this.fwd.z;
    a[IN.night] = this.o.night() ? 1 : 0;
    a[IN.rain] = this.o.rain?.() ?? 0;
    // (the ground under their shadows, and by day along the shapes: wasm/accra-phys shade.rs)
    const shade = this.o.shadows ?? 0, sun = shade > 0 ? this.o.life()?.kit?.u.uSun.value : null;
    // (under a roof the light comes from above: the soft patch alone, right under them)
    const roof = this.o.mallPlay?.roofed() ?? false; if (this.draw?.shade) this.draw.shade.roof = roof;
    a[IN.shade] = sun ? (a[IN.night] || roof ? 1 : shade) : 0;
    if (sun) { a[IN.sunX] = roof ? 0 : sun.x; a[IN.sunY] = roof ? 1 : sun.y; a[IN.sunZ] = roof ? 0 : sun.z; }
    // the signal poles (x, y, foot's height, turn, archetype a pole), again when the sites change (the editor)
    const sig = this.o.signals();
    if (sig && sig.version !== this.polesV && this.worker) {
      this.polesV = sig.version;
      const ps = signalPoleSites(sig, this.o.ground), r = new Float32Array(ps.length * 5);
      ps.forEach((p, i) => r.set([p.x, p.y, p.z, p.rot, p.arch], i * 5));
      this.send({ type: 'poles', r }, [r.buffer]);
    }
    // the signs of the signs' renderer's own lists, again when they change (the editor)
    const signs = this.o.signs?.();
    if (signs && signs.version !== this.signsV && this.worker) {
      this.signsV = signs.version;
      const r = signs.solid();
      this.send({ type: 'signs', r }, [r.buffer]);
    }
    // the power lines' poles, again when the lines are drawn anew (the editor)
    const pl = this.o.powerPoles?.();
    if (pl && pl.version !== this.powerV && this.worker) {
      this.powerV = pl.version;
      const r = pl.solid();
      this.send({ type: 'powerPoles', r }, [r.buffer]);
    }
    // the advert stands placed in the editor, again when they change
    const ad = this.o.ads?.();
    if (ad && ad.version !== this.adsV && this.worker) {
      this.adsV = ad.version;
      const r = ad.solid();
      this.send({ type: 'ads', r }, [r.buffer]);
    }
    const tm = this.o.masts?.();
    if (tm && tm.version !== this.mastsV && this.worker) {
      this.mastsV = tm.version;
      const r = tm.solid();
      this.send({ type: 'masts', r }, [r.buffer]);
    }
    const hv = this.o.grid?.();
    if (hv && hv.version !== this.gridV && this.worker) {
      this.gridV = hv.version;
      const r = hv.solid();
      this.send({ type: 'grid', r }, [r.buffer]);
    }
    const rs = this.o.rail?.();
    if (rs && rs.version !== this.railV && this.worker) {
      this.railV = rs.version;
      const r = rs.solid();
      this.send({ type: 'rail', r }, [r.buffer]);
    }
    const gt = this.worker ? rs?.gates() : null;
    if (gt) this.send({ type: 'gates', r: gt }, [gt.buffer as ArrayBuffer]);
    this.trainsNow(false);
    const ml = this.o.mall?.();
    if (ml && ml.version !== this.mallV && this.worker) {
      this.mallV = ml.version;
      const r = ml.solid();
      this.send({ type: 'mall', r }, [r.buffer]);
    }
    // (its lift: told only while something of it moves)
    const mv = this.worker ? ml?.movers() : null;
    if (mv) this.send({ type: 'movers', r: mv }, [mv.buffer as ArrayBuffer]);
    const ts = this.o.trade?.();
    if (ts && ts.version !== this.tradeV && this.worker) {
      this.tradeV = ts.version;
      const r = ts.solid();
      this.send({ type: 'trade', r }, [r.buffer]);
    }
    const cr = this.o.craft;
    if (cr && cr.version !== this.craftV && this.worker) {
      this.craftV = cr.version;
      const r = cr.records();
      this.send({ type: 'crafts', r }, [r.buffer] as ArrayBuffer[]);
    }
    const yards = this.o.services?.() ?? null, yardsV = yards?.version ?? 0;
    if (((ts && ts.cityVersion !== this.standsV) || yardsV !== this.yardsV) && this.worker) {
      this.standsV = ts?.cityVersion ?? 0; this.yardsV = yardsV;
      for (const [k, job] of this.jobs) if (k >= 4 * (1 << 24)) { this.o.pool.cancel(job); this.jobs.delete(k); }
      this.send({ type: 'stands' });
    }
    if (this.o.angling) inp.pressed = this.o.angling.presses(inp.pressed);
    if (this.o.mallPlay && inp.pressed) inp.pressed = this.o.mallPlay.presses(inp.pressed);
    // (E at a pump and in a workshop's bay is theirs)
    const play = yards?.play, buttons = play ? play.holds(inp.buttons) : inp.buttons;
    if (play && inp.pressed) inp.pressed = play.presses(inp.pressed);
    // (what is in one's hands in the mall has them, or a button of its lift)
    const taken = this.o.mallPlay?.hands(inp.handButtons, inp.handsPressed) ?? false, hands = taken ? 0 : inp.handButtons;
    if (taken) inp.handsPressed = 0;
    const sh = this.shared;
    if (sh) {
      sh.input.set(a);
      Atomics.store(sh.ctl, C.held, buttons);
      if (inp.pressed) Atomics.or(sh.ctl, C.pressed, inp.pressed);
      Atomics.store(sh.ctl, C.hands, hands);
      if (inp.handsPressed) Atomics.or(sh.ctl, C.handsPressed, inp.handsPressed);
      if (inp.lookX) Atomics.add(sh.ctl, C.lookX, Math.round(inp.lookX * 1e6));
      if (inp.lookY) Atomics.add(sh.ctl, C.lookY, Math.round(inp.lookY * 1e6));
      if (inp.zoom) Atomics.add(sh.ctl, C.zoom, inp.zoom);
      this.poll();
    } else if (this.worker) {
      this.send({ type: 'input', axes: a, held: buttons, pressed: inp.pressed, hands, handsPressed: inp.handsPressed, lookX: inp.lookX, lookY: inp.lookY, zoom: inp.zoom });
    }
    inp.take();
    if (this.o.traffic && !this.linked && this.ready) this.link();
    if (this.have < 2) return;
    const c = this.cur;
    const st = this.stats;
    st.stepMs = c[S.stepMs]; st.applyMs = c[S.applyMs]; st.applyMax = c[S.applyMax]; st.chunks = c[S.chunks]; st.want = c[S.want]; st.bodies = c[S.bodies]; st.colliders = c[S.colliders];
    st.street = c[S.traffic];
    // where between the last two snapshots the page's clock is, a step behind so there is always one to go to
    const tNow = this.clock() - this.offset - 1 / 120;
    const p = this.prev, t0 = p[S.time], t1 = c[S.time];
    // (held, the newest: a step taken while held shows at once)
    const f = t1 > t0 && !this.pg.paused ? Math.min(1, Math.max(0, (tNow - t0) / (t1 - t0))) : 1;
    this.drawnAt = t0 + f * (t1 - t0);
    this.drawBoxes(p, c, f);
    if (!this.draw) this.makeDraw();
    // (the main character, once both he and the drawing have come)
    if (this.draw && this.hero) {
      const h = this.hero;
      this.hero = null;
      // (his own joints: the physics poses the player on them, as the next skeleton after the pack's, and his record
      // names that one; a pack without them is drawn on the street man's, as before)
      if (h.heads && this.look && this.people) h.skeleton = this.people.skeletons ?? 1;
      if (this.draw.setHero(h) && h.heads && this.look) this.send({ ...this.look, skel: h.skeleton, own: h.heads });
    }
    this.tellSkels();
    if (this.draw) this.draw.update(p, c, f, this.o.night());
    else this.drawVehicles(p, c, f);
    this.o.angling?.frame(p, c, f);
    this.o.held?.frame(p, c, f);
    // the tyres' marks, smoke and screech (src/game/tyres.ts), made with the first drawing
    const ty = this.o.tyres;
    if (this.draw && ty && !this.tyres && (ty.marks > 0 || ty.smoke > 0)) {
      this.tyres = new Tyres(this.o.scene, this.o.layer, ty.marks, ty.smoke, ty.grass, ty.terrain ?? null, this.o.ground, this.o.soil ?? null, this.o.sun ?? null);
    }
    this.tyres?.update(c, this.models, this.o.night() ? 1 : 0, cam.position.x, cam.position.z);
    // broken lamps' and windows' shards (src/game/shards.ts), made with the first drawing
    if (this.draw && !this.shards && (this.o.shards ?? 0) > 0) this.draw.shards = this.shards = new Shards(this.o.scene, this.o.layer, this.o.shards!);
    this.shards?.update(this.o.night() ? 1 : 0);
    // blood from under someone struck hard, run over or killed (src/game/blood.ts), made with the first drawing
    if (this.draw && !this.blood && (this.o.blood ?? 0) > 0) this.blood = new Blood(this.o.scene, this.o.layer, this.o.blood!);
    this.blood?.update(this.o.night() ? 1 : 0);
    // the game's camera while the player drives (or walks: P2), the page's own otherwise
    const follow = this.viewMode === 'game' && !this.away && c[S.mode] > 0 && p[S.mode] > 0;
    if (follow !== this.following) {
      this.following = follow;
      for (const x of this.o.free) x.enabled = !follow;
      if (!follow) { shaking.hold(0); this.o.onFree(); }
    }
    if (follow) {
      // (a cut between the two steps: the newer, nothing in between)
      const k = S.cam, g = c[S.cut] !== p[S.cut] ? 1 : f;
      this.v0.set(p[k] + p[S.ox], p[k + 1], p[k + 2] - p[S.oy]).lerp(this.v1.set(c[k] + c[S.ox], c[k + 1], c[k + 2] - c[S.oy]), g);
      this.q0.set(p[k + 3], p[k + 4], p[k + 5], p[k + 6]).slerp(this.q1.set(c[k + 3], c[k + 4], c[k + 5], c[k + 6]), g);
      cam.position.copy(this.v0);
      cam.quaternion.copy(this.q0);
      // (what they were just knocked, and the area they are in: src/camera/shake.ts turns the view by it once the page has its camera)
      shaking.least(c[S.felt]); shaking.hold(c[S.shakes]);
      const fov = p[k + 7] + (c[k + 7] - p[k + 7]) * g;
      // (the view changed: said once)
      if (c[S.view] !== this.seenFrom) { if (this.seenFrom >= 0 && c[S.mode] !== 1) this.hud(SEEN[c[S.view]] ?? '', 1.5); this.seenFrom = c[S.view]; }
      if (Math.abs(fov - cam.fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
    }
    // what smokes, burns and blows up (src/game/blaze.ts): told of the vehicles as they are drawn (draw.ts), and nothing a frame while none of them does. After the camera is
    // where it will be drawn from (a workshop has a view of its own: `last`): told before, it had the flying camera's last turn, and fire low before the player was left out of
    // the picture; or a workshop's smoke was cut off along the lines it would have had from the player's
    if (!this.away) last?.(dt);
    if (this.blaze) cam.updateMatrixWorld();
    this.blaze?.update(this.pg.paused ? 0 : Math.min(dt, 0.1) * this.pg.scale, cam, this.o.night() ? 1 : 0);
  }
  private following = false;
  /** the view is let go of while the game stands still: photo mode flies it (src/camera/photo.ts) */
  get apart(): boolean { return this.away; }
  set apart(on: boolean) { this.away = on; if (this.draw) this.draw.outside = on; }
  private away = false;
  /** the picture is the game's own camera's */
  get follows(): boolean { return this.following; }
  /** the graphs the worker runs */
  graphIds: string[] = [];
  /** a sound a graph asked for (src/game/sound.ts, P4) */
  onSound: ((name: string, x: number, y: number, z: number, volume: number) => void) | null = null;
  private hudEl: HTMLDivElement | null = null;
  private hudTimer = 0;
  /** the keys and the pointer given to a panel of the page while the game goes on (a workshop's), and had back */
  lent = false;
  lend(on: boolean): void {
    this.lent = on;
    this.input.enabled = !on && this.running && this.viewMode === 'game';
    if (on) { if (document.pointerLockElement) document.exitPointerLock(); } else if (this.input.enabled) this.input.lock();
  }
  /** the player taken somewhere to do something (src/game/shared.ts ERRAND; wasm/accra-phys errand.rs), and what becomes of it */
  errand(e: { way: Float64Array; to: number; act: number; heading: number; kind: number }): void { if (e.act === ERRAND.fish) this.o.angling?.warm(); this.send({ type: 'errand', ...e }); }
  onErrand: ((m: Extract<GameResponse, { type: 'errand' }>) => void) | null = null;
  craftBy(kind: number, x: number, y: number, far: number): boolean { return this.o.craft?.by(kind, x, y, far) ?? false; }
  /** the fishing rod is in the player's hands */
  get angles(): boolean { return this.running && this.cur[ROD_OFF] > 0; }
  /** something asked of a vehicle by its slot (docs/game/vehicle-life.md `service`) */
  service(slot: number, what: Service, value = 0, value2 = 0): void { this.send({ type: 'service', slot, what, value, value2 }); }
  /** a respray looked at on a vehicle before it is done (null: none) */
  tryOn(t: { slot: number; paint: number; finish: number } | null): void { if (this.draw) this.draw.trying = t; }
  /** a line of text a graph asked for, for a while */
  hud(text: string, seconds: number): void {
    if (!this.hudEl) {
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;left:50%;top:18%;transform:translateX(-50%);padding:8px 16px;border-radius:8px;background:rgba(10,12,16,.7);color:#fff;font:600 18px/1.3 system-ui,sans-serif;pointer-events:none;z-index:30;transition:opacity .3s';
      document.body.appendChild(d);
      this.hudEl = d;
    }
    this.hudEl.textContent = keyText(text);
    this.hudEl.style.opacity = text ? '1' : '0';
    clearTimeout(this.hudTimer);
    this.hudTimer = window.setTimeout(() => { if (this.hudEl) this.hudEl.style.opacity = '0'; }, seconds * 1000);
  }
  private draw: GameDraw | null = null;
  /** the main character's model, from when it has come until the drawing takes it */
  private hero: HeroModel | null = null;
  /** the player's look as the physics was told it (makeDraw), told again with the main character's own skeleton */
  private look: Extract<GameRequest, { type: 'look' }> | null = null;
  private tyres: Tyres | null = null;
  private shards: Shards | null = null;
  private blood: Blood | null = null;
  private blaze: Blaze | null = null;
  /** the editor's Playground window's way in (src/game/pgProtocol.ts): the physics' tunables, the clock, the scenes */
  readonly pg = new GamePlayground((m) => this.send(m));
  /** saved games, panels, areas, tables, shapes: what the graphs, the editor and code reach them by (src/game/kit) */
  readonly kit: GameKit;
  /** a question on the screen while the game goes on (src/game/kit/ask.ts) */
  readonly ask: Ask;
  /** a name's value for the panels (src/game/kit/screens.ts LIVE), and what the page adds of its own (src/main.ts) */
  live: Record<string, () => string | number> = {};
  /** stood still by a menu, and what was still before it */
  private heldWas: { paused: boolean; frozen: boolean } | null = null;
  private held_(on: boolean): void {
    if (on === !!this.heldWas) return;
    if (on) { this.heldWas = { paused: this.pg.paused, frozen: frozen() }; this.pg.time(this.pg.scale, true); setFrozen(true); }
    else { const w = this.heldWas!; this.heldWas = null; this.pg.time(this.pg.scale, w.paused); setFrozen(w.frozen); }
    hushEffects(on);
  }
  private people: { skeletons?: number; variants: { name: string; skel?: number; female?: boolean }[] } | null = null;

  /** once street life has its models: the drawing of the game's own, and the player's look (a Sketchfab man where
   *  the preset has them, else a built one) */
  private makeDraw(): void {
    const kit = this.o.life()?.kit;
    if (!kit?.ppl || !this.people) return;
    // (a skeleton more than the pack's: the main character's own, whose joints the live rows carry in its columns)
    this.draw = new GameDraw(kit, this.o.scene, this.o.layer, (this.people.skeletons ?? 1) + 1, this.o.debris, this.o.shadows);
    if (this.o.fire && !this.blaze) {
      const z = this.blaze = new Blaze(this.o.scene, this.o.layer, this.o.fire.caps, this.o.tyres?.terrain ?? null, 0, this.o.fire.air);
      // (its pictures, 2.4 MB, when the page has nothing better to do: fetched at the first fire, the first explosion of a game had no fireball for half a second)
      setTimeout(() => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => void z.load(), { timeout: 4000 }) : void z.load()), 2500);
    }
    this.draw.blaze = this.blaze;
    this.draw.craft = this.o.craft ?? null;
    this.draw.onBase = (m) => this.sendBase(m);
    // (Adam's people have no names, a slot each: their skeletons and who is grown are the outfits' to say)
    const w = this.o.life()?.outfits?.bodies();
    const names = kit.ppl.names;
    const name = ['lp_m_tee', 'm_tee', 'm_shirt', 'm_shorts', 'm_office'].find((n) => names.includes(n)) ?? names[0];
    const skel = this.people.variants.find((v) => v.name === name)?.skel ?? 0;
    // (and every variant's skeleton, for the people the game takes from the street)
    const people = this.people;
    const skels = Uint8Array.from(names, (n) => people.variants.find((v) => v.name === n)?.skel ?? 0);
    // (and the men among them, whom an okada's rider thrown off it is drawn as)
    const riders = Uint8Array.from(names.map((n, i) => (people.variants.find((v) => v.name === n)?.female === false ? i : -1)).filter((i) => i >= 0 && i < 256));
    // (and the drivers' man and woman, whom a jacked car's driver and a thrown okada rider are: src/npc/driver.ts)
    const drivers = Uint8Array.from([DRIVERS.m, DRIVERS.f], (n) => (names.includes(n) ? names.indexOf(n) : 255));
    // (and each variant's head load, for one knocked off: draw.ts loadBoxes)
    this.look = { type: 'look', variant: names.indexOf(name), skel, skels, riders, drivers, loads: this.draw.loadBox };
    if (w) {
      this.skelsVer = this.o.life()!.outfits!.skelsVer;
      const man = w.men[0] ?? 0;
      Object.assign(this.look, { variant: man, skel: w.skels[man], skels: w.skels, riders: Uint8Array.from(w.men), drivers: Uint8Array.from([w.men[0] ?? 255, w.women[0] ?? 255]) });
    }
    this.send(this.look);
    if (this.vBody) { this.vBody.visible = false; this.vWheel!.visible = false; }
  }

  /** the outfits' slots as the physics was last told them (OutfitWindow.skelsVer) */
  private skelsVer = 0;
  private tellSkels(): void {
    const o = this.o.life()?.outfits;
    if (!o || !this.look || o.skelsVer === this.skelsVer) return;
    this.skelsVer = o.skelsVer;
    const w = o.bodies(), now = { skels: w.skels, riders: Uint8Array.from(w.men), drivers: Uint8Array.from([w.men[0] ?? 255, w.women[0] ?? 255]) };
    Object.assign(this.look, now);
    this.send({ type: 'skels', ...now });
  }

  /** the game worker and street life's talk to each other from now on (src/game/link.ts): a channel and, when the page
   *  is isolated, a shared block, made once both are running */
  private linked = false;
  private link(): void {
    const life = this.o.life();
    if (!life?.ready || !this.worker) return;
    this.linked = true;
    const ch = new MessageChannel(), sab = this.shared ? new SharedArrayBuffer(LINK_BYTES) : null;
    this.send({ type: 'link', port: ch.port1, sab }, [ch.port1]);
    life.link(ch.port2, sab);
  }

  /** (until P4 draws them with the street-life models) each vehicle as its chassis box and its wheels */
  private drawVehicles(p: Float32Array, c: Float32Array, f: number): void {
    const n = c[S.nVeh];
    if (!n && !this.vBody) return;
    if (!this.vBody || !this.vWheel) {
      const mat = new THREE.MeshNormalMaterial();
      this.vBody = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, 16);
      this.vWheel = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 0.22, 16).rotateX(Math.PI / 2), mat, 64);
      for (const m of [this.vBody, this.vWheel]) { m.frustumCulled = false; m.name = 'game-debug'; m.count = 0; this.o.scene.add(m); }
    }
    let nw = 0;
    for (let i = 0; i < n; i++) {
      const o = VEH_OFF + i * VEH_REC;
      const m = this.models?.[c[o + V.model]];
      if (!m) continue;
      // the same slot in the previous snapshot, if it was there
      let po = -1;
      for (let j = 0; j < p[S.nVeh]; j++) if (p[VEH_OFF + j * VEH_REC + V.slot] === c[o + V.slot]) { po = VEH_OFF + j * VEH_REC; break; }
      this.v1.set(c[o] + c[S.ox], c[o + 1], c[o + 2] - c[S.oy]);
      this.q1.set(c[o + 3], c[o + 4], c[o + 5], c[o + 6]);
      if (po >= 0) {
        this.v0.set(p[po] + p[S.ox], p[po + 1], p[po + 2] - p[S.oy]).lerp(this.v1, f);
        this.q0.set(p[po + 3], p[po + 4], p[po + 5], p[po + 6]).slerp(this.q1, f);
      } else { this.v0.copy(this.v1); this.q0.copy(this.q1); }
      this.root.compose(this.v0, this.q0, this.sc.set(1, 1, 1));
      const clear = m.r * 0.85;
      this.m4.compose(this.v1.set(0, clear + (m.hgt - clear) / 2, 0), this.q1.identity(), this.sc.set(m.len, m.hgt - clear, m.wid));
      this.vBody.setMatrixAt(i, this.m4.premultiply(this.root));
      const wheels = c[o + V.wheels];
      for (let w = 0; w < wheels; w++) {
        const front = wheels === 2 ? w === 0 : w < 2;
        const x = front ? m.axleF : m.axleR, z = wheels === 2 ? 0 : (w % 2 ? 1 : -1) * m.track;
        this.wq.setFromAxisAngle(this.yAxis, front ? -c[o + V.steer] : 0).multiply(this.wq2.setFromAxisAngle(this.zAxis, -(front ? c[o + V.spinF] : c[o + V.spinR])));
        this.m4.compose(this.v1.set(x, c[o + V.wheelY + w], z), this.wq, this.sc.set(m.r, m.r, 1));
        this.vWheel.setMatrixAt(nw++, this.m4.premultiply(this.root));
      }
    }
    this.vBody.count = n;
    this.vWheel.count = nw;
    this.vBody.instanceMatrix.needsUpdate = true;
    this.vWheel.instanceMatrix.needsUpdate = true;
  }
  private vBody: THREE.InstancedMesh | null = null;
  private vWheel: THREE.InstancedMesh | null = null;
  private readonly root = new THREE.Matrix4();
  private readonly wq = new THREE.Quaternion();
  private readonly wq2 = new THREE.Quaternion();
  private readonly yAxis = new THREE.Vector3(0, 1, 0);
  private readonly zAxis = new THREE.Vector3(0, 0, 1);
  /** the vehicle models' sizes (vehicles.json), for drawing them before P4 does it properly */
  private models: { len: number; wid: number; hgt: number; axleF: number; axleR: number; r: number; track: number }[] | null = null;

  /** the dev boxes and balls (`?phys=drop`, B): one instanced draw each, made with the first of them */
  private drawBoxes(p: Float32Array, c: Float32Array, f: number): void {
    const n = c[S.nBox];
    if (!n && !this.boxes) return;
    if (!this.boxes || !this.balls) {
      const mat = new THREE.MeshNormalMaterial();
      this.boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), mat, 128);
      this.balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), mat, 128);
      for (const m of [this.boxes, this.balls]) { m.frustumCulled = false; m.name = 'game-debug'; m.count = 0; this.o.scene.add(m); }
    }
    const ox = c[S.ox], oy = c[S.oy], pox = p[S.ox], poy = p[S.oy];
    let nb = 0, nl = 0;
    for (let i = 0; i < n; i++) {
      const o = BOX_OFF + i * BOX_REC;
      if (c[o + 7] >= 10) continue;               // (loose furniture: src/game/draw.ts)
      this.v1.set(c[o] + ox, c[o + 1], c[o + 2] - oy);
      this.q1.set(c[o + 3], c[o + 4], c[o + 5], c[o + 6]);
      // (a body new since the previous snapshot is drawn where it is now)
      if (i < p[S.nBox]) {
        this.v0.set(p[o] + pox, p[o + 1], p[o + 2] - poy).lerp(this.v1, f);
        this.q0.set(p[o + 3], p[o + 4], p[o + 5], p[o + 6]).slerp(this.q1, f);
      } else { this.v0.copy(this.v1); this.q0.copy(this.q1); }
      const s = c[o + 8];
      // (a test's wall, kind 2: its half extents along, up and across: wasm/accra-phys props.rs wall)
      if (c[o + 7] === 2) this.sc.set(s, c[o + 9], c[o + 10]); else this.sc.set(s, s, s);
      this.m4.compose(this.v0, this.q0, this.sc);
      if (c[o + 7] === 0 || c[o + 7] === 2) this.boxes.setMatrixAt(nb++, this.m4); else if (c[o + 7] === 1) this.balls.setMatrixAt(nl++, this.m4);
    }
    this.boxes.count = nb;
    this.balls.count = nl;
    this.boxes.instanceMatrix.needsUpdate = true;
    this.balls.instanceMatrix.needsUpdate = true;
    this.stats.boxes = n;
  }

  /** the view, where what is over it is drawn */
  get over(): HTMLElement { return this.o.canvas.parentElement ?? document.body; }
  /** the newest snapshot (tests) */
  get snapshot(): Float32Array { return this.cur; }
  /** where the player is by the newest snapshot (three.js x, z; their turn about up, rad) into `out`: 0 nobody (or in a craft, whose hull keeps
   *  the water off them), 1 on foot, 2 at a wheel or on a bike, 3 in the water (wading deep, swimming, climbing out). At most CHR_CAP records looked at */
  where(out: Float32Array): number {
    const c = this.cur;
    if (!this.running || !(c[S.player] >= 0) || c[S.mode] === 5) return 0;
    for (let i = 0, n = Math.min(CHR_CAP, c[S.nChr]); i < n; i++) {
      const p = CHR_OFF + i * CHR_REC;
      if (c[p + 8] !== c[S.player]) continue;
      out[0] = c[p] + c[S.ox]; out[1] = c[p + 2] - c[S.oy]; out[2] = c[p + 3]; if (out.length > 3) out[3] = c[p + 1];   // (and how high)
      return c[S.mode] === 2 || c[S.mode] === 3 ? 2 : c[S.mode] === IN_WATER ? 3 : 1;
    }
    return 0;
  }
  /** the others the game has (knocked down, thrown off a boat) who are lower than 2 m, where the sea may be: x, z each into `out`, four at most; how many */
  low(out: Float32Array): number {
    const c = this.cur;
    let k = 0;
    if (this.running) for (let i = 0, n = Math.min(CHR_CAP, c[S.nChr]); i < n && k < 4; i++) {
      const p = CHR_OFF + i * CHR_REC;
      if (c[p + 1] > 2 || c[p + 8] === c[S.player]) continue;
      out[k * 2] = c[p] + c[S.ox]; out[k++ * 2 + 1] = c[p + 2] - c[S.oy];
    }
    return k;
  }
  /** the game's vehicles as boxes, for the grass they press (GameDraw.pressBoxes) */
  pressBoxes(out: Float32Array, cap: number): number { return this.draw?.pressBoxes(out, cap) ?? 0; }

  /** the fishing rod's drawer (the test pages read what was caught) */
  get angling(): Angling | undefined { return this.o.angling; }
  /** a craft put there (a test page's), the one put before gone; `board`: the player with it, at its helm (else they are where they are).
   *  Three.js x, y, z: the ground's height, or the water's; heading clockwise from north (rad) */
  putCraft(kind: number, design: number, x: number, y: number, z: number, heading: number, board = true): void { this.send({ type: 'craft', kind, design, x, y, z, heading, board }); }

  /** presses buttons as if from the keyboard for one frame (tests, the harness) */
  press(bits: number): void { this.input.pressed |= bits; }
  /** the hands' buttons (HAND) as if held from now on, and pressed for one frame (tests, the pages' buttons) */
  handsHold(bits: number): void { this.input.hands = bits; }
  handsPress(bits: number): void { this.input.handsPressed |= bits; }
  /** something into the player's hands (HELD); the phone: 0 looked at, 1 only held, 2 at the ear, in the right hand (0), the left (1) or both (2) */
  handsTake(item: number, mode = 0, side = 0): void { this.send({ type: 'hands', item, mode, side }); }
  get held(): Held | undefined { return this.o.held; }

  /** a line for the perf overlay */
  get note(): string {
    if (!this.running) return '';
    const s = this.stats;
    const t = s.street;
    return `step ${s.stepMs.toFixed(3)} ms, ${this.draw ? `drawn ${this.draw.drawn}` : 'drawn plain'}, street ${this.linked ? `${t & 255} cars, ${(t >> 8) & 255} people, ${t >> 16} taken` : 'not linked'}, collision ${s.chunks}/${s.want} parts (build ${s.buildMs.map((b) => b.toFixed(0)).join(' + ')} ms, max ${s.buildMax.toFixed(0)}, ${s.built} built; into the world ${s.applyMs.toFixed(1)} ms, max ${s.applyMax.toFixed(1)}), ${s.bodies} bodies, ${s.colliders} colliders, ${s.shared ? 'shared memory' : 'messages'}`;
  }
}
