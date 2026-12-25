// What is laid on the beach, held together: the sand's kinds and patches with the wrack lines over them (sandMap.ts), the
// wrack lines' rubbish (strewn.ts), the prints of whoever walks there and the tracks laid by hand (prints.ts), and the
// strength of the beach's own weed and shells. The game and the shore's page make one and hand it the world file's records;
// the editor hands it the rows'. Each part is loaded the first time there is something for it, and only what changed is
// laid again. With Quality.sandKinds at 0 there is none.
// (TypeScript: loading and handing over; the work is in the shore's worker and the shaders.)
import type { EffectComposer } from 'postprocessing';
import type * as THREE from 'three';
import type { Quality } from '../../core/quality';
import { beachOf, trackOf, wrackOf, type BeachRec, type TrackRec, type WrackRec } from '../../shore/lines';
import type { SandNear } from '../../shore/near';
import { shapesOf, type PrintShapeRec } from '../../shore/prints';
import { kindsOf, patchesLaid, type SandKindRec, type SandPatchRec, type SPt } from '../../shore/settings';
import { splashOf, splashSet, type SplashPointRec } from '../../shore/splash';
import type { SharedUniforms } from '../materials';
import type { TerrainRenderer } from '../terrain';
import type { Plunges } from './plunge';
import type { ShorePrints } from './prints';
import type { RippleSea, Ripples } from './ripples';
import { sandU, setBeach, setSandKinds } from './sandGlsl';
import type { SandMap } from './sandMap';
import type { SplashLight, Splashes } from './splash';
import type { Strewn } from './strewn';
import { shoreNow } from '../../shore/clock';

/** the world file's records of the beach (src/data/worldEdits.ts) */
export interface BeachSaved { sandKinds?: SandKindRec[]; sandPatches?: SandPatchRec[]; wracks?: WrackRec[]; tracks?: TrackRec[]; printShapes?: PrintShapeRec[]; sandBeach?: BeachRec; splashPoints?: SplashPointRec[] }
/** the same, cleaned: the patches the lowest first, no hidden ones */
export interface BeachNow { kinds: SandKindRec[]; patches: SandPatchRec[]; wracks: WrackRec[]; tracks: TrackRec[]; shapes: PrintShapeRec[]; beach: BeachRec; splashes: SplashPointRec[] }
const line = (l: { pts: SPt[] }): boolean => Array.isArray(l?.pts) && l.pts.length >= 2;
export function beachNow(w: BeachSaved): BeachNow {
  const kinds = kindsOf(w.sandKinds);
  return { kinds, patches: patchesLaid(w.sandPatches, kinds), wracks: (w.wracks ?? []).filter(line).map(wrackOf), tracks: (w.tracks ?? []).filter(line).map(trackOf), shapes: shapesOf(w.printShapes), beach: beachOf(w.sandBeach),
    splashes: (w.splashPoints ?? []).filter((r) => Array.isArray(r?.p)).map(splashOf) };
}

export interface BeachOptions {
  q: Quality; renderer: THREE.WebGLRenderer; scene: THREE.Scene; shared: SharedUniforms; terrain: TerrainRenderer; near: SandNear;
  /** the patches' map, made the first time asked, once the ground's classes are in */
  map: () => Promise<SandMap | null>;
  /** the ground as drawn: at a place, and at many (x, y pairs; read before the next call) */
  height: (x: number, y: number) => number; heights: (xy: Float64Array) => ArrayLike<number>; sun: () => THREE.Vector3;
  /** the sea block of this frame (docs/research/sea-shore/CONTRACT.md); `on` false: no sand near, it is not wanted; null: no sea runs */
  sea?: (on: boolean) => Float32Array | null;
  /** the drawn sea's level at a place (world x, z), its waves and all, out past the wash; asked when a splash is made */
  level?: (x: number, z: number) => number;
  /** the sea that reads the ripples (ripples.ts), where there is one (High and Ultra); another one after its device was lost */
  water?: () => RippleSea | null;
  /** how hard it rains now (0..1); none: it never does */
  rain?: () => number;
  /** where the splashes are drawn (splash.ts): after the sea's own pass, or with the scene where there are none (Low); the light they are seen in; the haze's colour */
  splash?: { view: THREE.PerspectiveCamera; composer: EffectComposer | null; light: () => SplashLight; fog: () => THREE.Color | null };
}
export class Beach {
  prints: ShorePrints | null = null;
  strewn: Strewn | null = null;
  splashes: Splashes | null = null;
  /** things dropped into the water and lifted out, drop by drop (Quality.shoreDrops): whoever drops them steps it (its `frame`) */
  drops: Plunges | null = null;
  readonly ready: Promise<void>;
  private now: BeachNow;
  private readonly was = { map: '', wracks: '[]', tracks: '[]', shapes: '', points: '[]' };
  private spoutAt = 0;
  private spouts = false;
  private strewing: Promise<void> | null = null;

  constructor(private readonly o: BeachOptions, first: BeachNow) {
    this.now = first;
    this.was.shapes = JSON.stringify(first.shapes);
    const thrown = this.splash().catch((e: unknown) => console.error('splashes', e));
    this.ready = Promise.all([thrown, o.q.shorePrints > 0 ? import('./prints').then((m) => m.makePrints({ q: o.q, renderer: o.renderer, scene: o.scene, terrain: o.terrain, pics: `${import.meta.env.BASE_URL}textures/prints.bin`, shapes: first.shapes, wet: o.shared.uWet, height: o.height, heights: o.heights, sun: o.sun }))
      .then((p) => { this.prints = p; this.press(); }).catch((e: unknown) => console.error('prints in the sand', e)) : null]).then(() => {});
    this.set(first);
  }
  /** what the water throws up, once there is a pass to draw it in (Quality.shoreSplash) */
  private async splash(): Promise<void> {
    const { q, renderer, splash: at } = this.o;
    if (!at || !(q.shoreSplash > 0)) return;
    const [m, { foamPicture }, { onSplash }, { EffectPass }] = await Promise.all([import('./splash'), import('./washRibbon'), import('../../shore/client'), import('postprocessing')]);
    const s = new m.Splashes(renderer, at.view, at.light, at.fog, q.shoreSplash, q.shoreWater, q.shoreRain, await foamPicture(), at.composer ? null : this.o.scene);
    const fine = q.shoreDrops > 0 ? new (await import('./plunge')).Plunges(renderer, at.view, at.light, at.fog, q.shoreDrops, at.view.position.x, at.view.position.z, await foamPicture(), at.composer ? null : this.o.scene) : null;
    if (at.composer && s.pass) {
      const c = at.composer, own = fine?.pass ? [s.pass, fine.pass] : [s.pass];
      let many = 0;
      const first = c.passes.findIndex((p) => p instanceof EffectPass);
      own.forEach((p, i) => c.addPass(p, first < 0 ? undefined : first + i));
      // over the sea's frame, whichever of the two is made first: just before the first of the effects, looked at again when
      // a pass has come or gone (under it, the drops were seen bent through the water beside them)
      this.order = () => {
        const l = c.passes;
        if (l.length === many) return;
        many = l.length;
        for (const p of own) l.splice(l.indexOf(p), 1);
        const k = l.findIndex((p) => p instanceof EffectPass);
        l.splice(k < 0 ? l.length : k, 0, ...own);
      };
      this.order();
    }
    onSplash(Math.max(1, Math.round(q.shoreSplash / 16 / 6)), m.crownsOf(q.shoreSplash) > 0, !!fine, q.shoreCloud > 0, (t) => {
      s.put(t);
      const at = t.n[0] + t.n[1] + t.n[2];
      if (t.n[3]) this.prints?.spotted(new Float32Array(t.data, at * 48, t.n[3] * 12), t.ox, t.oz);
      if (t.n[4]) this.prints?.stirred(new Float32Array(t.data, (at + t.n[3]) * 48, t.n[4] * 12), t.ox, t.oz);
    });
    s.level = this.o.level ?? null;
    if (fine) {
      fine.level = (x, z) => Math.max(this.o.level?.(x, z) ?? 0, -50); fine.bed = (x, z) => this.o.height(x, -z);
      fine.onHit = (x, z, mass, speed, wide) => { void import('../../shore/client').then((l) => { l.droppedIn(x, z, mass, speed, wide); }); };
      this.drops = fine;
    }
    // (the sea's module makes it: its loops are Rust's, 1.4 MB with its smaller copies)
    void Promise.all([import('../water/boatSpray'), import('../gpuocean/sea').then((w) => w.initSea())]).then(([b]) => { s.film = b.torn(); }).catch((e: unknown) => console.error('the spray\'s picture', e));
    this.splashes = s;
    this.points();
  }
  private points(): void {
    const s = JSON.stringify(this.now.splashes);
    if (!this.splashes || s === this.was.points) return;
    this.was.points = s;
    this.spouts = this.now.splashes.some((r) => !r.hidden);
    void import('../../shore/client').then((c) => { this.spout = c.spout; c.splashPoints(splashSet(this.now.splashes, this.o.height)); });
  }
  private spout: ((x: number, z: number, near: number) => void) | null = null;
  private order: (() => void) | null = null;
  /** all of it as it is now */
  set(n: BeachNow): void {
    this.now = n;
    setSandKinds(n.kinds);
    setBeach(n.beach);
    this.o.near.set(n.patches);
    // (a kind is in the patches' table by its place)
    const some = n.patches.length + n.wracks.length > 0, map = some ? JSON.stringify([n.patches, n.wracks, n.kinds.map((k) => k.id)]) : '';
    if (map !== this.was.map) { this.was.map = map; this.o.map().then((m) => m?.set(this.now.kinds, this.now.patches, this.now.wracks)).catch((e: unknown) => console.error('sand', e)); }
    const w = JSON.stringify(n.wracks);
    if (w !== this.was.wracks) { this.was.wracks = w; this.strew(); }
    this.press();
    this.points();
  }
  private strew(): void {
    const { q, renderer, scene, shared, heights, sun } = this.o;
    if (this.strewn) { this.strewn.set(this.now.wracks); return; }
    if (!(q.shoreLitter > 0) || !this.now.wracks.some((l) => l.litter > 0 && !l.hidden)) return;
    this.strewing ??= import('./strewn').then((m) => { this.strewn = new m.Strewn(renderer, scene, shared, q.shoreLitter, heights, sun); this.strewn.set(this.now.wracks); }).catch((e: unknown) => console.error('the wrack lines\' rubbish', e));
  }
  /** the shapes and the tracks, where either changed */
  private press(): void {
    const p = this.prints;
    if (!p) return;
    const s = JSON.stringify(this.now.shapes), t = JSON.stringify(this.now.tracks);
    if (s !== this.was.shapes) { this.was.shapes = s; p.shapes(this.now.shapes); }
    if (t !== this.was.tracks) { this.was.tracks = t; void p.tracks(this.now.tracks); }
  }
  /** the patches' map drawn anew: the tracks lie as deep as the sand under them now lets them */
  sandChanged(): void { if (this.now.tracks.length) this.prints?.again(); }
  /** a frame: `sand` whether any is near the camera (src/shore/near.ts) */
  update(camera: THREE.Vector3, sand: boolean): void {
    this.ripple(camera);
    this.strewn?.update(camera, sand);
    const rain = sand ? this.o.rain?.() ?? 0 : 0;
    if (sand) sandU.uSdR.value.set(rain, shoreNow() % 512);
    if (!this.splashes) return;
    this.order?.();
    this.splashes.tide = this.o.terrain.u.uTide.value;
    this.splashes.still();
    this.splashes.raining(rain, camera, this.o.heights);
    // (the Splash points whose time has come, asked ten times a second)
    if (this.spouts && performance.now() - this.spoutAt > 100) { this.spoutAt = performance.now(); this.spout?.(camera.x, camera.z, 250); }
  }
  /** the sand's window, and how far up the waves have wet it: a frame, once the sea has moved its waves on and before the ground is drawn. Told in `update`,
   *  before the sea, the sand lay a frame behind the water: after a hitch a wave stood on a strip of dry sand (25 Dec 2026) */
  wash(camera: THREE.Vector3, origin: THREE.Vector3, sand: boolean): void { this.prints?.update(camera, origin, sand, this.o.sea?.(sand) ?? null, this.ripples?.ask(camera.x, camera.z)); }
  private ripples: Ripples | null = null;
  private rippling: RippleSea | null = null;
  /** the rings on the water, once there is a sea to read them, and again for each new one */
  private ripple(camera: THREE.Vector3): void {
    const s = this.splashes, sea = s ? this.o.water?.() ?? null : null;
    if (s && sea !== this.rippling) {
      this.rippling = sea;
      this.ripples?.dispose(); s.ripples = this.ripples = null; if (this.drops) this.drops.ripples = null;
      if (sea) void Promise.all([import('./ripples'), import('../../shore/client')]).then(([m, c]) => {
        if (sea !== this.rippling) return;
        const r = (s.ripples = this.ripples = new m.Ripples(sea, this.o.q.shoreWater));
        if (this.drops) this.drops.ripples = r;
        c.onDeeps((d) => { r.depths(d); });
      }).catch((e: unknown) => console.error('ripples', e));
    }
    this.ripples?.update(camera.x, camera.z);
  }
  get settled(): boolean { return !this.strewn || this.strewn.settled; }
}
