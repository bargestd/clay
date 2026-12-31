// Rivers of Kobina's fountain project in the editor (Kobina, 12 Nov 2026: "upgrade the tool for drawing rivers to draw
// the river from here"). The River tool (the toolbox's Water group) draws one: a click a node along its course from
// its source, Enter or a double-click ends it. A river is an entity under "Rivers" in Entities: picked by a click on
// its water, moved and turned with the gizmo. Shaped with the fountain project's own river tool (vendor/river/editor.ts,
// run inside the editor: its handles drawn and dragged as in the fountain; Kobina, 12 Nov 2026: "the river shaping
// gizmo here is different from the one in fountain"): its nodes (pale blue, picked amber; Ctrl/⌘ adds or takes out,
// Shift a run along it, a drag moves them), its banks' handles (orange: across its width, along where it applies;
// Shift one axis, Alt both sides, a double-click squares it), its ends' outlines (violet), its falls' lips (cyan),
// chevrons downstream; the centre path in Clay's yellow. A double-click on a node takes it out, on its water puts
// one in; Delete takes out the picked nodes. Its Properties (src/editor/panels/river.tsx): the river's own width and
// depth with what a picked node sets of its own, its flow, shore, bed, surface, ripples, foam, falls, plunge pools,
// and the sea. Saved in world.json `rivers`; drawn by src/render/fountain/rivers.ts.
//
// The rivers drawn before this tool (water bodies of shape 'river': src/editor/modules/water.tsx) stay as they were.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown, teardown, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Pt } from '../draw';
import { addDrawTool } from '../drawKinds';
import { centred, distToLine, rowLocal, rowPts } from '../lines';
import { RIVER_DEFAULTS, recFromRiver, riverWorld, settingsOf, type GameRiverSettings, type RiverNodeRec, type RiverRec } from '../../data/rivers';
import { SURFACE_KEYS, type RiverWorld } from '../../render/fountain/vendor/river/model';
import { RiverEditor, type RiverEditorHost } from '../../render/fountain/vendor/river/editor';

const GROUP = 'g:rivers';
export const isRiver = (e: EntityBase) => e.kind === 'river' && e.id !== GROUP;
const pidOf = (e: EntityBase): string => (e.id.startsWith('river:') ? e.id.slice(6) : e.id);
/** a node's own settings (its place is the entity's path) */
type NodeProps = Omit<RiverNodeRec, 'x' | 'y'>;

const recs = new Map<string, RiverRec>();
/** what each river was when last given to the rivers (a change of its surface alone is applied without a rebuild) */
const built = new Map<string, string>();

/** a river as world.json keeps it, from its entity */
export function recOf(e: EntityBase): RiverRec {
  const q = rowPts(e), props = (e.data.nodes as NodeProps[] | undefined) ?? [];
  const r: RiverRec = { id: pidOf(e), nodes: q.map(([x, y], i) => ({ x, y, ...(props[i] ?? {}) })) };
  const st = e.data.settings as Partial<GameRiverSettings> | undefined;
  if (st && Object.keys(st).length) r.settings = { ...st };
  if (e.name !== 'River') r.name = e.name;
  if (!shown(e)) r.hidden = true;
  return r;
}

function riverEntity(r: RiverRec): EntityBase {
  const { cx, cy, local } = centred(r.nodes.map((n) => [n.x, n.y] as Pt));
  const nodes = r.nodes.map(({ x: _x, y: _y, ...p }) => p);
  return entity({
    id: `river:${r.id}`, name: r.name ?? 'River', kind: 'river', parentId: GROUP, position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden,
    data: { local, nodes, settings: r.settings ?? {} },
  });
}

/** a river's nodes moved, put in or taken out: each node keeps its own settings by where it was (a new one has none) */
export const setRiverPts = (id: string) => (q: Pt[]): void => {
  const s = useEditor.getState(), cur = s.entities[id];
  if (!cur) return;
  const was = rowPts(cur), props = (cur.data.nodes as NodeProps[] | undefined) ?? [];
  const nodes = q.map(([x, y], i) => {
    // (the same index when the count is the same: a drag; else the node that stood there)
    if (q.length === was.length) return props[i] ?? {};
    const k = was.findIndex(([a, b]) => Math.hypot(a - x, b - y) < 0.02);
    return k >= 0 ? props[k] ?? {} : {};
  });
  s.updateEntity(id, { data: { ...cur.data, local: rowLocal(cur, q), nodes } });
};

/** a river turned to run the other way (the fountain's `reversed`): its nodes in the opposite order, each one's left
 *  its right. A river with falls is not turned: the water would climb them */
export function flipRiver(e: EntityBase): string | null {
  const r = recOf(e);
  if (r.nodes.some((n) => n.fall === 'on')) return 'A river with falls cannot run the other way: the water would climb them.';
  const nodes = r.nodes.map((n) => {
    const o: RiverNodeRec = { ...n, wl: n.wr, wr: n.wl };
    if (o.wl === undefined) delete o.wl;
    if (o.wr === undefined) delete o.wr;
    delete o.al; delete o.ar;
    if (n.ar) o.al = -n.ar;
    if (n.al) o.ar = -n.al;
    if (n.lip) o.lip = [-n.lip[2], -n.lip[1], -n.lip[0]];
    if (n.cap) o.cap = n.cap.map(([t, v]) => [-t, v] as [number, number]).reverse();
    delete o.sl; delete o.sr;
    if (n.sr !== undefined) o.sl = n.sr;
    if (n.sl !== undefined) o.sr = n.sl;
    return o;
  }).reverse();
  const s = useEditor.getState(), cur = s.entities[e.id];
  s.pushHistory('Switch flow');
  s.updateEntity(e.id, { data: { ...cur.data, local: rowLocal(cur, nodes.map((n) => [n.x, n.y] as Pt)), nodes: nodes.map(({ x: _x, y: _y, ...p }) => p) } });
  return null;
}

// ------------------------------------------------------------------ the rivers given to the game
let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const list = [...recs.values()];
    host().worldEdits.set('rivers', list);
    void host().rivers().then((rv) => {
      if (!rv) return;
      // (a change of a river's surface alone, its colour, ripples, glitter: the material's uniforms, no rebuild)
      const key = (r: RiverRec) => { const s = settingsOf(r) as unknown as Record<string, unknown>; const o: Record<string, unknown> = { ...r, settings: { ...s } }; for (const k of SURFACE_KEYS) delete (o.settings as Record<string, unknown>)[k]; return JSON.stringify(o); };
      let rebuild = list.length !== built.size || [...built.keys()].some((id) => !recs.has(id));
      for (const r of list) if (built.get(r.id) !== key(r)) rebuild = true;
      if (rebuild) rv.set(riverWorld(list));
      else for (const r of list) rv.scene.surface(r.id, settingsOf(r));
      built.clear();
      for (const r of list) built.set(r.id, key(r));
    });
  });
}

// the River tool: its course drawn from its source
addDrawTool({
  id: 'spline.river', closed: false, noun: 'river',
  done: (q) => {
    const e = riverEntity({ id: nextId('rv'), nodes: q.map(([x, y]) => ({ x, y })) });
    useEditor.getState().addEntities([e], [e.id], 'Draw river');
  },
});
function selectedRiver(): EntityBase | null {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && s.selectedIds.length === 1 && e && isRiver(e) ? e : null;
}

// ------------------------------------------------------------------ the fountain's river tool, inside the editor
let tool: RiverEditor | null = null, making: Promise<RiverEditor | null> | null = null;
/** true while the tool's change is being written into the entities (they are not given back to it) */
let fromTool = false;
/** the picked nodes as they change (the river's Properties follow them) */
const pickSubs = new Set<() => void>();
let pickKey = '', pickVersion = 0;
export const subscribeRiverPicks = (f: () => void): (() => void) => { pickSubs.add(f); return () => { pickSubs.delete(f); }; };
export const riverPicksVersion = (): number => pickVersion;
/** the picked nodes of the river being shaped */
export const riverPicked = (): number[] => tool?.picked() ?? [];

/** the rivers as the tool works on them: every river shown, the fountain's form */
const toolWorld = (): RiverWorld => riverWorld([...recs.values()]);

const toolHost: RiverEditorHost = {
  begin: (label) => useEditor.getState().pushHistory(label),
  changed(world) {
    const s = useEditor.getState();
    fromTool = true;
    try {
      for (const r of world.rivers) {
        const id = `river:${r.id}`, cur = s.entities[id], was = recs.get(r.id);
        if (!cur || !was) continue;
        const rec = recFromRiver(was, r);
        if (JSON.stringify(rec.nodes) === JSON.stringify(was.nodes)) continue;
        const q = rec.nodes.map((n) => [n.x, n.y] as Pt);
        s.updateEntity(id, { data: { ...cur.data, local: rowLocal(cur, q), nodes: rec.nodes.map(({ x: _x, y: _y, ...p }) => p) } });
      }
    } finally { fromTool = false; }
  },
  say: (msg) => useEditor.getState().setStatus(msg),
};

/** the tool, made the first time a river is shaped (it needs the rivers' scene) */
function riverTool(): Promise<RiverEditor | null> {
  return (making ??= (async () => {
    const [rv, f] = await Promise.all([host().rivers(), host().fountains()]);
    // (Low and Medium have the plain ones: drawn, and not shaped)
    if (!rv?.scene || !f?.onFrame) return null;
    const h = host();
    // (its camera control is the editor's: what it asks of OrbitControls, a switch, held off while it drags)
    const controls = { enabled: true, target: new THREE.Vector3(), update() {} } as unknown as OrbitControls;
    const t = new RiverEditor(toolWorld(), rv.scene, h.camera, h.renderer.domElement, controls, new GUI({ autoPlace: false }), toolHost);
    h.overlay.add(t.overlay);
    f.onFrame.add((dt) => {
      const on = useEditor.getState().editing;
      t.overlay.visible = on;
      if (!on) return;
      t.setDepth(f.depthTexture);
      t.frame(dt);
      t.afterDraw(h.renderer);
      const k = `${useEditor.getState().selectedIds[0] ?? ''}:${t.picked().join(',')}`;
      if (k !== pickKey) { pickKey = k; pickVersion++; for (const g of pickSubs) g(); }
    });
    tool = t;
    syncTool();
    return t;
  })());
}
/** the tool given the rivers as they are and the river selected */
function syncTool(): void {
  if (!tool || fromTool) return;
  tool.setWorld(toolWorld());
  const e = selectedRiver();
  tool.select(e ? pidOf(e) : null);
}
// the tool's keys: Delete or Backspace takes out the picked nodes, Esc lets them go (before the editor's own)
window.addEventListener('keydown', (e) => {
  if (!tool || !selectedRiver() || (e.target as HTMLElement)?.closest?.('input, textarea, [contenteditable]')) return;
  if (tool.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, { capture: true });

// ------------------------------------------------------------------ picking: a click on its water
function riverHit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const s = useEditor.getState(), x = p.x, y = -p.z;
  let best: MenuHitCandidate | null = null, bd = Infinity;
  for (const e of Object.values(s.entities)) {
    if (!isRiver(e) || !shown(e)) continue;
    const r = recOf(e), st = settingsOf(r), q = r.nodes.map((n) => [n.x, n.y] as Pt);
    const w = Math.max(st.width, ...r.nodes.map((n) => (n.wl ?? 0) + (n.wr ?? 0))) / 2 + 1;
    const d = distToLine(x, y, q);
    if (d > w || d >= bd) continue;
    bd = d;
    best = { entityId: e.id, kind: 'river', subject: null, specificity: MENU_HIT.BODY, distance: probe.ray.origin.distanceTo(p) };
  }
  return best;
}

const box = new THREE.Box3(), v = new THREE.Vector3();
export function riversModule(): AccraModule {
  return {
    id: 'rivers',
    title: 'Rivers',
    kind: 'river',
    seed() {
      recs.clear();
      built.clear();
      const saved = host().worldEdits.data.rivers ?? [];
      for (const r of saved) recs.set(r.id, r);
      // (what the game built at load: the same)
      for (const r of saved) built.set(r.id, '');
      return [entity({ id: GROUP, name: 'Rivers', kind: 'group', data: { undeletable: true } }), ...saved.map(riverEntity)];
    },
    apply(e) {
      if (isRiver(e)) {
        const r = recOf(e), was = recs.get(r.id);
        if (!was || JSON.stringify(was) !== JSON.stringify(r)) { recs.set(r.id, r); flush(); }
      }
      syncTool();
    },
    removed(e) {
      if (!isRiver(e) || teardown.on) return;
      recs.delete(pidOf(e));
      flush();
      syncTool();
    },
    editing(on) { if (on && recs.size) void riverTool(); },
    gizmo: (e) => (isRiver(e) ? { translate: true, rotate: true, planar: true } : null),
    // (a press on one of the tool's handles is the tool's drag; a double-click its own: a node out, one in, a bank
    // squared, an end's outline point in or out)
    pressAt(probe, e) {
      if (!tool || !selectedRiver() || !['select', 'move', 'rotate', 'scale'].includes(useEditor.getState().activeTool)) return null;
      return tool.down(e) ? { move() { /* the tool follows the pointer itself */ }, end() { /* and its release */ } } : null;
    },
    doubleClickAt(probe) {
      if (!tool || !selectedRiver()) return false;
      const ev = { clientX: probe.pointer.x, clientY: probe.pointer.y, target: host().renderer.domElement, stopPropagation() {} } as unknown as MouseEvent;
      return tool.double(ev);
    },
    ownOutline: (e) => isRiver(e),
    bounds(e, out) {
      if (!isRiver(e)) return false;
      const r = recOf(e), st = settingsOf(r);
      box.makeEmpty();
      for (const n of r.nodes) box.expandByPoint(v.set(n.x, host().terrain.heightAt(n.x, n.y), -n.y));
      out.copy(box).expandByScalar(st.width / 2 + st.taper + 1);
      return true;
    },
    save() {
      const list = [...recs.values()];
      host().worldEdits.set('rivers', list);
    },
    duplicable: (e) => isRiver(e),
    contextMenu: { hitTest: riverHit, provider: () => null },
  };
}

// the selection changing: the tool shows the selected river's handles (made the first time one is)
useEditor.subscribe((s, p) => {
  if (s.selectedIds === p.selectedIds) return;
  if (selectedRiver()) void riverTool();
  syncTool();
});

export { RIVER_DEFAULTS };
