// Compound gates (Kobina, 24 Oct 2026: "in some locations gates are in wrong places ... let's make gate variations too.
// like walls, we should also be able to place gates ... I should be able to delete any instance"). The city's gates
// come from the plots stage (a gap cut in a compound's wall on the side towards the street) and OSM (barrier=gate,
// stood in the wall nearest); on High and Ultra they are the kit's models (src/render/gates.ts) made from the records
// the walls job sends (src/gen/walls.ts). A click on a gate picks it (any block near the camera); Move (M) moves it on
// the ground and its ring turns it (where it stands now it cuts its opening in the wall; the gap it left is walled up,
// as when it is taken out, unless told not to), Delete or the eye takes it out, Properties (src/editor/panels/gate.tsx)
// sets its look (body, top, crest, leaves, door, hinged or sliding), width, height and colours. The Gate tool places one: clicked on a wall it stands in it (along it,
// facing the road nearest) and cuts its opening; elsewhere it stands where it was clicked. Saved in world.json
// `blocks["ci,cj"].gates` (`edits` by the gate's index among the block's in the wall pack: only what changed; `added`:
// a placed gate, kept in the block it stands in); the walls of the blocks it reaches are made again.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import { within, yardOver, yardOwner, type Owner } from '../yardFrame';
import { host } from '../host';
import { cityShown } from './cityLayers';
import { pickPoint } from '../pick';
import { regenBlock } from '../regen';
import { carriedKind } from '../carry';
import { blockWalls, loadedWalls } from '../blockData';
import { roadIndex } from '../roadEdit';
import { pointAt, sAt } from '../../roads/roadIndex';
import { GATE_REC } from '../../gen/walls';
import { runsOf } from '../../gen/clip';
import type { GateEdit, GatePlace } from '../../data/worldEdits';
import { PLACED_LOOK, leafSpan, lookName, openingOf, placedLook, topRise, unpackLook } from '../../render/kit/gateLook';
import { keepShown } from '../shown';

const PLACED = 'g:gates';
const isGate = (e: EntityBase) => e.kind === 'gate';
export const isPlacedGate = (e: EntityBase) => isGate(e) && e.data.placed === true;
const deg = (r: number) => (((r * 180) / Math.PI) % 360 + 360) % 360;
const hdOf = (rotationY: number) => ((((-rotationY * 180) / Math.PI) % 360) + 360) % 360;
const turnOf = (hd: number) => (-hd * Math.PI) / 180;
const angleNear = (a: number, b: number, eps: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180) <= eps;
/** a placed gate's own, as the tool lays it */
export const GATE_DEFAULT = { w: 3.4, h: 2.1, look: PLACED_LOOK };
/** a gate's box in its own frame (x along it, z out of it): its opening with any door beside, up over a shaped top */
function gateBox(w: number, h: number, look: number, out: THREE.Box3, pad = 0): THREE.Box3 {
  const l = unpackLook(look), o = openingOf(w, l.door);
  out.min.set(o.shift - o.half - pad, -0.1, -0.35); out.max.set(o.shift + o.half + pad, h + topRise(l.top, leafSpan(w)) + 0.45, 0.35);
  return out;
}

const blockOfPoint = (x: number, y: number): string | null => {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};
/** the blocks within `r` m of a point (their walls a gate there may cut) */
function blocksRound(x: number, y: number, r: number): string[] {
  const out = new Set<string>();
  for (const dx of [-r, 0, r]) for (const dy of [-r, 0, r]) { const k = blockOfPoint(x + dx, y + dy); if (k) out.add(k); }
  return [...out];
}
const parentFor = (id: string): string | null => (useEditor.getState().entities[id] ? id : null);
const keyOfChunk = (chunkKey: number) => `${Math.floor(chunkKey / 4096)},${chunkKey % 4096}`;

// ------------------------------------------------------------------ the gates as drawn (the renderer's records)
/** a gate's record as drawn: its chunk's array and offset, or null */
function recOf(key: string, id: number): { r: Float32Array; i: number } | null {
  let out: { r: Float32Array; i: number } | null = null;
  host().streetBits.gates?.each((ck, r) => {
    if (out || keyOfChunk(ck) !== key) return;
    for (let i = 0; i < r.length; i += GATE_REC) if (r[i + 10] === id) { out = { r, i }; return; }
  });
  return out;
}
const hex = (v: number) => `#${(v | 0).toString(16).padStart(6, '0')}`;

// ------------------------------------------------------------------ the city's gates
const cityId = (key: string, j: number) => `gate:${key}:${j}`;
const editsOf = (key: string) => host().worldEdits.data.blocks[key]?.gates?.edits;

function cityGate(key: string, j: number): EntityBase | null {
  const rec = recOf(key, j);
  if (!rec) return null;
  const { r, i } = rec, ed = editsOf(key)?.[j] ?? {};
  const x = r[i], y = r[i + 1], hd = deg(r[i + 3]);
  return entity({
    id: cityId(key, j), name: `${lookName(r[i + 6])} gate`, kind: 'gate', parentId: parentFor(`block:${key}:walls`),
    position: [x, host().terrain.heightAt(x, y), -y], rotation: [0, turnOf(hd), 0], visible: !ed.hidden,
    data: {
      block: key, j, w: r[i + 4], h: r[i + 5], look: r[i + 6], colour: hex(r[i + 7]), trim: hex(r[i + 12]), fill: ed.fill !== false, lamps: (r[i + 9] & 2) !== 0,
      base: { x, y, hd, w: r[i + 4], h: r[i + 5], look: r[i + 6], colour: hex(r[i + 7]), trim: hex(r[i + 12]), lamps: (r[i + 9] & 2) !== 0 }, had: Object.keys(ed),
    },
  });
}

/** the blocks whose walls a gate at (x, y) may cut, made again */
function regenAround(x: number, y: number): void { for (const k of blocksRound(x, y, 6)) regenBlock(k, ['walls']); }

function writeCity(e: EntityBase): void {
  const key = String(e.data.block), j = Number(e.data.j), d = e.data, b = d.base as Record<string, number | string>, had = d.had as string[];
  const w = worldOf(e), x = w.x, y = -w.z, hd = hdOf(w.rotationY);
  const want: GateEdit = {};
  if (!shown(e)) want.hidden = true;
  if (had.includes('x') || Math.abs(x - Number(b.x)) > 0.02 || Math.abs(y - Number(b.y)) > 0.02) { want.x = +x.toFixed(2); want.y = +y.toFixed(2); }
  if (had.includes('hd') || !angleNear(hd, Number(b.hd), 0.5)) want.hd = +hd.toFixed(1);
  for (const k of ['w', 'h'] as const) if (had.includes(k) || Math.abs(Number(d[k]) - Number(b[k])) > 0.004) want[k] = +Number(d[k]).toFixed(2);
  // (an old edit's style is kept as the look it drew)
  if (had.includes('look') || had.includes('style') || Number(d.look) !== Number(b.look)) want.look = Number(d.look);
  if (had.includes('colour') || d.colour !== b.colour) want.colour = String(d.colour);
  if (had.includes('trim') || d.trim !== b.trim) want.trim = String(d.trim);
  if (had.includes('lamps') || !!d.lamps !== !!b.lamps) want.lamps = !!d.lamps;
  if (d.fill === false) want.fill = false;
  const blocks = host().worldEdits.data.blocks;
  const cur = blocks[key]?.gates?.edits?.[j];
  if (JSON.stringify(cur ?? {}) === JSON.stringify(want)) return;
  const bl = (blocks[key] ??= {}), g = (bl.gates ??= {}), all = (g.edits ??= {});
  if (Object.keys(want).length) all[j] = want; else delete all[j];
  if (!Object.keys(all).length) delete g.edits;
  if (!Object.keys(g).length) delete bl.gates;
  if (!Object.keys(bl).length) delete blocks[key];
  regenAround(Number(b.x), Number(b.y));
  regenAround(x, y);
}

/** a city gate back as the city has it: its edit dropped and its row taken out (a click picks it afresh) */
export function gateBack(e: EntityBase): void {
  if (isPlacedGate(e)) return;
  const s = useEditor.getState(), key = String(e.data.block), j = Number(e.data.j), b = e.data.base as Record<string, number>;
  s.pushHistory('Gate as the city has it');
  const bl = host().worldEdits.data.blocks[key];
  if (bl?.gates?.edits) { delete bl.gates.edits[j]; if (!Object.keys(bl.gates.edits).length) delete bl.gates.edits; if (!Object.keys(bl.gates).length) delete bl.gates; }
  const w = worldOf(e);
  regenAround(Number(b.x), Number(b.y));
  regenAround(w.x, -w.z);
  teardown.on = true;
  try { useEditor.setState((st) => { const { [e.id]: _, ...entities } = st.entities; return { entities, selectedIds: st.selectedIds.filter((i) => i !== e.id) }; }); }
  finally { teardown.on = false; }
}
export const gateEdited = (e: EntityBase): boolean => !isPlacedGate(e) && !!editsOf(String(e.data.block))?.[Number(e.data.j)];

// ------------------------------------------------------------------ placed gates
/** a placed gate's record id: its row's (a copy made with Duplicate has a row id of its own) */
const gateId = (e: EntityBase): string => (e.id.startsWith('pgate:') ? e.id.slice(6) : e.id);
function placedRec(e: EntityBase): GatePlace {
  const w = worldOf(e), d = e.data;
  const r: GatePlace = { id: gateId(e), x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), hd: +hdOf(w.rotationY).toFixed(1), w: +Number(d.w).toFixed(2), h: +Number(d.h).toFixed(2), look: Number(d.look) };
  if (d.colour) r.colour = String(d.colour);
  if (d.trim && d.trim !== d.colour) r.trim = String(d.trim);
  if (d.piers === false) r.piers = false;
  if (d.lamps) r.lamps = true;
  if (!shown(e)) r.hidden = true;
  if (e.name !== 'Gate') r.name = e.name;
  const yard = yardOver(e);
  if (yard) r.yard = yard;
  return r;
}

/** `about`: what it is filed under, where that has no row yet (a substation being placed) */
export function placedEntity(r: GatePlace, about?: Owner): EntityBase {
  const h = host().terrain.heightAt(r.x, r.y), m = about ?? yardOwner(r.yard), at = m ? within(m, r.x, r.y, h, turnOf(r.hd)) : null;
  return entity({
    id: `pgate:${r.id}`, name: r.name ?? 'Gate', kind: 'gate', parentId: m?.row ?? PLACED,
    position: at?.position ?? [r.x, h, -r.y], rotation: at?.rotation ?? [0, turnOf(r.hd), 0], visible: !r.hidden || !!m?.hidden,
    data: { placed: true, w: r.w, h: r.h, look: placedLook(r), colour: r.colour ?? '', trim: r.trim ?? '', piers: r.piers !== false, lamps: !!r.lamps },
  });
}

/** where each placed gate is kept (its id -> block, and where it stood) */
const keptIn = new Map<string, { key: string; x: number; y: number }>();

function writePlaced(rec: GatePlace | null, id: string): void {
  const blocks = host().worldEdits.data.blocks, was = keptIn.get(id);
  if (was) {
    const g = blocks[was.key]?.gates;
    if (g?.added) { g.added = g.added.filter((a) => a.id !== id); if (!g.added.length) delete g.added; }
    if (g && !Object.keys(g).length) delete blocks[was.key]!.gates;
    if (blocks[was.key] && !Object.keys(blocks[was.key]).length) delete blocks[was.key];
    regenAround(was.x, was.y);
  }
  const key = rec ? blockOfPoint(rec.x, rec.y) : null;
  if (rec && key) {
    const b = (blocks[key] ??= {}), g = (b.gates ??= {});
    (g.added ??= []).push(rec);
    keptIn.set(id, { key, x: rec.x, y: rec.y });
    regenAround(rec.x, rec.y);
  } else keptIn.delete(id);
}

// a bake's new numbering of the wall packs (src/editor/carry.ts)
carriedKind('gates', {
  row: 'gate', layers: ['walls'],
  drawn: {
    row: 'pgate', kept: keptIn, entity: (r) => placedEntity(r as GatePlace),
    keep: (key, r) => { const g = r as GatePlace; keptIn.set(g.id, { key, x: g.x, y: g.y }); return blocksRound(g.x, g.y, 6); },
  },
});

// ------------------------------------------------------------------ the Gate tool
/** the wall nearest (x, y) within `r` m: the point on it and its direction (radians from east), from the city's walls
 *  of the blocks round it (as the editor left them) and the walls drawn there */
function nearestWall(x: number, y: number, r: number): { x: number; y: number; a: number } | null {
  let best: { x: number; y: number; a: number } | null = null, bd = r;
  const seg = (ax: number, ay: number, bx: number, by: number) => {
    const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
    if (l2 < 1e-4) return;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)), qx = ax + ex * t, qy = ay + ey * t, d = Math.hypot(qx - x, qy - y);
    if (d < bd) { bd = d; best = { x: qx, y: qy, a: Math.atan2(ey, ex) }; }
  };
  const line = (q: readonly (readonly [number, number])[]) => { for (let k = 0; k + 1 < q.length; k++) seg(q[k][0], q[k][1], q[k + 1][0], q[k + 1][1]); };
  for (const key of blocksRound(x, y, 4)) {
    const b = host().worldEdits.data.blocks[key];
    // (a drawn wall in parts: its gaps are no wall)
    for (const a of b?.walls?.added ?? []) if (!a.hidden) for (const [r0, r1] of runsOf(a.pts.length, a.gaps)) line(a.pts.slice(r0, r1 + 1));
    const d = loadedWalls(key);
    if (!d) { void blockWalls(key); continue; }
    for (let i = 0; i < d.n; i++) {
      const ed = b?.walls?.edits?.[i];
      if (ed?.hidden) continue;
      if (ed?.pts) { line(ed.pts); continue; }
      for (let k = d.at[i]; k + 3 < d.at[i + 1]; k += 2) seg(d.pts[k], d.pts[k + 1], d.pts[k + 2], d.pts[k + 3]);
    }
  }
  return best;
}

/** which way a gate at (x, y) faces: towards the road nearest (within 40 m), else towards the camera */
function faceTowardsRoad(x: number, y: number): number {
  const near = roadIndex.nearest(x, y, 40);
  let tx: number, ty: number;
  if (near) { const [px, py] = pointAt(near.w, sAt(near.w, near.t)); tx = px - x; ty = py - y; }
  else { const c = host().camera.position; tx = c.x - x; ty = -c.z - y; }
  return deg(Math.atan2(tx, ty));
}

export function createGate(pos: readonly number[]): EntityBase {
  let x = pos[0], y = -pos[2];
  let hd = faceTowardsRoad(x, y);
  const w = nearestWall(x, y, 3);
  if (w) {
    // (in the wall, along it, facing whichever of its two sides the road is on)
    x = +w.x.toFixed(2); y = +w.y.toFixed(2);
    const a = (-w.a * 180) / Math.PI, side = angleNear(a, hd, 90) ? a : a + 180;
    hd = ((side % 360) + 360) % 360;
  } else useEditor.getState().setStatus('No wall within 3 m: the gate stands where it was clicked (it cuts the walls it stands in)');
  return placedEntity({ id: nextId('gate'), x, y, hd: +hd.toFixed(1), ...GATE_DEFAULT });
}

// ------------------------------------------------------------------ picking
let watch = 0;
function readNear(): void {
  const c = host().camera.position;
  for (const k of blocksRound(c.x, -c.z, 250)) void blockWalls(k);
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
const R = new THREE.Ray(), B3 = new THREE.Box3(), HIT = new THREE.Vector3();
function gateHit(probe: MenuProbe): MenuHitCandidate | null {
  const gates = host().streetBits.gates, p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!gates) return null;
  // (a bar gate is mostly air: the depth pick may see through it, so gates are looked for along the ray, up to what it hit)
  const o = probe.ray.origin, dir = probe.ray.direction, pd = p ? o.distanceTo(p) : 300, reach = Math.min(pd, 300);
  const cx = o.x, cy = -o.z, sx = dir.x * reach, sy = -dir.z * reach, sl2 = sx * sx + sy * sy || 1e-9;
  const onTrack = (x: number, y: number) => {
    const t = Math.max(0, Math.min(1, ((x - cx) * sx + (y - cy) * sy) / sl2));
    return Math.hypot(cx + sx * t - x, cy + sy * t - y) < 6;
  };
  let best: { id: string; d: number; key: string; j: number } | null = null;
  gates.each((ck, r) => {
    for (let i = 0; i < r.length; i += GATE_REC) {
      const gx = r[i], gy = r[i + 1];
      if (!onTrack(gx, gy)) continue;
      M.compose(V.set(gx, r[i + 2], -gy), Q.setFromAxisAngle(UP, -r[i + 3]), ONE).invert();
      R.copy(probe.ray).applyMatrix4(M);
      if (!R.intersectBox(gateBox(r[i + 4], r[i + 5], r[i + 6], B3, 0.1), HIT)) continue;
      const d = HIT.distanceTo(R.origin), key = keyOfChunk(ck), id = r[i + 10];
      if (best && d >= best.d) continue;
      const placed = id < 0 ? host().worldEdits.data.blocks[key]?.gates?.added?.[-1 - id] : null;
      best = { id: placed ? `pgate:${placed.id}` : cityId(key, id), d, key, j: id };
    }
  });
  const b = best as { id: string; d: number; key: string; j: number } | null;
  if (!b || pd < b.d - 1) return null;
  return { entityId: b.id, kind: 'gate', subject: b.j >= 0 ? { key: b.key, j: b.j } : null, specificity: MENU_HIT.BODY + 2, distance: b.d };
}

export function gatesModule(): AccraModule {
  return {
    id: 'gates',
    title: 'Gates',
    kind: 'gate',
    seed() {
      keptIn.clear();
      const out: EntityBase[] = [entity({ id: PLACED, name: 'Placed gates', kind: 'group', data: { undeletable: true } })];
      for (const [key, b] of Object.entries(host().worldEdits.data.blocks)) for (const r of b.gates?.added ?? []) {
        keptIn.set(r.id, { key, x: r.x, y: r.y });
        out.push(placedEntity(r));
      }
      return out;
    },
    editing(on) {
      clearInterval(watch);
      watch = 0;
      if (on) { readNear(); watch = window.setInterval(readNear, 1000); }
    },
    apply(e) {
      if (!isGate(e)) return;
      if (!isPlacedGate(e)) { writeCity(e); return; }
      const rec = placedRec(e), was = keptIn.get(rec.id);
      const cur = was ? host().worldEdits.data.blocks[was.key]?.gates?.added?.find((a) => a.id === rec.id) : undefined;
      if (cur && JSON.stringify(cur) === JSON.stringify(rec)) return;
      writePlaced(rec, rec.id);
    },
    removed(e) {
      if (!isGate(e) || teardown.on) return;
      if (isPlacedGate(e)) writePlaced(null, gateId(e)); else writeCity({ ...e, visible: false });
    },
    gizmo: (e) => (isGate(e) && !lockedNow(e) ? { translate: true, rotate: true, planar: true, turn: true } : null),
    bounds(e, out) {
      if (!isGate(e)) return false;
      const w = worldOf(e), d = e.data;
      M.compose(V.set(w.x, w.y, w.z), Q.setFromAxisAngle(UP, w.rotationY), ONE);
      out.copy(gateBox(Number(d.w), Number(d.h), Number(d.look), B3).applyMatrix4(M));
      return true;
    },
    materialise(hit) {
      const sub = hit.subject as { key: string; j: number } | null;
      if (!sub) return;
      const e = cityGate(sub.key, sub.j);
      if (e) { useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } })); keepShown([e]); }
    },
    createEntity: (pos) => createGate(pos),
    duplicable: (e) => isPlacedGate(e),
    canReparent: (e, parent) => (isPlacedGate(e) ? true : !!parent && parent.id === e.parentId),
    contextMenu: { hitTest: (p) => (cityShown('walls') ? gateHit(p) : null), provider: () => null },
  };
}
