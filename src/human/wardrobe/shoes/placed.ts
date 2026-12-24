// The placed shoes on a person (Kobina, 28 Nov 2026: "don't do anything to the shoe models, just import them and fit
// them"), drawn on any HumanFigure: the Adam window's (its stage) and the library's people (spawn.ts).
//
// A placed shoe (library.ts `placed`: tools/human/wardrobe/shoes/import.mjs packs the drive's models as made) is not the
// wardrobe worker's: it is drawn here as its model, rigid, and placed on each foot by its fit at the body's age
// (shoes/shoe.ts fitAt: the stops' fits, read between them). Its stance (the foot's pitch, the hips' lift) is the
// wearer's heel (the poses pose it, at rest too: HeelStance placed); each foot's shoe is carried by the foot bone from
// the stance, so a pose or a clip takes it along; a boot's shaft is carried by the shin, bent at the ankle (shoe.ts
// SHAFT: the model itself is not changed). Each pose drawn (the figure's onDrawPosed), the toes are squeezed
// together, the skin within 8 mm outside the shoe pressed into it, and the skin inside it hidden (shoe.ts footHide).
//
// The window's Shoe fit section edits the fits (src/editor/human/wardrobe/shoes.ts, a PlacedShoes of its own).
import * as THREE from 'three';
import { retireTexture } from '../retire';
import { MAP_LEVELS } from '../mapLevels';
import { PictureLoader } from '../../pictures';
import { B } from '../../../npc/pose';
import { BODY_REGIONS } from '../../contract';
import type { HumanDNA } from '../../dna.gen';
import type { RigInfo } from '../../protocol';
import type { HeelStance } from '../runtime/heel';
import * as S from './shoe';
import { bodyWasm, loadShoes, mirrorWasm, modelWasm, pairWasm, PagePress, PoseMaps, ShoeKit, shoesWasm, standWasm, weighWasm, type ShoeModel, type StoodMaths } from './shoesWasm';
import type { HumanFigure, StagePose } from '../../figure';
/** no skin to press (placeStreet) */
const NO_SKIN = new Float32Array(0);
/** the press made at the shoes' still pose for a rest the GPU skins (pressRest; the body worker's 'restPress'): the
 *  render vertices it moved, their moves (3 each), the hide made there, and the press's version (pressVersion) */
export interface RestPress { moved: Uint32Array; moves: Float32Array; hide: Uint32Array | null; version: number }
import { SHOES_URL, type LibraryGarment } from '../look/library';

/** what the shoes ask of the one wearing them */
export interface ShoeWearer {
  /** the DNA the figure's body was baked from (null: none yet) */
  baked(): HumanDNA | null;
  /** that body's rig (the human worker's 'rig') */
  rig(dna: HumanDNA): Promise<RigInfo>;
  /** the stance the shoe worn gives the poses (null: none) */
  heel: HeelStance | null;
  /** told when the stance is set */
  onHeel(): void;
}

/** the shoe worn and its fit */
export interface ShoeState {
  /** the placed shoe worn: its library id, its model and its name (null: none) */
  id: string | null; model: string | null; name: string;
  /** its fits as edited, and as saved (their JSON) */
  fits: S.ShoeFits | null; saved: string;
  /** the fit worn now (at the body's age) and the stop the body is at (null: between two) */
  fit: S.ShoeFit | null; stop: number | null; age: number;
  busy: boolean; error: string;
}

/** a pair worn: one mesh for both sides (13 Dec 2026, Adam at scale: one draw a pass, not two; its four bones the
 *  left foot's and shin's, then the right's), culled by a sphere round both feet as placed (`reach` from each foot) */
export interface Loaded { model: string; look: string | null; manifest: S.ShoeManifest; sides: [S.ShoeMesh, S.ShoeMesh]; mesh: THREE.SkinnedMesh; shared: SharedShoe; reach: number }

/**
 * One of each shoe for everyone wearing it (13 Dec 2026, Kobina: "one shared copy"): a model and look's manifest, its
 * meshes at each level, their geometries, materials and textures, made once and counted by its wearers; the last to
 * take it off disposes of it. A wearer's SkinnedMesh draws the pair's shared geometry (a boot's own weights aside: its
 * shaft bends where its wearer's ankle is, so it has a geometry of its own over the shared attributes)
 */
export interface SharedShoe {
  key: string; manifest: S.ShoeManifest; sides: [S.ShoeMesh, S.ShoeMesh];
  /** each level's meshes, both sides (level 0: sides) */
  levels: [S.ShoeGeo, S.ShoeGeo][];
  /** each level's geometry, the pair's (pairOf), made when first drawn */
  geos: (THREE.BufferGeometry | null)[];
  wearers: number;
  /** the look drawn (its maps by material), and whether the street's copies are drawn (small/ and levelMaps) */
  look: S.ShoeLook | undefined; street: boolean;
  /** its materials a map level (mapLevelOf: 0 the maps as made or the street's small/ copies, else a shoe level's
   *  copies, levelMaps), made when a wearer first draws them, counted by the wearers drawing them and let go
   *  SHOE_MAPS_KEEP_MS after the last stops */
  maps: Map<number, ShoeMaps>;
  /** its measures, hide maps and sides in the Rust (shoesWasm.ts), made when first stood there */
  kit?: ShoeModel | null;
}
interface ShoeMaps { mats: Promise<THREE.Material[]>; textures: THREE.Texture[]; users: number; bye: ReturnType<typeof setTimeout> | null }
/** how long a map level's materials are kept after the last wearer drawing them stops (ms): one who crosses back soon
 *  does not load them again */
const SHOE_MAPS_KEEP_MS = 8000;
const sharedShoes = new Map<string, Promise<SharedShoe>>();

/** a pair's geometry: the left's vertices then the right's, the triangles a material's together (the left's, then the
 *  right's), so the pair draws in one call a material. Four bones: each side's foot and shin (its placement on each),
 *  all a vertex's the foot's unless a shaft bends it */
function pairOf(l: S.ShoeGeo, r: S.ShoeGeo): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry(), nl = l.pos.length / 3, n = nl + r.pos.length / 3;
  const cat = (a: Float32Array, b: Float32Array): Float32Array => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  geo.setAttribute('position', new THREE.BufferAttribute(cat(l.pos, r.pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(cat(l.nrm, r.nrm), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(cat(l.uv, r.uv), 2));
  const mats: number[] = [];
  for (const gr of [...l.groups, ...r.groups]) if (!mats.includes(gr.material)) mats.push(gr.material);
  const index = new Uint32Array(l.index.length + r.index.length);
  let at = 0;
  for (const m of mats) {
    const first = at;
    for (const gr of l.groups) if (gr.material === m) { index.set(l.index.subarray(3 * gr.first, 3 * (gr.first + gr.count)), at); at += 3 * gr.count; }
    for (const gr of r.groups) if (gr.material === m) {
      const src = r.index.subarray(3 * gr.first, 3 * (gr.first + gr.count));
      for (let i = 0; i < src.length; i++) index[at + i] = src[i] + nl;
      at += 3 * gr.count;
    }
    if (at > first) geo.addGroup(first, at - first, m);
  }
  geo.setIndex(new THREE.BufferAttribute(at === index.length ? index : index.slice(0, at), 1));
  const weight = new Float32Array(4 * n), bone = new Uint16Array(4 * n);
  for (let v = 0; v < n; v++) { const sd = v < nl ? 0 : 2; weight[4 * v] = 1; bone[4 * v] = sd; bone[4 * v + 1] = sd + 1; bone[4 * v + 2] = sd; bone[4 * v + 3] = sd; }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  geo.computeBoundingSphere();
  return geo;
}
/** a level's shared pair geometry (made once) */
function sharedGeo(sh: SharedShoe, level: number): THREE.BufferGeometry {
  const k = Math.min(level, sh.levels.length - 1);
  return (sh.geos[k] ??= shoesWasm() ? pairWasm(sh.levels[k][0], sh.levels[k][1]) : pairOf(sh.levels[k][0], sh.levels[k][1]));
}
/** a wearer's own geometry over a shared one: the shared attributes, its own weights (a boot's shaft) */
function ownGeometry(of: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'skinIndex']) geo.setAttribute(k, of.getAttribute(k));
  geo.setIndex(of.getIndex());
  for (const g of of.groups) geo.addGroup(g.start, g.count, g.materialIndex);
  geo.boundingSphere = of.boundingSphere;
  const n = of.getAttribute('position').count;
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(4 * n), 4));
  return geo;
}
/** a wearer's own geometry let go: its own weights' buffer freed, the shared ones left to the others */
function dropOwn(geo: THREE.BufferGeometry): void {
  for (const k of ['position', 'normal', 'uv', 'skinIndex']) geo.deleteAttribute(k);
  geo.setIndex(null);
  geo.dispose();
}
/** the body the fit stands on: the bake's rest (render vertices), each foot's and each leg's vertices, the street rig */
export interface Body {
  key: string; rest: Float32Array; tri: Uint32Array;
  feet: [Uint32Array, Uint32Array]; legs: [Uint32Array, Uint32Array];
  r48: Float32Array; fromRest: Float32Array; K0: [S.M4, S.M4]; frames: [S.FootFrame, S.FootFrame];
  /** the full rig's feet's and lower shins' places in its bones (-1: not in it, the street's are used) */
  full: { foot: [number, number]; shin: [number, number] };
}
/** a fit stood: the shoes' placements in the stance, the foot maps there, each shoe's from its foot, its shaft's from
 *  its shin (null: not bent) with how much of each of the leg's vertices the shin carries and which are deep in it, the
 *  squeeze */
export interface Stood { fit: S.ShoeFit; M: [S.M4, S.M4]; K: [S.M4, S.M4]; B: [S.M4, S.M4]; shaft: { B: [S.M4, S.M4]; w: [Float32Array, Float32Array]; deep: [Uint8Array, Uint8Array] } | null; moves: [Float32Array, Float32Array]; scale: number; stance: HeelStance; ankle: [number, number] }

// (decoded off the page and sent a few a frame: pictures.ts)
const loader = new PictureLoader();
const REGION = (name: string) => BODY_REGIONS.indexOf(name as (typeof BODY_REGIONS)[number]);
/** the regions the Rust finds the feet and legs by (shoesWasm.ts bodyWasm): foot, toes, shin, left then right */
const REGION_IDS = Int32Array.from(['foot.L', 'toes.L', 'shin.L', 'foot.R', 'toes.R', 'shin.R'], REGION);
/** `?shoehide=first`: the GPU's press at rest drawn with the fit's first pose's hide, as before 14 Dec 2026 (pressRest) */
const FIRST_HIDE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('shoehide') === 'first';
/** a pair's skeleton is not updated by three each frame (13 Dec 2026, the main session: a texture upload a pair a
 *  frame, 0.41 ms of the page's frame at 60 people): place() writes its bone matrices at the pose's rate */
const NO_UPDATE = (): void => {};
export const toM = (m: ArrayLike<number>) => new THREE.Matrix4().fromArray(Array.from(m));

/** bodyOf's maths in TypeScript (?shoes=ts; the Rust's twin: shoesWasm.ts bodyWasm): the feet and legs found by their
 *  regions, their maps at the rest pose, their frames */
function bodyTs(rest: Float32Array, part: Uint8Array, rig: RigInfo): Pick<Body, 'feet' | 'legs' | 'K0' | 'frames'> {
  const n = rest.length / 3;
  const of = (names: string[]) => { const ids = names.map(REGION), o: number[] = []; for (let v = 0; v < n; v++) if (ids.includes(part[v])) o.push(v); return Uint32Array.from(o); };
  const feet: [Uint32Array, Uint32Array] = [of(['foot.L', 'toes.L']), of(['foot.R', 'toes.R'])];
  const legs: [Uint32Array, Uint32Array] = [of(['foot.L', 'toes.L', 'shin.L']), of(['foot.R', 'toes.R', 'shin.R'])];
  const K0 = S.footMaps(S.stanceStreet(rig.street, rig.fromRest, 0, 0), rig.fromRest);
  const ball = (k: number) => S.apply(K0[k], rig.toes.subarray(3 * k, 3 * k + 3));
  const frames: [S.FootFrame, S.FootFrame] = [S.footFrame(S.mapPoints(rest, feet[0], K0[0]), false, ball(0)), S.footFrame(S.mapPoints(rest, feet[1], K0[1]), true, ball(1))];
  return { feet, legs, K0, frames };
}

export class PlacedShoes {
  readonly group = new THREE.Group();
  protected shoe: Loaded | null = null;
  private loading: Promise<Loaded | null> | null = null;
  protected body: Body | null = null;
  private bodyLoad: Promise<Body | null> | null = null;
  protected stood: Stood | null = null;
  /** the last pose drawn: its street (null: the rest), and its legs' skin before the squeeze and the press (null: the
   *  pose came pressed from the person's worker, StagePose.finished) */
  protected last: { street: Float32Array | null; bones: Float32Array | null; raw: [Float32Array, Float32Array] | null } | null = null;
  /** the press's data's version (press()): a new one each time the fit is stood or the shoes come off */
  pressVersion = 0;
  /** the hide wants making again from the next pose drawn */
  protected hideStale = true;
  /** where each shoe stands now (its frame to the world) */
  private placedNow: [S.M4, S.M4] | null = null;
  protected stage: HumanFigure | null = null;
  /** a placed shoe is worn (its meshes shown once placed on a pose) */
  protected wearing = false;
  /** the latest wear asked (an older one still loading is dropped) */
  private wearSeq = 0;

  /** the shoe's level drawn (the ladder's Rung.shoe), the wearer's own geometries a level and side (a
   *  boot's), and whether the street's copies of the textures are drawn (small/: the people's, not the Wardrobe's) */
  private level = 0;
  /** the map level the meshes draw (its materials taken: takeMaps) and the one asked for (-1: none) */
  private mapsDrawn = -1;
  private mapsWanted = -1;
  /** disposed (a shoe still loading then is let go as it comes) */
  private gone = false;
  private own: (THREE.BufferGeometry | null)[] = [];
  private readonly street: boolean;
  /** the Rust's (shoesWasm.ts): this wearer's kit (its body measured, its fit stood, a pose's maps), the body and the
   *  fit it holds (the TypeScript's are used for any other: ?shoes=ts), its pose maps' views and the page's press */
  private kit: ShoeKit | null = null;
  private kitBody: Body | null = null;
  private kitStood: Stood | null = null;
  private poseMaps: PoseMaps | null = null;
  private pagePress: PagePress | null = null;
  /** each shoe's frame as placed by the Rust (copied out once a pose: placedNow) */
  private readonly nowW: [S.M4, S.M4] = [new Float64Array(16), new Float64Array(16)];

  constructor(protected readonly wearer: ShoeWearer, o: { street?: boolean } = {}) {
    this.group.name = 'placed shoes';
    this.street = !!o.street;
  }

  /** the level drawn: 0 as lightened close up, 1 close, 2 near and middle, 3 far (ladder.ts Rung.shoe) */
  setLevel(level: number): void {
    const k = Math.max(0, Math.round(level));
    if (k === this.level) return;
    this.level = k;
    this.showLevel();
  }
  /** the meshes given the level's geometry (a boot's own, its shaft's weights made for it) */
  private showLevel(): void {
    const shoe = this.shoe;
    if (!shoe) return;
    const sh = shoe.shared, k = Math.min(this.level, sh.levels.length - 1), geo = sharedGeo(sh, k);
    if (this.stood?.shaft) {
      if (!this.own[k]) { this.own[k] = ownGeometry(geo); this.weigh(k); }
      shoe.mesh.geometry = this.own[k]!;
    } else shoe.mesh.geometry = geo;
    this.showMaps();
  }
  /** the level's maps: their materials taken, drawn once made (the level's before them till then), the last let go */
  private showMaps(): void {
    const shoe = this.shoe;
    if (!shoe) return;
    const sh = shoe.shared, lv = mapLevelOf(sh, this.level);
    if (lv === this.mapsWanted) return;
    this.mapsWanted = lv;
    void takeMaps(sh, lv).then((mats) => {
      // (a newer level asked meanwhile, or the shoe taken off: this one let go)
      if (this.shoe !== shoe || this.mapsWanted !== lv) { dropMaps(sh, lv); return; }
      const was = this.mapsDrawn;
      shoe.mesh.material = mats;
      this.mapsDrawn = lv;
      if (was >= 0 && was !== lv) dropMaps(sh, was);
      else if (was === lv) dropMaps(sh, lv);
    });
  }
  /** a level's own weights made from the stance: how much of each vertex the shin carries (a boot's shaft) */
  private weigh(k: number): void {
    const own = this.own[k], stood = this.stood, sh = this.shoe?.shared;
    if (!own || !stood?.shaft || !sh) return;
    const lv = sh.levels[Math.min(k, sh.levels.length - 1)], at = own.getAttribute('skinWeight') as THREE.BufferAttribute;
    // (the Rust: the kit stood this fit)
    if (this.kit && this.kitStood === stood && shoesWasm()) { weighWasm(this.kit, lv[0].pos, lv[1].pos, at.array as Float32Array); at.needsUpdate = true; return; }
    // (each side's vertices in the pair's: the left's, then the right's)
    let off = 0;
    for (let j = 0; j < 2; j++) {
      const pos = lv[j].pos, M = stood.M[j];
      for (let v = 0; v < pos.length / 3; v++) {
        const y = M[1] * pos[3 * v] + M[5] * pos[3 * v + 1] + M[9] * pos[3 * v + 2] + M[13], w = S.shaftWeight(y, stood.ankle[j]);
        at.setXYZW(off + v, 1 - w, w, 0, 0);
      }
      off += pos.length / 3;
    }
    at.needsUpdate = true;
  }
  /** the wearer's own geometries let go */
  private dropOwnGeos(): void {
    for (const g of this.own) if (g) dropOwn(g);
    this.own = [];
  }

  /** what the shoe worn is and how it fits (the window's Shoe fit section shows it) */
  protected readonly state: ShoeState = { id: null, model: null, name: '', fits: null, saved: '', fit: null, stop: null, age: 0, busy: false, error: '' };
  protected set(patch: Partial<ShoeState>): void { Object.assign(this.state, patch); }

  /** the stage the shoes are drawn on (again after the window's stage is made again) */
  attach(st: HumanFigure): void {
    if (this.stage === st) return;
    this.stage?.garments.remove(this.group);
    if (this.stage) this.stage.onDrawPosed = null;
    this.stage = st;
    st.garments.add(this.group);
    st.onDrawPosed = (p, pos) => this.drawn(p, pos);
  }

  /** what went wrong last ('': nothing) */
  get error(): string { return this.state.error; }
  /** the stance the shoe worn gives (null: none worn) */
  get stance(): HeelStance | null { return this.stood?.stance ?? null; }
  /** the shoe's placements in the stance and the foot frames (the gizmo's) */
  get placing(): { M: [S.M4, S.M4]; frames: [S.FootFrame, S.FootFrame]; manifest: S.ShoeManifest } | null {
    return this.stood && this.body && this.shoe ? { M: this.stood.M, frames: this.body.frames, manifest: this.shoe.manifest } : null;
  }
  /** each shoe's frame to the world as drawn now */
  get now(): [S.M4, S.M4] | null { return this.placedNow; }

  /**
   * The placed shoe worn (or none): its model loaded (once), the body's feet measured (once a bake), its fit at the
   * body's age stood. Resolves when the stance is known (the driver gives it to the poses)
   */
  async wear(g: LibraryGarment | null): Promise<void> {
    const dna = this.wearer.baked(), seq = ++this.wearSeq;
    if (!g?.placed || !dna) { this.off(); return; }
    this.set({ busy: true, error: '' });
    try {
      // (the Rust's module, once a page: shoesWasm.ts; the TypeScript where it is asked for or will not load)
      await loadShoes();
      const shoe = await this.load(g);
      const body = await this.bodyOf();
      if (!shoe || !body || seq !== this.wearSeq) return;
      if (this.state.model !== shoe.model || !this.state.fits) {
        const fits = await fetchFits(shoe.model);
        if (seq !== this.wearSeq) return;
        this.set({ fits, saved: JSON.stringify(fits) });
      }
      this.set({ id: g.id, model: shoe.model, name: g.name });
      this.wearing = true;
      this.stand();
    } catch (e) {
      this.set({ error: e instanceof Error ? e.message : String(e) });
    } finally { this.set({ busy: false }); }
  }

  /** none worn: the shoes put away, the hide and the squeeze off */
  off(): void {
    this.pressVersion++;
    this.wearing = false;
    this.group.visible = false;
    this.stood = null;
    this.placedNow = null;
    if (this.last && this.stage) this.restoreLegs();
    this.last = null;
    this.stage?.setShoeHide(null);
    if (this.state.id) this.set({ id: null, model: null, name: '', fits: null, saved: '', fit: null, stop: null });
    // (the stance the shoe gave taken off the poses)
    if (this.wearer.heel?.placed) { this.wearer.heel = null; this.wearer.onHeel(); }
  }

  /** the fit at the body's age (the edited fits') stood: the placements, the stance, the squeeze; the poses told when
   *  the stance changes, else the last pose's shoes placed again */
  stand(): void {
    const body = this.body, shoe = this.shoe, fits = this.state.fits, dna = this.wearer.baked();
    if (!body || !shoe || !dna || !this.wearing) return;
    const age = dna.body.age, kept = S.fitAt(fits, age), stop = S.SHOE_STOPS.find((a) => a === age) ?? null;
    const Ls = shoe.manifest.measures.size[2];
    const at = S.stanceOf(kept, body.frames[0], shoe.model), was = this.stood?.stance;
    // (the Rust where its kit measured this body: shoesWasm.ts standWasm, the same numbers as standTs's)
    const rust = !!this.kit && this.kitBody === body && shoesWasm();
    const { fit, M, K, B, shaft, moves, scale, ankle } = rust ? standWasm(this.kit!, (shoe.shared.kit ??= modelWasm(shoe.manifest, shoe.sides)), kept, body.r48, at) : this.standTs(body, shoe, kept, at, Ls);
    const stance = S.stanceOf(fit, body.frames[0], shoe.model);
    this.stood = { fit, M, K, B, shaft, moves, scale, stance, ankle };
    this.kitStood = rust ? this.stood : null;
    // (the weights: a boot's shaft its wearer's own, made again for the levels it is drawn at; a shoe's the shared)
    this.dropOwnGeos();
    this.showLevel();
    this.hideStale = true;
    this.pressVersion++;
    this.set({ fit, stop, age });
    // (a new stance, or no pose drawn in this one yet: the body posed in it, and the shoes placed on that)
    if (JSON.stringify(was) !== JSON.stringify(stance) || JSON.stringify(this.wearer.heel) !== JSON.stringify(stance) || !this.last) {
      this.wearer.heel = stance;
      this.wearer.onHeel();
    } else this.redo();
  }

  /** stand's maths in TypeScript (?shoes=ts; the Rust's twin: shoesWasm.ts standWasm) */
  private standTs(body: Body, shoe: Loaded, kept: S.ShoeFit, at: HeelStance, Ls: number): StoodMaths {
    // (a heel's auto fit eased to this body's foot, stood in it as the fit stands it)
    const stoodOn = S.stancer(body.frames[0], false, body.K0[0], S.footMaps(S.stanceStreet(body.r48, body.fromRest, at.pitch[0], at.lift), body.fromRest)[0]);
    const behind: number[] = [];
    for (const v of body.feet[0]) { const p = body.rest.subarray(3 * v, 3 * v + 3); if (S.inFrame(body.frames[0], S.apply(body.K0[0], p))[2] <= S.BALL_AT * body.frames[0].length) behind.push(...stoodOn(p)); }
    const fit = S.easeAcross(kept, shoe.manifest.measures, body.frames[0], behind, { hide: shoe.sides[0].hide, box: shoe.sides[0].data.hide });
    const M: [S.M4, S.M4] = [S.placement(body.frames[0], fit, Ls, false), S.placement(body.frames[1], fit, Ls, true)];
    const stance = S.stanceOf(fit, body.frames[0], shoe.model);
    const street = S.stanceStreet(body.r48, body.fromRest, stance.pitch[0], stance.lift), K = S.footMaps(street, body.fromRest);
    const B: [S.M4, S.M4] = [S.mul(S.invert(K[0]), M[0]), S.mul(S.invert(K[1]), M[1])];
    const moves = [0, 1].map((k) => S.squeezeMoves(S.mapPoints(body.rest, body.feet[k], body.K0[k]), body.frames[k], fit, M[k], k === 1, body.K0[k])) as [Float32Array, Float32Array];
    // (the shaft: bent where the shoe stands over the ankle, the skin in it as the shoe beside it)
    const ankle = S.ankleHeights(street, body.r48), G = S.shinMaps(street, body.fromRest);
    let shaft: Stood['shaft'] = null;
    const up = shoe.sides.map((sd, k) => { const y = new Float32Array(sd.pos.length / 3); for (let v = 0; v < y.length; v++) y[v] = S.apply(M[k], sd.pos.subarray(3 * v, 3 * v + 3))[1]; return y; });
    if (up.every((y, k) => y.reduce((a, b) => Math.max(a, b), 0) > ankle[k] + S.SHAFT.least)) {
      const scale = S.shoeScale(fit, body.frames[0], Ls) * Math.min(...fit.stretch), w: Float32Array[] = [], deep: Uint8Array[] = [];
      for (let k = 0; k < 2; k++) {
        const onFoot = S.mapPoints(body.rest, body.legs[k], K[k]), onShin = S.mapPoints(body.rest, body.legs[k], G[k]), inv = S.invert(M[k]), n = onFoot.length / 3;
        const wk = new Float32Array(n), dk = new Uint8Array(n), sd = shoe.sides[k];
        for (let i = 0; i < n; i++) {
          const t = (wk[i] = S.shaftWeight(onShin[3 * i + 1], ankle[k])), p = [0, 1, 2].map((j) => onFoot[3 * i + j] + t * (onShin[3 * i + j] - onFoot[3 * i + j]));
          if (S.deepInShaft(sd.hide, sd.data.hide, S.apply(inv, p), 0.003 / scale, 0.03 / scale)) dk[i] = 1;
        }
        w.push(wk); deep.push(dk);
      }
      shaft = { B: [S.mul(S.invert(G[0]), M[0]), S.mul(S.invert(G[1]), M[1])], w: w as [Float32Array, Float32Array], deep: deep as [Uint8Array, Uint8Array] };
    }
    return { fit, M, K, B, shaft, moves, scale: S.shoeScale(fit, body.frames[0], Ls) * Math.min(...fit.stretch), ankle: [ankle[0], ankle[1]] };
  }

  /** the last pose's legs and shoes made again (an edit that keeps the stance: a move, a turn, a size, the squeeze) */
  redo(): void {
    const st = this.stage;
    // (a pose its worker pressed: the next one comes pressed with this fit)
    if (!st || !this.last?.raw) return;
    const { street, bones } = this.last;
    st.editBody((pos) => { this.restoreLegsIn(pos); this.place(street, bones, pos); });
  }

  /** a pose drawn on the stage (`p` null: the rest), its skin in `pos`: the shoes carried with the feet, the toes
   *  squeezed, the skin pressed in and hidden. A pose its worker pressed for this fit (StagePose.finished, the crowd's)
   *  only has its shoes placed, and its hide taken from there */
  private drawn(p: StagePose | null, pos: Float32Array): void {
    const body = this.body;
    if (!this.stood || !body || !this.wearing) return;
    // (pressed by its worker: never again here, the squeeze adds on; its hide taken only when it was this fit's, a
    // pose pressed with the fit before a change drawn as it came)
    const f = p?.finished, done = f && f.shoes >= 0 ? f : null;
    const raw = done ? null : body.legs.map((vs) => { const o = new Float32Array(3 * vs.length); vs.forEach((v, i) => o.set(pos.subarray(3 * v, 3 * v + 3), 3 * i)); return o; }) as [Float32Array, Float32Array];
    this.last = { street: p?.street ?? null, bones: p?.bones ?? null, raw };
    this.place(this.last.street, this.last.bones, pos, done ? (done.shoes === this.pressVersion ? done.shoeHide : null) : undefined);
  }

  /** placed by a pose's street matrices alone, the feet not pressed again (gpuSkin.ts: the body skinned on the GPU at
   *  the street skin, its feet where the street's foot bones carry them, so the shoes go by those bones too, footMaps;
   *  the feet stay hidden in the shoes as last pressed). With the full rig's `bones` (the body skinned on the GPU on the
   *  full rig), placed by its feet and shins as the skin has them (fullMap) */
  placeStreet(street: Float32Array, bones: Float32Array | null = null): void {
    if (!this.stood || !this.body || !this.wearing) return;
    this.last = { street, bones, raw: null };
    this.place(street, bones, NO_SKIN, null);
  }

  /** the skin at the street rest (`pos`: a body skinned on the GPU on the full rig, which moves it by the full rig's
   *  bones) pressed into the shoes as a pose's is, once a fit: `made` the press made at the shoes' still pose (their
   *  heel's pitch, the toes bent back with it) in the person's body worker and taken back to the rest (protocol.ts
   *  'restPress'), which the bones carry to the pose's place: exactly for the skin the foot and its toes carry, as the
   *  street pose turns no toe. The skin it moved is kept as it was, and put back first when it is pressed again
   *  (another fit) or taken off (`made` null); not put back into a rest just put in the buffers (`fresh`). The hide
   *  made with it drawn with it, once each press put in. Its version (`made`'s); -1 none.
   *  (14 Dec 2026: the hide was the fit's first pose's, often a worker's walking pose drawn before this press came in:
   *  the GPU drew its still pose's press with another pose's hide, skin hidden where it stood out of the shoe and
   *  drawn where it went into it, at the collar and the throat; `?shoehide=first` keeps that, for an A/B) */
  pressRest(pos: Float32Array, made: RestPress | null, fresh = false): number {
    const was = this.restRaw;
    if (was && !fresh) for (let i = 0; i < was.v.length; i++) pos.set(was.p.subarray(3 * i, 3 * i + 3), 3 * was.v[i]);
    this.restRaw = null;
    if (!made) return -1;
    const v = made.moved, d = made.moves, p = new Float32Array(3 * v.length);
    for (let i = 0; i < v.length; i++) {
      const o = 3 * v[i];
      p[3 * i] = pos[o]; p[3 * i + 1] = pos[o + 1]; p[3 * i + 2] = pos[o + 2];
      pos[o] += d[3 * i]; pos[o + 1] += d[3 * i + 1]; pos[o + 2] += d[3 * i + 2];
    }
    this.restRaw = { v, p };
    if (made.hide && (this.hideStale || (made.hide !== this.restHide && !FIRST_HIDE))) { this.hideStale = false; this.restHide = made.hide; this.stage?.setShoeHide(made.hide); }
    return made.version;
  }
  /** the skin pressRest moved, as it was (its vertices and their places) */
  private restRaw: { v: Uint32Array; p: Float32Array } | null = null;
  /** the hide of the press at rest drawn now (pressRest), or null */
  private restHide: Uint32Array | null = null;

  /** what the press needs as plain data (shoe.ts ShoePress: a person's body worker presses its poses with it), null
   *  with none worn or stood; its version is pressVersion */
  press(): S.ShoePress | null {
    const body = this.body, stood = this.stood, shoe = this.shoe;
    if (!body || !stood || !shoe || !this.wearing) return null;
    return {
      feet: body.feet, legs: body.legs, tri: body.tri, full: body.full, fromRest: body.fromRest,
      B: stood.B, shaft: stood.shaft, moves: stood.moves, scale: stood.scale,
      sides: [{ hide: shoe.sides[0].hide, data: { hide: shoe.sides[0].data.hide } }, { hide: shoe.sides[1].hide, data: { hide: shoe.sides[1].data.hide } }],
      measures: shoe.manifest.measures,
    };
  }

  private restoreLegs(): void { this.stage?.editBody((pos) => this.restoreLegsIn(pos)); }
  private restoreLegsIn(pos: Float32Array): void {
    const body = this.body, raw = this.last?.raw;
    if (!body || !raw) return;
    body.legs.forEach((vs, k) => vs.forEach((v, i) => pos.set(raw[k].subarray(3 * i, 3 * i + 3), 3 * v)));
  }

  /** the shoes placed on a pose (`street` null: the rest) and its skin `pos` squeezed and pressed into them, the hide
   *  made again once a fit (shoe.ts shoeMaps, pressFeet: the same as a person's worker does). `pressed`: the pose came
   *  pressed (its worker's), with this fit's hide (null: with an older fit's, not taken) */
  private place(street: Float32Array | null, bones: Float32Array | null, pos: Float32Array, pressed?: Uint32Array | null): void {
    const stood = this.stood, shoe = this.shoe, body = this.body;
    if (!stood || !shoe || !body || !this.wearing) return;
    if (this.kit && this.kitStood === stood && this.kitBody === body && shoesWasm()) { this.placeWasm(street, bones, pos, pressed); return; }
    const d = this.press();
    if (!d) return;
    const { F, W, V } = S.shoeMaps(d, street, bones);
    this.placedNow = W;
    this.group.visible = true;
    const bs = shoe.mesh.skeleton.bones;
    for (let k = 0; k < 2; k++) {
      const foot = bs[2 * k], shin = bs[2 * k + 1];
      foot.matrix.fromArray(W[k] as unknown as number[]); shin.matrix.fromArray((V ? V[k] : W[k]) as unknown as number[]);
      foot.matrixWorldNeedsUpdate = shin.matrixWorldNeedsUpdate = true;
    }
    // (the pair's bone matrices as its skeleton would make them, once a pose: its update is none, load())
    const sk = shoe.mesh.skeleton, bm = sk.boneMatrices!;
    for (let k = 0; k < 2; k++) { bm.set(W[k], 32 * k); bm.set(V ? V[k] : W[k], 32 * k + 16); }
    if (sk.boneTexture) sk.boneTexture.needsUpdate = true;
    // (culled by a sphere round both feet as placed: from each foot's place, the shoe's reach)
    const w0 = W[0], w1 = W[1], b = shoe.mesh.boundingSphere!;
    b.center.set((w0[12] + w1[12]) / 2, (w0[13] + w1[13]) / 2, (w0[14] + w1[14]) / 2);
    b.radius = Math.hypot(w0[12] - w1[12], w0[13] - w1[13], w0[14] - w1[14]) / 2 + shoe.reach;
    // (pressed into the shoes, and hidden inside them: the hide made again once a fit)
    const mask = pressed === undefined ? S.pressFeet(pos, d, F, W, V) : pressed;
    if (mask && this.hideStale) { this.hideStale = false; this.stage?.setShoeHide(mask); }
    this.stage?.redraw();
    this.onPlaced?.();
  }
  /** place()'s Rust (shoesWasm.ts): the pose's maps from the kit, read through its view into the bones (nothing made a
   *  pose); a pose not pressed pressed by accra-human's finish.rs as the workers press theirs */
  private placeWasm(street: Float32Array | null, bones: Float32Array | null, pos: Float32Array, pressed?: Uint32Array | null): void {
    const shoe = this.shoe!, body = this.body!;
    const o = (this.poseMaps ??= new PoseMaps(this.kit!)).maps(street, bones, body.full), shaft = !!this.stood!.shaft;
    const W = this.nowW;
    for (let j = 0; j < 16; j++) { W[0][j] = o[32 + j]; W[1][j] = o[48 + j]; }
    this.placedNow = W;
    this.group.visible = true;
    const sk = shoe.mesh.skeleton, bs = sk.bones, bm = sk.boneMatrices!;
    for (let k = 0; k < 2; k++) {
      const w = 32 + 16 * k, v = shaft ? 64 + 16 * k : w, foot = bs[2 * k], shin = bs[2 * k + 1], fe = foot.matrix.elements, se = shin.matrix.elements;
      for (let j = 0; j < 16; j++) { fe[j] = bm[32 * k + j] = o[w + j]; se[j] = bm[32 * k + 16 + j] = o[v + j]; }
      foot.matrixWorldNeedsUpdate = shin.matrixWorldNeedsUpdate = true;
    }
    // (the pair's bone matrices written once a pose: its skeleton's update is none, load())
    if (sk.boneTexture) sk.boneTexture.needsUpdate = true;
    // (culled by a sphere round both feet as placed: from each foot's place, the shoe's reach)
    const w0 = W[0], w1 = W[1], b = shoe.mesh.boundingSphere!;
    b.center.set((w0[12] + w1[12]) / 2, (w0[13] + w1[13]) / 2, (w0[14] + w1[14]) / 2);
    b.radius = Math.hypot(w0[12] - w1[12], w0[13] - w1[13], w0[14] - w1[14]) / 2 + shoe.reach;
    // (pressed into the shoes, and hidden inside them: the hide made again once a fit)
    const mask = pressed === undefined ? (this.pagePress ??= new PagePress()).press(pos, street, bones, () => this.press()!, this.pressVersion) : pressed;
    if (mask && this.hideStale) { this.hideStale = false; this.stage?.setShoeHide(mask); }
    this.stage?.redraw();
    this.onPlaced?.();
  }
  /** told when the shoes are placed again (the gizmo follows them) */
  onPlaced: (() => void) | null = null;

  /** the body baked last: its feet measured where the editor stands it (its rest pose's foot maps) */
  private bodyOf(): Promise<Body | null> {
    const st = this.stage, dna = this.wearer.baked(), cb = st?.clothBody();
    if (!st || !dna || !cb?.part) return Promise.resolve(null);
    const key = JSON.stringify(dna.body);
    if (this.body?.key === key && this.body.rest === cb.rest.pos) return Promise.resolve(this.body);
    if (this.bodyLoad) return this.bodyLoad;
    this.bodyLoad = (async () => {
      const rig = await this.wearer.rig(dna);
      const part = cb.part!, rest = cb.rest.pos;
      const at = (names: readonly string[]) => names.map((b) => rig.bones.indexOf(b)) as [number, number], full = { foot: at(S.SHOE_BONES.foot), shin: at(S.SHOE_BONES.shin) };
      // (the Rust: its kit keeps the body for the fits and the poses, shoesWasm.ts bodyWasm; the TypeScript's twin)
      const rust = shoesWasm();
      if (rust) this.kit ??= new ShoeKit();
      const { feet, legs, K0, frames } = rust ? bodyWasm(this.kit!, rest, part, REGION_IDS, rig.street, rig.fromRest, rig.toes) : bodyTs(rest, part, rig);
      this.body = { key, rest, tri: cb.tri.slice(), feet, legs, r48: rig.street, fromRest: rig.fromRest, K0, frames, full };
      this.kitBody = rust ? this.body : null;
      this.last = null;
      return this.body;
    })().catch((e: unknown) => { this.set({ error: e instanceof Error ? e.message : String(e) }); return null; }).finally(() => { this.bodyLoad = null; });
    return this.bodyLoad;
  }

  /** the shoe's model, its meshes and maps (one of each for all its wearers: sharedShoe), and this wearer's meshes */
  private load(g: LibraryGarment): Promise<Loaded | null> {
    const { model, look } = g.placed!;
    if (this.shoe && this.shoe.model === model && this.shoe.look === look) return Promise.resolve(this.shoe);
    this.loading = (async () => {
      const sh = await sharedShoe(model, look ?? null, this.street);
      sh.wearers++;
      // (its level's maps: the wearer's level asked meanwhile is drawn by showLevel)
      const lv = mapLevelOf(sh, this.level), mats = await takeMaps(sh, lv);
      // (taken off while it loaded: let go, so the shoe and its maps are not kept for no one)
      if (this.gone) { dropMaps(sh, lv); releaseShoe(sh); return null; }
      const mesh = new THREE.SkinnedMesh(sharedGeo(sh, 0), mats), bones = [0, 1, 2, 3].map(() => new THREE.Bone());
      for (const b of bones) { b.matrixAutoUpdate = false; mesh.add(b); }
      mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
      // (its bone matrices written by place() once a pose, not by three every frame: a texture upload a pair a frame
      // saved. They are the bones' own (the mesh's frame), so the bind is detached: the skin is not taken back out of
      // the world first, wherever the person stands)
      mesh.skeleton.update = NO_UPDATE;
      mesh.bindMode = THREE.DetachedBindMode;
      // (culled by the sphere place() keeps round the feet: as big as the world till the first placing)
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
      mesh.frustumCulled = true;
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = model;
      this.dropShoe();
      this.mapsDrawn = this.mapsWanted = lv;
      // (a foot's place to the farthest of its shoe: the shoe's size from its origin at the foot, a shaft's height)
      const size = sh.manifest.measures.size, reach = Math.hypot(size[0], size[1], size[2]) + 0.05;
      const loaded: Loaded = { model, look: look ?? null, manifest: sh.manifest, sides: sh.sides, mesh, shared: sh, reach };
      this.group.add(mesh);
      this.shoe = loaded;
      this.showLevel();
      return loaded;
    })().catch((e: unknown) => { this.set({ error: e instanceof Error ? e.message : String(e) }); return null; });
    return this.loading;
  }

  private dropShoe(): void {
    const s = this.shoe;
    if (!s) return;
    this.group.remove(s.mesh);
    s.mesh.skeleton.dispose();
    this.dropOwnGeos();
    if (this.mapsDrawn >= 0) dropMaps(s.shared, this.mapsDrawn);
    this.mapsDrawn = this.mapsWanted = -1;
    releaseShoe(s.shared);
    this.shoe = null;
  }

  dispose(): void {
    this.gone = true;
    this.off();
    this.dropShoe();
    this.pagePress?.dispose();
    this.pagePress = null;
    this.poseMaps = null;
    this.kit?.free();
    this.kit = this.kitBody = this.kitStood = null;
    if (this.stage) { this.stage.garments.remove(this.group); this.stage.onDrawPosed = null; }
    this.stage = null;
  }
}

/** a shoe model and look's one copy (sharedShoes), made by its first wearer: the manifest and meshes read once; its
 *  materials a map level made when first drawn (takeMaps) */
function sharedShoe(model: string, look: string | null, street: boolean): Promise<SharedShoe> {
  const key = `${model}|${look ?? ''}|${street ? 's' : 'f'}`;
  let p = sharedShoes.get(key);
  if (p) return p;
  p = (async () => {
    const base = new URL(`${model}/`, new URL(SHOES_URL, location.href));
    const [mr, br] = await Promise.all([fetch(new URL('shoe.json', base)), fetch(new URL('mesh.bin', base))]);
    if (!mr.ok || !br.ok) throw new Error(`the shoe ${model}: HTTP ${mr.status}/${br.status}`);
    // (a side drawn as the other mirrored: in the Rust, shoesWasm.ts mirrorWasm, where it is on)
    const mirror = shoesWasm() ? mirrorWasm : S.mirrorGeo;
    const manifest = (await mr.json()) as S.ShoeManifest, buf = await br.arrayBuffer(), sides = S.readShoeMesh(buf, manifest, mirror);
    const levels: [S.ShoeGeo, S.ShoeGeo][] = [[{ ...sides[0], groups: sides[0].data.groups }, { ...sides[1], groups: sides[1].data.groups }], ...S.readShoeLevels(buf, manifest, mirror)];
    const lk = manifest.looks.find((l) => l.id === look) ?? manifest.looks[0];
    return { key, manifest, sides, levels, geos: levels.map(() => null), wearers: 0, look: lk, street, maps: new Map() };
  })();
  sharedShoes.set(key, p);
  p.catch(() => sharedShoes.delete(key));
  return p;
}
/** a wearer gone: the last disposes of the copy */
function releaseShoe(sh: SharedShoe): void {
  if (--sh.wearers > 0) return;
  sharedShoes.delete(sh.key);
  sh.kit?.free();
  sh.kit = null;
  for (const g of sh.geos) g?.dispose();
  for (const lv of [...sh.maps.keys()]) freeMaps(sh, lv);
}

/** the map level a wearer at shoe level `level` draws (ladder.ts Rung.shoe): the deepest of the shoe's levelMaps at
 *  or above it (mapLevels.mjs: 256 px for level 1, 128 for 3), 0 where none is or off the street (the Wardrobe's) */
function mapLevelOf(sh: SharedShoe, level: number): number {
  if (!sh.street || !MAP_LEVELS.on) return 0;
  let best = 0;
  for (const l of sh.manifest.levelMaps ?? []) if (l.level <= level && l.level > best) best = l.level;
  return best;
}
/** a map level's materials, taken by one more wearer (made the first time: each map the level's copy where the shoe
 *  has one for it, else the next one up's, else the street's small/ or as made) */
function takeMaps(sh: SharedShoe, lv: number): Promise<THREE.Material[]> {
  let e = sh.maps.get(lv);
  if (!e) {
    const base = new URL(`${sh.manifest.model}/`, new URL(SHOES_URL, location.href));
    const small = sh.street && sh.manifest.small ? new Set(sh.manifest.small.files) : null;
    const copies = (sh.manifest.levelMaps ?? []).filter((l) => l.level <= lv).sort((a, b) => b.level - a.level).map((l) => ({ px: l.px, files: new Set(l.files) }));
    const textures: THREE.Texture[] = [];
    // (a texture file loaded once for every shoe, look and level that draws it: shoeTexture)
    const once = async (file: string | undefined, colour: boolean) => {
      if (!file) return null;
      const c = copies.find((x) => x.files.has(file));
      const t = await shoeTexture(new URL(c ? `${c.px}/${file}` : small?.has(file) ? `small/${file}` : file, base).href, colour);
      if (t) textures.push(t);
      return t;
    };
    const made: ShoeMaps = { mats: Promise.resolve([]), textures, users: 0, bye: null };
    made.mats = Promise.all(sh.manifest.materials.map(async (m, i) => {
      const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: m.roughness ?? 0.7, metalness: m.metalness ?? 0 });
      mat.color.setRGB(m.color[0], m.color[1], m.color[2]);
      mat.map = await once(sh.look?.maps?.[String(i)] ?? m.map, true);
      mat.normalMap = await once(m.normalMap, false);
      mat.roughnessMap = await once(m.roughnessMap, false);
      mat.metalnessMap = await once(m.metalnessMap, false);
      return mat;
    }));
    sh.maps.set(lv, (e = made));
  }
  if (e.bye) { clearTimeout(e.bye); e.bye = null; }
  e.users++;
  return e.mats;
}
/** a wearer stops drawing a map level's materials: the last lets them go SHOE_MAPS_KEEP_MS on */
function dropMaps(sh: SharedShoe, lv: number): void {
  const e = sh.maps.get(lv);
  if (!e || --e.users > 0) return;
  e.bye = setTimeout(() => { if (e.users <= 0 && sh.maps.get(lv) === e) freeMaps(sh, lv); }, SHOE_MAPS_KEEP_MS);
}
function freeMaps(sh: SharedShoe, lv: number): void {
  const e = sh.maps.get(lv);
  if (!e) return;
  sh.maps.delete(lv);
  if (e.bye) clearTimeout(e.bye);
  // (its materials once made, its textures once in: each texture counted by every level and shoe drawing it)
  void e.mats.then((ms) => { for (const m of ms) m.dispose(); for (const t of e.textures) releaseTexture(t); });
}

/** the shoes' textures by file and colour space, one each for every shoe and look that draws it, counted by them */
const shoeTextures = new Map<string, { t: Promise<THREE.Texture | null>; users: number; tex: THREE.Texture | null }>();
const textureKey = new WeakMap<THREE.Texture, string>();
function shoeTexture(url: string, colour: boolean): Promise<THREE.Texture | null> {
  const key = `${url}|${colour}`;
  let e = shoeTextures.get(key);
  if (!e) {
    const made: { t: Promise<THREE.Texture | null>; users: number; tex: THREE.Texture | null } = { t: Promise.resolve(null), users: 0, tex: null };
    made.t = loader.loadAsync(url).then((t) => {
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      textureKey.set(t, key);
      made.tex = t;
      return t;
    }).catch(() => null);
    shoeTextures.set(key, (e = made));
  }
  e.users++;
  return e.t;
}
function releaseTexture(t: THREE.Texture): void {
  const key = textureKey.get(t), e = key ? shoeTextures.get(key) : undefined;
  if (!e) { retireTexture(t); return; }
  if (--e.users > 0) return;
  shoeTextures.delete(key!);
  retireTexture(t);
}

/** a shoe's fits as packed (none: the default fit at every stop) */
export async function fetchFits(model: string): Promise<S.ShoeFits> {
  const r = await fetch(new URL(`${model}/fits.json?t=${Date.now()}`, new URL(SHOES_URL, location.href))).catch(() => null);
  if (r?.ok) return (await r.json()) as S.ShoeFits;
  return { version: 1, model, stops: Object.fromEntries(S.SHOE_STOPS.map((a) => [String(a), { ...S.FIT0 }])) };
}
