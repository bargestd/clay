// The placed lights in the game (docs/research/placeable-lights; Kobina, 27 Dec 2026: "take all six recommendations", then "wire it in"):
// one LightBook (doc.ts) over the city. It holds
//   - the lights placed on their own (world.json `lights.lights`),
//   - the lights models carry (`lights.models`, by a library asset's id, or `landmark:<id>` for a hand-built one), in the model's own frame:
//     metres east, north and up of its foot, unturned, at the size its library gives it (a landmark: from its anchor, heights as built),
//   - and for each copy of such a model that is in the city now, where it stands: worked out from the placement, never saved. What a copy
//     changes of its model's lights is kept on the copy (AssetPlace.lights, LandmarkPlacement.lights), so it goes where the copy goes.
//
// `__accra.lights` is this book for an agent; the world editor and the model editor write through the same functions and hear of every
// write (`onWrite`), so a light an agent places is a row in Layers and a light a person drags is what the agent reads back.
//
// Cost: nothing in a frame. A change is told to the light system once, on the next frame (all of them in one array). What a light is
// fixed to is looked for once, after it was placed or moved (Picker.around), and saved with it.
import * as THREE from 'three';
import type { AssetPlace, LightChanges, WorldLights } from '../../data/worldEdits';
import { lampList, type LampRow } from '../../gen/landmarkLamps';
import type { LandmarkPlacement } from '../landmarks';
import type { LocalLights } from './index';
import { LIGHT_DEFAULT, LightBook, TYPES, type LitEntity, type ModelLight, type Surface, type Vec3 } from './doc';

export const LANDMARK = 'landmark:';
/** three's axes (x east, y up, z south) to east, north, up, and back */
export const mapOf = (v: THREE.Vector3): Vec3 => [v.x, -v.z, v.y];
export const threeOf = (p: readonly number[], o = new THREE.Vector3()): THREE.Vector3 => o.set(p[0], p[2], -p[1]);

/** the drawer of the placed assets, as far as the lights need it (src/render/placedAssets.ts) */
interface Assets { readonly placed: readonly AssetPlace[]; now: ((l: AssetPlace[]) => AssetPlace[]) | null; standsBy(p: AssetPlace, out: THREE.Matrix4): boolean; onPlaced: (() => void) | null }
interface Host {
  lights: LocalLights | null;
  data(): { lights?: WorldLights; assets?: AssetPlace[]; landmarks: Record<string, LandmarkPlacement> };
  /** the saved document told that its lights are changed (src/data/worldEdits.ts) */ told?(part: 'lights'): void;
  ground(x: number, y: number): number;
  night(): boolean;
  around(at: THREE.Vector3, within: number, also: readonly THREE.Object3D[]): { point: THREE.Vector3; normal: THREE.Vector3 } | null;
  dataRoot: string;
}
/** the model whose lights a placement carries */
export const modelIdOf = (p: AssetPlace): string => p.model ?? p.asset;

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();

export class GameLights {
  readonly book: LightBook;
  /** the editor hears of every write (not of its own rows read back: `quiet`) */
  onWrite: (() => void) | null = null;
  /** the editor's undo in place of the book's (none: null) */
  onStep: (() => void) | null = null;
  /** a street's share of working lamps set (the editor's: it knows the roads) */
  onRoad: ((way: number, share: number) => string | null) | null = null;
  private assets: Assets | null = null;
  private readonly standing = new Map<string, readonly [number, number]>();
  /** the hand-built models' own lamp lists, not in the book until somebody edits them */
  onOwn: ((id: string) => void) | null = null;
  private due = false;
  /** the copy the model editor has in hand (its lights are drawn from there) */
  private inHand = '';
  hold(id: string): void { this.inHand = id; this.derive(); }
  /** where each light was when it was last looked at for what it is fixed to */
  private readonly looked = new Map<string, string>();
  private settling = 0;

  constructor(private readonly host: Host) {
    this.book = new LightBook({
      surface: () => null,
      measure: (at, f) => {
        const r = host.lights?.luxAt(threeOf(at), threeOf(f, new THREE.Vector3()).normalize(), host.night()) ?? new Float32Array(1), from: { key: number; lux: number }[] = [];
        for (let i = 1; i + 1 < r.length; i += 2) from.push({ key: r[i], lux: r[i + 1] });
        return { lux: r[0], from };
      },
      changed: () => this.changed(),
      ground: (x, y) => host.ground(x, y),
    });
    // (its undo is the editor's while there is one)
    const own = this.book.step.bind(this.book);
    this.book.step = () => { if (this.onStep) this.onStep(); else own(); };
  }

  /** world.json is in: its lights */
  load(): void {
    const s = this.host.data().lights;
    if (s?.lights?.length || (s && Object.keys(s.models).length)) this.book.load({ version: 1, lights: s.lights, models: s.models, entities: [], roads: {} });
    this.seen();
    this.derive();
  }

  /** the drawer of the placed assets came: its copies from now on */
  join(a: Assets): void {
    this.assets = a;
    const then = a.onPlaced;
    a.onPlaced = () => { then?.(); this.derive(); };
    this.derive();
  }
  attach(id: string, anchor: readonly [number, number]): void { this.standing.set(id, anchor); if (this.book.models[LANDMARK + id]) this.derive(); }
  detach(id: string): void { if (this.standing.delete(id) && this.book.models[LANDMARK + id]) this.derive(); }

  /** The copies in the city whose models carry lights, where each stands now: after models were built, moved or taken away. `moved`: one of them as
   *  it is being dragged */
  derive(moved?: AssetPlace | ReadonlyMap<string, AssetPlace>): void {
    const { book } = this, out: LitEntity[] = [];
    if (Object.keys(book.models).length) {
      if (this.assets) {
        const all = this.assets.placed as AssetPlace[];
        for (const o of this.assets.now?.(all) ?? all) {
          const p = (moved instanceof Map ? moved.get(o.id) : (moved as AssetPlace | undefined)?.id === o.id ? moved as AssetPlace : null) ?? o, model = modelIdOf(p);
          if (p.hidden || p.id === this.inHand || !book.models[model] || !this.assets.standsBy(p, M)) continue;
          M.decompose(P, Q, S);
          out.push({ id: p.id, model, at_m: mapOf(P), turn_deg: -(E.setFromQuaternion(Q, 'YXZ').y * 180) / Math.PI, ...sized(S.x, S.z, S.y), changes: structuredClone(p.lights ?? {}) });
        }
      }
      for (const [id, [ax, ay]] of this.standing) {
        const e = this.host.data().landmarks[id], model = LANDMARK + id;
        if (!book.models[model] || e?.hidden || model === this.inHand) continue;
        const x = ax + (e?.dx ?? 0), y = ay + (e?.dy ?? 0), k = e?.scale ?? [1, 1, 1];
        out.push({ id: model, model, at_m: [x, y, this.host.ground(x, y)], turn_deg: -((e?.turn ?? 0) * 180) / Math.PI, ...sized(k[0], k[2], k[1]), changes: structuredClone(e?.lights ?? {}) });
      }
    }
    if (!out.length && !book.entities.length) return;
    book.entities = out;
    // (a copy's lights come with what they are fixed to: only one moved on its own is looked at)
    for (const l of book.all()) if (l.id.includes('/')) this.looked.set(l.id, l.at_m.join());
    this.feed();
  }

  /** the lights there are now need no looking at: they came from the file */
  private seen(): void { for (const l of this.book.all()) this.looked.set(l.id, l.at_m.join()); }

  /** a row of the editor's changed: into the book without telling the editor again */
  private hushed = false;
  quiet(f: () => void): void { const was = this.hushed; this.hushed = true; try { f(); } finally { this.hushed = was; } this.changed(); }

  /** the copies' changes back on the copies, the rest into world.json, the light system told on the next frame */
  private changed(): void {
    this.keep();
    this.feed();
    if (!this.hushed) this.onWrite?.();
    clearTimeout(this.settling);
    this.settling = window.setTimeout(() => this.settle(), 180);
  }
  private keep(): void {
    const { book } = this, data = this.host.data(), by = new Map(data.assets?.map((p) => [p.id, p])), put = (o: { lights?: LightChanges } | undefined, c: LightChanges) => { if (o) { if (Object.keys(c).length) o.lights = c; else delete o.lights; } };
    for (const e of book.entities) {
      if (!e.id.startsWith(LANDMARK)) { put(by.get(e.id), e.changes); put(this.assets?.placed.find((p) => p.id === e.id), e.changes); continue; }
      const id = e.id.slice(LANDMARK.length);
      if (Object.keys(e.changes).length) put((data.landmarks[id] ??= {}), e.changes); else if (data.landmarks[id]) { delete data.landmarks[id].lights; if (!Object.keys(data.landmarks[id]).length) delete data.landmarks[id]; }
    }
    for (const [k, m] of Object.entries(book.models)) if (!m.lights.length && !k.startsWith(LANDMARK)) delete book.models[k];
    const s = book.save();
    if (s.lights.length || Object.keys(s.models).length) data.lights = { version: 1, lights: s.lights, models: s.models }; else delete data.lights;
    this.host.told?.('lights');
  }
  /** what scripts changed of the lights (null: nothing any more) */
  play(now: LightBook['playing']): void { this.book.playing = now; this.feed(); }
  private feed(): void {
    if (this.due) return;
    this.due = true;
    requestAnimationFrame(() => { this.due = false; this.host.lights?.setPlaced('placed', this.book.defs()); });
  }

  /** the lights put somewhere new since they were last looked at: what each is fixed to (a few milliseconds each, once) */
  private settle(): void {
    if (pressed) { this.settling = window.setTimeout(() => this.settle(), 180); return; }
    const also = this.host.lights?.marks ?? [];
    let any = false;
    for (const l of this.book.all().filter((x) => this.book.unfixed(x) && this.looked.get(x.id) !== x.at_m.join()).slice(0, 4)) {
      this.looked.set(l.id, l.at_m.join());
      const s = this.find(l.at_m, also);
      // (two centimetres into it, so the surface itself is lit)
      this.book.fix(l.id, s ? [...s.normal, s.normal.reduce((a, n, i) => a + n * s.point[i], 0) - 0.02] as [number, number, number, number] : null);
      any = true;
    }
    if (any) this.changed();
  }
  private find(at: Vec3, also: readonly THREE.Object3D[]): Surface | null { const s = this.host.around(threeOf(at), 0.35, also); return s && { point: mapOf(s.point), normal: mapOf(s.normal) }; }

  /** a model's lights as the model editor saved them (what each is fixed to found there), for every copy */
  takeModel(model: string, label: string, lights: ModelLight[]): void {
    this.book.step();
    if (lights.length || model.startsWith(LANDMARK)) this.book.models[model] = { label: this.book.models[model]?.label ?? label, lights }; else delete this.book.models[model];
    this.derive();
    this.changed();
  }

  /** the lamps a hand-built model came with (public/data/v1/landmarks/<id>.lights.json), as lights of the model that can be edited; from then on
   *  they are the book's, and src/render/lights/bars.ts leaves them alone */
  async own(id: string): Promise<number> {
    const anchor = this.standing.get(id), key = LANDMARK + id;
    if (!anchor || this.book.models[key]) return 0;
    // (its list's heights are the sea's, a model's lights stand on its foot)
    const rows = await lampList(this.host.dataRoot, id), L = this.host.lights, foot = this.host.ground(anchor[0], anchor[1]);
    this.book.step();
    this.book.models[key] = { label: id, lights: rows.map((r, i) => lampOf(r, i, anchor, (full, gone) => L?.candela(TYPES.indexOf('spot'), 1, full, gone) || 1)).map((l) => ({ ...l, at_m: [l.at_m[0], l.at_m[1], +(l.at_m[2] - foot).toFixed(3)] as Vec3 })) };
    this.onOwn?.(id);
    this.derive();
    this.changed();
    return rows.length;
  }

  /** what an agent calls (`__accra.lights`): the book's functions, a road's lamps, and where the copies are */
  readonly agent = {
    describe: () => this.book.describe(), kinds: () => this.book.kinds(),
    list: (o?: Parameters<LightBook['list']>[0]) => this.book.list(o), get: (id: string) => this.book.get(id),
    place: (l: Parameters<LightBook['place']>[0]) => this.book.place(l), set: (l: Parameters<LightBook['set']>[0], o?: Parameters<LightBook['set']>[1]) => this.book.set(l, o),
    revert: (ids: string[], f?: Parameters<LightBook['revert']>[1]) => this.book.revert(ids, f), apply: (ids: string[], f?: Parameters<LightBook['apply']>[1]) => this.book.apply(ids, f),
    remove: (ids: string[]) => this.book.remove(ids), removeFromModel: (model: string, ids: string[]) => this.book.removeFromModel(model, ids), duplicate: (ids: string[]) => this.book.duplicate(ids),
    measure: (o: Parameters<LightBook['measure']>[0]) => this.book.measure(o),
    /** the models that carry lights, and the copies of them in the city now */
    models: () => Object.entries(this.book.models).map(([id, m]) => ({ id, label: m.label, lights: m.lights.map((l) => l.id), copies: this.book.entities.filter((e) => e.model === id).map((e) => e.id) })),
    /** a light added to a model, so every copy has it: its place in the model's own metres (east, north, up of its foot, unturned) */
    addToModel: (model: string, label: string, l: Parameters<LightBook['place']>[0]) => {
      const w = this.book.addToModel(model, label, l);
      if (w.ok) this.derive();
      return w;
    },
    /** the share of a street's lamps that work (its OSM way id, 0 to 1): the editor must be there */
    setRoad: (way: number, working_share: number) => {
      const no = !(working_share >= 0 && working_share <= 1) ? 'working_share: 0 to 1' : this.onRoad ? this.onRoad(way, working_share) : 'the editor is not open on this page';
      return { ok: !no, ids: no ? [] : [String(way)], adjusted: [], refused: no ? [no] : [] };
    },
  };
}

const sized = (e: number, n: number, u: number): { scale?: Vec3 } => (Math.abs(e - 1) + Math.abs(n - 1) + Math.abs(u - 1) < 1e-4 ? {} : { scale: [e, n, u] });

function lampOf([x, y, z, reach, cd, radius = 0.05, heading, down = 0, colour]: LampRow, i: number, [ax, ay]: readonly [number, number], per: (full: number, gone: number) => number): ModelLight {
  const aimed = heading != null;
  return { ...structuredClone(LIGHT_DEFAULT), id: `lamp-${i + 1}`, name: aimed ? 'Flood' : 'Bulb', type: aimed ? 'spot' : 'point', at_m: [+(x - ax).toFixed(3), +(y - ay).toFixed(3), z], reach_m: reach, kelvin: colour || 3300,
    lumens: Math.round(aimed ? cd / per(30, 74) : cd * 4 * Math.PI), bulb_radius_m: radius, ...(aimed ? { bearing_deg: heading, down_deg: down, beam_full_deg: 30, beam_gone_deg: 74 } : {}), glow: false, body: false };
}

/** a button is held: nothing is looked for in the middle of a drag */
let pressed = false;
if (typeof window !== 'undefined') {
  addEventListener('pointerdown', () => { pressed = true; }, true);
  for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, () => { pressed = false; }, true);
}
