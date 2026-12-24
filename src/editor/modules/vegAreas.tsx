// Planted areas (Clay's vegetation layer, made in the game's vegetation): an outline drawn on the ground (Plant Area tool:
// click round it, Enter closes it) filled with trees and shrubs at a density, in a mix of the city's species and a
// range of sizes, kept off water, buildings and roads; optionally the pipeline's own plants inside taken out first (a
// park laid out new). The plants are not stored: each block the area covers keeps where it may plant (a mask of 5 m
// cells, worked out here from the ground classes and the editor's road index) and the planting's numbers, and the
// generation workers scatter them with the block's other plants (src/gen/worldEditsPlants.ts), drawn by the vegetation
// like any other plant (no draw added, thinned on lighter presets as the city's are). Saved in world.json `vegAreas`
// (the rows) and `blocks[...].plants.areas` (what the workers read). An area in a block the pipeline left without plants
// shows after a reload (the vegetation's sites are fixed at start).
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { entity, seededRows, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { regenBlock } from '../regen';
import { bboxOf, inside, type Pt } from '../draw';
import { definePath } from '../pathKind';
import { place } from '../../render/placeWorker';
import type { PlantLeaves, VegArea, VegAreaRec } from '../../data/worldEdits';

const GROUP = 'g:vegareas';
export const isArea = (e: EntityBase) => e.kind === 'vegetation' && e.data.area === true;
/** the city's own mix (street, park, umbrella, small, casuarina, shrub, palm), the Paint Plants brush's */
const CITY_MIX = [0.3, 0.2, 0.1, 0.2, 0.05, 0.1, 0.05];
export const PRESETS: { name: string; mix: number[]; density: number; k: [number, number] }[] = [
  { name: 'City mix', mix: CITY_MIX, density: 120, k: [16, 22] },
  { name: 'Palm grove', mix: [0, 0, 0, 0, 0, 0.1, 0.9], density: 90, k: [18, 24] },
  { name: 'Woodland', mix: [0.1, 0.45, 0.2, 0.15, 0.05, 0.05, 0], density: 220, k: [18, 26] },
  { name: 'Mango orchard', mix: [0, 0, 0, 1, 0, 0, 0], density: 110, k: [17, 21] },
  { name: 'Shrubs', mix: [0, 0, 0, 0, 0, 1, 0], density: 400, k: [12, 16] },
  { name: 'Casuarina windbreak', mix: [0, 0, 0, 0, 1, 0, 0], density: 300, k: [20, 25] },
];
export const ringOf = (e: EntityBase) => (e.data.ring as Pt[] | undefined) ?? [];

function groupEntity(): EntityBase { return entity({ id: GROUP, name: 'Planted areas', kind: 'group', data: { undeletable: true } }); }

function addArea(ring: Pt[]): void {
  const s = useEditor.getState(), id = nextId('veg'), p = PRESETS[0];
  const n = Object.values(s.entities).filter(isArea).length + 1;
  const e = entity({ id, name: `Planted area ${n}`, kind: 'vegetation', parentId: GROUP, position: [ring[0][0], host().terrain.heightAt(...ring[0]), -ring[0][1]],
    data: { area: true, ring, mix: [...p.mix], density: p.density, k: [...p.k], seed: Math.floor(Math.random() * 1e6), clear: false } });
  s.addEntities(s.entities[GROUP] ? [e] : [groupEntity(), e], [id], 'Plant area');
}
/** a new one round `ring` laid as `look` is (Merge: the first picked), under its group */
const likeOf = (look: EntityBase, ring: Pt[]): EntityBase => entity({ id: nextId('veg'), name: look.name, kind: look.kind, parentId: look.parentId,
  position: [ring[0][0], host().terrain.heightAt(...ring[0]), -ring[0][1]], data: { ...look.data, ring } });
// one path kind (src/editor/pathKind.ts): its outline in world metres (data.ring), drawn with its tool, merged into one
export const areaPath = definePath({
  kind: 'vegetation', noun: ['planted area', 'planted areas'], is: isArea, closed: true, pts: ringOf,
  set: (e, q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, ring: q } }),
  label: () => 'Reshape planted area',
  make: (q, _g, look) => likeOf(look!, q),
  draw: { tool: 'place.vegetation', noun: 'planted area', done: addArea },
  off: { move: 'its outline is kept in world metres (data.ring): Move and Turn would leave it behind (a follow-up)', copy: 'Duplicate would lay a second on top of it (Draw another, or Merge)' },
});

// ------------------------------------------------------------------ into the blocks
/** the area into the blocks' edits (out of those it left), and their plants made again; its masks are made in the
 *  place worker (src/gen/place/areas.ts), a newer ask for the same area replacing one on its way */
const asked = new Map<string, number>();
async function write(e: EntityBase | null, id: string): Promise<void> {
  const mine = (asked.get(id) ?? 0) + 1;
  asked.set(id, mine);
  let masks: Record<string, string> = {};
  if (e && shown(e)) {
    const d = e.data;
    const area: VegAreaRec = { id, name: e.name, ring: ringOf(e), mix: d.mix as number[], density: Number(d.density), k: d.k as [number, number], seed: Number(d.seed) };
    masks = await place<Record<string, string>>({ type: 'vegmask', area });
    if (asked.get(id) !== mine) return;
  }
  const blocks = host().worldEdits.data.blocks, touched = new Set<string>();
  for (const [k, b] of Object.entries(blocks)) {
    const l = b.plants?.areas;
    if (!l?.some((a) => a.id === id)) continue;
    b.plants!.areas = l.filter((a) => a.id !== id);
    if (!b.plants!.areas.length) delete b.plants!.areas;
    if (!Object.keys(b.plants!).length) delete b.plants;
    if (!Object.keys(b).length) delete blocks[k];
    touched.add(k);
  }
  if (e) {
    const d = e.data;
    for (const [k, mask] of Object.entries(masks)) {
      const a: VegArea = { id, mask, mix: (d.mix as number[]).map((v) => +v.toFixed(3)), density: Number(d.density), k: d.k as [number, number], seed: Number(d.seed), ...(d.clear ? { clear: true } : {}), ...(d.leaves ? { leaves: d.leaves as PlantLeaves } : {}) };
      const b = (blocks[k] ??= {}), p = (b.plants ??= {});
      (p.areas ??= []).push(a);
      touched.add(k);
    }
  }
  for (const k of touched) regenBlock(k, ['veg']);
}

// ------------------------------------------------------------------ picking
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const x = g.x, y = -g.z, s = useEditor.getState();
  for (const e of Object.values(s.entities)) {
    if (isArea(e) && shown(e) && inside(x, y, ringOf(e))) return { entityId: e.id, kind: 'vegetation', subject: { area: e.id }, specificity: MENU_HIT.BODY - 2, distance: probe.ray.origin.distanceTo(g) + 0.5 };
  }
  return null;
}

// ------------------------------------------------------------------ the module
export function vegAreasModule(): AccraModule {
  return {
    id: 'vegareas',
    title: 'Planted areas',
    kind: 'vegetation',
    seed() {
      const saved = host().worldEdits.data.vegAreas ?? [];
      return [groupEntity(), ...saved.map((r) => entity({ id: r.id, name: r.name, kind: 'vegetation', parentId: GROUP, visible: !r.hidden,
        position: [r.ring[0][0], host().terrain.heightAt(...r.ring[0]), -r.ring[0][1]],
        data: { area: true, ring: r.ring, mix: r.mix, density: r.density, k: r.k, seed: r.seed, clear: !!r.clear, ...(r.leaves ? { leaves: r.leaves } : {}) } }))];
    },
    apply(e, prev) {
      if (!isArea(e)) return;
      const same = prev && prev.data === e.data && prev.visible === e.visible;
      const fail = (err: unknown) => console.warn('planted area', err);
      if (!same && prev !== undefined) void write(e, e.id).catch(fail);
      else if (!prev && !host().worldEdits.data.vegAreas?.some((r) => r.id === e.id)) void write(e, e.id).catch(fail);
    },
    removed(e) {
      if (!isArea(e)) return;
      void write(null, e.id).catch((err: unknown) => console.warn('planted area', err));
    },
    save() {
      const list: VegAreaRec[] = seededRows(isArea).map((e) => ({
        id: e.id, name: e.name, ring: ringOf(e), mix: e.data.mix as number[], density: Number(e.data.density), k: e.data.k as [number, number],
        seed: Number(e.data.seed), ...(e.data.clear ? { clear: true } : {}), ...(e.data.leaves ? { leaves: e.data.leaves as PlantLeaves } : {}), ...(!e.visible ? { hidden: true } : {}),
      }));
      const d = host().worldEdits.data;
      if (list.length) d.vegAreas = list; else delete d.vegAreas;
    },
    canReparent: (e, parent) => !isArea(e) || parent?.id === GROUP,
    ...areaPath.hooks,
    bounds(e, out) {
      if (!isArea(e)) return false;
      const t = host().terrain, b = bboxOf(ringOf(e), 5);
      out.min.set(b[0], t.heightAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) - 3, -b[3]);
      out.max.set(b[2], out.min.y + 25, -b[1]);
      return true;
    },
    contextMenu: { hitTest, provider: () => null },
  };
}

