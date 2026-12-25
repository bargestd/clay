// The Sea's parts as rows of their own under the Sea (docs/research/sea-shore/06-editable.md, "The Sea in Entities";
// Kobina, 22 Dec 2026: "in the new sea entity. I want to be able to hide the individiual parts (top, underwater, animals,
// plants, bed items; all well names) and inspect"). The list is src/render/water/seaParts.ts; each part and each kind in
// it is a row with an eye, saved with the world (world.json `seaParts`) and kept in play, and undone with undo. A hidden
// part is not laid out, drawn or passed over (the readers of `seaShow`). A kind of animal, plant or rock has numbers of
// its own on its row, and can be deleted and brought back; the parts themselves cannot. What the parts look like stays
// where it was: the Sea's row holds the sea's settings, the drawn areas' group the sea life's, and the panes of the parts
// (src/editor/panels/seaPart.tsx) show and set those.
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { topLevelOrder } from '@sculptor/state/sceneGraph';
import { useEditor } from '@sculptor/state/store';
import type { View } from '../../camera/freecam';
import type { SeaKindRec, SeaPartsRec } from '../../data/worldEdits';
import { inside } from '../../gen/place/geom';
import { FISH } from '../../render/seaLife/species';
import { fishPart, isKind, plantPart, SEA, SEA_PART, SEA_PARTS, seaShow, setSeaHidden, setSeaSolo, type SeaPart } from '../../render/water/seaParts';
import { seaExtentNow } from '../../render/water/seaExtent';
import type { SeaLife } from '../../render/seaLife';
import { PLANTS } from '../../render/seaLife/species';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import type { Inspection, InspectView } from '../inspect';
import { coalesce } from './settings';

export const isSeaPart = (e: EntityBase): boolean => e.kind === 'seapart';
const entities = () => useEditor.getState().entities;

// ------------------------------------------------------------------ the record

const NUMBERS = ['many', 'size', 'depth', 'colour'] as const;
/** a kind's own numbers from its row (only those changed) */
export function kindRec(e: EntityBase | undefined): SeaKindRec {
  const r: Record<string, unknown> = {};
  for (const k of NUMBERS) if (e?.data[k] !== undefined) r[k] = e.data[k];
  return r as SeaKindRec;
}
const partRow = (p: SeaPart, r: SeaPartsRec | undefined): EntityBase => entity({ id: p.id, name: p.name, kind: 'seapart', parentId: p.parent, visible: !r?.hidden?.includes(p.id),
  data: { ...r?.kinds?.[p.id], icon: p.icon, ...(isKind(p) ? {} : { undeletable: true }), ...(SEA_PARTS.some((q) => q.parent === p.id) ? { startShut: true } : {}) } });

/** the parts as their rows have them (nothing changed: undefined). Before the rows are in, as saved */
export function seaPartsNow(): SeaPartsRec | undefined {
  const all = entities();
  if (!all['sea:surface']) return host().worldEdits.data.seaParts;
  const hidden: string[] = [], gone: string[] = [], kinds: Record<string, SeaKindRec> = {};
  if (all[SEA]?.visible === false) hidden.push(SEA);
  for (const p of SEA_PARTS) {
    const e = all[p.id];
    if (!e) { if (isKind(p)) gone.push(p.id); continue; }
    if (!e.visible) hidden.push(p.id);
    if (isKind(p)) { const r = kindRec(e); if (Object.keys(r).length) kinds[p.id] = r; }
  }
  const out: SeaPartsRec = { ...(hidden.length ? { hidden } : {}), ...(gone.length ? { gone } : {}), ...(Object.keys(kinds).length ? { kinds } : {}) };
  return Object.keys(out).length ? out : undefined;
}

// the kinds' numbers reach the worker, which lays the sea life out again: a fifth of a second after the last change
let kindsAre: string | null = null;
const sendKinds = coalesce(() => {
  const kinds = seaPartsNow()?.kinds ?? {}, s = JSON.stringify(kinds);
  if (s === kindsAre || host().q.seaLife <= 0) return;
  kindsAre = s;
  void host().seaLife().then((d) => d.setKinds(kinds)).catch((err: unknown) => console.warn('sea life', err));
}, 200);

let due = false;
/** the eyes and the deleted kinds into force, once for all the rows a change touched */
export function seaPartsChanged(): void {
  if (due) return;
  due = true;
  queueMicrotask(() => {
    due = false;
    const r = seaPartsNow();
    setSeaHidden(r?.hidden ?? [], r?.gone ?? []);
    if (JSON.stringify(r?.kinds ?? {}) !== kindsAre) sendKinds();
  });
}

/** the kinds deleted from this part (all of them: from the Sea's row) */
export const goneFrom = (part: string): SeaPart[] => SEA_PARTS.filter((p) => isKind(p) && (part === SEA || p.parent === part) && !entities()[p.id]);

/** kinds deleted before, back in their places among the others as they were made (one undo step) */
export function bringBack(parts: readonly SeaPart[]): void {
  const back = new Set(parts.map((p) => p.id));
  if (!back.size) return;
  useEditor.getState().pushHistory(parts.length === 1 ? `Bring back ${parts[0].name}` : `Bring back ${parts.length} kinds`);
  useEditor.setState((s) => {
    // (Entities lists a part's kinds in the record's order: the parts' rows are laid into it again in theirs)
    const out: Record<string, EntityBase> = {};
    let laid = false;
    const lay = () => { laid = true; for (const p of SEA_PARTS) { const e = s.entities[p.id] ?? (back.has(p.id) ? partRow(p, undefined) : null); if (e) out[p.id] = e; } };
    for (const [id, e] of Object.entries(s.entities)) { if (!isSeaPart(e)) out[id] = e; else if (!laid) lay(); }
    return { entities: out, order: topLevelOrder(out), selectedIds: parts.length === 1 ? [parts[0].id] : s.selectedIds };
  });
}

// ------------------------------------------------------------------ Inspect: each part alone

const cap = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);
/** the sea nearest the camera as it looks for it: the water's edge due south (Accra's sea is the whole south), or due
 *  north from out at sea; and the way out to sea there. A click's work: some hundreds of heights read, once */
function shore(): { x: number; y: number; ox: number; oy: number } | null {
  const h = host(), t = h.terrain, ring = seaExtentNow()?.ring, c = h.camera.position;
  const wet = (x: number, y: number) => t.heightAt(x, y) < -0.15 && (!ring || inside(x, y, ring));
  const x = c.x, at = wet(x, -c.z), step = 20 * (at ? 1 : -1);
  let y = -c.z, n = 0;
  while (wet(x, y) === at) { y += step; if (++n > 2000) return null; }
  // (between the last two: the edge to a third of a metre; `y` on the wet side)
  let dry = at ? y : y - step, sea = at ? y - step : y;
  for (let k = 0; k < 6; k++) { const m = (dry + sea) / 2; if (wet(x, m)) sea = m; else dry = m; }
  const dx = t.heightAt(x - 60, sea) - t.heightAt(x + 60, sea), dy = t.heightAt(x, sea - 60) - t.heightAt(x, sea + 60), l = Math.hypot(dx, dy);
  return { x, y: sea, ox: l > 0.05 ? dx / l : 0, oy: l > 0.05 ? dy / l : -1 };
}
/** a camera `out` metres to sea of the edge and `up` above the sea, looking `turn` degrees off the way out, `pitch` down */
function poseAt(out: number, up: number, turn: number, pitch: number): View | undefined {
  const s = shore();
  if (!s) return undefined;
  const yaw = -(Math.atan2(s.ox, s.oy) + THREE.MathUtils.degToRad(turn));
  return { x: s.x + s.ox * out, y: up, z: -(s.y + s.oy * out), yaw, pitch: THREE.MathUtils.degToRad(pitch) };
}
/** a camera in the water where it is 6 m deep or more, `turn` and `pitch` as above */
function poseUnder(turn: number, pitch: number): View | undefined {
  const s = shore(), t = host().terrain;
  if (!s) return undefined;
  let d = 10;
  while (d < 4000 && t.heightAt(s.x + s.ox * d, s.y + s.oy * d) > -6) d += 10;
  const v = poseAt(d, -2.5, turn, pitch);
  return v;
}

const group = (d: SeaLife) => [d.group];
const surfaceMeshes = () => [host().ocean()?.mesh, host().seaPlane()];
const land = () => [host().terrainR()?.object];
const NOT_HERE = 'Not drawn on this quality: High and Ultra draw the plants and the rocks under the water.';

/** the nearest of some kinds from where the camera is, or why there is none */
async function nearest(p: SeaPart | null, plants: number, fish: number, hunts: boolean) {
  if (host().q.seaLife <= 0 || (!fish && host().q.seaLifeCap <= 0)) return NOT_HERE;
  const d = await host().seaLife(), n = await d.nearestOf({ plants, fish, hunts, shoals: !hunts });
  return n ? { d, n } : `There is no ${(p?.name ?? 'sea life').toLowerCase()} anywhere the water is right for it now.`;
}
const all = (n: number) => 2 ** n - 1;
/** the bits of the kinds in a part */
export function bitsOf(id: string): { plants: number; fish: number } {
  const o = { plants: 0, fish: 0 };
  for (const p of SEA_PARTS) {
    let q: string | null = p.id;
    while (q && q !== id) q = SEA_PART.get(q)?.parent ?? null;
    if (q !== id || !entities()[p.id]) continue;
    if (p.plant !== undefined) o.plants |= 1 << p.plant;
    if (p.fish !== undefined) o.fish |= 1 << p.fish;
  }
  return o;
}

const solo = (id: string, o: Omit<InspectView, 'start' | 'stop'>): InspectView => ({ ...o, start: () => setSeaSolo(id), stop: () => setSeaSolo(null) });

const inspection: Inspection = {
  order: () => [SEA, ...SEA_PARTS.map((p) => p.id)].filter((id) => entities()[id]),
  async open(id) {
    const p = SEA_PART.get(id) ?? null, h = host();
    // a kind: the nearest one there is, turning, at each of its levels of detail
    if (p && isKind(p)) {
      const got = await nearest(p, p.plant !== undefined ? 1 << p.plant : 0, p.fish !== undefined ? 1 << p.fish : 0, false);
      if (typeof got === 'string') return got;
      const { d, n } = got;
      return {
        start: () => { setSeaSolo(id); d.hold(n, 0); }, stop: () => { d.hold(null); setSeaSolo(null); },
        keep: () => group(d), turn: (o) => d.heldAt(o), side: n.fish >= 0 ? () => d.sideOf(n) : undefined, level: (i) => d.hold(n, i),
        levels: [['Close up'], ['Close up', 'Far'], ['Close up', 'Middle', 'Far'], ['Close up', 'Near', 'Middle', 'Far']][d.levels(n) - 1],
        note: `${n.size >= 1 ? `${n.size.toFixed(1)} m` : `${Math.round(n.size * 100)} cm`}, the nearest one`,
      };
    }
    if (id === 'sea:hunts') {
      const got = await nearest(p, 0, all(FISH.length), true);
      if (typeof got === 'string') return got;
      return solo(id, { keep: () => group(got.d), turn: (o) => { got.d.whereIs(got.n, o); return 8; }, note: 'The nearest one' });
    }
    if (id === 'sea:animals' || id === 'sea:plants' || id === 'sea:items') {
      const b = bitsOf(id), got = await nearest(p, b.plants, b.fish, false);
      if (typeof got === 'string') return got;
      // (the animals swim: the view keeps with the nearest ones, or they are gone from it in a few seconds)
      if (b.fish) return solo(id, { keep: () => group(got.d), turn: (o) => { got.d.whereIs(got.n, o); return 1.5 + got.n.size * 3; }, side: () => got.d.sideOf(got.n), note: 'The nearest ones' });
      // (out to sea from there: what is nearest is the near edge of what lives there, the rest is behind it)
      const c = got.n.at, out = shore(), yaw = out ? -Math.atan2(out.ox, out.oy) : h.cam.yaw;
      return solo(id, { keep: () => group(got.d), from: { x: c[0] + Math.sin(yaw) * 3, y: got.n.bed + 1.5, z: c[2] + Math.cos(yaw) * 3, yaw, pitch: -0.16 },
        note: 'As they stand on the bed, with the bed left out' });
    }
    const under = id === 'sea:underwater' || id === 'sea:haze' || id === 'sea:shafts' || id === 'sea:specks';
    if (under && !h.gpuSea()) return 'Not drawn on this quality: High and Ultra draw the water from inside.';
    if (!h.gpuSea() && (id === 'sea:reflections' || (id === 'sea:foam' && !h.ocean()))) return 'Not drawn on its own on this quality: High and Ultra have it.';
    const from = id === 'sea:shafts' ? poseUnder(0, 25) : under ? poseUnder(20, -6)
      : id === 'sea:foam' ? poseAt(6, 4, 70, -24) : id === 'sea:reflections' ? poseAt(140, 2, 180, -7) : id === 'sea:bed' ? poseAt(-10, 12, 15, -22) : poseAt(25, 4, 25, -12);
    if (!from) return 'There is no sea south of here.';
    if (id === 'sea:specks') {
      if (h.q.seaLife <= 0) return NOT_HERE;
      const d = await h.seaLife();
      return solo(id, { from, back: 0.012, keep: () => group(d), note: 'Four times their size, to be seen' });
    }
    if (id === SEA) {
      const d = h.q.seaLife > 0 ? await h.seaLife() : null;
      return solo(id, { from, keep: () => [...surfaceMeshes(), ...land(), d?.group] });
    }
    // (the haze needs the bed to lie on, the reflections what they mirror)
    if (id === 'sea:reflections') return solo(id, { from, note: 'With the city it mirrors' });
    return solo(id, { from, back: under ? 0.004 : undefined, keep: id === 'sea:bed' ? land : surfaceMeshes });
  },
};

// ------------------------------------------------------------------ picking
/** a click: with the water shown it picks the Surface; with it hidden, or from inside the water, the fish, plant or rock
 *  under the pointer, else the bed (or the water's underside) */
let drawer: SeaLife | null = null;
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const s = entities(), h = host(), o = probe.ray.origin, d = probe.ray.direction, inWater = (h.gpuSea()?.ocean.camDepth ?? -1) > 0;
  const hit = (id: string, dist: number): MenuHitCandidate | null => (s[id] ? { entityId: id, kind: 'seapart', subject: { part: id }, specificity: MENU_HIT.BODY - 3, distance: dist } : null);
  const top = d.y !== 0 ? -o.y / d.y : -1;
  if (!inWater && seaShow.water) {
    if (top <= 0) return null;
    const x = o.x + d.x * top, y = -(o.z + d.z * top), ring = seaExtentNow()?.ring;
    return h.terrain.heightAt(x, y) < 0 && (!ring || inside(x, y, ring)) ? hit('sea:surface', top) : null;
  }
  if (h.q.seaLife > 0) {
    if (!drawer) void h.seaLife().then((x) => { drawer = x; });
    const got = drawer?.pick(probe.ray);
    if (got) {
      const p = got.plant >= 0 ? plantPart(PLANTS[got.plant].id) : fishPart(FISH[got.fish].id);
      if (p) return hit(p.id, got.distance);
    }
  }
  if (inWater && d.y > 0 && top > 0 && seaShow.water) return hit('sea:surface', top);
  // (the bed under the ray: from above and from inside, by steps a tenth of the way on, then halved)
  if (d.y >= 0 || !seaShow.bed) return null;
  let a = 0, b = 0.5;
  const over = (k: number) => o.y + d.y * k > h.terrain.heightAt(o.x + d.x * k, -(o.z + d.z * k));
  while (over(b)) { a = b; b *= 1.1; if (b > 5000) return null; }
  for (let k = 0; k < 16; k++) { const m = (a + b) / 2; if (over(m)) a = m; else b = m; }
  return h.terrain.heightAt(o.x + d.x * b, -(o.z + d.z * b)) < 0 ? hit('sea:bed', b) : null;
}

// ------------------------------------------------------------------ the module
export function seaPartsModule(): AccraModule {
  return {
    id: 'seaparts',
    title: 'Sea part',
    kind: 'seapart',
    seed() {
      const r = host().worldEdits.data.seaParts;
      kindsAre = JSON.stringify(r?.kinds ?? {});
      // (what lives there, in hand before the first click: the promise the game made it by)
      if (host().q.seaLife > 0 && host().q.seaAmbient > 0) void host().seaLife().then((x) => { drawer = x; });
      // (backwards: the scene's record is filled from the end, src/editor/seed.ts)
      return SEA_PARTS.filter((p) => !(isKind(p) && r?.gone?.includes(p.id))).map((p) => partRow(p, r)).reverse();
    },
    apply(e, prev) { if (isSeaPart(e) && (!prev || prev.visible !== e.visible || prev.data !== e.data)) seaPartsChanged(); },
    removed(e) { if (isSeaPart(e)) seaPartsChanged(); },
    save() {
      const w = host().worldEdits.data, r = seaPartsNow();
      if (r) w.seaParts = r; else delete w.seaParts;
    },
    // (a part belongs to the Sea and keeps its place; its eye is its row's own, told through `apply`)
    canReparent: () => false,
    duplicable: () => false,
    viewHide() { /* (apply has it: what is in it reads its parents' eyes) */ },
    inspect: (e) => (isSeaPart(e) || e.id === SEA ? inspection : null),
    contextMenu: { hitTest, provider: () => null },
  };
}
/** the Sea's own row inspects as its parts do (src/editor/panels/sea.tsx) */
export const seaInspection = inspection;
export const whatOf = (id: string): string => cap(SEA_PART.get(id)?.what ?? '');
