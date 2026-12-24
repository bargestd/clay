// Roads and road infrastructure in the editor: everything the old toolbox did (src/ui/toolbox.ts), as Clay entities.
//   Road structures  the footbridges at their OSM sites and the interchange kits (src/roads/structures.ts): select one
//                    in the view or in Layers; move, turn and stretch it with the gizmo (M, R, X); its design, deck
//                    height, span and width, an interchange's levels and each of its decks in Properties. Duplicate
//                    (Ctrl+D) makes a copy beside it, Delete hides one of the city's (or removes a copy), Reset puts
//                    it back on its OSM site.
//   Named areas      the area tool: click the corners, Enter or double-click; then its name and kind in Properties.
//                    It becomes a label, a Fly-to entry and the "where" line.
//   Road surfaces    the surface tool: click a street to see its surface and where it came from, set it by hand (or
//                    paint every street you click with a brush). It shows at once as a ribbon; the next roads + pack
//                    run bakes it.
// Each one's Properties is config (src/editor/panels/structures.tsx). The city edits store
// (public/edits/city-edits.json) is changed as the entities change, so undo and redo work on them like on anything
// else; Save writes the file.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { entity, shown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { cityShown } from './cityLayers';
import { useTools } from '../tools';
import { searchAreas } from '../search/client';
import { setDataStep } from '../ui/props';
import { FOOTBRIDGE_SITES } from '../../roads/footbridges.gen';
import { INTERCHANGE_SITES } from '../../roads/interchanges.gen';
import type { Placed } from '../../roads/structures';
import { DESIGNS } from '../../roads/footbridge';
import type { SurfaceLook } from '../../surface/look';
import type { AreaEdit, FootbridgeSet, FootbridgeStyle, KitDeckEdit, StructureEdit, SurfaceKind } from '../../roads/types';
import { WAY_CLASS, wayLine, type Way } from '../../roads/ways';
import { roadIndexUsable } from './cityRoads';
import { type Pt } from '../draw';
import { definePath } from '../pathKind';
import { keepShown } from '../shown';

const ORANGE = 0xf06808;

// ------------------------------------------------------------------ road structures
const GROUP_STRUCTURES = 'g:structures';
const GROUP_AREAS = 'g:areas';
const GROUP_STREETS = 'g:streets';

/** the structure an entity stands for: the city's own are `structure:<site id>`; a copy made here is its own id */
export const sidOf = (e: EntityBase): string => (e.id.startsWith('structure:') ? e.id.slice(10) : e.id);
/** the entity standing for structure `sid` */
const entityIdOf = (sid: string): string => (useEditor.getState().entities[`structure:${sid}`] ? `structure:${sid}` : sid);

/** a placed structure as an entity: its placement in three.js coordinates, its edit as data */
export function structureEntity(p: Placed, id = `structure:${p.id}`): EntityBase {
  const h = host();
  const e = h.cityEdits.structure(p.id);
  const y = p.root?.position.y ?? h.terrain.heightAt(p.x, p.y);
  return entity({
    id, name: p.name, kind: 'structure', parentId: GROUP_STRUCTURES,
    position: [p.x, y, -p.y], rotation: [0, p.heading, 0], scale: e?.scale ? [...e.scale] : [1, 1, 1],
    visible: !p.hidden,
    data: {
      type: p.kind, site: p.kind === 'footbridge' ? p.site.id : p.site.id, base: e?.base ?? null,
      style: p.kind === 'footbridge' ? e?.style ?? p.site.style : null, deckH: e?.deckH ?? null, levels: e?.levels ?? null,
      decks: e?.decks ?? null, named: e?.name ?? null, footbridge: e?.footbridge ?? null, surfaceLook: e?.surfaceLook ?? null,
    },
  });
}

/** the edit an entity says, merged over what the store has (fields it does not speak for are kept) */
function editOf(e: EntityBase): StructureEdit {
  const w = worldOf(e);
  const d = e.data;
  const sid = sidOf(e);
  const base = (d.base as string | null) ?? (sid === d.site ? undefined : (d.site as string));
  const out: StructureEdit = {
    id: sid, x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), heading: +w.rotationY.toFixed(4),
    scale: [+e.scale[0].toFixed(3), +e.scale[1].toFixed(3), +e.scale[2].toFixed(3)], hidden: !shown(e),
  };
  if (base) out.base = base;
  if (d.named) out.name = d.named as string;
  if (d.style) out.style = d.style as FootbridgeStyle;
  if (d.deckH !== null && d.deckH !== undefined) out.deckH = d.deckH as number;
  if (d.levels !== null && d.levels !== undefined) out.levels = d.levels as number;
  if (d.decks) out.decks = d.decks as Record<string, KitDeckEdit>;
  if (d.footbridge) out.footbridge = d.footbridge as FootbridgeSet;
  if (d.surfaceLook) out.surfaceLook = d.surfaceLook as SurfaceLook;
  return out;
}

const sameEdit = (a: StructureEdit | undefined, b: StructureEdit): boolean => {
  if (!a) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (JSON.stringify((a as unknown as Record<string, unknown>)[k]) !== JSON.stringify((b as unknown as Record<string, unknown>)[k])) return false;
  return true;
};

/** what a footbridge put down by hand starts with: stairs at both ends, and ramps on the designs that have them */
const newFootbridge = (style: FootbridgeStyle): FootbridgeSet => {
  const r = DESIGNS[style].ramps ? 'right' : 'none';
  return { stairs: ['left', 'left'], ramp: [r, r] };
};

/** an edit that says nothing but the structure's own site */
function isSiteAsIs(e: StructureEdit): boolean {
  const fb = FOOTBRIDGE_SITES.find((x) => x.id === e.id), ic = INTERCHANGE_SITES.find((x) => x.id === e.id);
  const site = fb ?? ic;
  if (!site) return false;
  const near = (a: number | undefined, b: number) => a === undefined || Math.abs(a - b) < 0.01;
  return near(e.x, site.x) && near(e.y, site.y) && near(e.heading, fb ? fb.heading : 0) && !e.hidden && !e.name
    && (!e.scale || e.scale.every((v) => Math.abs(v - 1) < 1e-3)) && (!fb || !e.style || e.style === fb.style)
    && e.deckH === undefined && e.levels === undefined && !e.decks && !e.footbridge && !e.surfaceLook;
}

/** the interchange deck last clicked in the view, shown first in its Properties */
export let pickedDeck: string | null = null;

const structureRay = new THREE.Raycaster();

function structureHit(probe: MenuProbe): MenuHitCandidate | null {
  const h = host();
  structureRay.ray.copy(probe.ray);
  structureRay.far = 4000;
  const hits = structureRay.intersectObject(h.structures.group, true).filter((x) => !x.object.name.startsWith('structdecal_') && x.object.visible);
  const sid = hits.length ? h.structures.idOf(hits[0].object) : null;
  if (!sid) return null;
  const p = h.structures.placed.get(sid);
  pickedDeck = null;
  if (p?.kind === 'interchange' && p.meshes && hits[0].faceIndex != null && hits[0].object.name === `struct_${sid}`) {
    pickedDeck = p.meshes.deckIds[p.meshes.triDeck[hits[0].faceIndex]] ?? null;
  }
  return { entityId: entityIdOf(sid), kind: 'structure', subject: { sid, deck: pickedDeck }, specificity: MENU_HIT.BODY, distance: hits[0].distance };
}

// ------------------------------------------------------------------ named areas
function areaEntity(a: AreaEdit): EntityBase {
  const h = host();
  let x = 0, y = 0;
  for (const [px, py] of a.ring) { x += px / a.ring.length; y += py / a.ring.length; }
  return entity({
    id: `area:${a.id}`, name: a.name, kind: 'area', parentId: GROUP_AREAS,
    position: [x, h.terrain.heightAt(x, y), -y], data: { aid: a.id, areaKind: a.kind, ring: a.ring },
  });
}

const areaOf = (e: EntityBase): AreaEdit => ({
  id: String(e.data.aid), name: e.name, kind: (e.data.areaKind as AreaEdit['kind']) ?? 'place', ring: e.data.ring as [number, number][],
});

function inRing(x: number, y: number, r: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** the outlines of the named areas while editing (the one being drawn, and the selected one's nodes, are the editor's
 *  every line's: src/editor/draw.ts) */
class AreaLines {
  readonly group = new THREE.Group();
  private readonly mats = {
    sel: new THREE.LineBasicMaterial({ color: ORANGE, depthTest: false, transparent: true }),
    road: new THREE.LineBasicMaterial({ color: 0xff9a5c, depthTest: false, transparent: true, opacity: 0.8 }),
    other: new THREE.LineBasicMaterial({ color: 0x5fd3ff, depthTest: false, transparent: true, opacity: 0.8 }),
  };

  constructor() {
    this.group.name = 'editor_areas';
    this.group.visible = false;
    host().overlay.add(this.group);
  }

  private line(ring: [number, number][], closed: boolean, step: number): Float32Array {
    const t = host().terrain, pts: number[] = [];
    const r = closed ? [...ring, ring[0]] : ring;
    for (let i = 0; i + 1 < r.length; i++) {
      const [x0, y0] = r[i], [x1, y1] = r[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
      for (let k = 0; k < n; k++) { const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n; pts.push(x, t.heightAt(x, y) + 0.9, -y); }
    }
    const [lx, ly] = r[r.length - 1];
    pts.push(lx, t.heightAt(lx, ly) + 0.9, -ly);
    return new Float32Array(pts);
  }

  /** every named area (on a change of the areas or of the selection, never per frame) */
  draw(on: boolean): void {
    for (const c of [...this.group.children]) { this.group.remove(c); (c as THREE.Line).geometry.dispose(); }
    this.group.visible = on;
    if (!on) return;
    const s = useEditor.getState();
    const sel = new Set(s.selectedIds);
    for (const e of Object.values(s.entities)) {
      if (e.kind !== 'area' || !shown(e)) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.line(e.data.ring as [number, number][], true, 6), 3));
      const l = new THREE.Line(g, sel.has(e.id) ? this.mats.sel : e.data.areaKind === 'road' ? this.mats.road : this.mats.other);
      l.renderOrder = 998;
      l.frustumCulled = false;
      this.group.add(l);
    }
  }
}

let areaLines: AreaLines | null = null;

// Name an area is drawn as every outline in the editor is (src/editor/draw.ts: click its corners, Enter or a double-click
// closes it, Esc drops it, Backspace takes a corner back); then named in Properties (its Draw tool: areaPath, below)

/** an area's outline set from its nodes (the history step is the caller's); its row stands at its middle */
const setRing = (id: string) => (q: Pt[]): void => {
  const e = useEditor.getState().entities[id];
  if (!e) return;
  let x = 0, y = 0;
  for (const [px, py] of q) { x += px / q.length; y += py / q.length; }
  useEditor.getState().updateEntity(id, { position: [x, host().terrain.heightAt(x, y), -y], data: { ...e.data, ring: q } });
};
// One path kind (src/editor/pathKind.ts): a named area's outline, reshaped by its nodes; areas merge into one, named as
// the first picked
export const areaPath = definePath({
  kind: 'area', noun: ['named area', 'named areas'], is: (e) => e.kind === 'area', closed: true,
  pts: (e) => (e.data.ring as Pt[] | undefined) ?? [],
  set: (e, q) => setRing(e.id)(q),
  label: () => 'Reshape area',
  make: (q, _g, look) => areaEntity({ id: nextId('area'), name: look?.name ?? 'Unnamed area', kind: (look?.data.areaKind ?? 'place') as AreaEdit['kind'], ring: q }),
  draw: {
    tool: 'area.draw', noun: 'area',
    done(q) {
      const s = useEditor.getState();
      s.addEntity(areaEntity({ id: nextId('area'), name: 'Unnamed area', kind: 'place', ring: q }), true, 'Name an area');
      s.setTool('select');
    },
  },
  off: {
    move: 'its outline is kept in world metres: Move and Turn would leave it behind (a follow-up)',
    copy: 'a name belongs to one place: a copy would name a second',
  },
});

function areasChanged(): void {
  const h = host();
  h.onAreas(h.cityEdits.data.areas);
  searchAreas(h.cityEdits.data.areas);
  areaLines?.draw(useEditor.getState().editing);
}

function areaHit(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const x = g.x, y = -g.z;
  let best: EntityBase | null = null;
  for (const e of Object.values(useEditor.getState().entities)) {
    if (e.kind !== 'area' || !shown(e)) continue;
    if (inRing(x, y, e.data.ring as [number, number][])) { best = e; if (e.data.areaKind === 'building') break; }
  }
  if (!best) return null;
  const d = probe.ray.origin.distanceTo(new THREE.Vector3(g.x, g.y, g.z));
  // an area lies on the ground: anything standing in it wins the click
  return { entityId: best.id, kind: 'area', subject: null, specificity: MENU_HIT.BODY, distance: d + 1 };
}

// ------------------------------------------------------------------ road surfaces
let wayLineObj: THREE.Line | null = null;

function wayEntity(w: Way): EntityBase {
  const set = host().cityEdits.surface(w.id);
  const mx = w.pts[0], my = w.pts[1];
  return entity({
    id: `way:${w.id}`, name: `${WAY_CLASS[w.cls] ?? 'road'} ${w.id}`, kind: 'street', parentId: GROUP_STREETS,
    position: [mx, host().terrain.heightAt(mx, my), -my],
    data: { way: w.id, cls: w.cls, mat: w.mat, src: w.src, p: w.p, length: Math.round(w.length), surface: set ?? '', transient: true },
  });
}

/** the surface tool: the street under the click, selected (and painted with the brush, if one is chosen) */
export async function surfaceClick(x: number, y: number): Promise<void> {
  const h = host();
  const s = useEditor.getState();
  if (!h.ways.loaded) {
    s.setStatus('Loading the roads…');
    try { await h.ways.load(); h.patches.refresh(h.cityEdits.data.surfaces); s.setStatus(''); }
    catch { s.setStatus('No road index (run the pipeline roads stage)'); return; }
  }
  const w = h.ways.nearest(x, y, 7);
  if (!w) { s.setStatus('No street there (the surface tool knows the minor roads)'); return; }
  const id = `way:${w.id}`;
  if (!useEditor.getState().entities[id]) {
    // (picked streets are filed under a group of their own, made with the first)
    useEditor.setState((st) => {
      const add: Record<string, EntityBase> = { [id]: wayEntity(w) };
      if (!st.entities[GROUP_STREETS]) add[GROUP_STREETS] = entity({ id: GROUP_STREETS, name: 'Streets picked', kind: 'group', data: {} });
      const entities = { ...st.entities, ...add };
      return { entities, order: st.entities[GROUP_STREETS] ? st.order : [...st.order, GROUP_STREETS] };
    });
  }
  useEditor.getState().select([id]);
  const brush = useTools.getState().surfaceBrush;
  if (brush) setDataStep(id, 'surface', brush === 'auto' ? '' : brush, 'Road surface');
  // the street's centreline, until another is picked
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(wayLine(w, h.terrain), 3));
  if (!wayLineObj) {
    wayLineObj = new THREE.Line(g, new THREE.LineBasicMaterial({ color: ORANGE, depthTest: false, transparent: true }));
    wayLineObj.renderOrder = 999;
    wayLineObj.frustumCulled = false;
    h.overlay.add(wayLineObj);
  } else { wayLineObj.geometry.dispose(); wayLineObj.geometry = g; }
  wayLineObj.visible = true;
}

// ------------------------------------------------------------------ a road picked with the select tool
/** a named street's stretch, as a row (the city's main roads: names.json) */
function namedEntity(st: { n: string; c: number; pts: Float32Array }): EntityBase {
  const id = `street:${st.n}:${st.pts[0].toFixed(0)},${st.pts[1].toFixed(0)}`;
  let len = 0;
  for (let i = 0; i + 3 < st.pts.length; i += 2) len += Math.hypot(st.pts[i + 2] - st.pts[i], st.pts[i + 3] - st.pts[i + 1]);
  const mx = st.pts[0], my = st.pts[1];
  return entity({
    id, name: st.n, kind: 'street', parentId: GROUP_STREETS, position: [mx, host().terrain.heightAt(mx, my), -my],
    data: { named: true, cls: st.c, length: Math.round(len), pts: Array.from(st.pts), transient: true },
  });
}

/** the road under a click: a minor road by its id (its surface can be set), else a named road's stretch */
function streetHit(probe: MenuProbe): MenuHitCandidate | null {
  // (the editor's road index picks every road by its id: src/editor/modules/cityRoads.tsx; these are for when it is
  // missing)
  if (roadIndexUsable()) return null;
  const h = host(), p = groundPointUnder(probe.ray);
  if (!p) return null;
  const x = p.x, y = -p.z, dist = probe.ray.origin.distanceTo(new THREE.Vector3(p.x, p.y, p.z));
  if (!h.ways.loaded) void h.ways.load().then(() => h.patches.refresh(h.cityEdits.data.surfaces)).catch(() => {});
  const w = h.ways.loaded ? h.ways.nearest(x, y, 1) : null;
  // (a road lies on the ground: anything standing on it wins the click, and so does a named area)
  if (w) return { entityId: `way:${w.id}`, kind: 'street', subject: { way: w.id }, specificity: MENU_HIT.BODY - 1, distance: dist + 1 };
  const st = h.labels.streetAt(x, y, 7);
  if (st) return { entityId: namedEntity(st).id, kind: 'street', subject: { named: st }, specificity: MENU_HIT.BODY - 1, distance: dist + 1 };
  return null;
}

/** a road the click hit, into the scene graph (under "Streets picked") */
function materialiseStreet(hit: MenuHitCandidate): void {
  const sub = hit.subject as { way?: number; named?: { n: string; c: number; pts: Float32Array } };
  const h = host();
  const e = sub.way !== undefined ? (h.ways.ways.get(sub.way) ? wayEntity(h.ways.ways.get(sub.way)!) : null) : sub.named ? namedEntity(sub.named) : null;
  if (!e) return;
  useEditor.setState((st) => {
    const add: Record<string, EntityBase> = { [e.id]: e };
    if (!st.entities[GROUP_STREETS]) add[GROUP_STREETS] = entity({ id: GROUP_STREETS, name: 'Streets picked', kind: 'group', data: {} });
    return { entities: { ...st.entities, ...add }, order: st.entities[GROUP_STREETS] ? st.order : [...st.order, GROUP_STREETS] };
  });
  keepShown([e, useEditor.getState().entities[GROUP_STREETS]]);
}

/** the selected road's centreline, drawn over it */
function showStreetLine(e: EntityBase | null): void {
  const h = host();
  let line: Float32Array | null = null;
  if (e?.kind === 'street') {
    if (e.data.named) {
      const q = e.data.pts as number[];
      line = new Float32Array((q.length / 2) * 3);
      for (let k = 0; k < q.length; k += 2) line.set([q[k], h.terrain.heightAt(q[k], q[k + 1]) + 0.6, -q[k + 1]], (k / 2) * 3);
    } else {
      const w = h.ways.ways.get(Number(e.data.way));
      if (w) line = wayLine(w, h.terrain);
    }
  }
  if (!line) { if (wayLineObj) wayLineObj.visible = false; return; }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(line, 3));
  if (!wayLineObj) {
    wayLineObj = new THREE.Line(g, new THREE.LineBasicMaterial({ color: ORANGE, depthTest: false, transparent: true }));
    wayLineObj.renderOrder = 999;
    wayLineObj.frustumCulled = false;
    h.overlay.add(wayLineObj);
  } else { wayLineObj.geometry.dispose(); wayLineObj.geometry = g; }
  wayLineObj.visible = true;
}
let lastStreetSel = '';
useEditor.subscribe((s) => {
  const id = s.selectedIds[0] ?? '';
  if (id === lastStreetSel) return;
  lastStreetSel = id;
  const e = s.entities[id];
  if (e?.kind === 'street' || wayLineObj?.visible) showStreetLine(e && s.editing ? e : null);
});

// ------------------------------------------------------------------ the module
export function roadsModule(): AccraModule {
  return {
    // (not `roads`: that is Clay's roads module, the roads drawn in the editor, src/editor/modules/drawnRoads.tsx)
    id: 'structures',
    title: 'Road structures',
    kind: 'structure',
    kinds: ['area', 'street'],
    // a selected area's nodes: dragged, added and taken out as every outline's are (the gizmo and Duplicate below are a
    // structure's)
    ...areaPath.hooks,
    seed() {
      const h = host();
      const out: EntityBase[] = [
        entity({ id: GROUP_STRUCTURES, name: 'Road structures', kind: 'group', data: { undeletable: true } }),
        entity({ id: GROUP_AREAS, name: 'Named areas', kind: 'group', data: { undeletable: true } }),
      ];
      for (const p of h.structures.placed.values()) out.push(structureEntity(p));
      for (const a of h.cityEdits.data.areas) out.push(areaEntity(a));
      areaLines ??= new AreaLines();
      return out;
    },
    apply(e, prev) {
      const h = host();
      if (e.kind === 'structure') {
        const want = editOf(e);
        const cur = h.cityEdits.structure(want.id);
        if (sameEdit(cur, want)) return;
        const p = h.structures.placed.get(want.id);
        // the city's own structure as its site has it (untouched, or an undo back to it): no edit at all rather than
        // an edit that says the site again
        if (!want.base && isSiteAsIs(want)) {
          if (cur) h.structures.change(want.id, { reset: true });
          return;
        }
        if (!prev && p && !cur) return;
        h.structures.change(want.id, { edit: want });
      } else if (e.kind === 'area') {
        const a = areaOf(e);
        if (!shown(e)) { if (h.cityEdits.data.areas.some((x) => x.id === a.id)) { h.cityEdits.removeArea(a.id); areasChanged(); } return; }
        const cur = h.cityEdits.data.areas.find((x) => x.id === a.id);
        if (cur && cur.name === a.name && cur.kind === a.kind && JSON.stringify(cur.ring) === JSON.stringify(a.ring)) { if (!prev) areaLines?.draw(useEditor.getState().editing); return; }
        h.cityEdits.setArea(a);
        areasChanged();
      } else if (e.kind === 'street') {
        const way = e.data.way as number, want = (String(e.data.surface ?? '') || null) as SurfaceKind | null;
        if ((h.cityEdits.surface(way) ?? null) === want) return;
        h.cityEdits.setSurface(way, want);
        h.patches.refresh(h.cityEdits.data.surfaces);
      }
    },
    removed(e) {
      const h = host();
      if (e.kind === 'structure') {
        // a copy goes; one of the city's own (an OSM site) is hidden, so its old decks do not come back under it
        const sid = sidOf(e);
        const isSite = FOOTBRIDGE_SITES.some((x) => x.id === sid) || INTERCHANGE_SITES.some((x) => x.id === sid);
        if (isSite) h.structures.change(sid, { edit: { ...editOf(e), hidden: true } });
        else h.structures.change(sid, { remove: true });
      } else if (e.kind === 'area') {
        h.cityEdits.removeArea(String(e.data.aid));
        areasChanged();
      } else if (e.kind === 'street') {
        if (wayLineObj) wayLineObj.visible = false;
      }
    },
    // a structure is copied beside itself (a copy of its design); an area or a street has nothing to copy into
    duplicable: (e) => e.kind === 'structure',
    gizmo(e) {
      if (e.kind !== 'structure') return null;
      return { translate: true, rotate: true, scale: e.data.type === 'footbridge', planar: true };
    },
    preview(e, o) {
      // the built structure follows the gizmo; its rebuild where it lands comes with the release
      const p = host().structures.placed.get(sidOf(e));
      if (!p?.root) return;
      p.root.position.set(o.position.x, p.root.position.y, o.position.z);
      p.root.rotation.y = o.rotation.y;
      p.root.scale.set(o.scale.x / e.scale[0], o.scale.y / e.scale[1], o.scale.z / e.scale[2]);
    },
    bounds(e, out) {
      const h = host();
      if (e.kind === 'structure') {
        const p = h.structures.placed.get(sidOf(e));
        if (!p) return false;
        if (p.root) { out.setFromObject(p.root); return true; }
        out.makeEmpty();
        for (const [x, y] of h.structures.footprint(p)) out.expandByPoint(new THREE.Vector3(x, h.terrain.heightAt(x, y), -y));
        out.max.y += 10;
        return true;
      }
      if (e.kind === 'area' || e.kind === 'street') {
        out.makeEmpty();
        const ring = e.kind === 'area' ? (e.data.ring as [number, number][]) : [];
        for (const [x, y] of ring) out.expandByPoint(new THREE.Vector3(x, h.terrain.heightAt(x, y), -y));
        if (e.kind === 'street') {
          // its line: a named stretch's, or the minor road's
          const q = e.data.named ? (e.data.pts as number[]) : Array.from(h.ways.ways.get(Number(e.data.way))?.pts ?? []);
          for (let k = 0; k + 1 < q.length; k += 2) out.expandByPoint(new THREE.Vector3(q[k], h.terrain.heightAt(q[k], q[k + 1]), -q[k + 1]));
          if (out.isEmpty()) out.setFromCenterAndSize(new THREE.Vector3(...e.position), new THREE.Vector3(40, 10, 40));
          out.expandByScalar(3);
        }
        out.max.y += 5;
        return true;
      }
      return false;
    },
    editing(on) {
      areaLines?.draw(on);
      if (!on && wayLineObj) wayLineObj.visible = false;
    },
    createEntity(pos) {
      // a new footbridge where the road was clicked, a copy of the nearest city footbridge's design
      const x = pos[0], y = -pos[2];
      let near = FOOTBRIDGE_SITES[0], bd = Infinity;
      for (const s of FOOTBRIDGE_SITES) { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; near = s; } }
      const id = nextId('structure');
      return entity({
        id, name: 'New footbridge', kind: 'structure', parentId: GROUP_STRUCTURES,
        position: [x, pos[1], -y], rotation: [0, near.heading, 0],
        data: { type: 'footbridge', site: near.id, base: near.id, style: useTools.getState().bridgeStyle, deckH: null, levels: null, decks: null, named: 'New footbridge', surfaceLook: null,
          // (its own ways up beside the road, not the ones its design was copied from has on the map)
          footbridge: newFootbridge(useTools.getState().bridgeStyle) },
      });
    },
    contextMenu: {
      hitTest: (probe) => structureHit(probe) ?? (cityShown('roads') ? streetHit(probe) : null) ?? areaHit(probe),
      provider: () => null,
    },
    // a road picked with the select tool: its row, made when the click lands
    materialise: (hit) => { if (hit.kind === 'street') materialiseStreet(hit); },
  };
}

// the selection changes which area outline is orange
let lastSel: string[] = [];
useEditor.subscribe((s) => {
  if (s.selectedIds === lastSel) return;
  const touchesArea = [...s.selectedIds, ...lastSel].some((id) => id.startsWith('area:'));
  lastSel = s.selectedIds;
  if (touchesArea) areaLines?.draw(s.editing);
});
