// Power lines: Clay's Power Line (flight-sim src/sculptor/modules/powerlines: a run of poles, wires sagging between
// them) drawn with the city's own utility poles and cables (src/render/powerLines.ts). Since 16 Oct 2026 (Kobina: power
// lines drawn and edited as rivers, walls and roads are) a line is drawn as every line in the editor is
// (src/editor/draw.ts): click along the ground, Enter or a double-click ends it; a pole stands on each corner and
// between them no further apart than its interval. Selected, its path and nodes are the editor's outline (dragged,
// added, taken out, picked by the run or a box); the gizmo moves and turns it whole; its interval, height and kind of
// pole are in Properties. A line put down before (a straight run of so many poles) opens as a two-node line. Clay's
// crossarm spread and wire count are the city pole's: three conductors on the cross-arm and the low-voltage line below.
// Saved in world.json `powerLines`; "Power lines" in Layers holds them.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Btn, Section, Select } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import { addDrawTool, addOutlineOwner, handleDouble, handlePress, lengthOf, type Pt } from '../draw';
import { host } from '../host';
import { pickPoint } from '../pick';
import { Note, Row, setData, setDataStep } from '../ui/props';
import { polesOf, type PowerLinePlace, type PowerLines } from '../../render/powerLines';
import { polesAlong } from '../../gen/place/lines';

const GROUP = 'g:powerlines';
const isLine = (e: EntityBase) => e.kind === 'powerline';
const pidOf = (e: EntityBase): string => (e.id.startsWith('pwr:') ? e.id.slice(4) : e.id);

let drawer: PowerLines | null = null;
const drawerReady = (): Promise<PowerLines> => host().powerLines().then((d) => (drawer = d));
const lines = new Map<string, PowerLinePlace>();

/** a line's points now (local m): its own points about its middle, turned and moved with its row */
function linePts(e: EntityBase): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return ((e.data.local as Pt[] | undefined) ?? []).map(([u, v]) => [+(w.x + u * c - v * s).toFixed(2), +(-w.z + u * s + v * c).toFixed(2)]);
}

/** points on the ground (local m) as a line's own, about its row's place and turn */
function localOf(e: EntityBase, q: readonly Pt[]): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return q.map(([x, y]) => { const dx = x - w.x, dy = y + w.z; return [+(dx * c + dy * s).toFixed(3), +(-dx * s + dy * c).toFixed(3)]; });
}

export function recOf(e: EntityBase): PowerLinePlace {
  const w = worldOf(e), d = e.data, pts = linePts(e);
  const r: PowerLinePlace = {
    id: pidOf(e), x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), turn: +w.rotationY.toFixed(4),
    poles: 2, interval: +Number(d.interval ?? 24).toFixed(2), height: +Number(d.height ?? 9.2).toFixed(2), pts,
  };
  r.poles = polesAlong(r).length;
  if (e.name !== 'Power Line') r.name = e.name;
  if (d.timber) r.timber = true;
  if (!shown(e)) r.hidden = true;
  return r;
}

/** a saved line as a row: its points about their middle (a straight run put down before 16 Oct 2026 becomes its two
 *  ends, so its poles stand where they did) */
function lineEntity(r: PowerLinePlace): EntityBase {
  const ps = polesOf(r), q: Pt[] = r.pts && r.pts.length >= 2 ? r.pts : [ps[0], ps[ps.length - 1]];
  let cx = 0, cy = 0;
  for (const [x, y] of q) { cx += x / q.length; cy += y / q.length; }
  return entity({
    id: `pwr:${r.id}`, name: r.name ?? 'Power Line', kind: 'powerline', parentId: GROUP,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden,
    data: { local: q.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]), interval: r.interval, height: r.height, timber: !!r.timber },
  });
}

let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const list = [...lines.values()], d = host().worldEdits.data;
    if (list.length) d.powerLines = list; else delete d.powerLines;
    if (list.length || drawer) void drawerReady().then((a) => a.set(list));
  });
}

/** the ground under the lines changed (sculpting): their poles stand on it again */
export function linesGroundChanged(): void { drawer?.rebuild(); }

/** Clay's createPowerline, with the city's pole (9.2 m): five poles 24 m apart, east-west through the point */
export function createPowerLine(pos: readonly number[]): EntityBase {
  const x = pos[0], y = -pos[2];
  return lineEntity({ id: nextId('pwr'), x, y, turn: 0, poles: 5, interval: 24, height: 9.2, pts: [[x - 48, y], [x + 48, y]] });
}

// Power Line is drawn as every line is (src/editor/draw.ts: click along the ground, Enter or a double-click ends it,
// Esc drops it, Backspace takes a point back)
addDrawTool({
  id: 'place.powerline', closed: false, noun: 'power line',
  done(q) {
    const r: PowerLinePlace = { id: nextId('pwr'), x: q[0][0], y: q[0][1], turn: 0, poles: 2, interval: 24, height: 9.2, pts: q };
    useEditor.getState().addEntity(lineEntity(r), true, 'Draw power line');
  },
});

/** a line's points set from its nodes (the history step is the caller's) */
const setPts = (id: string) => (q: Pt[]): void => {
  const cur = useEditor.getState().entities[id];
  if (cur) useEditor.getState().updateEntity(id, { data: { ...cur.data, local: localOf(cur, q) } });
};
// the selected line's path and nodes are the editor's outline (src/editor/draw.ts)
addOutlineOwner({
  pts: (e) => (isLine(e) && !lockedNow(e) ? linePts(e) : null),
  set: (e, q) => setPts(e.id)(q),
  closed: () => false,
  label: () => 'Reshape power line',
});
/** the line selected alone, if it may be reshaped */
function selectedLine(): EntityBase | null {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && s.selectedIds.length === 1 && e && isLine(e) && !lockedNow(e) ? e : null;
}

/** the line a click hit: one of its poles */
function lineHit(probe: MenuProbe): MenuHitCandidate | null {
  const h = drawer?.lineAt(probe.ray);
  if (!h) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (p && probe.ray.origin.distanceTo(p) < h.distance - 1) return null;
  return { entityId: `pwr:${h.id}`, kind: 'powerline', subject: null, specificity: MENU_HIT.BODY + 2, distance: h.distance };
}

function LineProps({ entity: e }: { entity: EntityBase }) {
  const d = e.data, r = recOf(e);
  return (
    <>
      <Section title="Power line">
        <Row label="Length">{lengthOf(r.pts ?? []).toFixed(0)} m · {r.poles} poles · {(r.pts?.length ?? 2)} nodes</Row>
        <HistorySlider label="Poles at most (m apart)" history="Interval" value={Number(d.interval)} min={10} max={80} step={1} onChange={(v) => setData(e.id, 'interval', v)} />
        <HistorySlider label="Pole height (m)" history="Pole height" value={Number(d.height)} min={6} max={18} step={0.1} onChange={(v) => setData(e.id, 'height', v)} />
        <Select label="Pole" value={d.timber ? 'timber' : 'concrete'} options={[{ value: 'concrete', label: 'Concrete (as most in Accra)' }, { value: 'timber', label: 'Timber' }]}
          onChange={(v) => setDataStep(e.id, 'timber', v === 'timber', 'Pole')} />
      </Section>
      <Note>The city's own utility pole and cables: three conductors on the cross-arm and the low-voltage line below. A pole stands on each node, the others between them. Drag a node to reshape the line, double-click the line to add one, a node to take it out; Move (M) and Turn (R) the whole line. It stands on the ground pole by pole.</Note>
      <div className="btn-row">
        <Btn onClick={() => useEditor.getState().duplicateEntities([e.id])}>Duplicate</Btn>
      </div>
    </>
  );
}

const box = new THREE.Box3();
export function powerLinesModule(): AccraModule {
  return {
    id: 'powerlines',
    title: 'Power Lines',
    kind: 'powerline',
    seed() {
      lines.clear();
      const saved = host().worldEdits.data.powerLines ?? [];
      for (const r of saved) lines.set(r.id, r);
      if (saved.length) void drawerReady();
      return [entity({ id: GROUP, name: 'Power lines', kind: 'group', data: { undeletable: true } }), ...saved.map(lineEntity)];
    },
    apply(e) {
      if (!isLine(e)) return;
      const r = recOf(e), was = lines.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      lines.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isLine(e) || teardown.on) return;
      lines.delete(pidOf(e));
      flush();
    },
    gizmo: (e) => (isLine(e) ? { translate: true, rotate: true, planar: true } : null),
    // a selected line's nodes: dragged, added and taken out as every outline's are
    pressAt(probe) { const e = selectedLine(); return e ? handlePress(probe, linePts(e), setPts(e.id), 'Reshape power line') : null; },
    doubleClickAt(probe) { const e = selectedLine(); return e ? handleDouble(probe, linePts(e), false, setPts(e.id), 'Reshape power line') : false; },
    ownOutline: (e) => isLine(e),
    bounds(e, out) {
      if (!isLine(e)) return false;
      const r = recOf(e);
      box.makeEmpty();
      for (const [x, y] of polesOf(r)) {
        const g = host().terrain.heightAt(x, y);
        box.expandByPoint(new THREE.Vector3(x, g, -y)).expandByPoint(new THREE.Vector3(x, g + r.height, -y));
      }
      out.copy(box);
      return true;
    },
    save() {
      const list = [...lines.values()], d = host().worldEdits.data;
      if (list.length) d.powerLines = list; else delete d.powerLines;
    },
    createEntity: (pos) => createPowerLine(pos),
    duplicable: (e) => isLine(e),
    contextMenu: { hitTest: lineHit, provider: () => null },
    PropertiesComponent: LineProps,
  };
}
