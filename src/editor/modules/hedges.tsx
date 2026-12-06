// Hedges (Kobina, 16 Oct 2026: "hedges drawing, adding, editing using paths, with reasonable customisations;
// procedural and very cheap"). The game builds them (src/gen/hedges.ts, src/render/lines.ts); here they are rows under
// "Hedges", drawn as every line in the editor is (src/editor/draw.ts: click along the ground, Enter or a double-click
// ends it, Esc drops it, Backspace takes a point back), their path and nodes edited as every path's are, moved and
// turned whole with the gizmo. Properties (src/editor/panels/hedge.tsx): the plant (the hedges of Accra's compounds and
// medians: golden duranta, ficus, ixora, bougainvillea, copper leaf, hibiscus, croton), its section (clipped box,
// rounded, wider at the foot), height and width, how neatly it is clipped (a loose hedge's outline wanders) and how
// much it is in flower. Saved in world.json `hedges`.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown, teardown, type AccraModule } from '../accra';
import type { Pt } from '../draw';
import { distToRuns, gapsIn } from '../paths';
import { definePath } from '../pathKind';
import { host } from '../host';
import { pickPoint } from '../pick';
import { useTools } from '../tools';
import { centred, hedgeLines, linesChanged, rowLocal, rowPts, writeLines } from '../lines';
import { HEDGE_DEFAULT, type HedgeLine } from '../../data/worldEdits';

const GROUP = 'g:hedges';
export const isHedge = (e: EntityBase) => e.kind === 'hedge';
const hidOf = (e: EntityBase): string => (e.id.startsWith('hedge:') ? e.id.slice(6) : e.id);

export function hedgeRec(e: EntityBase): HedgeLine {
  const d = e.data;
  const r: HedgeLine = {
    id: hidOf(e), pts: rowPts(e), h: +Number(d.h ?? HEDGE_DEFAULT.h).toFixed(2), w: +Number(d.w ?? HEDGE_DEFAULT.w).toFixed(2),
    plant: Number(d.plant ?? HEDGE_DEFAULT.plant), shape: Number(d.shape ?? HEDGE_DEFAULT.shape),
    trim: +Number(d.trim ?? HEDGE_DEFAULT.trim).toFixed(2), flowers: +Number(d.flowers ?? HEDGE_DEFAULT.flowers).toFixed(2),
  };
  const gaps = hedgeGaps(e, r.pts.length);
  if (gaps.length) r.gaps = gaps;
  if (e.name !== 'Hedge') r.name = e.name;
  if (!shown(e)) r.hidden = true;
  return r;
}
/** where a hedge is broken (src/editor/paths.ts: one hedge in parts) */
const hedgeGaps = (e: EntityBase, n = rowPts(e).length): number[] => gapsIn(e.data, n);

function hedgeEntity(r: HedgeLine): EntityBase {
  const { cx, cy, local } = centred(r.pts);
  return entity({
    id: `hedge:${r.id}`, name: r.name ?? 'Hedge', kind: 'hedge', parentId: GROUP,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden,
    data: { local, h: r.h, w: r.w, plant: r.plant, shape: r.shape, trim: r.trim, flowers: r.flowers, ...(r.gaps?.length ? { gaps: [...r.gaps] } : {}) },
  });
}

/** a hedge's line set from its nodes, with where it is broken when `gaps` is given. The history step is the caller's */
const setPts = (id: string) => (q: Pt[], gaps?: number[]): void => {
  const cur = useEditor.getState().entities[id];
  if (!cur) return;
  const data: Record<string, unknown> = { ...cur.data, local: rowLocal(cur, q) };
  if (gaps) { if (gaps.length) data.gaps = gaps; else delete data.gaps; }
  useEditor.getState().updateEntity(id, { data });
};

/** a new hedge along `q` (broken at `gaps`) as hedge `e` is: its plant, shape, size, clipping, flowers, name */
function hedgeLike(e: EntityBase, q: Pt[], gaps: number[]): EntityBase {
  const r = hedgeRec(e);
  return hedgeEntity({ ...r, id: nextId('hedge'), pts: q, ...(gaps.length ? { gaps } : {}), hidden: undefined });
}

// a hedge is a path (src/editor/pathKind.ts): its nodes dragged, added and taken out, one hedge in parts (broken apart,
// joined, a part broken away, a stretch deleted: Kobina, 5 Dec 2026, every path has what the others have), merged end to
// end into one as the first picked is, drawn with Draw Hedge (its plant, shape, height and width from its options)
export const hedgePath = definePath({
  kind: 'hedge', noun: ['hedge', 'hedges'],
  is: isHedge,
  pts: rowPts,
  set: (e, q, gaps) => setPts(e.id)(q, gaps),
  closed: false,
  gaps: (e) => hedgeGaps(e),
  make(q, gaps, look) {
    if (look) return hedgeLike(look, q, gaps);
    const t = useTools.getState();
    return hedgeEntity({ id: nextId('hedge'), pts: q, ...(gaps.length ? { gaps } : {}), ...HEDGE_DEFAULT, h: t.hedgeH, w: t.hedgeW, plant: t.hedgePlant, shape: t.hedgeShape });
  },
  draw: { tool: 'hedge.draw' },
  bodyReach: (e) => Number(e.data.w) / 2 + 0.3,
  // (any hedge may be copied: they are all the editor's own)
  duplicable: () => true,
});

/** the hedge a click landed on: within its width of its line, up to its height */
const P = new THREE.Vector3();
function hedgeHit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z, g = host().terrain.heightAt(x, y);
  let best: { id: string; d: number } | null = null;
  for (const e of Object.values(useEditor.getState().entities)) {
    if (!isHedge(e) || !shown(e)) continue;
    const q = rowPts(e), d = distToRuns(x, y, q.flat(), hedgeGaps(e, q.length));
    if (d < Number(e.data.w) / 2 + 0.25 && p.y < g + Number(e.data.h) + 0.4 && (!best || d < best.d)) best = { id: e.id, d };
  }
  return best ? { entityId: best.id, kind: 'hedge', subject: null, specificity: MENU_HIT.BODY + 1, distance: probe.ray.origin.distanceTo(P.copy(p)) } : null;
}

const box = new THREE.Box3();
export function hedgesModule(): AccraModule {
  return {
    id: 'hedges',
    title: 'Hedges',
    kind: 'hedge',
    seed() {
      hedgeLines.clear();
      const out: EntityBase[] = [entity({ id: GROUP, name: 'Hedges', kind: 'group', data: { undeletable: true } })];
      for (const r of host().worldEdits.data.hedges ?? []) { hedgeLines.set(r.id, r); out.push(hedgeEntity(r)); }
      return out;
    },
    apply(e) {
      if (!isHedge(e)) return;
      const r = hedgeRec(e), was = hedgeLines.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      hedgeLines.set(r.id, r);
      linesChanged();
    },
    removed(e) {
      if (!isHedge(e) || teardown.on) return;
      hedgeLines.delete(hidOf(e));
      linesChanged();
    },
    save() { writeLines(); },
    ...hedgePath.hooks,
    bounds(e, out) {
      if (!isHedge(e)) return false;
      const q = rowPts(e), h = host(), ht = Number(e.data.h);
      if (q.length < 2) return false;
      box.makeEmpty();
      for (const [x, y] of q) { const g = h.terrain.heightAt(x, y); box.expandByPoint(new THREE.Vector3(x, g, -y)).expandByPoint(new THREE.Vector3(x, g + ht, -y)); }
      out.copy(box).expandByScalar(Number(e.data.w) / 2 + 0.2);
      return true;
    },
    contextMenu: { hitTest: hedgeHit, provider: () => null },
  };
}
