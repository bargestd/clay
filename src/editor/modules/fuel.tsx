// The fuel stations (src/fuel; Kobina, 15 Oct 2026: "most of these fuel stations are not positioned right. I want to be able to fix that by hand"; 1 Jan 2027: "not very
// editable ... the ground is not editable ... the marts are not editable"). Not in Layers (six hundred and more): a station is picked with a click on any part of it, or chosen in Fly-to,
// and only then becomes entities: the station (its canopy and islands) and, filed under it, its road sign, its entry and exit signs, its shop, its ground and the lowered kerbs by the
// road, each picked on its own. Move (M) and Turn (R) the station and everything goes with it; move or turn a part alone; drag the ground's nodes; the rest is in Properties
// (src/editor/panels/fuel.tsx). Any part can be hidden, deleted or added. Each change is saved as the station's edit (public/edits/world.json `fuel`: only what differs from its row), sent
// to the workers, and the chunks it reaches are generated again (src/editor/regen.ts regenRect). Where its parts are, for the click and the outline, is asked of the layout they are drawn
// from (wasm/accra-fuel boxes.rs).
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { decomposeFrames } from '@sculptor/state/sceneGraph';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { EDITOR_LINE, FatLine } from '../fatLine';
import { host } from '../host';
import { definePath } from '../pathKind';
import type { Pt } from '../draw';
import { pickPoint } from '../pick';
import { cityShown } from './cityLayers';
import { regenRect } from '../regen';
import type { PaveLook } from '../../data/worldEdits';
import type { Company } from '../../fuel/atlas';
import { stationAsIs } from '../../fuel/index';
import { stationName } from '../../fuel/names';
import { isAcross, isArch, stationRows, wearOf } from '../../fuel/row';
import { STATIONS } from '../../fuel/stations.gen';
import type { FuelEdit, Part, ShopKind, StationRow } from '../../fuel/types';
import { yardReady } from '../../services/model';
import { station_boxes, StationPick } from '../../services/wasm/accra_yard.js';
import type { LayerKind } from '../../workers/protocol';
import { keepShown } from '../shown';

const BY_ID = new Map(STATIONS.map((s) => [s.id, s]));
export const SID = (sid: string) => `fuel:${sid}`;
export const TID = (sid: string) => `fuel:${sid}:totem`;
export const SHOP = (sid: string) => `fuel:${sid}:shop`;
export const LAND = (sid: string) => `fuel:${sid}:ground`;
const EID = (sid: string, k: number) => `fuel:${sid}:sign${k}`, KID = (sid: string, k: number) => `fuel:${sid}:kerb${k}`;
/** what a box of wasm/accra-fuel boxes.rs is (`Part`), by the entity it picks */
const PICKS = [(s: string) => SID(s), (s: string) => TID(s), EID, (s: string) => SHOP(s)];
/** the layers a station is in: its structure, its small parts, the roofs and walls round it, the kiosks by the road; and with its ground or a lowered kerb changed, the roads */
const LAYERS: LayerKind[] = ['buildings', 'opens', 'hdetail', 'bdetail', 'rparts', 'walls', 'detail', 'collide'], LAID: LayerKind[] = [...LAYERS, 'roads'];
const deg = (r: number) => (r * 180) / Math.PI, rad = (d: number) => (d * Math.PI) / 180;
const norm360 = (d: number) => ((d % 360) + 360) % 360;

const edits = (): Readonly<Record<string, FuelEdit>> => host().worldEdits.data.fuel ?? {};
const setEdit = (sid: string, ed: FuelEdit | undefined): void => host().worldEdits.put('fuel', sid, ed);
/** the station as the data and the overrides have it (what an edit is measured against) */
export const baseOf = (sid: string): StationRow => stationAsIs(BY_ID.get(sid)!, undefined);
/** the station as it stands now, with its saved edit */
const asIs = (sid: string): StationRow => stationAsIs(BY_ID.get(sid)!, edits()[sid]);

const nameOf = stationName;

/** stations made into entities this session, and how many signs and kerbs each has had: for them, a part missing from the scene graph was deleted */
const made = new Map<string, { e: number; k: number }>();
/** entities just put in the scene graph as the data has them: their first `apply` writes nothing */
const quiet = new Set<string>();

// ------------------------------------------------------------------ entities
const frameOfPoint = (x: number, y: number, bearing: number) => ({ x, y: host().terrain.heightAt(x, y), z: -y, rotationY: rad(90 - bearing) });
type Spot = ReturnType<typeof frameOfPoint>;
/** the icon of each part, where Properties and the bar name what is picked */
const ICON: Record<string, string> = { totem: 'g:sign', sign: 'g:sign', shop: 'fr.block', ground: 'fr.cells', kerb: 'sc.line' };
const childAt = (sid: string, from: Spot, id: string, name: string, x: number, y: number, bearing: number, data: Record<string, unknown>): EntityBase => {
  const l = decomposeFrames(from, frameOfPoint(x, y, bearing));
  return entity({ id, name, kind: 'fuel', parentId: SID(sid), position: [l.x, l.y, l.z], rotation: [0, l.rotationY, 0], data: { sid, offLayers: true, icon: ICON[String(data.part)], ...data } });
};
type Ground = NonNullable<StationRow['g']>;
type Kerb = NonNullable<StationRow['k']>[number];
/** the ground's entity: at the middle of its outline, which it holds about itself (so moving the station takes it along) */
function groundEntity(sid: string, from: Spot, g: Ground): EntityBase {
  const cx = g.ring.reduce((a, p) => a + p[0], 0) / g.ring.length, cy = g.ring.reduce((a, p) => a + p[1], 0) / g.ring.length;
  return childAt(sid, from, LAND(sid), 'Forecourt', cx, cy, 90, { part: 'ground', mat: g.m, pave: g.pave ?? null, local: g.ring.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]) });
}
const signEntity = (sid: string, from: Spot, k: number, [x, y, f, kind]: readonly number[]) => childAt(sid, from, EID(sid, k), kind ? 'Exit sign' : 'Entry sign', x, y, f, { part: 'sign', k, kind });
const kerbEntity = (sid: string, from: Spot, k: number, [x, y, hd, len, depth]: Kerb) => childAt(sid, from, KID(sid, k), 'Lowered kerb', x, y, hd, { part: 'kerb', k, len, depth });
const shopEntity = (sid: string, from: Spot, [what, x, y, h, w, d]: NonNullable<StationRow['s']>) => childAt(sid, from, SHOP(sid), 'Shop', x, y, h, { part: 'shop', what, w, d });
const totemEntity = (sid: string, from: Spot, [x, y, f, high]: NonNullable<StationRow['t']>) => childAt(sid, from, TID(sid), 'Road sign', x, y, f, { part: 'totem', high: high ?? 0 });

/** a station's entities (the station and its parts) as it stands now; filed under the station, out of Layers */
function stationEntities(sid: string): EntityBase[] {
  const s = asIs(sid), sf = frameOfPoint(s.x, s.y, s.h);
  const out: EntityBase[] = [entity({
    id: SID(sid), name: nameOf(s), kind: 'fuel', visible: !s.hidden, position: [sf.x, sf.y, sf.z], rotation: [0, sf.rotationY, 0],
    data: { part: 'station', sid, offLayers: true, icon: 'fr.fuel', b: s.b, L: s.L, D: s.D, H: s.H, rows: s.i?.[0] ?? 1, per: s.i?.[1] ?? 1, pumps: s.p ?? 0, across: isAcross(s), arch: isArch(s), wear: wearOf(s), no: s.no ?? [], keep: edits()[sid]?.keep === true },
  })];
  if (s.t) out.push(totemEntity(sid, sf, s.t));
  (s.e ?? []).forEach((g, k) => out.push(signEntity(sid, sf, k, g)));
  if (s.s) out.push(shopEntity(sid, sf, s.s));
  if (s.g) out.push(groundEntity(sid, sf, s.g));
  (s.k ?? []).forEach((g, k) => out.push(kerbEntity(sid, sf, k, g)));
  made.set(sid, { e: (s.e ?? []).length, k: (s.k ?? []).length });
  return out;
}

/** put a station into the scene graph (no history step) if it is not there yet */
function materialiseStation(sid: string): void {
  if (!BY_ID.has(sid) || useEditor.getState().entities[SID(sid)]) return;
  const list = stationEntities(sid);
  for (const e of list) quiet.add(e.id);
  useEditor.setState((st) => ({ entities: { ...st.entities, ...Object.fromEntries(list.map((e) => [e.id, e])) } }));
  keepShown(list);
}

/** Fly-to chose a station: into the scene graph and selected */
export function selectFuelStation(sid: string): void {
  materialiseStation(sid);
  if (useEditor.getState().entities[SID(sid)]) useEditor.getState().select([SID(sid)]);
}

// ------------------------------------------------------------------ the row the entities say, and its edit
const bearingOf = (rotationY: number) => norm360(90 - deg(rotationY));
/** the ground's outline where it lies now (local metres) */
function ringNow(e: EntityBase, at?: { x: number; z: number; rotationY: number }): Pt[] {
  const w = at ?? worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return (e.data.local as Pt[]).map(([x, y]) => [w.x + x * c - y * s, -w.z + x * s + y * c]);
}
/** the station's row from its entities: the station's placement and settings, its parts' places and theirs */
export function rowOf(sid: string): StationRow {
  const all = useEditor.getState().entities, st = all[SID(sid)], row: StationRow = { ...asIs(sid) };
  if (!st) return row;
  const w = worldOf(st), d = st.data;
  row.x = w.x; row.y = -w.z; row.h = bearingOf(w.rotationY); row.b = d.b as Company; row.L = Number(d.L); row.D = Number(d.D); row.H = Number(d.H);
  row.i = [Math.max(1, Math.round(Number(d.rows))), Math.max(1, Math.round(Number(d.per)))];
  row.p = Number(d.pumps) || undefined; row.a = d.across === true; row.f = d.arch ? 'arch' : 'flat'; row.w = Number(d.wear); row.no = d.no as Part[];
  if (shown(st)) delete row.hidden; else row.hidden = true;
  const n = made.get(sid); if (!n) return row;
  const at = (e: EntityBase): [number, number, number] => { const p = worldOf(e); return [p.x, -p.z, bearingOf(p.rotationY)]; };
  const is = (id: string) => { const e = all[id]; return e?.visible ? e : null; }, t = is(TID(sid)), s = is(SHOP(sid)), g = is(LAND(sid));
  if (t) row.t = [...at(t), ...(Number(t.data.high) > 0 ? [Number(t.data.high)] : [])] as StationRow['t']; else delete row.t;
  if (s) row.s = [s.data.what as ShopKind, ...at(s), Number(s.data.w), Number(s.data.d)]; else delete row.s;
  if (g) row.g = { m: Number(g.data.mat), ring: ringNow(g), ...(g.data.pave ? { pave: g.data.pave as PaveLook } : {}) }; else delete row.g;
  row.e = []; row.k = [];
  for (let k = 0; k < n.e; k++) { const e = is(EID(sid, k)); if (e) row.e.push([...at(e), Number(e.data.kind) ? 1 : 0]); }
  for (let k = 0; k < n.k; k++) { const e = is(KID(sid, k)); if (e) row.k.push([...at(e), Number(e.data.len), Number(e.data.depth)]); }
  return row;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** a place: to 10 cm, its way to a tenth of a degree, its own numbers after */
const spot = (p: readonly (number | undefined)[]) => p.map((v, i) => (i === 2 ? r1(norm360(v!)) : r1(v!)));
/** a row as it is saved, so that two that say the same are the same */
function told(s: StationRow) {
  return { t: s.t ? spot(s.t) : null, s: s.s ? [s.s[0], ...spot(s.s.slice(1) as number[])] : null, e: (s.e ?? []).map(spot), k: (s.k ?? []).map(spot),
    g: s.g ? { m: s.g.m, ring: s.g.ring.map((p) => p.map(r1)), ...(s.g.pave ? { pave: s.g.pave } : {}) } : null };
}

/** what a row says that its base does not */
function editOf(sid: string, row: StationRow, keep: boolean): FuelEdit {
  const b = baseOf(sid), out: FuelEdit = {}, now = told(row), was = told(b);
  if (row.b !== b.b) out.b = row.b;
  if (Math.abs(row.x - b.x) > 0.05 || Math.abs(row.y - b.y) > 0.05) { out.x = r1(row.x); out.y = r1(row.y); }
  if (Math.abs(((row.h - b.h + 540) % 360) - 180) > 0.05) out.h = r1(norm360(row.h));
  for (const k of ['L', 'D', 'H'] as const) if (Math.abs(row[k] - b[k]) > 0.01) out[k] = r1(row[k]);
  if (!same(row.i, b.i ?? [1, 1])) out.i = row.i;
  if ((row.p ?? 0) !== (b.p ?? 0)) out.p = row.p ?? 0;
  // (against what it would be with no word of it, in the company it is in now)
  if (isAcross(row) !== isAcross({ ...b, b: row.b })) out.a = row.a;
  if (isArch(row) !== isArch({ ...b, b: row.b })) out.f = row.f;
  if (Math.abs(wearOf(row) - wearOf(b)) > 0.004) out.w = Math.round(row.w! * 100) / 100;
  if (!same(row.no ?? [], b.no ?? [])) out.no = row.no;
  for (const k of ['t', 's', 'e', 'k', 'g'] as const) if (!same(now[k], was[k])) Object.assign(out, { [k]: now[k] });
  if (row.hidden) out.hidden = true;
  if (keep) out.keep = true;
  return out;
}

/** the area a station reaches (local metres) */
function reach(s: StationRow): [number, number, number, number] {
  const r = Math.max(s.L, s.D, 8) / 2 + 2, at = [[s.x - r, s.y - r], [s.x + r, s.y + r], ...(s.t ? [s.t] : []), ...(s.e ?? []), ...(s.k ?? []), ...(s.g?.ring ?? [])] as number[][];
  if (s.s) { const q = Math.hypot(s.s[4], s.s[5]) / 2; at.push([s.s[1] - q, s.s[2] - q], [s.s[1] + q, s.s[2] + q]); }
  return at.reduce<[number, number, number, number]>((a, [x, y]) => [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
}
/** what a station reached and reaches, made again. The walls cut round a forecourt reach 90 m, the kiosks kept off it as far: 100 m round both; the roads where its ground or a kerb changed */
function again(was: StationRow, now: StationRow): void {
  const a = reach(was), b = reach(now), m = 100, g = (s: StationRow) => (s.hidden ? null : [s.g, s.k]), box = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  regenRect(LAYERS, box[0] - m, box[1] - m, box[2] + m, box[3] + m);
  if (!same(g(was), g(now))) regenRect(LAID, box[0] - 4, box[1] - 4, box[2] + 4, box[3] + 4);
  pick = null;
}

/** the station's entities changed: its edit as they now say, and the chunks it reaches (before and after) again */
function write(sid: string): void {
  const before = asIs(sid), want = editOf(sid, rowOf(sid), useEditor.getState().entities[SID(sid)]?.data.keep === true);
  if (same(edits()[sid] ?? {}, want)) return;
  setEdit(sid, Object.keys(want).length ? want : undefined);
  again(before, asIs(sid));
}

// ------------------------------------------------------------------ picking
/** every station's parts as they stand, for the hit test (made again after an edit) */
let pick: { rows: StationRow[]; at: StationPick } | null = null, yardIn = false;
function picker() {
  if (!pick) {
    const rows = STATIONS.map((s) => stationAsIs(s, edits()[s.id])).filter((s) => !s.hidden), ring: number[] = [], ends = rows.map((s) => { for (const p of s.g?.ring ?? []) ring.push(p[0], p[1]); return ring.length; });
    pick = { rows, at: new StationPick(stationRows(rows), Float64Array.from(ring), Uint32Array.from(ends)) };
  }
  return pick;
}
const hitOf = (sid: string, entityId: string, distance: number): MenuHitCandidate => ({ entityId, kind: 'fuel', subject: { sid }, specificity: MENU_HIT.BODY, distance });
function fuelHit(probe: MenuProbe): MenuHitCandidate | null {
  // (a station is drawn with the buildings: not while the City's Buildings are hidden from the view)
  const h = host(); if (!yardIn || !(h.q.fuel || h.q.openNear > 0)) return null;
  const { rows, at } = picker(), { origin: o, direction: d } = probe.ray, near = cityShown('buildings') ? at.near(o.x, -o.z, d.x, -d.z) : [], of: number[] = [], ground: number[] = [];
  for (let k = 0; k < near.length; k += 3) { of.push(near[k]); ground.push(h.terrain.heightAt(near[k + 1], near[k + 2])); }
  const got = of.length ? at.hit(Float64Array.of(o.x, -o.z, o.y, d.x, -d.z, d.y), Uint32Array.from(of), Float64Array.from(ground)) : [];
  // (its ground and lowered kerbs: where the click meets the ground, unless a part stands before it)
  const p = cityShown('roads') ? pickPoint(probe.pointer.x, probe.pointer.y) : null, far = p ? o.distanceTo(p) : Infinity;
  if (got.length && got[3] <= far + 0.3) { const s = rows[got[0]]; return hitOf(s.id, PICKS[got[1]](s.id, got[2]), got[3]); }
  if (!p || p.y > h.terrain.heightAt(p.x, -p.z) + 0.6) return null;
  const on = at.ground(p.x, -p.z); if (on < 0) return null;
  return hitOf(rows[on].id, LAND(rows[on].id), far - 0.02);
}

// ------------------------------------------------------------------ the outline of the one being edited
let lines: FatLine | null = null;
const pts: number[] = [];

/** a box's edges (world), turned to `bearing`, from `y0` up to `y1` */
function boxEdges(x: number, y: number, bearing: number, w: number, d: number, y0: number, y1: number): void {
  const t = rad(bearing), ux = Math.sin(t), uy = Math.cos(t), vx = uy, vy = -ux;
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + ux * a * w / 2 + vx * b * d / 2, y + uy * a * w / 2 + vy * b * d / 2]);
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = c[k], [bx, by] = c[(k + 1) % 4];
    pts.push(ax, y0, -ay, bx, y0, -by, ax, y1, -ay, bx, y1, -by, ax, y0, -ay, ax, y1, -ay);
  }
}

/** the edges of a station, or of one part of it (`only`, as wasm/accra-fuel boxes.rs counts them; 'kerb': the lowered kerb `k`), onto `pts` */
function edges(s: StationRow, only?: number | 'kerb', k = 0): void {
  const t = host().terrain;
  if (only === 'kerb') { const q = s.k?.[k]; if (q) { const r = rad(q[2]), g = t.heightAt(q[0], q[1]); boxEdges(q[0] + Math.cos(r) * q[4] / 2, q[1] - Math.sin(r) * q[4] / 2, q[2], q[3], q[4], g + 0.05, g + 0.25); } }
  else {
    const b = station_boxes(stationRows([s]));
    for (let i = 0; i < b.length && pts.length < 512 * 6 - 72; i += 9) {
      if (only !== undefined && (b[i] !== only || (only === 2 && b[i + 1] !== k))) continue;
      const g = t.heightAt(b[i + 2], b[i + 3]); boxEdges(b[i + 2], b[i + 3], b[i + 4], b[i + 5], b[i + 6], g + Math.max(0.1, b[i + 7]), g + b[i + 8]);
    }
  }
}
/** the outline drawn: of one (null: none), or of all that is picked */
function drawOutline(...of: (Parameters<typeof edges> | null)[]): void {
  if (!lines) { lines = new FatLine(512, EDITOR_LINE.select, 2.5, 'editor_fuel'); host().overlay.add(lines.group); }
  pts.length = 0; if (yardIn) for (const a of of) if (a) edges(...a);
  lines.segments(pts, pts.length / 6);
  lines.visible = pts.length > 0;
}

/** which boxes a part's outline is of (undefined: all of the station's) */
const boxOf = (e: EntityBase): number | 'kerb' | undefined => ({ totem: 1, sign: 2, shop: 3, kerb: 'kerb' } as Record<string, number | 'kerb'>)[String(e.data.part)];
/** a sign's or a kerb's place among those shown, as its row lists them */
function among(e: EntityBase): number {
  const sid = String(e.data.sid), all = useEditor.getState().entities, id = e.data.part === 'kerb' ? KID : EID;
  let n = 0; for (let j = 0; j < Number(e.data.k ?? 0); j++) if (all[id(sid, j)]?.visible) n++; return n;
}

function redraw(): void {
  const s = useEditor.getState();
  // (the ground draws its own nodes)
  drawOutline(...(s.editing ? s.selectedIds : []).map((id) => s.entities[id]).filter((e) => e?.kind === 'fuel' && e.data.part !== 'ground').map((e): Parameters<typeof edges> => [rowOf(String(e.data.sid)), boxOf(e), among(e)]));
}

// ------------------------------------------------------------------ what Properties does (src/editor/panels/fuel.tsx)
export type Addable = 'totem' | 'entry' | 'exit' | 'shop' | 'ground' | 'kerb';
/** a part added where such a part goes: in front of the canopy on its road side (the side its road sign is on), the shop behind it, the ground round all of it */
export function addPart(sid: string, what: Addable): void {
  const s = rowOf(sid), st = useEditor.getState().entities[SID(sid)];
  if (!st) return;
  const t = rad(s.h), vx = Math.cos(t), vy = -Math.sin(t), ux = Math.sin(t), uy = Math.cos(t), L = Math.max(s.L, 8), D = Math.max(s.D, 6);
  const side = s.t && ((s.t[0] - s.x) * vx + (s.t[1] - s.y) * vy) < 0 ? -1 : 1, from = worldOf(st), n = made.get(sid) ?? { e: 0, k: 0 };
  const at = (u: number, v: number): [number, number] => [s.x + vx * v * side + ux * u, s.y + vy * v * side + uy * u], out = norm360(s.h + 90 * side), front = D / 2 + 6;
  let e: EntityBase;
  if (what === 'totem') e = totemEntity(sid, from, [...at(0, front), out]);
  else if (what === 'shop') {
    // (where the data has one, if it has, carried along with the station)
    const b = baseOf(sid), o = b.s, a = o && frameOfPoint(b.x, b.y, b.h), l = o && decomposeFrames(a!, frameOfPoint(o[1], o[2], o[3]));
    e = shopEntity(sid, from, o ?? ['glass', ...at(0, -(D / 2 + 8)), out, 10, 7]); if (l) { e.position = [l.x, l.y, l.z]; e.rotation = [0, l.rotationY, 0]; }
  }
  else if (what === 'kerb') { e = kerbEntity(sid, from, n.k, [...at(0, front + 2), norm360(s.h + (side > 0 ? 180 : 0)), 7, 2.1]); made.set(sid, { ...n, k: n.k + 1 }); }
  else if (what === 'ground') { const back = s.s ? 13 : 5; e = groundEntity(sid, from, { m: 3, ring: [at(-L / 2 - 5, front), at(L / 2 + 5, front), at(L / 2 + 5, -D / 2 - back), at(-L / 2 - 5, -D / 2 - back)] }); }
  else { const x = what === 'exit'; e = signEntity(sid, from, n.e, [...at((x ? 1 : -1) * (L / 2 + 1), front), out, x ? 1 : 0]); made.set(sid, { ...n, e: n.e + 1 }); }
  useEditor.getState().addEntity(e, true, `Add ${e.name.toLowerCase()}`);
}
/** a station's parts that are there now, for its pane: the entity and what it is called */
export function partsOf(sid: string): EntityBase[] {
  const all = useEditor.getState().entities, n = made.get(sid) ?? { e: 0, k: 0 };
  return [TID(sid), SHOP(sid), LAND(sid), ...Array.from({ length: n.e }, (_, k) => EID(sid, k)), ...Array.from({ length: n.k }, (_, k) => KID(sid, k))].map((id) => all[id]).filter(Boolean);
}

/** the station back as the data has it: its edit cleared, its entities made again */
export function reset(sid: string): void {
  const s = useEditor.getState(), before = asIs(sid);
  s.pushHistory(`Reset ${nameOf(before)}`);
  setEdit(sid, undefined);
  const ids = Object.keys(s.entities).filter((id) => id === SID(sid) || id.startsWith(`${SID(sid)}:`));
  teardown.on = true;
  try { useEditor.setState((st) => { const next = { ...st.entities }; for (const id of ids) delete next[id]; return { entities: next }; }); } finally { teardown.on = false; }
  made.delete(sid);
  selectFuelStation(sid);
  again(before, asIs(sid));
}

// One path kind (src/editor/pathKind.ts): a forecourt's outline. Its nodes are dragged, added, taken out and rounded as any surface's.
export const groundPath = definePath({
  kind: 'fuel', noun: ['forecourt', 'forecourts'], closed: true, is: (e) => e.kind === 'fuel' && e.data.part === 'ground', pts: (e) => ringNow(e),
  set(e, q) {
    const cur = useEditor.getState().entities[e.id]; if (!cur) return;
    const w = worldOf(cur), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
    useEditor.getState().updateEntity(e.id, { data: { ...cur.data, local: q.map(([x, y]) => { const a = x - w.x, b = y + w.z; return [+(a * c + b * s).toFixed(3), +(b * c - a * s).toFixed(3)]; }) } });
  },
  duplicable: () => false,
  off: { merge: 'each station has one ground', draw: 'added from the station\'s Properties', back: 'Reset in the station\'s Properties puts all of it back', copy: 'each station has one ground' },
});

// ------------------------------------------------------------------ the module
export function fuelModule(): AccraModule {
  void yardReady.then(() => { yardIn = true; });
  return {
    id: 'fuel',
    title: 'Fuel stations',
    kind: 'fuel',
    apply(e) {
      if (quiet.delete(e.id)) { redraw(); return; }
      write(String(e.data.sid));
      redraw();
    },
    removed(e) {
      if (teardown.on) return;
      const sid = String(e.data.sid);
      if (e.data.part === 'station') {
        // deleting a station hides it (undo brings it back); what was filed under it goes with it
        const before = asIs(sid);
        setEdit(sid, { ...edits()[sid], hidden: true });
        made.delete(sid);
        again(before, asIs(sid));
        drawOutline(null);
        return;
      }
      if (!useEditor.getState().entities[SID(sid)]) return;
      write(sid);
      redraw();
    },
    ...groundPath.hooks,
    // (each part in its own box, turned as it is turned)
    ownOutline: () => true,
    gizmo: () => ({ translate: true, rotate: true, planar: true }),
    duplicable: () => false,
    canReparent: () => false,
    preview(e, o) {
      // the outline follows the gizmo: the station and what is filed under it, or the part alone
      const sid = String(e.data.sid), row = rowOf(sid), part = String(e.data.part);
      if (part === 'ground') return;
      if (part === 'station') {
        const w = worldOf(e), dth = o.rotation.y - w.rotationY, c = Math.cos(dth), sn = Math.sin(dth), nx = o.position.x, ny = -o.position.z;
        // (about the old centre, three.js's turn: counter-clockwise seen from above; then to the new one)
        const move = (x: number, y: number, h: number): [number, number, number] => { const dx = x - row.x, dy = y - row.y; return [nx + dx * c - dy * sn, ny + dx * sn + dy * c, norm360(h - deg(dth))]; };
        if (row.t) row.t = [...move(row.t[0], row.t[1], row.t[2]), row.t[3]];
        if (row.s) row.s = [row.s[0], ...move(row.s[1], row.s[2], row.s[3]), row.s[4], row.s[5]];
        row.e = (row.e ?? []).map(([x, y, h, k]) => [...move(x, y, h), k]);
        row.x = nx; row.y = ny; row.h = norm360(row.h - deg(dth));
        drawOutline([row]); return;
      }
      const p: [number, number, number] = [o.position.x, -o.position.z, bearingOf(o.rotation.y)], k = among(e);
      if (part === 'totem') row.t = [...p, row.t?.[3]]; else if (part === 'shop' && row.s) row.s = [row.s[0], ...p, row.s[4], row.s[5]];
      else if (part === 'sign' && row.e?.[k]) row.e[k] = [...p, row.e[k][3]]; else if (part === 'kerb' && row.k?.[k]) row.k[k] = [...p, row.k[k][3], row.k[k][4]];
      drawOutline([row, boxOf(e), k]);
    },
    bounds(e, out) {
      const t = host().terrain, s = rowOf(String(e.data.sid)), part = String(e.data.part), w = worldOf(e);
      const [r, h] = part === 'station' ? [Math.max(s.L, s.D, 8) / 2 + 2, s.H + 2] : part === 'totem' ? [3, 8] : part === 'shop' ? [Math.hypot(Number(e.data.w), Number(e.data.d)) / 2, 4] : part === 'kerb' ? [4, 1] : [2, 3];
      if (part === 'ground') { out.makeEmpty(); for (const [x, y] of ringNow(e)) { const g = t.heightAt(x, y); out.expandByPoint(new THREE.Vector3(x, g, -y)).expandByPoint(new THREE.Vector3(x, g + 0.3, -y)); } return true; }
      const g = t.heightAt(w.x, -w.z);
      out.set(new THREE.Vector3(w.x - r, g, w.z - r), new THREE.Vector3(w.x + r, g + h, w.z + r));
      return true;
    },
    editing(on) { if (!on) drawOutline(null); else redraw(); },
    materialise(hit) { materialiseStation((hit.subject as { sid: string }).sid); },
    contextMenu: { hitTest: fuelHit, provider: () => null },
  };
}

// the outline follows the selection
let lastSel: readonly string[] = [];
useEditor.subscribe((s) => {
  if (s.selectedIds === lastSel) return;
  const any = (ids: readonly string[]) => ids.some((id) => id.startsWith('fuel:')), had = any(lastSel);
  lastSel = s.selectedIds;
  if (had || any(lastSel)) redraw();
});
