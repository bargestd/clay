// The lights a model carries, in the model editor (Kobina, 27 Dec 2026: "model editor for all copies, world editor for one copy"): a tab with
// the model's lights, the same settings and handles as a light placed in the world (src/editor/lights), over the model itself. They are kept
// with the document (`meta.lights`, in the file's own axes), so its undo has them, and Save gives them to every copy (world.json `lights.models`,
// written by the world's Save). In the studio a light shows its lamp and what holds it, its badge, beam and reach (src/render/lights/lampView.ts); what it
// lights is drawn "in the game", where the model stands.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import { fitScale, fitTargetFor } from '../../vendor/sculptor/modules/assets/assetFit';
import { LAMPED } from '../../gen/landmarkLamps';
import { LightBook, TYPES, type Fixed, type LightDoc, type ModelLight, type Vec3, type Wrote } from '../../render/lights/doc';
import { footing, poleTo, stands } from '../../render/lights/fixtures';
import { LANDMARK, mapOf } from '../../render/lights/gameLights';
import { LampView } from '../../render/lights/lampView';
import { LANDMARKS } from '../../hero/landmarks.gen';
import { nearest_face } from '../../wasm/lights/accra_lights';
import { viewRect } from '../../ui/viewport';
import { onFrame } from '../frame';
import { host, maybeHost } from '../host';
import { LightOver } from '../lights/over';
import { KIND_OPTIONS, lightSections } from '../lights/pane';
import { badgeOf, spotFor, type LightView } from '../lights/view';
import { Panel } from '../ui/panel/Panel';
import { button, buttons, custom, group, note, select, type Items } from '../ui/panel/items';
import { meshOf, useModel, type Doc, type ModelOpen } from './doc';
import type { ModelStage } from './stage';

// ------------------------------------------------------------------ the model's lights: the file's axes, and the game's of its foot
/** what the world knows the model by */
const idOf = (o: ModelOpen): string => (o.kind === 'landmark' ? LANDMARK + o.id : o.id);
const boxes = new WeakMap<Doc['objs'], THREE.Box3>();
function boxOf(doc: Doc): THREE.Box3 {
  let b = boxes.get(doc.objs);
  if (!b) {
    boxes.set(doc.objs, b = new THREE.Box3());
    const one = new THREE.Box3();
    for (const k of doc.order) if (!doc.objs[k].inst) b.union(one.setFromArray(meshOf(doc.objs[k]).pos));
  }
  return b;
}
/** the game's metres are the file's times `k`, `up` higher: an asset is brought to its kind's size and stands on its lowest point; a landmark's
 *  file is already in metres over its foot */
function frameOf(open: ModelOpen, doc: Doc): { k: number; up: number } {
  if (open.kind === 'landmark') return { k: 1, up: 0 };
  const b = boxOf(doc), def = assetStore.get(open.id);
  if (b.isEmpty()) return { k: 1, up: 0 };
  const s = b.getSize(new THREE.Vector3()), k = def ? fitScale([s.x, s.y, s.z], fitTargetFor(def.category)) : 1;
  return { k, up: -b.min.y * k };
}
const moved = (list: readonly ModelLight[], k: number, up: number): ModelLight[] => list.map((l) => {
  const at = l.at_m.map((v, i) => +(v * k + (i === 2 ? up : 0)).toFixed(4)) as Vec3, f = l.fixed;
  return { ...structuredClone(l), at_m: at, ...(f ? { fixed: [f[0], f[1], f[2], f[3] * k + f[2] * up, ...f.slice(4).map((v, i) => v * k + (i === 2 ? up : 0))].map((v) => +v.toFixed(5)) as Fixed } : {}) };
});
export function lightsNow(): ModelLight[] {
  const { open, doc, saved } = useModel.getState();
  if (!open || !doc || open.kind === 'host' || !maybeHost()) return [];
  const own = doc.meta?.lights as ModelLight[] | undefined;
  if (own) return own;
  const list = open.id ? host().lights.book.models[idOf(open)]?.lights : undefined;
  if (!list?.length) return [];
  const { k, up } = frameOf(open, saved ?? doc);
  return moved(list, 1 / k, -up / k);
}

/** whether nothing but its lights changed since it was saved (no file is written for that) */
export function onlyLights(): boolean {
  const { doc, saved } = useModel.getState();
  return !!doc && !!saved && doc !== saved && doc.objs === saved.objs && doc.order === saved.order && doc.deleted === saved.deleted && doc.meta?.lights !== saved.meta?.lights;
}
/** the lights given to every copy: `list` as they were when the save began (its file may have changed its foot or its size) */
export function keepLights(list: ModelLight[]): number {
  const { open, doc } = useModel.getState();
  if (!open?.id || !doc || open.kind === 'host') return 0;
  const { k, up } = frameOf(open, doc);
  if (list.length || host().lights.book.models[idOf(open)]) host().lights.takeModel(idOf(open), open.title, moved(list, k, up));
  return list.length;
}

// ------------------------------------------------------------------ in the view
const COPY = 'm', M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), YXZ = new THREE.Euler();

/** the lights over one view of the model: a book of their own, the model its one entity where the view has it */
class ModelLights {
  picked = '';
  kind = 'warm_bulb';
  placing = false;
  heard: (() => void) | null = null;
  private last = '';
  private at = 0;
  private dragging = false;
  private settling = 0;
  readonly book = new LightBook({ surface: () => null, measure: () => ({ lux: 0, from: [] }), changed: () => { /* told by `keep` */ } });
  over: LightOver | null = null;
  readonly world: boolean;
  /** the picture's metres in one of the game's (the studio shows the file at its own size) */
  private readonly size: number;
  /** how high the model's foot is in the picture's units over its own origin (its copy's, in the game) */
  private readonly up: number;
  /** the lamps themselves, in the studio (in the game they are drawn with the city's) */
  private lamps: LampView | null = null;

  constructor(readonly stage: ModelStage, private readonly open: ModelOpen) {
    this.world = open.where === 'world';
    const { k, up } = frameOf(open, useModel.getState().doc!);
    this.size = this.world ? 1 : 1 / k;
    this.up = this.world ? up : up / k;
    this.sync();
  }

  /** the lamps in the studio's picture (an effect's: made again where React runs it twice) */
  show(): void {
    if (this.world || this.lamps) return;
    this.lamps = new LampView(this.stage.v.renderer, this.stage.v.scene as THREE.Scene, this.size, -this.up, () => this.stage.v.redraw());
    this.sync();
  }

  /** the document's lights, where the view has the model now */
  sync(): void {
    if (this.world && this.open.kind === 'landmark') { const a = LANDMARKS.find((l) => l.id === this.open.id)!.anchor; M.makeTranslation(a[0], host().terrain.heightAt(a[0], a[1]), -a[1]); } else M.copy(this.stage.placer.moved);
    M.decompose(P, Q, S);
    this.book.models = { [COPY]: { label: '', lights: structuredClone(lightsNow()) } };
    this.book.entities = [{ id: COPY, model: COPY, at_m: mapOf(P), turn_deg: -(YXZ.setFromQuaternion(Q, 'YXZ').y * 180) / Math.PI, scale: [S.x, S.z, S.y], changes: {} }];
    if (this.picked && !this.get()) this.picked = '';
    if (this.world) host().localLights?.setPlaced('model', this.book.defs());
    else {
      // (in the game's metres from the model's foot, where a lamp has its own size)
      const { book } = this, own = book.models[COPY].lights, e = book.entities[0], at = e.at_m, k = 1 / this.size;
      book.models[COPY].lights = moved(own, k, 0);
      e.at_m = [at[0] * k, at[1] * k, (at[2] + this.up) * k];
      this.lamps?.set(book.defs());
      book.models[COPY].lights = own; e.at_m = at;
    }
    this.heard?.();
  }
  get(): LightDoc | null { return this.picked ? this.book.get(`${COPY}/${this.picked}`) : null; }

  /** what a change made of them, in the document: `key` again within a second, or in one drag, is one undo step */
  private keep(label: string, key: string): void {
    const s = useModel.getState(), t = performance.now(), lights = structuredClone(this.book.models[COPY].lights), next: Doc = { ...s.doc!, meta: { ...s.doc!.meta, lights } };
    if (key && key === this.last && (this.dragging || t - this.at < 1000) && s.past.length) useModel.setState({ doc: next }); else s.commit(label, next);
    this.last = key; this.at = t;
    this.sync();
    clearTimeout(this.settling);
    this.settling = window.setTimeout(() => this.settle(), 250);
  }
  private wrote(w: Wrote): Wrote { const t = [...w.refused, ...w.adjusted]; if (t.length) useModel.getState().say(t.join(' · ')); return w; }
  edit(p: Partial<LightDoc>): void {
    const was = this.get();
    if (!was) return;
    if (this.wrote(this.book.set([{ id: `${COPY}/${this.picked}`, ...p }], { on: 'model' })).ok) { this.stand(p, was); this.keep('Light', `${this.picked}|${Object.keys(p)}`); }
  }
  /** its pole's foot on the ground its copies stand on, in the game's metres (the book has only the model's own frame, in the picture's units) */
  private stand(p: Partial<LightDoc>, was: LightDoc): void {
    const l = this.get();
    if (!l || p.mount_m !== undefined || !stands(l) || !['at_m', 'down_deg', 'mount', 'lamp', 'kind'].some((f) => f in p)) return;
    const up = (o: LightDoc): LightDoc => ({ ...o, at_m: [0, 0, (o.at_m[2] - this.book.entities[0].at_m[2] + this.up) / this.size] });
    this.book.models[COPY].lights.find((x) => x.id === this.picked)!.mount_m = poleTo(up(l), footing(up(was), 0, 0));
  }
  add(kind: string, at: { point: THREE.Vector3; normal: THREE.Vector3 }): void {
    // (added at its foot, then put where it was clicked, turned as the view has the model)
    const w = this.wrote(this.book.addToModel(COPY, '', [{ kind, at_m: [0, 0, 0] }]));
    if (!w.ok) return;
    this.picked = w.ids[0];
    // (how far a lamp stands off a wall is in the game's metres)
    const spot = spotFor(kind, { point: at.point.clone().divideScalar(this.size), normal: at.normal });
    this.wrote(this.book.set([{ id: `${COPY}/${this.picked}`, ...spot, at_m: spot.at_m.map((v) => v * this.size) as Vec3 }], { on: 'model' }));
    this.keep('Add a light', '');
  }
  remove(): void { this.book.removeFromModel(COPY, [this.picked]); this.keep('Delete light', ''); }
  copy(): void {
    const l = this.book.models[COPY].lights.find((x) => x.id === this.picked);
    if (!l) return;
    const { id: _, fixed: _f, ...o } = structuredClone(l), w = this.book.addToModel(COPY, '', [{ ...o, at_m: [o.at_m[0] + 0.5 * this.size, o.at_m[1], o.at_m[2]] }]);
    if (this.wrote(w).ok) { this.picked = w.ids[0]; this.keep('Duplicate light', ''); }
  }
  /** what those that moved are fixed to: the model's nearest face within a hand, found in the file's own axes */
  private settle(): void {
    if (this.dragging) return;
    const { doc } = useModel.getState(), { k } = frameOf(this.open, doc!), reach = 0.35 / k, list = structuredClone(lightsNow());
    let any = false;
    for (const l of list) {
      const x = l.at_m, was = l.fixed;
      if (l.stop !== 'auto' || (was && Math.hypot(was[4] - x[0], was[5] - x[1], was[6] - x[2]) < 0.005)) continue;
      let best: number[] | null = null, d = Infinity;
      for (const key of doc!.order) {
        const o = doc!.objs[key];
        if (o.inst) continue;
        const m = meshOf(o), h = nearest_face(m.pos as Float32Array, m.idx as Uint32Array, x[0], x[2], -x[1], reach), at = h.length ? Math.hypot(h[0] - x[0], h[1] - x[2], h[2] + x[1]) : Infinity;
        if (at < d) { d = at; best = [...h]; }
      }
      if (best) { const n = [best[3], -best[5], best[4]]; l.fixed = [n[0], n[1], n[2], n[0] * best[0] - n[1] * best[2] + n[2] * best[1] - 0.02 / k, ...x].map((v) => +v.toFixed(5)) as Fixed; any = true; } else if (was) { delete l.fixed; any = true; }
    }
    if (!any) return;
    // (no undo step of its own: it belongs to the move)
    const s = useModel.getState();
    useModel.setState({ doc: { ...s.doc!, meta: { ...s.doc!.meta, lights: list } } });
    this.sync();
  }

  // ---- the badges and the handles
  private get rect(): { x: number; y: number; w: number; h: number } { if (this.world) return viewRect; const r = this.stage.v.dom.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
  private under(x: number, y: number): { point: THREE.Vector3; normal: THREE.Vector3 } | null {
    const s = this.stage.surfaceAt(x, y);
    if (!s) return null;
    const F = this.stage.frameOf(s.key, s.at), { doc } = useModel.getState(), at = s.at, m = meshOf(doc!.objs[s.key]);
    const f = nearest_face(m.pos as Float32Array, m.idx as Uint32Array, at.x, at.y, at.z, 0.05), n = new THREE.Vector3(f[3] ?? 0, f[4] ?? 1, f[5] ?? 0).transformDirection(F), point = at.clone().applyMatrix4(F);
    if (n.dot(this.stage.v.camera.getWorldPosition(new THREE.Vector3()).sub(point)) < 0) n.negate();
    return { point, normal: n };
  }
  mount(parent: HTMLElement): void {
    const self = this, long = (l: LightDoc): LightDoc => (this.size === 1 ? l : { ...l, reach_m: l.reach_m * this.size, length_m: l.length_m * this.size, height_m: l.height_m * this.size });
    const view: LightView = {
      get camera() { return self.stage.v.camera; }, get width() { return self.stage.v.size().w; }, get height() { return self.stage.v.size().h; },
      edit: (p) => { const o = { ...p }; for (const k of ['reach_m', 'length_m', 'height_m'] as const) if (o[k] !== undefined) o[k] = o[k]! / this.size; this.edit(o); },
      hit: () => (this.over ? this.under(this.over.x, this.over.y)?.point ?? null : null),
      reachTo: (p, f) => (f.y < -0.05 ? Math.min(20, Math.max(0.5, p.y / -f.y)) : 3) * this.size,
      plane: (l) => this.book.plane(l),
    };
    this.over = new LightOver(parent, {
      view, rect: () => this.rect, lights: () => this.book.all().map(long), picked: () => (this.picked ? [`${COPY}/${this.picked}`] : []), off: (l) => l.hidden, move: true, live: () => !this.placing,
      pick: (id) => { this.picked = id.split('/')[1]; this.last = ''; this.heard?.(); },
      hold: (on) => { this.dragging = on; this.last = ''; if (!on) this.settle(); },
    });
    addEventListener('pointerdown', this.press, true);
    addEventListener('keydown', this.key, true);
  }
  unmount(): void { this.over?.dispose(); this.over = null; removeEventListener('pointerdown', this.press, true); removeEventListener('keydown', this.key, true); }
  dispose(): void { this.unmount(); this.lamps?.dispose(); this.lamps = null; clearTimeout(this.settling); if (this.world) host().localLights?.setPlaced('model', null); }
  /** armed, the next click on the model puts the light there */
  private readonly press = (e: PointerEvent): void => {
    if (!this.placing || e.button || e.target !== this.stage.v.dom) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const r = this.rect, h = this.under(e.clientX - r.x, e.clientY - r.y);
    if (!h) { useModel.getState().say('Click on the model: the light is fixed to the face there'); return; }
    this.placing = false;
    this.add(this.kind, h);
  };
  private readonly key = (e: KeyboardEvent): void => { if (this.placing && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.placing = false; this.heard?.(); } };
}

/** the model in the game: its lights light what is round it there, in place of its copy's */
export function useModelLights(open: ModelOpen, stage: ModelStage | null): ModelLights | null {
  const doc = useModel((s) => s.doc), on = open.kind !== 'host' && !!stage && !!doc && !!maybeHost();
  const it = useMemo(() => (on ? new ModelLights(stage!, open) : null), [on, stage, open]);
  useEffect(() => {
    if (!it) return;
    const copy = it.world ? (open.kind === 'landmark' ? idOf(open) : open.spot?.place?.slice(6) ?? '') : '';
    if (copy) host().lights.hold(copy);
    it.show();
    return () => { it.dispose(); if (copy) host().lights.hold(''); };
  }, [it, open]);
  useEffect(() => { it?.sync(); }, [it, doc]);
  return it;
}

// ------------------------------------------------------------------ the tab
export function LightsTab({ it, open }: { it: ModelLights | null; open: ModelOpen }) {
  const [, again] = useState(0), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!it) return;
    it.heard = () => again((n) => n + 1);
    it.mount(document.querySelector<HTMLElement>('.mdl-win .mdl-view') ?? document.body);
    // (the studio draws when asked, the game every frame: the badges follow either)
    let id = 0;
    const each = (): void => { it.over?.frame(); id = requestAnimationFrame(each); }, stop = it.world ? onFrame(() => it.over?.frame()) : null;
    if (!stop) each();
    return () => { stop?.(); cancelAnimationFrame(id); it.heard = null; it.placing = false; it.unmount(); };
  }, [it]);
  if (!it) return <Panel body items={[note('Its lights open with the model.')]} />;
  const lights = it.book.all(), l = it.get(), lid = open.kind === 'landmark' ? open.id : '', shut = lid && LAMPED.test(lid) && !host().lights.book.models[LANDMARK + lid] && !lights.length;
  const span = (v: number): [number, number, number] => [Math.floor(v / 20) * 20 - 20, Math.floor(v / 20) * 20 + 40, 0.01];
  const items: Items = [
    group('Its lights', [
      shut ? note('Its lamps are as its script hung them. Taken in hand, each can be changed.', { inline: true }) : false,
      shut ? button('Take its lamps in hand', () => void host().lights.own(lid).then(() => it.sync())) : false,
      custom('list', () => <div className="li-list" role="listbox" aria-label="The model's lights" ref={box}>{lights.map((x) => { const id = x.id.split('/')[1];
        return <button key={id} type="button" role="option" aria-selected={id === it.picked} className={id === it.picked ? 'on' : x.hidden ? 'off' : ''} onClick={() => { it.picked = id; again((n) => n + 1); }}>
          <span><i style={{ background: badgeOf(x) }} />{x.name}</span><span>{x.lumens.toLocaleString()} lm</span></button>; })}</div>),
      select('Add', it.kind, KIND_OPTIONS, (v) => { it.kind = v; again((n) => n + 1); }),
      button(it.placing ? 'Click on the model… (Esc: not now)' : 'Place it on the model', () => { it.placing = !it.placing; again((n) => n + 1); }, { active: it.placing }),
      note(it.world ? 'Save gives them to every copy of the model.' : 'Save gives them to every copy of the model. To see what they light, show the model in the game, at night.', { inline: true }),
    ], { tone: 'plain', key: 'model-lights' }),
    l && group(l.name, [
      select('Kind', l.kind, KIND_OPTIONS, (kind) => it.edit({ kind })),
      ...lightSections(l, { edit: (p) => it.edit(p), own: new Set(), candela: (x) => maybeHost()?.localLights?.candela(TYPES.indexOf(x.type), x.lumens, x.beam_full_deg, x.beam_gone_deg) ?? 0, place: l.at_m.map(span) },
        it.book.plane(l) ? 'the model: its light stops there' : 'nothing of the model within 35 cm'),
      buttons(button('Duplicate', () => it.copy()), button('Delete', () => it.remove())),
    ], { tone: 'plain', key: 'model-light' }),
  ];
  return <Panel body items={items} />;
}
