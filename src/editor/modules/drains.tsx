// Drains (Kobina, 16 Oct 2026: "a drains drawing, adding, editing system: open and closed drains; open drains can be V
// or U or storm drains, with customisable depth and height; a storm drain tapered or not; V drains concrete or flat
// stone clad; standalone drains; and drains on either side of a road, like its other furniture"). The game builds them
// (src/gen/drains.ts, src/render/lines.ts); here they are rows under "Drains", drawn as every line in the editor is
// (src/editor/draw.ts: click along the ground, Enter or a double-click ends it, Esc drops it, Backspace takes a point
// back), their path and nodes edited as every path's are, moved and turned whole with the gizmo. Properties sets the
// kind (open U, open V, storm drain, covered), its width, depth and the walls' rise above the ground, a storm drain's
// sloped sides and floor, a V drain's lining, the water standing in it and the rubbish on it.
// A road drawn in the editor carries its own drains, among its sides' furniture (the Roads panel's Right & Left, Right
// and Left groups: src/editor/modules/roadSides.tsx), laid out with its sides in the worker that meshes the roads.
// Saved in world.json `drains` (a road's with the road's id and side, so the game builds them without the road's code).
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Btn, Section, Select, Toggle } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, lockedNow, shown, teardown, type AccraModule } from '../accra';
import { addDrawTool, addOutlineOwner, handleDouble, handlePress, lengthOf, type Pt } from '../draw';
import { host } from '../host';
import { pickPoint } from '../pick';
import { useTools } from '../tools';
import { centred, distToLine, drawnDrains, linesChanged, roadDrains, rowLocal, rowPts, writeLines } from '../lines';
import { Note, Row, setData, setDataStep } from '../ui/props';
import { DRAIN_DEFAULTS, DRAIN_KINDS, DRAIN_LABELS, type DrainKind, type DrainLine, type DrainSpec } from '../../data/worldEdits';

const GROUP = 'g:drains';
const isDrain = (e: EntityBase) => e.kind === 'drain';
const didOf = (e: EntityBase): string => (e.id.startsWith('drain:') ? e.id.slice(6) : e.id);
const KIND_OPTIONS = DRAIN_KINDS.map((k) => ({ value: k, label: DRAIN_LABELS[k] }));
/** a row's name while it is the kind's own (changing the kind renames it) */
const nameOf = (k: DrainKind) => (k === 'storm' ? 'Storm drain' : `${DRAIN_LABELS[k]} drain`);

// ------------------------------------------------------------------ a drain's record and row
/** the section of a record, as the record keeps it (only what its kind uses) */
function specOf(d: Record<string, unknown>): DrainSpec {
  const kind = (DRAIN_KINDS as readonly string[]).includes(String(d.kind)) ? (d.kind as DrainKind) : 'u';
  const r: DrainSpec = { kind, w: +Number(d.w ?? DRAIN_DEFAULTS[kind].w).toFixed(2), d: +Number(d.d ?? DRAIN_DEFAULTS[kind].d).toFixed(2), h: +Number(d.h ?? DRAIN_DEFAULTS[kind].h).toFixed(2) };
  if (kind === 'storm' && d.taper) { r.taper = true; r.base = +Math.min(Number(d.base ?? r.w / 2), r.w - 0.4).toFixed(2); }
  if (kind === 'v' && d.stone) r.stone = true;
  if (kind !== 'closed') {
    if (Number(d.water) > 0) r.water = +Number(d.water).toFixed(2);
    if (Number(d.litter) > 0) r.litter = +Number(d.litter).toFixed(2);
  }
  return r;
}

export function drainRec(e: EntityBase): DrainLine {
  const r: DrainLine = { id: didOf(e), pts: rowPts(e), ...specOf(e.data) };
  if (e.name !== nameOf(r.kind)) r.name = e.name;
  if (!shown(e)) r.hidden = true;
  return r;
}

function drainEntity(r: DrainLine): EntityBase {
  const { cx, cy, local } = centred(r.pts);
  return entity({
    id: `drain:${r.id}`, name: r.name ?? nameOf(r.kind), kind: 'drain', parentId: GROUP,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden,
    data: { local, kind: r.kind, w: r.w, d: r.d, h: r.h, taper: !!r.taper, base: r.base ?? Math.max(0.6, r.w / 2), stone: !!r.stone, water: r.water ?? 0, litter: r.litter ?? 0 },
  });
}

// Draw Drain is drawn as every line is; the kind, width and depth from its options
addDrawTool({
  id: 'drain.draw', closed: false, noun: 'drain',
  done(q) {
    const t = useTools.getState(), spec = { ...DRAIN_DEFAULTS[t.drainKind], w: t.drainW, d: t.drainD };
    useEditor.getState().addEntity(drainEntity({ id: nextId('drain'), pts: q, ...spec }), true, 'Draw drain');
  },
});

/** a drain's line set from its nodes (the history step is the caller's) */
const setPts = (id: string) => (q: Pt[]): void => {
  const cur = useEditor.getState().entities[id];
  if (cur) useEditor.getState().updateEntity(id, { data: { ...cur.data, local: rowLocal(cur, q) } });
};
// the selected drain's path and nodes are the editor's outline (src/editor/draw.ts)
addOutlineOwner({
  pts: (e) => (isDrain(e) && !lockedNow(e) ? rowPts(e) : null),
  set: (e, q) => setPts(e.id)(q),
  closed: () => false,
  label: () => 'Reshape drain',
});
function selectedDrain(): EntityBase | null {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && s.selectedIds.length === 1 && e && isDrain(e) && !lockedNow(e) ? e : null;
}

/** the drain a click landed on: within its width (and a little) of its line */
const P = new THREE.Vector3();
function drainHit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z;
  let best: { id: string; d: number } | null = null;
  for (const e of Object.values(useEditor.getState().entities)) {
    if (!isDrain(e) || !shown(e)) continue;
    const d = distToLine(x, y, rowPts(e)), reach = Number(e.data.w) / 2 + 0.5;
    if (d < reach && (!best || d < best.d)) best = { id: e.id, d };
  }
  return best ? { entityId: best.id, kind: 'drain', subject: null, specificity: MENU_HIT.BODY + 1, distance: probe.ray.origin.distanceTo(P.copy(p)) } : null;
}

// ------------------------------------------------------------------ Properties (a drain's, and a road side's)
/** the section's fields; `set(key, value, label)` writes one (a slider's `label` null: its drag is one step); `walls`:
 *  the walls' rise above the ground is the drain's own (a road side's is set by where it comes: src/roads/sides.ts) */
export function SpecFields({ spec, set, walls = true }: { spec: DrainSpec; set: (k: string, v: unknown, label: string | null) => void; walls?: boolean }) {
  const open = spec.kind !== 'closed', storm = spec.kind === 'storm';
  return (
    <>
      <HistorySlider label="Width (m)" history="Drain width" value={spec.w} min={0.3} max={storm ? 40 : 6} step={0.05} onChange={(v) => set('w', v, null)} />
      <HistorySlider label="Depth (m)" history="Drain depth" value={spec.d} min={0.2} max={storm ? 8 : 3} step={0.05} onChange={(v) => set('d', v, null)} />
      {walls && <HistorySlider label={open ? 'Walls above ground (m)' : 'Slabs above ground (m)'} history="Drain walls" value={spec.h} min={0} max={storm ? 1.5 : 0.6} step={0.01} onChange={(v) => set('h', v, null)} />}
      {storm && <Toggle label="Sloped sides (tapered)" value={!!spec.taper} onChange={(v) => set('taper', v, 'Drain sides')} />}
      {storm && spec.taper && <HistorySlider label="Floor width (m)" history="Drain floor" value={spec.base ?? spec.w / 2} min={0.6} max={Math.max(0.6, spec.w - 0.4)} step={0.1} onChange={(v) => set('base', v, null)} />}
      {spec.kind === 'v' && <Select label="Lining" value={spec.stone ? 'stone' : 'concrete'} options={[{ value: 'concrete', label: 'Concrete' }, { value: 'stone', label: 'Flat stones in mortar' }]}
        onChange={(v) => set('stone', v === 'stone', 'Drain lining')} />}
      {open && <HistorySlider label="Water (m deep)" history="Drain water" value={spec.water ?? 0} min={0} max={Math.min(3, spec.d)} step={0.01} onChange={(v) => set('water', v, null)} />}
      {open && <HistorySlider label="Rubbish on it" history="Drain rubbish" value={spec.litter ?? 0} min={0} max={1} step={0.05} onChange={(v) => set('litter', v, null)} />}
    </>
  );
}

/** a drain's kind changed: the new kind's section (its own sizes: a storm drain is not a gutter) */
function kindChange(id: string, kind: DrainKind): void {
  const s = useEditor.getState(), cur = s.entities[id];
  if (!cur) return;
  const def = DRAIN_DEFAULTS[kind];
  s.pushHistory('Drain kind');
  s.updateEntity(id, {
    name: cur.name === nameOf(specOf(cur.data).kind) ? nameOf(kind) : cur.name,
    data: { ...cur.data, kind, w: def.w, d: def.d, h: def.h, taper: !!def.taper, base: def.base ?? Math.max(0.6, def.w / 2), stone: !!def.stone, water: def.water ?? 0, litter: def.litter ?? 0 },
  });
}

function DrainProps({ entity: e }: { entity: EntityBase }) {
  const r = drainRec(e);
  return (
    <>
      <Section title="Drain">
        <Row label="Line">{lengthOf(r.pts).toFixed(1)} m · {r.pts.length} nodes</Row>
        <Select label="Kind" value={r.kind} options={KIND_OPTIONS} onChange={(v) => kindChange(e.id, v as DrainKind)} />
        <SpecFields spec={{ ...r, base: Number(e.data.base) }} set={(k, v, label) => (label ? setDataStep(e.id, k, v, label) : setData(e.id, k, v))} />
      </Section>
      <Note>{r.kind === 'closed'
        ? 'Precast slabs over the channel, a grate in every third.'
        : 'Cut into the ground: each side on its own ground, the floor following the lower side. Water stands in it and flows; the rubbish drifts on it.'}
        {' '}Drag a node to reshape it (Ctrl or ⌘ picks more, or boxes them; Delete takes them out), double-click the line to add a node, a node to take it out; Move (M) and Turn (R) the whole drain.</Note>
      <div className="btn-row">
        <Btn onClick={() => useEditor.getState().duplicateEntities([e.id])}>Duplicate</Btn>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ the module
const box = new THREE.Box3();
export function drainsModule(): AccraModule {
  return {
    id: 'drains',
    title: 'Drains',
    kind: 'drain',
    seed() {
      drawnDrains.clear();
      const out: EntityBase[] = [entity({ id: GROUP, name: 'Drains', kind: 'group', data: { undeletable: true } })];
      for (const r of host().worldEdits.data.drains ?? []) {
        // (a road's drains are the road's: laid again from it)
        if (r.road) { if (!roadDrains.has(r.id)) roadDrains.set(r.id, r); continue; }
        drawnDrains.set(r.id, r);
        out.push(drainEntity(r));
      }
      return out;
    },
    apply(e) {
      if (!isDrain(e)) return;
      const r = drainRec(e), was = drawnDrains.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      drawnDrains.set(r.id, r);
      linesChanged();
    },
    removed(e) {
      if (!isDrain(e) || teardown.on) return;
      drawnDrains.delete(didOf(e));
      linesChanged();
    },
    save() { writeLines(); },
    gizmo: (e) => (isDrain(e) && !lockedNow(e) ? { translate: true, rotate: true, planar: true } : null),
    pressAt(probe) {
      const e = useEditor.getState().activeTool === 'drain.draw' ? null : selectedDrain();
      return e ? handlePress(probe, rowPts(e), setPts(e.id), 'Reshape drain') : null;
    },
    doubleClickAt(probe) { const e = selectedDrain(); return e ? handleDouble(probe, rowPts(e), false, setPts(e.id), 'Reshape drain') : false; },
    ownOutline: (e) => isDrain(e),
    bounds(e, out) {
      if (!isDrain(e)) return false;
      const q = rowPts(e), h = host(), dep = Number(e.data.d);
      if (q.length < 2) return false;
      box.makeEmpty();
      for (const [x, y] of q) { const g = h.terrain.heightAt(x, y); box.expandByPoint(new THREE.Vector3(x, g - dep, -y)).expandByPoint(new THREE.Vector3(x, g + 0.5, -y)); }
      out.copy(box).expandByScalar(Number(e.data.w) / 2 + 0.3);
      return true;
    },
    duplicable: (e) => isDrain(e),
    contextMenu: { hitTest: drainHit, provider: () => null },
    PropertiesComponent: ({ entity: e }) => (isDrain(e) ? <DrainProps entity={e} /> : null),
  };
}
