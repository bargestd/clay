// The railway's flagmen (docs/research/railways README D5; 02-level-crossings.md 1.1 and 3. Kobina, 12 Dec 2026: "use
// the spawn kit"). At each open level crossing where trains run (rail/crossings.json kind `flagman` with a route) a
// railway man in the Ghana Railway uniform stands at the roadside by the track (on the footway, at the height the
// street simulation's walkers stand there: its walk_raise, asked once); 45 to 60 s before a train (the
// crossing's own warning: the street simulation's shut, from the same clock, src/rail/timetable.ts shutAt) he walks
// into the road on his side of the track, between the walkers' line and the cars' stop line (wasm/accra-sim
// graph.rs rail_h and rail_w), turns to the cars and holds his red flag out (rolled round its stick while he waits);
// once the train has gone he walks back.
//
// Adam makes him (CLAUDE.md: "Adam is the single source of truth for people"). This file only writes his
// DNA (an adult of the pack's archetypes, varied, worn in the uniform's Flagman set as the window's Uniforms tab puts
// it on: wardrobeOf), asks the spawn kit for him (src/human/spawn.ts HumanKit.spawn, on the eight levels' ladder) and
// gives him the flag to hold (src/human/held.ts). The thin wrapper round him is the game's own, and all here: where he
// stands and walks and when, his levels picked against the preset's caps (Quality.humanLadder, none finer than
// Quality.flagmanFinest), his culling, the frame's calls round the render, and the flag (a prop: a stick and a cloth
// hung under gravity and blown by the one wind in the vertex shader).
//
// Cost (perf-gate): nothing until a crossing is within flagmanRange (Adam's kit loaded then, once). A frame: a
// distance a crossing every half second (12), the shut flags every quarter second (shutAt over those 12), then per
// flagman made (Quality.flagmen at most): his culling and his level (two sphere tests, a sort of a few), his step
// (Adam's rig on the page: about 0.16 ms at L1, at L2 and coarser only as often as the level poses) and his
// place (a ground lookup while he walks). His body, clothes and hair are posed in his own workers (two a man). The
// flag: one draw (two with its shadow) of 176 triangles (the stick 32, the cloth 144), its two programs warmed at load.
// Measured 12 Dec 2026 (docs/worklog/railways-session.md): close up on High +1.5 ms a frame, but each man made froze
// the frame 0.5 to 0.8 s (Adam's spawn: his maps uploaded and his programs first used on his first draw, his
// body, hair and shoes built on the page), so Quality.flagmen is 0 on every preset until Adam can make a person
// in flight (?qset=flagmen:1 to see him).
import * as THREE from 'three';
import type { Crossings } from './crossings';
import { shutAt, shuttles, type RouteFile, type Shuttle } from './timetable';
import type { Quality } from '../core/quality';
import { wind } from '../core/wind';
import type { HumanKit, Human, CrowdView } from '../human/spawn';
import type { Ladder } from '../human/ladder';
import type { Variant } from '../human/archetypes';
import type { HumanDNA } from '../human/dna.gen';
import type { OutfitItem } from '../human/contract';
import type { Held } from '../human/held';
import { simSignals } from '../traffic/simSignals';
import { warmPrograms } from '../render/warm';

/** the Ghana Railway uniform's style he wears (tools/human/wardrobe/uniforms/ghana-railway.json) */
const UNIFORM = 'ghana-railway', STYLE = 'flagman';
/** short hair for a working day (Adam's styles, as its street playground picks them) */
const MEN_HAIR = ['buzz-cut', 'crew-cut', 'curly-top-fade', 'waves-360', 'twa', 'afro-taper'];
const WOMEN_HAIR = ['feed-in-cornrows', 'tapered-natural', 'loc-bob', 'box-braids'];
/** his walking pace's turn (1/s), how near a spot counts as there (m) */
const TURN_RATE = 5, THERE = 0.2;
/** the flag raised (s), and the arm's place for it on a 1.75 m man (the body's own space: +Z ahead, his right -X):
 *  out to his right at the shoulder, a little ahead; the elbow toward behind and below */
const RAISE_S = 0.7;
const FLAG_HAND: [number, number, number] = [-0.6, 1.42, 0.2], FLAG_POLE: [number, number, number] = [-0.35, 1.05, -0.45];
/** the stick's tilt in the hand (rad about the palm's normal): down and ahead when he waits, level when he flags */
const TILT_WAIT = -0.95, TILT_FLAG = 0;

type Mode = 'post' | 'out' | 'flag' | 'back';

/** a crossing's flagman's places, found once: where he waits and where he stands in the road (map x, y), the way he
 *  faces at each (three's turn about +y), the crossing and its side */
interface Site {
  i: number; side: number; edge: number; d: number;
  post: [number, number]; road: [number, number];
  facePost: number; faceRoad: number;
  /** his post's height over the ground (a raised sidewalk's top, from the street simulation), and how far from his
   *  post toward the road the kerb's face is (m); `found` once the simulation has said */
  raise: number; kerb: number; found: boolean;
}
/** the line across the road searched for his post (m between samples), and how far in from the kerb's face onto the
 *  sidewalk he waits (m) */
const SEARCH_STEP = 0.1, KERB_IN = 0.6, LIFE_WAIT_MS = 30000;

interface Man {
  site: number; h: Human; held: Held; flag: THREE.Object3D; tilt: THREE.Object3D;
  /** his flag's furl (its materials' own uniform) and the materials, his alone */
  furl: { value: number }; mats: THREE.Material[];
  mode: Mode; x: number; y: number; heading: number; lastZ: number; raise: number; clipEnd: number; clip: string;
  /** his hand's place for the flag and its elbow's pole, at his size; the arm's weight last given to the rig (set only
   *  while it changes: the rig makes a record each time) */
  hand: [number, number, number]; pole: [number, number, number]; ikW: number;
}

const _seed = (n: number) => () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const angleTo = (dx: number, dy: number) => Math.atan2(dx, -dy);   // map (east, north) to three's turn about +y
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Flagmen {
  private sites: Site[] = [];
  /** per site: its crossing's route, place on it and warning (shutAt's inputs), its shut flag, its man (null: none) */
  private route = new Int16Array(0); private rs = new Float64Array(0); private half = new Float32Array(0); private warn = new Float32Array(0);
  private shut = new Uint8Array(0);
  private men: (Man | null)[] = [];
  private trains: Shuttle[] = [];
  private kit: HumanKit | null = null;
  private kitLoad: Promise<HumanKit | null> | null = null;
  private lib: typeof import('../human/spawn') | null = null;
  private ladder: Ladder | null = null;
  private variants: Variant[] = [];
  private uniform: { items: OutfitItem[]; women: OutfitItem[] } | null = null;
  private making = -1;
  private failedAt = new Float64Array(0);
  private pickT = 0; private shutT = -1; private lightN = 0;
  private view: CrowdView | null = null;
  private readonly onLadder: Human[] = [];
  private readonly order: number[] = [];
  /** the frame's time on the page (ms, averaged): the step, and the calls round the render */
  private ms = 0;
  private readonly flagGeo = flagGeometry();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly renderer: THREE.WebGLRenderer,
    private readonly q: Quality,
    private readonly xc: Crossings,
    private readonly dataRoot: string,
    /** the ground he stands on at a map point (the terrain as drawn, the crossing's table over it) */
    private readonly groundAt: (x: number, y: number) => number,
    /** the game's sun and sky light (made once: the lighting's sun, or the sky's) */
    private readonly sunLight: THREE.Light, private readonly hemi: THREE.HemisphereLight,
    /** the street simulation runs (it says where a footway is: findPost); none is made before it can answer, or
     *  LIFE_WAIT_MS after the first is wanted if it never does */
    private readonly streetLife: boolean,
  ) {
    // (the men under a group of their own, added once: the lighting sets shadow flags by name on what is added to the
    // scene itself (render/lighting flag), which would take away the shadow Adam gives each level)
    this.group.name = 'flagmen';
    scene.add(this.group);
  }
  private readonly group = new THREE.Group();
  private wantedAt = -1;
  /** takes the warm flag away once its two programs have been drawn (null from then on) */
  private warmed: (() => boolean) | null = null;

  /** the sun as Adam reads it (a DirectionalLight: the way to its target, its colour), for its culling and its
   *  hair (game glue: the game's sun is three's SunLight, which shines from its position toward the origin and has no
   *  target). Never in the scene: the figures are lit by the game's own sun */
  private readonly sunProxy = new THREE.DirectionalLight();
  private sun(): THREE.DirectionalLight {
    const s = this.sunLight, p = this.sunProxy;
    if ((s as THREE.DirectionalLight).isDirectionalLight) return s as THREE.DirectionalLight;
    s.updateMatrixWorld();
    p.position.setFromMatrixPosition(s.matrixWorld);
    if (p.position.lengthSq() < 1e-12) p.position.set(0, 1, 0);
    p.position.normalize();
    p.color.copy(s.color);
    p.intensity = s.intensity;
    p.castShadow = s.castShadow;
    return p;
  }

  /** the crossings and the trains' timetable: the sites found (no Adam yet) */
  async load(): Promise<void> {
    const r = await fetch(`${this.dataRoot}rail/routes.json`);
    if (!r.ok) return;
    this.trains = shuttles((await r.json()) as RouteFile);
    const xc = this.xc, sites: Site[] = [];
    const p = [0, 0], t = [0, 0];
    for (let i = 0; i < xc.n; i++) {
      if (xc.kind[i] !== 0 || xc.route[i] < 0 || xc.route[i] >= this.trains.length) continue;
      const rnd = _seed(0x51a9 + i * 977);
      const side = rnd() < 0.5 ? -1 : 1, edge = rnd() < 0.5 ? -1 : 1;
      // (across the track: the table's reach, the strip the walkers stand back from and the cars' stop line, as the
      // street simulation draws them: graph.rs set_rails; he stands halfway between the walkers' line and the cars')
      const w = xc.D[i] + 0.48, stop = Math.max(w + 4, 6.5), walk = Math.max(w + 2, 4), d = side * (stop + walk) / 2;
      const mid = (xc.a[i] + xc.b[i]) / 2, k = xc.k[i];
      xc.point(i, mid + k * d, d, p);
      const road: [number, number] = [p[0], p[1]];
      // (his post until the street simulation says where the sidewalk is: just inside the road's edge, which is the
      // sidewalk's outer edge where there is one, at the same distance from the track)
      const s = (edge < 0 ? xc.a[i] : xc.b[i]) + k * d - edge * KERB_IN;
      xc.point(i, s, d, p);
      const post: [number, number] = [p[0], p[1]];
      // (in the road he faces the cars on his side: along the road away from the track; at his post, the road)
      xc.dir(i, mid, t);
      const nx = -t[1], ny = t[0], rx = (k * t[0] + nx) * side, ry = (k * t[1] + ny) * side;
      sites.push({ i, side, edge, d, post, road, faceRoad: angleTo(rx, ry), facePost: angleTo(road[0] - post[0], road[1] - post[1]), raise: 0, kerb: 0, found: false });
    }
    this.sites = sites;
    const n = sites.length;
    this.route = new Int16Array(n); this.rs = new Float64Array(n); this.half = new Float32Array(n); this.warn = new Float32Array(n);
    this.shut = new Uint8Array(n); this.men = new Array<Man | null>(n).fill(null); this.failedAt = new Float64Array(n).fill(-Infinity);
    sites.forEach((s, k) => { this.route[k] = xc.route[s.i]; this.rs[k] = xc.rs[s.i]; this.half[k] = xc.half[s.i]; this.warn[k] = xc.warn[s.i]; });
    // (the flag's programs, its look and its shadow, drawn while the city loads and not when the first flagman shows
    // (render/warm.ts): one flag of no size, its materials as his, kept so the programs outlive every man)
    if (n) {
      const [look, shade] = flagMaterials({ value: 1 }), w = new THREE.Mesh(this.flagGeo, look);
      w.customDepthMaterial = shade;
      w.castShadow = true;
      w.name = 'flagman_flag';
      w.matrix.makeScale(0, 0, 0);
      w.matrixWorldNeedsUpdate = true;
      this.warmed = warmPrograms(this.group, [w], true);
    }
  }

  /** Adam's kit, the archetypes, the uniform: once, when the first flagman is wanted */
  private loadKit(): Promise<HumanKit | null> {
    return (this.kitLoad ??= (async () => {
      const [lib, lad, look] = await Promise.all([import('../human/spawn'), import('../human/ladder'), import('../human/wardrobe/look/library')]);
      const npc = `${this.dataRoot}npc/`;
      const kit = await lib.HumanKit.load({ packUrl: `${npc}human/`, garmentsUrl: `${npc}garments/`, peopleUrl: npc, pool: this.q.humanPool });
      const [arch, uni] = await Promise.all([
        fetch(new URL('archetypes.json', kit.packUrl)).then((r) => r.json() as Promise<{ variants: Variant[] }>),
        fetch(`${npc}uniforms/index.json`).then((r) => r.json() as Promise<{ uniforms: { id: string; sets: { style: string; items: OutfitItem[]; women?: { items: OutfitItem[] } }[] }[] }>),
      ]);
      const set = uni.uniforms.find((u) => u.id === UNIFORM)?.sets.find((s) => s.style === STYLE);
      if (!set) throw new Error(`no ${UNIFORM} ${STYLE} set in the uniforms`);
      this.uniform = { items: set.items, women: set.women?.items ?? set.items };
      this.variants = arch.variants.filter((v) => v.band === 'adult' && v.ages[1] >= 25);
      this.wardrobeOf = look.wardrobeOf;
      // (his levels: the preset's caps, none finer than flagmanFinest)
      this.ladder = new lad.Ladder(this.q.humanLadder.map((c, l) => (l < this.q.flagmanFinest ? 0 : c)));
      this.levelForPx = lad.levelForPx;
      this.lib = lib;
      this.kit = kit;
      return kit;
    })().catch((e: unknown) => { console.error('flagmen: Adam\'s kit', e); this.kitFailed = true; return null; }));
  }
  private kitFailed = false;
  private wardrobeOf: typeof import('../human/wardrobe/look/library').wardrobeOf | null = null;
  private levelForPx: ((px: number, now: number) => number) | null = null;

  /** a site's flagman's DNA: an adult of the archetypes by its share, varied by the site's seed, in the uniform */
  private dna(site: number): HumanDNA {
    const rnd = _seed(0xf1a6 + this.sites[site].i * 7919);
    const between = (a: number, b: number) => a + (b - a) * rnd();
    const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length) % a.length];
    const man = rnd() < 0.8;
    const vs = this.variants.filter((v) => v.sex === (man ? 'm' : 'f'));
    let r = rnd() * vs.reduce((s, v) => s + v.weight, 0), v = vs[0];
    for (const x of vs) { r -= x.weight; if (r <= 0) { v = x; break; } }
    const d = structuredClone(v.dna);
    d.name = `flagman ${this.sites[site].i}`;
    d.body.age = Math.round(between(Math.max(25, v.ages[0]), Math.min(v.ages[1], 58)));
    d.body.sex = man ? between(0.9, 1) : between(0, 0.1);
    for (const k of ['height', 'weight', 'muscle', 'bodyFat'] as const) d.body[k] = Math.min(0.85, Math.max(0.15, d.body[k] + between(-0.15, 0.15)));
    const w = d.face.presetBlend.map(() => rnd() ** 2), sum = w.reduce((s, x) => s + x, 0) || 1;
    d.face.presetBlend = d.face.presetBlend.map((p, k) => ({ ...p, weight: +(w[k] / sum).toFixed(3) }));
    d.skin = { ...d.skin, melanin: between(0.62, 0.92), hemoglobin: between(0.4, 0.6) };
    d.hair = { ...d.hair, slot: '', style: pick(man ? MEN_HAIR : WOMEN_HAIR) };
    const u = this.uniform!;
    d.wardrobe = this.wardrobeOf!(d, { items: (man ? u.items : u.women).map((i) => ({ ...i })) });
    return d;
  }

  /** where site k's sidewalk is, from the street simulation (its own walk_raise, so he stands where its walkers do):
   *  along the line across the road at his distance from the track, from his spot in the road out past the road's
   *  edge, the first raised sample is the kerb's face; he waits KERB_IN m in from it, on the sidewalk (a narrow one:
   *  its middle). No sidewalk: just inside the road's edge, on the ground. Once a site, when he is first made */
  private async findPost(k: number): Promise<void> {
    const s = this.sites[k], xc = this.xc, i = s.i, k_ = xc.k[i];
    const from = (xc.a[i] + xc.b[i]) / 2 + k_ * s.d, to = (s.edge < 0 ? xc.a[i] : xc.b[i]) + k_ * s.d + s.edge * 0.5;
    const n = Math.max(2, Math.ceil(Math.abs(to - from) / SEARCH_STEP) + 1), dir = Math.sign(to - from);
    const xy = new Float32Array(n * 2), p = [0, 0];
    for (let j = 0; j < n; j++) { xc.point(i, from + dir * j * SEARCH_STEP, s.d, p); xy[j * 2] = p[0]; xy[j * 2 + 1] = p[1]; }
    const up = await simSignals.raiseAt(xy);
    if (!up) return;          // (no street life: as laid, on the ground)
    let f = -1;
    for (let j = 0; j < n; j++) if (up[j] > 0) { f = j; break; }
    if (f >= 0) {
      let e = f;
      while (e + 1 < n && up[e + 1] > 0) e++;
      const at = Math.min(f + Math.round(KERB_IN / SEARCH_STEP), Math.round((f + e) / 2));
      s.post = [xy[at * 2], xy[at * 2 + 1]];
      s.raise = up[at];
      s.kerb = (at - f) * SEARCH_STEP + SEARCH_STEP / 2;
      s.facePost = angleTo(s.road[0] - s.post[0], s.road[1] - s.post[1]);
    }
    s.found = true;
  }

  /** a flagman made for site k (one at a time), at the level his height on the screen asks for */
  private async make(k: number, camera: THREE.PerspectiveCamera): Promise<void> {
    const kit = this.kit!, s = this.sites[k];
    this.making = k;
    try {
      if (!s.found) await this.findPost(k);
      const dist = Math.hypot(s.post[0] - camera.position.x, s.post[1] + camera.position.z);
      const level = Math.max(this.q.flagmanFinest, this.levelForPx!(this.pxAt(dist, camera), 7));
      const h = await kit.spawn(this.dna(k), { ladder: level, id: `flagman-${s.i}` });
      if (this.making !== k) { h.dispose(); return; }
      h.setFace({ idle: true });
      // (his flag: in his right hand, carried by it; the stick's tilt its own)
      const furl = { value: 1 }, [look, shade] = flagMaterials(furl);
      const flag = new THREE.Group(), tilt = new THREE.Group(), mesh = new THREE.Mesh(this.flagGeo, look);
      mesh.customDepthMaterial = shade;
      mesh.receiveShadow = true;
      mesh.name = 'flagman_flag';
      tilt.add(mesh);
      flag.add(tilt);
      tilt.rotation.z = TILT_WAIT;
      const held = h.hold(flag, 'handR');
      const sc = h.statureM / 1.75;
      const m: Man = { site: k, h, held, flag, tilt, furl, mats: [look, shade], mode: 'post', x: s.post[0], y: s.post[1], heading: s.facePost, lastZ: 0, raise: 0, clipEnd: 0, clip: '',
        hand: [FLAG_HAND[0] * sc, FLAG_HAND[1] * sc, FLAG_HAND[2] * sc], pole: [FLAG_POLE[0] * sc, FLAG_POLE[1] * sc, FLAG_POLE[2] * sc], ikW: -1 };
      // (a train already coming: he is out in the road)
      if (this.shut[k] > 0) { m.mode = 'flag'; m.x = s.road[0]; m.y = s.road[1]; m.heading = s.faceRoad; m.raise = 1; tilt.rotation.z = TILT_FLAG; furl.value = 0; }
      this.place(m);
      this.idle(m, 0);
      h.light([this.sun()], this.hemi);
      this.group.add(h.object);
      this.men[k] = m;
    } catch (e) {
      console.warn(`flagmen: the flagman at crossing ${s.i}`, e);
      this.failedAt[k] = performance.now();
    } finally {
      if (this.making === k) this.making = -1;
    }
  }

  private pxAt(dist: number, camera: THREE.PerspectiveCamera): number {
    const h = this.renderer.domElement.height;
    return (1.75 / (2 * Math.max(1, dist) * Math.tan((camera.fov * Math.PI) / 360))) * h;
  }

  private drop(k: number): void {
    const m = this.men[k];
    if (!m) return;
    m.held.release();
    for (const x of m.mats) x.dispose();
    m.h.dispose();
    this.men[k] = null;
  }

  /** a frame: who is wanted (every half second), the crossings' shut flags (every quarter second), each man's step.
   *  `dt` the scene's step (0 while frozen), `t` the trains' clock (s) */
  update(dt: number, t: number, camera: THREE.PerspectiveCamera): void {
    if (!this.sites.length) return;
    if (this.warmed?.()) this.warmed = null;
    const t0 = performance.now();
    const cx = camera.position.x, cy = -camera.position.z, R = this.q.flagmanRange;
    this.pickT -= dt > 0 ? dt : 1 / 60;
    if (this.pickT <= 0) {
      this.pickT = 0.5;
      // (the nearest sites within range, flagmen at most; the rest let go past a quarter more, or when over the cap)
      const order = this.order;
      order.length = 0;
      for (let k = 0; k < this.sites.length; k++) order.push(k);
      const dist = (k: number) => Math.hypot(this.sites[k].post[0] - cx, this.sites[k].post[1] - cy);
      order.sort((a, b) => dist(a) - dist(b));
      for (let n = 0; n < order.length; n++) {
        const k = order[n], d = dist(k);
        if (this.men[k] && (d > R * 1.25 || n >= this.q.flagmen)) this.drop(k);
        else if (!this.men[k] && d < R && n < this.q.flagmen && this.making < 0 && performance.now() - this.failedAt[k] > 30000) {
          if (!this.kit) { void this.loadKit(); break; }
          if (this.wantedAt < 0) this.wantedAt = performance.now();
          if (this.streetLife && !simSignals.ready && performance.now() - this.wantedAt < LIFE_WAIT_MS) break;
          void this.make(k, camera);
        }
      }
    }
    if (t - this.shutT >= 0.25 || t < this.shutT) {
      this.shutT = t;
      shutAt(this.trains, this.route, this.rs, this.half, this.warn, t, this.shut);
    }
    if (!this.kit) return;
    // (his culling and his level: Adam's, as its street playground calls them)
    const lib = this.lib!, sun = this.sun();
    this.view = lib.crowdView(camera, sun, this.view ?? undefined);
    const people = this.onLadder;
    people.length = 0;
    for (const m of this.men) if (m) { m.h.see(this.view); people.push(m.h); }
    if (!people.length) { this.ms += (performance.now() - t0 - this.ms) * 0.1; return; }
    this.ladder!.pick(people, camera, this.renderer.domElement.height, dt > 0 ? dt : 1 / 60);
    const relight = ++this.lightN % 30 === 0;
    for (const m of this.men) {
      if (!m) continue;
      this.step(m, dt);
      m.h.update(dt);
      if (relight) m.h.light([sun], this.hemi);
    }
    this.ms += (performance.now() - t0 - this.ms) * 0.1;
  }

  /** what he does: from the shut flag, his walk out and back, the flag raised and lowered */
  private step(m: Man, dt: number): void {
    const s = this.sites[m.site], shut = this.shut[m.site] > 0;
    if (shut && (m.mode === 'post' || m.mode === 'back')) this.go(m, 'out');
    else if (!shut && (m.mode === 'out' || m.mode === 'flag')) this.go(m, 'back');
    const h = m.h, z = h.root[2], dz = z - m.lastZ;
    m.lastZ = z;
    if (m.mode === 'out' || m.mode === 'back') {
      const [tx, ty] = m.mode === 'out' ? s.road : s.post, dx = tx - m.x, dy = ty - m.y, left = Math.hypot(dx, dy);
      const want = angleTo(dx, dy);
      m.heading += wrap(want - m.heading) * Math.min(1, TURN_RATE * dt);
      // (his clip's travel along where he faces; slowing into the spot)
      const fwd = dz > 0 && dz < 1 ? Math.min(dz, left) : 0;
      m.x += Math.sin(m.heading) * fwd; m.y -= Math.cos(m.heading) * fwd;
      if (left < THERE) {
        m.mode = m.mode === 'out' ? 'flag' : 'post';
        this.idle(m, 0.4);
      }
    } else {
      const face = m.mode === 'flag' ? s.faceRoad : s.facePost;
      m.heading += wrap(face - m.heading) * Math.min(1, 3 * dt);
      if (h.rig && m.clipEnd > 0) {
        const st = h.rig.anim.state();
        if (st && st.t >= m.clipEnd) this.idle(m, 0.5);
      }
    }
    // (the flag: raised once he faces the cars, lowered as he leaves the road)
    const up = m.mode === 'flag' && Math.abs(wrap(s.faceRoad - m.heading)) < 0.35 ? 1 : 0;
    m.raise += Math.sign(up - m.raise) * Math.min(Math.abs(up - m.raise), dt / RAISE_S);
    const e = m.raise * m.raise * (3 - 2 * m.raise);
    if (h.rig && e !== m.ikW) {
      if (e > 0) h.rig.pose.setIK('handR', m.hand, { weight: e, pole: m.pole });
      else h.rig.pose.setIK('handR', null);
      m.ikW = e;
    }
    m.tilt.rotation.z = TILT_WAIT + (TILT_FLAG - TILT_WAIT) * e;
    m.furl.value = 1 - e;
    this.place(m);
  }

  private go(m: Man, mode: 'out' | 'back'): void {
    m.mode = mode;
    m.h.play('walk', { blendIn: 0.35 });
    m.clip = 'walk';
    m.clipEnd = 0;
    m.lastZ = m.h.root[2];
  }

  /** standing: an idle clip, the next when it ends (never the same twice running) */
  private idle(m: Man, blendIn: number): void {
    const next = m.clip === 'idle' ? 'idleShift' : 'idle';
    m.h.play(next, { blendIn, loop: false });
    m.clip = next;
    const c = this.kit!.clips.clips.find((x) => x.name === next);
    m.clipEnd = c ? c.len / this.kit!.clips.fps - 0.5 : 4;
    m.lastZ = m.h.root[2];
  }

  /** his ground, and a raised sidewalk's top over it on his side of the kerb, the kerb's height walked down (or up)
   *  over a stride across its face as the street simulation's walkers do (ped.rs kerb_up: from 0.2 m on the pavement
   *  to 0.25 m into the road) */
  private place(m: Man): void {
    const o = m.h.object, s = this.sites[m.site];
    let up = 0;
    if (s.raise > 0) {
      const t = Math.hypot(m.x - s.post[0], m.y - s.post[1]), u = Math.min(1, Math.max(0, (s.kerb + 0.25 - t) / 0.45));
      up = s.raise * u * u * (3 - 2 * u);
    }
    o.position.set(m.x, this.groundAt(m.x, m.y) + up, -m.y);
    o.rotation.y = m.heading;
  }

  /** round each render of the scene: what each figure shows by the camera, then put back */
  beforeRender(camera: THREE.Camera): void {
    if (!this.kit) return;
    flagUniforms.uFlagT.value = performance.now() / 1000;
    const b = (wind.from + 180) * Math.PI / 180, f = Math.min(1, wind.speed / 10);
    flagUniforms.uWind.value.set(Math.sin(b) * f, 0, -Math.cos(b) * f);
    for (const m of this.men) if (m) m.h.beforeRender(camera);
  }
  afterRender(): void {
    if (!this.kit) return;
    for (const m of this.men) if (m) m.h.afterRender();
  }

  /** for the overlay and the checks: each site, its shut flag, its man's mode and level */
  /** the look checks' numbers; `programs`: the renderer's programs by name and id too (the spawn check) */
  stats(o?: { programs?: boolean }): { sites: number; kit: string; made: number; ms: number; men: { crossing: number; mode: Mode; level: number; inView: boolean; x: number; y: number; face: number; raise: number; shut: number }[]; programs?: string[] } {
    const men = [];
    for (const m of this.men) if (m) men.push({ crossing: this.sites[m.site].i, mode: m.mode, level: m.h.ladderLevel, inView: m.h.inView, x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100,
      face: Math.round(Math.atan2(Math.sin(m.heading), -Math.cos(m.heading)) * 1800 / Math.PI) / 10, raise: Math.round(m.raise * 100) / 100, shut: this.shut[m.site] });
    const programs = o?.programs ? (this.renderer.info.programs ?? []).map((p) => `${p.name}#${p.id}`) : undefined;
    return { sites: this.sites.length, kit: this.kit ? 'ready' : this.kitFailed ? 'failed' : this.kitLoad ? 'loading' : 'none', made: men.length, ms: Math.round(this.ms * 1000) / 1000, men, programs };
  }
  /** the sites' places (map x, y), for the look checks */
  siteList(): { crossing: number; post: [number, number]; road: [number, number]; faceRoad: number; raise: number; kerb: number; found: boolean }[] {
    return this.sites.map((s) => ({ crossing: s.i, post: s.post, road: s.road, faceRoad: s.faceRoad, raise: s.raise, kerb: s.kerb, found: s.found }));
  }

  dispose(): void {
    for (let k = 0; k < this.men.length; k++) this.drop(k);
    this.making = -1;
    this.group.removeFromParent();
  }
}

// ---- the flag: a stick (its handle in his hand at the origin, +Y up the stick) and a red cloth along its top
/** the stick (m): its foot below the hand, its top; the cloth's hoist (its top at the stick's top) and its fly */
const STICK = { foot: -0.12, top: 0.5, r: 0.012 }, CLOTH = { top: 0.49, hoist: 0.34, fly: 0.46 };
const FLAG_RED = new THREE.Color().setRGB(0.6, 0.035, 0.045, THREE.SRGBColorSpace), STICK_WOOD = new THREE.Color().setRGB(0.36, 0.25, 0.15, THREE.SRGBColorSpace);
const flagUniforms = { uFlagT: { value: 0 }, uWind: { value: new THREE.Vector3() } };

function flagGeometry(): THREE.BufferGeometry {
  const stick = new THREE.CylinderGeometry(STICK.r, STICK.r * 1.15, STICK.top - STICK.foot, 8, 1);
  stick.translate(0, (STICK.top + STICK.foot) / 2, 0);
  const NU = 6, NV = 12, pos: number[] = [], nrm: number[] = [], cloth: number[] = [], col: number[] = [], idx: number[] = [];
  const sp = stick.attributes.position, sn = stick.attributes.normal;
  for (let v = 0; v < sp.count; v++) {
    pos.push(sp.getX(v), sp.getY(v), sp.getZ(v)); nrm.push(sn.getX(v), sn.getY(v), sn.getZ(v));
    cloth.push(0, 0, 0); col.push(STICK_WOOD.r, STICK_WOOD.g, STICK_WOOD.b);
  }
  const si = stick.index!;
  for (let k = 0; k < si.count; k++) idx.push(si.getX(k));
  const o = sp.count;
  for (let j = 0; j <= NU; j++) {
    for (let i = 0; i <= NV; i++) {
      const u = j / NU, v = i / NV;
      // (its rest: square to the stick along +Z; the shader hangs it)
      pos.push(0, CLOTH.top - u * CLOTH.hoist, v * CLOTH.fly); nrm.push(1, 0, 0);
      cloth.push(u, v, 1); col.push(FLAG_RED.r, FLAG_RED.g, FLAG_RED.b);
    }
  }
  for (let j = 0; j < NU; j++) {
    for (let i = 0; i < NV; i++) {
      const a = o + j * (NV + 1) + i, b = a + NV + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  stick.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aCloth', new THREE.Float32BufferAttribute(cloth, 3));
  g.setIndex(idx);
  // (room for the cloth blown or hanging either way: the shader moves it)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.2, 0), 0.75);
  return g;
}

/** the cloth hung from its hoist: each point square off the stick by gravity (the part of it across the stick), blown
 *  by the wind and rippling, in the flag's own space (gravity and the wind brought into it by the model's turn). While
 *  he waits it is rolled round the stick (uFurl 1: a turn and a half growing outward), unrolling as he raises it */
const CLOTH_GLSL = /* glsl */ `
attribute vec3 aCloth;
uniform float uFlagT;
uniform vec3 uWind;
uniform float uFurl;
void flagCloth(out vec3 p, out vec3 n) {
  vec3 c0 = normalize(modelMatrix[0].xyz), c1 = normalize(modelMatrix[1].xyz), c2 = normalize(modelMatrix[2].xyz);
  vec3 g = vec3(-c0.y, -c1.y, -c2.y);
  vec3 w = vec3(dot(c0, uWind), dot(c1, uWind), dot(c2, uWind));
  float u = aCloth.x, v = aCloth.y, ws = length(uWind);
  float y = ${CLOTH.top.toFixed(3)} - u * ${CLOTH.hoist.toFixed(3)};
  vec3 d = g + w * 1.1;
  d.y = 0.0;
  d += vec3(0.0, 0.0, 0.12);
  d = normalize(d);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), d));
  // (open: the hem gathered a tenth toward the hoist's middle, a few soft pleats down the cloth growing toward the
  // hem, and the wind's ripple running out along it; the normal from the folded surface's own slopes)
  float yo = ${CLOTH.top.toFixed(3)} - ${CLOTH.hoist.toFixed(3)} * (0.5 + (u - 0.5) * (1.0 - 0.1 * v));
  float q = u * 9.0 + 1.3 + v * 1.2, ph = uFlagT * (4.0 + 7.0 * ws) - v * 6.5 + u * 1.7;
  float af = 0.025, aw = 0.01 + 0.045 * ws;
  float S = af * v * sin(q) + aw * v * sin(ph);
  float Su = af * v * 9.0 * cos(q) + aw * v * 1.7 * cos(ph);
  float Sv = af * (sin(q) + 1.2 * v * cos(q)) + aw * (sin(ph) - 6.5 * v * cos(ph));
  vec3 po = vec3(0.0, yo, 0.0) + d * (v * ${CLOTH.fly.toFixed(3)}) + side * S;
  vec3 dpu = vec3(0.0, -${CLOTH.hoist.toFixed(3)} * (1.0 - 0.1 * v), 0.0) + side * Su;
  vec3 dpv = d * ${CLOTH.fly.toFixed(3)} + vec3(0.0, 0.1 * ${CLOTH.hoist.toFixed(3)} * (u - 0.5), 0.0) + side * Sv;
  vec3 no = normalize(cross(dpu, dpv));
  float th = v * 9.42 + u * 0.6, rr = ${(STICK.r * 1.3).toFixed(4)} + 0.014 * v;
  vec3 nf = vec3(cos(th), 0.0, sin(th));
  float f = uFurl;
  p = mix(po, vec3(0.0, y, 0.0) + nf * rr, f);
  // (the normals as the triangles' winding has them, as three's two-sided shading flips them by the face seen: the
  // roll's front faces look in)
  n = normalize(mix(no, -nf, f));
}
`;
function patch(shader: THREE.WebGLProgramParametersWithUniforms, normals: boolean, furl: { value: number }): void {
  Object.assign(shader.uniforms, flagUniforms, { uFurl: furl });
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${CLOTH_GLSL}`);
  if (normals) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 clothP = position;\nif (aCloth.z > 0.5) flagCloth(clothP, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = clothP;');
  } else {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position);\nif (aCloth.z > 0.5) { vec3 cn; flagCloth(transformed, cn); }');
  }
}
/** a flag's two materials (its look, its shadow), each with its own furl (1 rolled round the stick, 0 hung open) and the
 *  shared clock and wind: one program each for every flag (customProgramCacheKey), as three makes a program once a key
 *  and calls onBeforeCompile for each material, so each keeps its own uniform */
function flagMaterials(furl: { value: number }): [THREE.MeshStandardMaterial, THREE.MeshDepthMaterial] {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => patch(s, true, furl);
  m.customProgramCacheKey = () => 'flagman-flag';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  d.onBeforeCompile = (s) => patch(s, false, furl);
  d.customProgramCacheKey = () => 'flagman-flag-depth';
  return [m, d];
}
