// The city's own street furniture, traffic lights and junction boards, one at a time (Kobina, 24 Oct 2026: "some street
// lights aren't well placed ... some traffic lights ... some road signs ... some signages / billboards aren't well
// placed ... I should be able to delete any instance of these entities too ... because they're not supposed to be
// there"). Three sources, each picked with a click on what is drawn and only then an entity (none in Layers until then:
// tens of thousands; a block's "Street furniture" row lists its road furniture):
//   - the road pack's furniture (pipeline roads.py: street lights, signs, bus stops and shelters, billboards, kiosks,
//     stalls, speed bumps, palms, bollards; read in the editor's worker for the blocks round the camera), saved in
//     world.json `blocks["ci,cj"].furniture` by its index among the block's; the block's street detail is made again;
//   - the signals' heads (signals.json, as src/traffic/signalPoles.ts stands them: a mast, or a post with its heads
//     round it, picked as one), saved in world.json `heads` by "site id:head index" (src/traffic/headEdits.ts: a junction
//     with all its lights taken out signals nothing more);
//   - the boards and speed limits this game puts up at the signalled junctions (src/render/signs/roadside.ts), saved in
//     world.json `boards` by "site id:approach:b|s".
// Move (M) moves it on the ground and the ring turns it, Delete or the eye takes it out (undo, or the eye on its row,
// brings it back); Properties (src/editor/panels/furniture.tsx) gives a street light's bracket, arms, lamps and panel as
// a placed one's, its facing, and puts it back as the city has it. (Utility poles stay with their cables.)
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { cityShown } from './cityLayers';
import { pickPoint } from '../pick';
import { regenBlock } from '../regen';
import { carriedKind } from '../carry';
import { blockRoadBits, loadedRoadBits } from '../blockData';
import { addBlockGroup, blockGroupList } from '../extensions';
import { PROP } from '../../render/props';
import { LAMP_ANGLED, LAMP_DEAD, LAMP_SOLAR, LAMP_WHITE } from '../../render/streetLights';
import { CORNER, OVER } from '../../render/kit/poles';
import { SIGN, type SignRec } from '../../render/signs/signs';
import { junctionSigns } from '../../render/signs/roadside';
import { poleGroups } from '../../traffic/headEdits';
import type { FurnEdit } from '../../data/worldEdits';
import { keepShown } from '../shown';

const isFurn = (e: EntityBase) => e.kind === 'furniture';
export const srcOf = (e: EntityBase): 'road' | 'head' | 'board' => (e.data.src as 'road' | 'head' | 'board') ?? 'road';
const deg = (r: number) => (((r * 180) / Math.PI) % 360 + 360) % 360;
const hdOf = (rotationY: number) => ((((-rotationY * 180) / Math.PI) % 360) + 360) % 360;
const turnOf = (hd: number) => (-hd * Math.PI) / 180;
const near = (a: number, b: number, eps: number) => Math.abs(a - b) <= eps;
const angleNear = (a: number, b: number, eps: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180) <= eps;

/** what the road pack's furniture types are called */
const NAMES: Record<number, string> = {
  [PROP.streetlight]: 'Street light', [PROP.streetlightDouble]: 'Street light', [PROP.streetlightSolar]: 'Street light',
  [PROP.trafficLight]: 'Traffic light', [PROP.stopSign]: 'Stop sign', [PROP.giveWaySign]: 'Give way sign', [PROP.speedSign]: 'Speed limit sign',
  [PROP.nameSign]: 'Street name sign', [PROP.busStopPole]: 'Bus stop sign', [PROP.busShelter]: 'Bus shelter', [PROP.billboardLarge]: 'Billboard',
  // (the road stage's kiosks and umbrella stalls, 14 to 16, are not drawn: the selling points stand in their place,
  // src/editor/modules/cityStands.tsx)
  [PROP.billboardMedium]: 'Billboard',
  [PROP.speedBump]: 'Speed ramp', [PROP.speedHump]: 'Speed hump', [PROP.palm]: 'Palm', [PROP.bollard]: 'Bollard',
};
/** the ones the editor leaves alone: utility poles (their cables run between them) */
const editable = (type: number) => type in NAMES;
const isLamp = (type: number) => type <= PROP.streetlightSolar;

// ------------------------------------------------------------------ what a click hits: boxes in the thing's own frame
/** a box: its middle (x across, y up, z ahead: the model's front is -z) and size */
type Box = [number, number, number, number, number, number];
const pole = (h: number, w = 0.55): Box => [0, h / 2, 0, w, h, w];
function boxesOf(type: number, variant: number): Box[] {
  switch (type) {
    case PROP.streetlight: case PROP.streetlightSolar: return [pole(10.4), [0, 9.8, -1.45, 0.45, 0.8, 2.9]];
    case PROP.streetlightDouble: return [pole(10.6), [0, 9.8, 0, 0.45, 0.8, 5.8]];
    case PROP.trafficLight: return [pole(6)];
    case PROP.stopSign: case PROP.giveWaySign: case PROP.speedSign: case PROP.busStopPole: return [pole(2.9), [0, 2.4, 0, 0.95, 1, 0.35]];
    case PROP.nameSign: return [pole(2.7), [0, 2.45, 0, 1.4, 0.4, 0.3]];
    case PROP.busShelter: return [[0, 1.35, -0.05, 4.4, 2.7, 2.2]];
    case PROP.billboardLarge: return [pole(8.2, 0.9), [0, 10, 0, 12, 4, 0.7]];
    case PROP.billboardMedium: return [[0, 1.6, 0, 4.4, 3.2, 0.4], [0, 4.7, 0, 6, 3, 0.7]];
    case PROP.kioskContainer: return [[0, 1.3, 0, 6.1, 2.6, 2.5]];
    case PROP.kioskSmall: return [[0, 1.15, 0, 2.5, 2.4, 2.1]];
    case PROP.umbrellaStall: return [[0.1, 1.3, 0.25, 2.5, 2.6, 2.5]];
    // (a speed ramp: Ghana's paved table, its top and two ramps 6 m along the road, src/gen/roads.ts speedTable)
    case PROP.speedBump: return [[0, 0.05, 0, Math.max(3, variant / 10), 0.12, 6]];
    case PROP.speedHump: return [[0, 0.08, 0, Math.max(3, variant / 10), 0.18, 0.7]];
    case PROP.palm: return [pole(8, 0.9), [0, 8, 0, 4, 2, 4]];
    case PROP.bollard: return [pole(1, 0.4)];
    default: return [pole(2)];
  }
}
function signBoxes(shape: number, rows: number): Box[] {
  void rows;
  if (shape === SIGN.overhead) return [pole(OVER.armY + 0.9, 0.5), [3.4, 6.2, 0, 6.8, 1.3, 0.35], [5.1, 6.2, 0, 5, 2, 0.5]];
  if (shape === SIGN.board2 || shape === SIGN.board3) { const [w, h] = shape === SIGN.board2 ? [2.5, 3.9] : [3.1, 4.25]; return [[0, h / 2, 0, w, h, 0.5]]; }
  return [pole(2.5, 0.65)];
}
function headBoxes(mast: boolean, sets: number): Box[] {
  if (mast) { const L = OVER.armLen(sets); return [pole(OVER.armY + 1.1, 0.5), [L / 2, OVER.armY, 0, L, 0.6, 0.6], [L / 2 + 1, OVER.armY - 0.4, 0, L, 1.3, 0.6]]; }
  return [pole(CORNER.top, 0.5), [0, CORNER.headY, 0, 1.1, 1.3, 1.1]];
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
const R = new THREE.Ray(), B3 = new THREE.Box3(), HIT = new THREE.Vector3();
/** where the ray meets the thing (standing at x, y, its foot at z, heading `head` radians clockwise from north): the
 *  distance along the ray, or Infinity */
function hitBoxes(ray: THREE.Ray, x: number, y: number, z: number, head: number, boxes: Box[]): number {
  M.compose(V.set(x, z, -y), Q.setFromAxisAngle(UP, -head), ONE).invert();
  R.copy(ray).applyMatrix4(M);
  let best = Infinity;
  for (const b of boxes) {
    B3.min.set(b[0] - b[3] / 2, b[1] - b[4] / 2, b[2] - b[5] / 2);
    B3.max.set(b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2);
    if (R.intersectBox(B3, HIT)) best = Math.min(best, HIT.distanceTo(R.origin));
  }
  return best;
}

// ------------------------------------------------------------------ the blocks
const blockOfPoint = (x: number, y: number): string | null => {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};
function blocksRound(x: number, y: number, r: number): string[] {
  const out = new Set<string>();
  for (const dx of [-r, 0, r]) for (const dy of [-r, 0, r]) { const k = blockOfPoint(x + dx, y + dy); if (k) out.add(k); }
  return [...out];
}
/** filed under its block's row while the block is isolated (its rows are in Layers then), else at the top */
const parentFor = (id: string): string | null => (useEditor.getState().entities[id] ? id : null);
const groupOf = (x: number, y: number) => { const k = blockOfPoint(x, y); return k ? parentFor(`block:${k}:furniture`) : null; };

// ------------------------------------------------------------------ the road pack's furniture
const roadId = (key: string, j: number) => `furn:${key}:${j}`;
const roadEdits = (key: string) => host().worldEdits.data.blocks[key]?.furniture;

function roadEntity(key: string, j: number): EntityBase | null {
  const b = loadedRoadBits(key);
  if (!b || j >= b.fn || !editable(b.fType[j])) return null;
  const ed = roadEdits(key)?.[j] ?? {}, type = b.fType[j];
  const bx = b.fX[j], by = b.fY[j], x = ed.x ?? bx, y = ed.y ?? by;
  // (its facing and look as drawn: the generators turn street lights and bus stop signs to the road)
  const drawn = host().streetBits.props.drawnAt(x, y, 0.3, (t) => (isLamp(type) ? isLamp(t) : t === type));
  const hd = ed.hd ?? deg(drawn?.head ?? b.fHead[j]);
  const data: Record<string, unknown> = { src: 'road', block: key, j, type, variant: b.fVar[j], bx, by, baseHd: hd, hdSet: ed.hd !== undefined };
  if (isLamp(type)) {
    const t = drawn?.type ?? type, v = drawn?.variant ?? 0;
    Object.assign(data, {
      style: ed.style ?? (v & LAMP_ANGLED ? 'angled' : 'curved'), heads: ed.heads ?? (t === PROP.streetlightDouble ? 2 : 1),
      solar: ed.solar ?? (t === PROP.streetlightSolar || (v & LAMP_SOLAR) !== 0), colour: ed.colour ?? (v & LAMP_WHITE ? 'white' : 'orange'),
      lookSet: !!(ed.style || ed.heads || ed.colour || ed.solar !== undefined),
      // (works, or is dark at night: its road's share unless it is set)
      works: ed.works ?? !(v & LAMP_DEAD), worksSet: ed.works !== undefined,
      // (its sign: src/render/ads/stands.ts)
      sign: ed.sign ?? null,
    });
  }
  return entity({
    id: roadId(key, j), name: NAMES[type], kind: 'furniture', parentId: parentFor(`block:${key}:furniture`),
    position: [x, host().terrain.heightAt(x, y), -y], rotation: [0, turnOf(hd), 0], visible: !ed.hidden, data,
  });
}

/** an entity's lamp look, if it was changed (all four kept once it was) */
function lookOf(e: EntityBase, want: FurnEdit): void {
  const d = e.data;
  if (!isLamp(Number(d.type)) || !d.lookSet) return;
  want.style = d.style === 'angled' ? 'angled' : 'curved';
  want.heads = Number(d.heads) === 2 ? 2 : 1;
  want.solar = !!d.solar;
  want.colour = d.colour === 'white' ? 'white' : 'orange';
}

function writeRoad(e: EntityBase): void {
  const key = String(e.data.block), j = Number(e.data.j), d = e.data, w = worldOf(e), x = w.x, y = -w.z, hd = hdOf(w.rotationY);
  const want: FurnEdit = {};
  if (!shown(e)) want.hidden = true;
  if (!near(x, Number(d.bx), 0.02) || !near(y, Number(d.by), 0.02)) { want.x = +x.toFixed(2); want.y = +y.toFixed(2); }
  if (d.hdSet || !angleNear(hd, Number(d.baseHd), 0.5)) want.hd = +hd.toFixed(1);
  lookOf(e, want);
  if (isLamp(Number(d.type)) && d.worksSet) want.works = !!d.works;
  if (isLamp(Number(d.type)) && d.sign) want.sign = d.sign as FurnEdit['sign'];
  const blocks = host().worldEdits.data.blocks;
  if (JSON.stringify(blocks[key]?.furniture?.[j] ?? {}) === JSON.stringify(want)) return;
  const b = (blocks[key] ??= {}), all = (b.furniture ??= {});
  if (Object.keys(want).length) all[j] = want; else delete all[j];
  if (!Object.keys(all).length) delete b.furniture;
  if (!Object.keys(b).length) delete blocks[key];
  regenBlock(key, ['detail']);
}

/** a block's Street furniture row opened: a row for each of its pieces */
async function expandFurniture(key: string): Promise<void> {
  const d = await blockRoadBits(key);
  const s = useEditor.getState();
  if (!d || !d.fn) { s.setStatus(`No street furniture in block ${key}`); return; }
  const add: Record<string, EntityBase> = {};
  for (let j = 0; j < d.fn; j++) if (!s.entities[roadId(key, j)]) { const e = roadEntity(key, j); if (e) add[e.id] = e; }
  useEditor.setState((st) => ({ entities: { ...st.entities, ...add } }));
  keepShown(Object.values(add));
}

// a bake's new numbering of the road packs (src/editor/carry.ts)
carriedKind('furniture', { row: 'furn', layers: ['detail'], flat: true });

// ------------------------------------------------------------------ the signals' heads, as poles
const headId = (siteId: number, h0: number) => `shead:${siteId}:${h0}`;
const headEdits = () => (host().worldEdits.data.heads ??= {});

/** a pole of a city site: its heads (indices among the site's in signals.json) and whether it is a mast */
function headPoles(si: number): { mast: boolean; heads: number[] }[] {
  const he = host().streetBits.heads();
  return he ? poleGroups(he.original(si)) : [];
}

/** a head where the edits have it: moved, turned, or taken out (null) */
function headNow(siteId: number, k: number, h: { x: number; y: number; hd: number }): { x: number; y: number; hd: number } | null {
  const e = host().worldEdits.data.heads?.[`${siteId}:${k}`];
  if (e?.hidden) return null;
  return { x: e?.x ?? h.x, y: e?.y ?? h.y, hd: e?.hd ?? h.hd };
}

function headEntity(si: number, h0: number): EntityBase | null {
  const sig = host().streetBits.signals(), he = host().streetBits.heads();
  if (!sig || !he) return null;
  const s = sig.sites[si], o = he.original(si), g = headPoles(si).find((p) => p.heads[0] === h0);
  if (!s || !g) return null;
  const first = o[h0], now = headNow(s.id, h0, first) ?? first, hidden = g.heads.every((k) => !headNow(s.id, k, o[k]));
  const sets = g.mast ? Math.max(2, Math.min(4, first.sets ?? s.approaches[first.a]?.lanes ?? 2)) : g.heads.length;
  return entity({
    id: headId(s.id, h0), name: g.mast ? 'Traffic light (over the road)' : 'Traffic light (corner post)', kind: 'furniture',
    parentId: groupOf(first.x, first.y), position: [now.x, host().terrain.heightAt(now.x, now.y), -now.y], rotation: [0, turnOf(now.hd), 0], visible: !hidden,
    data: { src: 'head', si, site: s.id, heads: g.heads, mast: g.mast, sets, bx: first.x, by: first.y, baseHd: first.hd, icon: 'pole.signal' },
  });
}

function writeHeads(e: EntityBase): void {
  const he = host().streetBits.heads();
  if (!he) return;
  const d = e.data, si = Number(d.si), site = Number(d.site), o = he.original(si), w = worldOf(e);
  const px = w.x, py = -w.z, dh = hdOf(w.rotationY) - Number(d.baseHd), a = (dh * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
  const all = headEdits(), before = JSON.stringify(all);
  for (const k of d.heads as number[]) {
    const h = o[k], key = `${site}:${k}`;
    if (!h) continue;
    if (!shown(e)) { all[key] = { hidden: true }; continue; }
    // (each head kept where it stood about the pole's first, turned with it: clockwise by dh)
    const ox = h.x - Number(d.bx), oy = h.y - Number(d.by), x = px + ox * c + oy * sn, y = py - ox * sn + oy * c, hd = (((h.hd + dh) % 360) + 360) % 360;
    const want: FurnEdit = {};
    if (!near(x, h.x, 0.02) || !near(y, h.y, 0.02)) { want.x = +x.toFixed(2); want.y = +y.toFixed(2); }
    if (!angleNear(hd, h.hd, 0.5)) want.hd = +hd.toFixed(1);
    if (Object.keys(want).length) all[key] = want; else delete all[key];
  }
  if (!Object.keys(all).length) delete host().worldEdits.data.heads;
  if (JSON.stringify(host().worldEdits.data.heads ?? {}) === before) return;
  he.apply(host().worldEdits.data.heads ?? {});
}

// ------------------------------------------------------------------ the junction boards
let boards: Map<string, SignRec> | null = null;
/** the boards and speed limits this game puts up, as made with no edits (by key) */
function boardList(): Map<string, SignRec> {
  const sig = host().streetBits.signals();
  if (boards || !sig) return boards ?? new Map();
  boards = new Map();
  for (const r of junctionSigns(sig.sites, host().places, (x, y) => host().terrain.heightAt(x, y))) if (r.key) boards.set(r.key, r);
  return boards;
}
const boardId = (key: string) => `jsign:${key}`;

function boardEntity(key: string): EntityBase | null {
  const r = boardList().get(key);
  if (!r) return null;
  const e = host().worldEdits.data.boards?.[key] ?? {}, x = e.x ?? r.x, y = e.y ?? r.y, hd = e.hd ?? deg(r.head);
  const name = r.shape === SIGN.round ? 'Speed limit sign' : r.shape === SIGN.overhead ? 'Direction board (over the road)' : 'Direction board';
  return entity({
    id: boardId(key), name, kind: 'furniture', parentId: groupOf(r.x, r.y),
    position: [x, host().terrain.heightAt(x, y), -y], rotation: [0, turnOf(hd), 0], visible: !e.hidden,
    data: { src: 'board', key, shape: r.shape, rows: r.text?.length ?? 0, bx: r.x, by: r.y, baseHd: deg(r.head), icon: 'sign' },
  });
}

function writeBoard(e: EntityBase): void {
  const d = e.data, key = String(d.key), w = worldOf(e), x = w.x, y = -w.z, hd = hdOf(w.rotationY);
  const want: FurnEdit = {};
  if (!shown(e)) want.hidden = true;
  if (!near(x, Number(d.bx), 0.02) || !near(y, Number(d.by), 0.02)) { want.x = +x.toFixed(2); want.y = +y.toFixed(2); }
  if (!angleNear(hd, Number(d.baseHd), 0.5)) want.hd = +hd.toFixed(1);
  const data = host().worldEdits.data, all = (data.boards ??= {});
  if (JSON.stringify(all[key] ?? {}) === JSON.stringify(want)) { if (!Object.keys(all).length) delete data.boards; return; }
  if (Object.keys(want).length) all[key] = want; else delete all[key];
  if (!Object.keys(all).length) delete data.boards;
  host().streetBits.setBoards(data.boards);
}

// ------------------------------------------------------------------ put back as the city has it
/** the thing back as the city has it: its edit dropped and its row taken out (a click picks it afresh) */
export function furnBack(e: EntityBase): void {
  const s = useEditor.getState(), d = e.data, data = host().worldEdits.data;
  s.pushHistory(`${e.name} as the city has it`);
  if (srcOf(e) === 'road') {
    const key = String(d.block), b = data.blocks[key];
    if (b?.furniture) { delete b.furniture[Number(d.j)]; if (!Object.keys(b.furniture).length) delete b.furniture; }
    regenBlock(key, ['detail']);
  } else if (srcOf(e) === 'head') {
    for (const k of d.heads as number[]) delete data.heads?.[`${d.site}:${k}`];
    if (data.heads && !Object.keys(data.heads).length) delete data.heads;
    host().streetBits.heads()?.apply(data.heads ?? {});
  } else {
    delete data.boards?.[String(d.key)];
    if (data.boards && !Object.keys(data.boards).length) delete data.boards;
    host().streetBits.setBoards(data.boards);
  }
  teardown.on = true;
  try { useEditor.setState((st) => { const { [e.id]: _, ...entities } = st.entities; return { entities, selectedIds: st.selectedIds.filter((i) => i !== e.id) }; }); }
  finally { teardown.on = false; }
}

/** whether it differs from the city's */
export function furnEdited(e: EntityBase): boolean {
  const d = e.data, data = host().worldEdits.data;
  if (srcOf(e) === 'road') return !!data.blocks[String(d.block)]?.furniture?.[Number(d.j)];
  if (srcOf(e) === 'head') return (d.heads as number[]).some((k) => !!data.heads?.[`${d.site}:${k}`]);
  return !!data.boards?.[String(d.key)];
}

/** what a city traffic light's junction does now, in words */
export function headNote(e: EntityBase): string {
  const he = host().streetBits.heads();
  return he?.isOff(Number(e.data.si)) ? 'Its junction has no lights left: it signals nothing, and vehicles cross it as an unsignalled junction.'
    : 'Delete takes this pole and its heads out; with a junction\'s last one gone, the junction signals nothing and vehicles no longer stop there.';
}

// ------------------------------------------------------------------ picking
let watch = 0;
function readNear(): void {
  const c = host().camera.position;
  for (const k of blocksRound(c.x, -c.z, 300)) void blockRoadBits(k);
}

function furnHit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  const h = host(), o = probe.ray.origin, dir = probe.ray.direction;
  // (what the depth hit, or 300 m along the ray: a thin pole is often missed by the depth pick, which sees through to
  // what stands behind it, so things are looked for along the ray up to there, not round the point hit)
  const pd = p ? o.distanceTo(p) : 300, reach = Math.min(pd, 300);
  const cx = o.x, cy = -o.z, ex = cx + dir.x * reach, ey = cy - dir.z * reach, sx = ex - cx, sy = ey - cy, sl2 = sx * sx + sy * sy || 1e-9;
  /** whether (x, y) is within `r` m of the ray's track over the ground */
  const onTrack = (x: number, y: number, r: number) => {
    const t = Math.max(0, Math.min(1, ((x - cx) * sx + (y - cy) * sy) / sl2));
    return Math.hypot(cx + sx * t - x, cy + sy * t - y) < r;
  };
  const keys = new Set<string>();
  for (let t = 0; t <= 1; t += 0.25) for (const k of blocksRound(cx + sx * t, cy + sy * t, 15)) keys.add(k);
  let best: { id: string; d: number; sub: Record<string, unknown> } | null = null;
  const take = (d: number, id: string, sub: Record<string, unknown>) => { if (d < Infinity && (!best || d < best.d)) best = { id, d, sub }; };
  // the road pack's (moved ones where their edits say)
  if (cityShown('detail')) for (const key of keys) {
    const b = loadedRoadBits(key);
    if (!b) { void blockRoadBits(key); continue; }
    const eds = roadEdits(key);
    for (let j = 0; j < b.fn; j++) {
      const type = b.fType[j], ed = eds?.[j];
      if (!editable(type) || ed?.hidden) continue;
      const fx = ed?.x ?? b.fX[j], fy = ed?.y ?? b.fY[j];
      if (!onTrack(fx, fy, 8)) continue;
      // (street lights and bus stop signs are turned to the road as they are made: their facing as drawn)
      const head = ed?.hd !== undefined ? (ed.hd * Math.PI) / 180 : isLamp(type) || type === PROP.busStopPole
        ? h.streetBits.props.drawnAt(fx, fy, 0.3, (t) => (isLamp(type) ? isLamp(t) : t === type))?.head ?? b.fHead[j] : b.fHead[j];
      take(hitBoxes(probe.ray, fx, fy, h.terrain.heightAt(fx, fy), head, boxesOf(type, b.fVar[j])), roadId(key, j), { src: 'road', key, j });
    }
  }
  const sig = h.streetBits.signals(), he = h.streetBits.heads();
  // the signals' poles
  if (sig && he && cityShown('signals')) sig.sites.forEach((s, si) => {
    if (s.placed || s.dead || !onTrack(s.x, s.y, 60)) return;
    const o = he.original(si);
    for (const g of poleGroups(o)) {
      const now = headNow(s.id, g.heads[0], o[g.heads[0]]);
      if (!now) continue;
      const first = o[g.heads[0]], sets = g.mast ? Math.max(2, Math.min(4, first.sets ?? s.approaches[first.a]?.lanes ?? 2)) : g.heads.length;
      take(hitBoxes(probe.ray, now.x, now.y, h.terrain.heightAt(now.x, now.y) + (first.sw ? 0.18 : 0), (now.hd * Math.PI) / 180, headBoxes(g.mast, sets)),
        headId(s.id, g.heads[0]), { src: 'head', si, h0: g.heads[0] });
    }
  });
  // the junction boards
  if (sig && cityShown('detail') && h.signs) for (const [key, r] of boardList()) {
    const e = h.worldEdits.data.boards?.[key];
    if (e?.hidden) continue;
    const bx = e?.x ?? r.x, by = e?.y ?? r.y;
    if (!onTrack(bx, by, 10)) continue;
    take(hitBoxes(probe.ray, bx, by, h.terrain.heightAt(bx, by), e?.hd !== undefined ? (e.hd * Math.PI) / 180 : r.head, signBoxes(r.shape, r.text?.length ?? 0)),
      boardId(key), { src: 'board', key });
  }
  const b = best as { id: string; d: number; sub: Record<string, unknown> } | null;
  // (something nearer stands in front of it)
  if (!b || pd < b.d - 1.5) return null;
  return { entityId: b.id, kind: 'furniture', subject: b.sub, specificity: MENU_HIT.BODY + 2, distance: b.d };
}

export function furnitureModule(): AccraModule {
  return {
    id: 'furniture',
    title: 'Street furniture',
    kind: 'furniture',
    seed() {
      if (!blockGroupList().some((g) => g.key === 'furniture')) addBlockGroup({ key: 'furniture', title: 'Street furniture', expand: (block) => void expandFurniture(block) });
      boards = null;
      return [];
    },
    editing(on) {
      clearInterval(watch);
      watch = 0;
      if (on) { readNear(); watch = window.setInterval(readNear, 500); }
    },
    apply(e) {
      if (!isFurn(e)) return;
      const src = srcOf(e);
      if (src === 'road') writeRoad(e); else if (src === 'head') writeHeads(e); else writeBoard(e);
    },
    removed(e) {
      if (!isFurn(e) || teardown.on) return;
      // (the city's: taken out, as a wall is)
      const off = { ...e, visible: false };
      const src = srcOf(e);
      if (src === 'road') writeRoad(off); else if (src === 'head') writeHeads(off); else writeBoard(off);
    },
    gizmo: (e) => (isFurn(e) && !lockedNow(e) ? { translate: true, rotate: true, planar: true, turn: true } : null),
    bounds(e, out) {
      if (!isFurn(e)) return false;
      const d = e.data, w = worldOf(e), src = srcOf(e);
      const bs = src === 'road' ? boxesOf(Number(d.type), Number(d.variant)) : src === 'head' ? headBoxes(!!d.mast, Number(d.sets)) : signBoxes(Number(d.shape), Number(d.rows));
      M.compose(V.set(w.x, w.y, w.z), Q.setFromAxisAngle(UP, w.rotationY), ONE);
      out.makeEmpty();
      for (const b of bs) {
        B3.min.set(b[0] - b[3] / 2, b[1] - b[4] / 2, b[2] - b[5] / 2);
        B3.max.set(b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2);
        out.union(B3.applyMatrix4(M));
      }
      return true;
    },
    materialise(hit) {
      const sub = hit.subject as { src: string; key: string; j: number; si: number; h0: number } | null;
      if (!sub) return;
      const e = sub.src === 'road' ? roadEntity(sub.key, sub.j) : sub.src === 'head' ? headEntity(sub.si, sub.h0) : boardEntity(sub.key);
      if (e) { useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } })); keepShown([e]); }
    },
    canReparent: (e, parent) => !!parent && parent.id === e.parentId,
    contextMenu: { hitTest: (p) => furnHit(p), provider: () => null },
  };
}
