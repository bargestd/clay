// The city's own selling points, one at a time (Kobina, 19 Dec 2026: "make items placeable manually and/or editable"):
// the umbrella stands, tables, booths, kiosks and containers the pipeline stands along the streets (public/data/v1/
// stands.bin, pipeline/accra_pipeline/trade.py). There are tens of thousands, so as with the bins
// (src/editor/modules/cityBins.tsx) one becomes an entity only when it is clicked, or when its block's "Selling points" row
// is opened (the ones taken out are listed there too). What is changed is kept in world.json `stands` by what the city
// stands there and where (src/render/gameProps.ts standKey), only what differs, and laid over the city's records in
// wasm/accra-trade: nothing is generated again.
// Move (M) moves it on the ground and the ring turns it, Stretch (S) sizes it, Delete or the eye takes it out (undo, or the
// eye on its row, brings it back); Properties (src/editor/panels/cityStand.tsx) has what it sells, its colours, what is
// left on it, its age and its hours.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { addBlockGroup, blockGroupList } from '../extensions';
import { standEdits, standKey, TRADE_KINDS } from '../../render/gameProps';
import type { StandEdit, TradeSet } from '../../data/worldEdits';
import type { TradeHit } from '../../render/trade';
import { keepShown } from '../shown';

const isStand = (e: EntityBase) => e.kind === 'citystand';
const turn = (deg: number) => ((deg % 360) + 360) % 360;
const hdOf = (rotationY: number) => turn((-rotationY * 180) / Math.PI);
const apart = (a: number, b: number) => Math.abs(turn(a - b + 180) - 180);
const trade = () => host().streetBits.trade;
const edits = () => host().worldEdits.data.stands;
const ground = (x: number, y: number) => host().terrain.drawnAt(x, y);
/** a raised footway over the ground (src/gen/roadKinds.ts SIDEWALK_UP) */
const RAISED = 0.13;

const blockAt = (x: number, y: number): string => {
  const f = host().frame;
  return `${Math.floor((x - f.detail[0]) / f.chunk)},${Math.floor((y - f.detail[1]) / f.chunk)}`;
};

/** what it sells now: its recipe's id */
export const recipeOf = (e: EntityBase): string => String(e.data.recipe || e.data.was);

/** one of the city's (its record's index) as an entity */
function standEntity(i: number): EntityBase | null {
  const r = trade()?.record(i), k = r && TRADE_KINDS[r[0]];
  if (!r || !k) return null;
  const key = standKey(k.id, r[1], r[2], r[3]), e = edits()?.[key] ?? {}, moved = e.x !== undefined && e.y !== undefined;
  const x = e.x ?? r[1], y = e.y ?? r[2], hd = e.hd ?? turn((r[4] * 180) / Math.PI), s = e.size ?? 1, row = `block:${blockAt(r[1], r[2])}:stands`;
  return entity({
    id: `stand:${key}`, name: TRADE_KINDS.find((q) => q.id === e.recipe)?.name ?? k.name, kind: 'citystand', parentId: useEditor.getState().entities[row] ? row : null,
    position: [x, (Number.isFinite(r[3]) ? r[3] : ground(x, y) + (!moved && r[12] & 2 ? RAISED : 0)) + (e.lift ?? 0), -y], rotation: [0, (-hd * Math.PI) / 180, 0], scale: [s, s, s], visible: !e.hidden,
    data: { key, index: i, was: k.id, recipe: e.recipe ?? '', bx: r[1], by: r[2], up: !!(r[12] & 2), ...(Number.isFinite(r[3]) ? { floor: r[3] } : {}), seed: r[5], look: [r[6], r[7], r[8]], baseStock: r[10], baseAge: r[11], baseHd: turn((r[4] * 180) / Math.PI), lift: e.lift ?? 0,
      colour: e.colour ?? '', ...(e.trade ? { trade: e.trade } : {}) },
  });
}

/** what differs from the city's, of one as its entity has it (at `at`, while the gizmo drags) */
function editOf(e: EntityBase, at?: THREE.Object3D): StandEdit {
  const d = e.data, w = worldOf(e), out: StandEdit = {};
  const x = at ? at.position.x : w.x, y = -(at ? at.position.z : w.z), hd = hdOf(at ? at.rotation.y : w.rotationY), k = at ? at.scale.x : e.scale[0];
  if (!shown(e)) out.hidden = true;
  if (Math.abs(x - Number(d.bx)) > 0.02 || Math.abs(y - Number(d.by)) > 0.02) { out.x = +x.toFixed(2); out.y = +y.toFixed(2); }
  if (apart(hd, Number(d.baseHd)) > 0.5) out.hd = +hd.toFixed(1);
  if (Math.abs(Number(d.lift ?? 0)) > 0.005) out.lift = +Number(d.lift).toFixed(2);
  if (Math.abs(k - 1) > 0.005) out.size = +k.toFixed(3);
  if (d.recipe && d.recipe !== d.was) out.recipe = String(d.recipe);
  if (d.colour) out.colour = String(d.colour);
  const t = Object.fromEntries(Object.entries((d.trade ?? {}) as TradeSet).filter(([, v]) => v !== undefined));
  if (Object.keys(t).length) out.trade = t;
  return out;
}

/** all of them to the renderer, which has the city's own records to lay them over */
const send = (all: Record<string, StandEdit> | undefined) => trade()?.setEdits(standEdits(all, trade()!, ground));

/** one's edit kept (none: as the city has it) and the game's made the same */
function put(key: string, e: StandEdit | null): void {
  const data = host().worldEdits.data, was = data.stands?.[key], none = !e || !Object.keys(e).length;
  if (none ? !was : JSON.stringify(was) === JSON.stringify(e)) { send(data.stands); return; }
  const all = { ...data.stands };
  if (none) delete all[key]; else all[key] = e;
  host().worldEdits.set('stands', Object.keys(all).length ? all : undefined);
  send(host().worldEdits.data.stands);
}

/** as the city has it: its edit dropped and its row taken out (a click picks it afresh) */
export function standBack(e: EntityBase): void {
  useEditor.getState().pushHistory(`${e.name} as the city has it`);
  put(String(e.data.key), null);
  teardown.on = true;
  try { useEditor.setState((st) => { const { [e.id]: _, ...entities } = st.entities; return { entities, selectedIds: st.selectedIds.filter((i) => i !== e.id) }; }); }
  finally { teardown.on = false; }
}
/** whether it differs from the city's */
export const standEdited = (e: EntityBase): boolean => !!edits()?.[String(e.data.key)];

/** the ground changed (sculpting): every stand stands on it again */
export function standsGroundChanged(): void { trade()?.unground(); if (edits()) send(edits()); }

/** rows for what the city has, outside any step (src/editor/shown.ts) */
function show(list: EntityBase[]): void {
  useEditor.setState((st) => ({ entities: { ...st.entities, ...Object.fromEntries(list.map((e) => [e.id, e])) } }));
  keepShown(list);
}

function expand(block: string): void {
  const s = useEditor.getState(), f = host().frame, t = trade();
  const [i, j] = block.split(',').map(Number), x = f.detail[0] + i * f.chunk, y = f.detail[1] + j * f.chunk;
  const add = [...(t?.within(x, y, x + f.chunk, y + f.chunk) ?? [])].map(standEntity).filter((e): e is EntityBase => !!e && !s.entities[e.id]);
  if (!add.length) s.setStatus(`No selling points in block ${block}`); else show(add);
}

function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const h = trade()?.pick(probe.ray);
  // (a placed one is the asset library's: src/editor/modules/placedAssets.tsx)
  if (!h || h.own < 0) return null;
  // (behind a wall or a building: the surface the pointer is on is nearer)
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (p && probe.ray.origin.distanceTo(p) < h.distance - 1) return null;
  const r = trade()!.record(h.own), k = r && TRADE_KINDS[r[0]];
  return k ? { entityId: `stand:${standKey(k.id, r[1], r[2], r[3])}`, kind: 'citystand', subject: h, specificity: MENU_HIT.BODY + 2, distance: h.distance } : null;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

export function cityStandsModule(): AccraModule {
  return {
    id: 'citystands',
    title: 'Selling points',
    kind: 'citystand',
    seed() {
      if (!blockGroupList().some((g) => g.key === 'stands')) addBlockGroup({ key: 'stands', title: 'Selling points', expand });
      return [];
    },
    apply(e) {
      if (!isStand(e)) return;
      const r = editOf(e), d = e.data, w = worldOf(e);
      // (on a bar's floor it stays at the floor's height, wherever it is moved to on it)
      const want = (d.floor !== undefined ? Number(d.floor) : ground(w.x, -w.z) + (r.x === undefined && d.up ? RAISED : 0)) + Number(d.lift ?? 0);
      if (Math.abs(w.y - want) > 0.01) queueMicrotask(() => {
        const cur = useEditor.getState().entities[e.id];
        if (cur) useEditor.getState().updateEntity(e.id, { position: [cur.position[0], cur.position[1] + want - w.y, cur.position[2]] });
      });
      put(String(d.key), r);
    },
    removed(e) {
      // (the city's: taken out, as a bin is)
      if (isStand(e) && !teardown.on) put(String(e.data.key), { ...editOf(e), hidden: true });
    },
    gizmo: (e) => (isStand(e) && !lockedNow(e) ? { translate: true, rotate: true, scale: true, planar: true, turn: true } : null),
    preview(e, o) {
      if (isStand(e)) send({ ...edits(), [String(e.data.key)]: editOf(e, o) });
    },
    bounds(e, out) {
      const k = isStand(e) && TRADE_KINDS.find((q) => q.id === recipeOf(e));
      if (!k) return false;
      const w = worldOf(e), [x, y, z, l, h, b] = k.box;
      out.min.set(x - l / 2, y - h / 2, z - b / 2);
      out.max.set(x + l / 2, y + h / 2, z + b / 2);
      out.applyMatrix4(M.compose(new THREE.Vector3(w.x, w.y, w.z), Q.setFromAxisAngle(UP, w.rotationY), new THREE.Vector3().setScalar(e.scale[0])));
      return true;
    },
    materialise(hit) { const e = hit.subject ? standEntity((hit.subject as TradeHit).own) : null; if (e) show([e]); },
    canReparent: (e, parent) => !!parent && parent.id === e.parentId,
    contextMenu: { hitTest, provider: () => null },
  };
}
