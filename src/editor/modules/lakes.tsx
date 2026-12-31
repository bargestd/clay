// Lakes in a project of one's own (the Water pack): an outline drawn on the floor with the Lake tool, let into it with a bed and still water by
// src/render/water/lakes.ts. Moved and turned with the gizmo, reshaped by its nodes, several merged into one (src/editor/pathKind.ts), its look in
// Properties. Saved in world.json `water`. (The city's own waters are painted into its terrain: src/editor/modules/water.tsx.)
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import type { LakeLook, WaterBodyRec } from '../../data/worldEdits';
import { LAKE, lakesNow } from '../../render/water/lakes';
import { entity, shown, teardown, type AccraModule } from '../accra';
import type { Pt } from '../draw';
import { host } from '../host';
import { centred, rowLocal, rowPts } from '../lines';
import { definePath } from '../pathKind';
import { pickPoint } from '../pick';
import { setDataStep } from '../ui/props';
import { color, group, slider, type Items } from '../ui/panel/items';

const GROUP = 'group:lakes';
const isLake = (e: EntityBase): boolean => e.data.lake === true;
const lookOf = (e: EntityBase): LakeLook & { level: number } => {
  const n = (k: 'depth' | 'slope' | 'clear' | 'waves' | 'level'): number => Number(e.data[k] ?? LAKE[k]);
  return { depth: n('depth'), slope: n('slope'), clear: n('clear'), waves: n('waves'), level: n('level'), colour: String(e.data.colour ?? LAKE.colour), bed: String(e.data.bed ?? LAKE.bed) };
};
const recOf = (e: EntityBase): WaterBodyRec => { const { level, ...own } = lookOf(e); return { id: e.id, name: e.name, shape: 'lake', pts: rowPts(e), level, ...(e.visible ? {} : { hidden: true }), own }; };
const rowOf = (id: string, name: string, pts: Pt[], data: Record<string, unknown>, hidden = false): EntityBase => {
  const { cx, cy, local } = centred(pts);
  return entity({ id, name, kind: 'water', parentId: GROUP, visible: !hidden, position: [cx, host().terrain.heightAt(cx, cy), -cy], data: { ...data, lake: true, local } });
};
const seedRow = (r: WaterBodyRec): EntityBase => rowOf(r.id, r.name, r.pts, { ...r.own, level: r.level }, r.hidden);

const recs = new Map<string, WaterBodyRec>();
let due = 0;
/** drawn once a frame at most, however many rows changed */
const flush = (): void => { due ||= requestAnimationFrame(() => { due = 0; lakesNow()?.set([...recs.values()]); }); }; // core: a change drawn once, not a loop

export const lakePath = definePath({
  kind: 'water', noun: ['lake', 'lakes'], is: isLake, closed: true,
  pts: rowPts, set: (e, q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, local: rowLocal(e, q) } }),
  make: (q, _g, look) => rowOf(nextId('water'), look?.name ?? `Lake ${recs.size + 1}`, q, look ? { ...look.data } : {}),
  draw: { tool: 'place.water', noun: 'lake', done: (q) => { const e = lakePath.spec.make!(q, []); useEditor.getState().addEntities([e], [e.id], 'Draw lake'); } },
});

const inside = (x: number, y: number, q: readonly Pt[]): boolean => {
  let on = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < q[i][0] + ((y - q[i][1]) / (q[j][1] - q[i][1])) * (q[j][0] - q[i][0])) on = !on;
  return on;
};
function hit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y); if (!p) return null;
  for (const e of Object.values(useEditor.getState().entities)) if (isLake(e) && shown(e) && inside(p.x, -p.z, rowPts(e))) return { entityId: e.id, kind: 'water', subject: null, specificity: MENU_HIT.BODY - 1, distance: probe.ray.origin.distanceTo(p) + 0.3 };
  return null;
}

export function lakesModule(): AccraModule {
  return {
    id: 'lakes', title: 'Lakes', kind: 'water',
    seed() {
      recs.clear();
      const l = (host().worldEdits.data.water ?? []).filter((r) => r.own); for (const r of l) recs.set(r.id, r);
      return [entity({ id: GROUP, name: 'Lakes', kind: 'group', data: { undeletable: true } }), ...l.map(seedRow)];
    },
    apply(e) { if (!isLake(e)) return; const r = recOf(e); if (JSON.stringify(recs.get(e.id)) !== JSON.stringify(r)) { recs.set(e.id, r); flush(); } },
    removed(e) { if (!isLake(e) || teardown.on) return; recs.delete(e.id); flush(); },
    bounds(e, out) {
      if (!isLake(e)) return false;
      const q = rowPts(e), l = lookOf(e), xs = q.map((p) => p[0]), ys = q.map((p) => p[1]), g = host().terrain.heightAt(...q[0]);
      out.min.set(Math.min(...xs), g - l.depth, -Math.max(...ys)); out.max.set(Math.max(...xs), g, -Math.min(...ys));
      return true;
    },
    save() { host().worldEdits.set('water', recs.size ? [...recs.values()] : undefined); },
    ...lakePath.hooks,
    contextMenu: { hitTest: hit, provider: () => null },
  };
}

export function lakesPanel(e: EntityBase): Items {
  if (!isLake(e)) return [];
  const l = lookOf(e), set = (k: string, label: string) => (v: number | string) => setDataStep(e.id, k, v, label);
  return [
    group('Water', [
      slider('Level', l.level, [-2, -0.05, 0.01], set('level', 'Water level'), { suffix: 'm', hint: 'from the floor round it' }),
      color('Colour', l.colour, set('colour', 'Water colour')),
      slider('Clearness', l.clear, [0.2, 15, 0.1], set('clear', 'Clearness'), { suffix: 'm', hint: 'how far one sees into it' }),
      slider('Ripples', l.waves, [0, 1, 0.01], set('waves', 'Ripples'), { hint: 'the wind raises them too' }),
    ]),
    group('Bed', [
      slider('Depth', l.depth, [0.3, 12, 0.1], set('depth', 'Depth'), { suffix: 'm' }),
      slider('Bank', l.slope, [0.1, 2, 0.01], set('slope', 'Bank'), { hint: 'how steeply it falls away from its edge' }),
      color('Bed colour', l.bed, set('bed', 'Bed colour')),
    ]),
    ...lakePath.panel(e),
  ];
}
