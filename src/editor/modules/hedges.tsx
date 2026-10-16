// Hedges (Kobina, 16 Oct 2026: "hedges drawing, adding, editing using paths, with reasonable customisations;
// procedural and very cheap"). The game builds them (src/gen/hedges.ts, src/render/lines.ts); here they are rows under
// "Hedges", drawn as every line in the editor is (src/editor/draw.ts: click along the ground, Enter or a double-click
// ends it, Esc drops it, Backspace takes a point back), their path and nodes edited as every path's are, moved and
// turned whole with the gizmo. Properties: the plant (the hedges of Accra's compounds and medians: golden duranta,
// ficus, ixora, bougainvillea, copper leaf, hibiscus, croton), its section (clipped box, rounded, wider at the foot),
// height and width, how neatly it is clipped (a loose hedge's outline wanders) and how much it is in flower.
// Saved in world.json `hedges`.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Btn, Section, Select } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, lockedNow, shown, teardown, type AccraModule } from '../accra';
import { addDrawTool, addOutlineOwner, handleDouble, handlePress, lengthOf, type Pt } from '../draw';
import { host } from '../host';
import { pickPoint } from '../pick';
import { useTools } from '../tools';
import { centred, distToLine, hedgeLines, linesChanged, rowLocal, rowPts, writeLines } from '../lines';
import { Note, Row, setData, setDataStep } from '../ui/props';
import { HEDGE_DEFAULT, HEDGE_PLANTS, HEDGE_SHAPES, type HedgeLine } from '../../data/worldEdits';

const GROUP = 'g:hedges';
const isHedge = (e: EntityBase) => e.kind === 'hedge';
const hidOf = (e: EntityBase): string => (e.id.startsWith('hedge:') ? e.id.slice(6) : e.id);
const PLANT_OPTIONS = HEDGE_PLANTS.map((p, i) => ({ value: String(i), label: p.label }));
const SHAPE_OPTIONS = HEDGE_SHAPES.map((s, i) => ({ value: String(i), label: s }));

export function hedgeRec(e: EntityBase): HedgeLine {
  const d = e.data;
  const r: HedgeLine = {
    id: hidOf(e), pts: rowPts(e), h: +Number(d.h ?? HEDGE_DEFAULT.h).toFixed(2), w: +Number(d.w ?? HEDGE_DEFAULT.w).toFixed(2),
    plant: Number(d.plant ?? HEDGE_DEFAULT.plant), shape: Number(d.shape ?? HEDGE_DEFAULT.shape),
    trim: +Number(d.trim ?? HEDGE_DEFAULT.trim).toFixed(2), flowers: +Number(d.flowers ?? HEDGE_DEFAULT.flowers).toFixed(2),
  };
  if (e.name !== 'Hedge') r.name = e.name;
  if (!shown(e)) r.hidden = true;
  return r;
}

function hedgeEntity(r: HedgeLine): EntityBase {
  const { cx, cy, local } = centred(r.pts);
  return entity({
    id: `hedge:${r.id}`, name: r.name ?? 'Hedge', kind: 'hedge', parentId: GROUP,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden,
    data: { local, h: r.h, w: r.w, plant: r.plant, shape: r.shape, trim: r.trim, flowers: r.flowers },
  });
}

// Draw Hedge is drawn as every line is; its plant, shape, height and width from its options
addDrawTool({
  id: 'hedge.draw', closed: false, noun: 'hedge',
  done(q) {
    const t = useTools.getState();
    useEditor.getState().addEntity(hedgeEntity({ id: nextId('hedge'), pts: q, ...HEDGE_DEFAULT, h: t.hedgeH, w: t.hedgeW, plant: t.hedgePlant, shape: t.hedgeShape }), true, 'Draw hedge');
  },
});

const setPts = (id: string) => (q: Pt[]): void => {
  const cur = useEditor.getState().entities[id];
  if (cur) useEditor.getState().updateEntity(id, { data: { ...cur.data, local: rowLocal(cur, q) } });
};
addOutlineOwner({
  pts: (e) => (isHedge(e) && !lockedNow(e) ? rowPts(e) : null),
  set: (e, q) => setPts(e.id)(q),
  closed: () => false,
  label: () => 'Reshape hedge',
});
function selectedHedge(): EntityBase | null {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && s.selectedIds.length === 1 && e && isHedge(e) && !lockedNow(e) ? e : null;
}

/** the hedge a click landed on: within its width of its line, up to its height */
const P = new THREE.Vector3();
function hedgeHit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z, g = host().terrain.heightAt(x, y);
  let best: { id: string; d: number } | null = null;
  for (const e of Object.values(useEditor.getState().entities)) {
    if (!isHedge(e) || !shown(e)) continue;
    const d = distToLine(x, y, rowPts(e));
    if (d < Number(e.data.w) / 2 + 0.25 && p.y < g + Number(e.data.h) + 0.4 && (!best || d < best.d)) best = { id: e.id, d };
  }
  return best ? { entityId: best.id, kind: 'hedge', subject: null, specificity: MENU_HIT.BODY + 1, distance: probe.ray.origin.distanceTo(P.copy(p)) } : null;
}

function HedgeProps({ entity: e }: { entity: EntityBase }) {
  const r = hedgeRec(e), flowers = HEDGE_PLANTS[r.plant]?.flower != null;
  return (
    <>
      <Section title="Hedge">
        <Row label="Line">{lengthOf(r.pts).toFixed(1)} m · {r.pts.length} nodes</Row>
        <Select label="Plant" value={String(r.plant)} options={PLANT_OPTIONS} onChange={(v) => setDataStep(e.id, 'plant', Number(v), 'Hedge plant')} />
        <Select label="Shape" value={String(r.shape)} options={SHAPE_OPTIONS} onChange={(v) => setDataStep(e.id, 'shape', Number(v), 'Hedge shape')} />
        <HistorySlider label="Height (m)" history="Hedge height" value={r.h} min={0.3} max={4} step={0.05} onChange={(v) => setData(e.id, 'h', v)} />
        <HistorySlider label="Width (m)" history="Hedge width" value={r.w} min={0.3} max={3} step={0.05} onChange={(v) => setData(e.id, 'w', v)} />
        <HistorySlider label="Clipped (loose .. neat)" history="Hedge clipping" value={r.trim} min={0} max={1} step={0.05} onChange={(v) => setData(e.id, 'trim', v)} />
        {flowers && <HistorySlider label="In flower" history="Hedge flowers" value={r.flowers} min={0} max={1} step={0.05} onChange={(v) => setData(e.id, 'flowers', v)} />}
      </Section>
      <Note>Drag a node to reshape it (Ctrl or ⌘ picks more, or boxes them; Delete takes them out), double-click the line to add a node, a node to take it out; Move (M) and Turn (R) the whole hedge. It stands on the ground section by section.</Note>
      <div className="btn-row">
        <Btn onClick={() => useEditor.getState().duplicateEntities([e.id])}>Duplicate</Btn>
      </div>
    </>
  );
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
    gizmo: (e) => (isHedge(e) && !lockedNow(e) ? { translate: true, rotate: true, planar: true } : null),
    pressAt(probe) {
      const e = useEditor.getState().activeTool === 'hedge.draw' ? null : selectedHedge();
      return e ? handlePress(probe, rowPts(e), setPts(e.id), 'Reshape hedge') : null;
    },
    doubleClickAt(probe) { const e = selectedHedge(); return e ? handleDouble(probe, rowPts(e), false, setPts(e.id), 'Reshape hedge') : false; },
    ownOutline: (e) => isHedge(e),
    bounds(e, out) {
      if (!isHedge(e)) return false;
      const q = rowPts(e), h = host(), ht = Number(e.data.h);
      if (q.length < 2) return false;
      box.makeEmpty();
      for (const [x, y] of q) { const g = h.terrain.heightAt(x, y); box.expandByPoint(new THREE.Vector3(x, g, -y)).expandByPoint(new THREE.Vector3(x, g + ht, -y)); }
      out.copy(box).expandByScalar(Number(e.data.w) / 2 + 0.2);
      return true;
    },
    duplicable: (e) => isHedge(e),
    contextMenu: { hitTest: hedgeHit, provider: () => null },
    PropertiesComponent: ({ entity: e }) => (isHedge(e) ? <HedgeProps entity={e} /> : null),
  };
}
