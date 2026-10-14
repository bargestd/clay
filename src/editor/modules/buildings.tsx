// The buildings of an isolated block, one entity each: picked with a click in the view or in Layers (Buildings under
// the block), moved and turned with the gizmo, hidden with the eye or Delete, and their floors, storey height, roof
// and walls set in Properties. While one is edited it is outlined on its own; each change goes into the world edits
// and the block's buildings are generated again with it, into the one merged mesh the block always draws them in
// (the authored-building path the M5 shells already take: src/gen/buildingsM5.ts applyOverride).
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { Btn, Section, Select } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { Color } from '@sculptor/ui/controls';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { blockBuildings, loadedBuildings } from '../blockData';
import { pickPoint } from '../pick';
import { regenBlock } from '../regen';
import { setData, setDataStep, Note, Row } from '../ui/props';
import type { BuildingEdit } from '../../data/worldEdits';
import { BuildingsPanel, PlacedProps, applyPlaced, createPlaced, isPlaced, placedHit, placedOutline, recOf, removedPlaced, seedPlaced } from './placedBuildings';
import { placedHeight } from '../../gen/placedBuildings';

const TYP_NAMES = ['Building', 'Compound house', 'Bungalow', 'Villa', 'Block of flats', 'Shops and flats', 'Unfinished building', 'Kiosk', 'Hut',
  'Shed', 'Warehouse', 'Church', 'Mosque', 'School', 'Hospital', 'Hotel', 'Tower', 'Mid-rise', 'Shop', 'Civic building', 'Market', 'Fuel station',
  'Carport', 'Construction site', 'Stadium', 'Station'];

const idOf = (key: string, bid: string) => `bld:${key}:${bid}`;

/** a building of a block as an entity: placed at its centroid; its data has what it is and what was changed */
function buildingEntity(key: string, i: number): EntityBase | null {
  const d = loadedBuildings(key);
  if (!d) return null;
  const bid = d.ids[i], h = host();
  const ed = h.worldEdits.data.blocks[key]?.buildings?.[bid] ?? {};
  const cx = d.cx[i], cy = d.cy[i];
  const g = h.terrain.heightAt(cx, cy);
  const typ = d.typ[i] === 255 ? 0 : d.typ[i];
  return entity({
    id: idOf(key, bid), name: `${TYP_NAMES[typ] ?? 'Building'} ${bid}`, kind: 'building', parentId: `block:${key}:buildings`,
    position: [cx + (ed.dx ?? 0), g, -(cy + (ed.dy ?? 0))], rotation: [0, ed.turn ?? 0, 0], visible: !ed.hidden,
    scale: [ed.sx ?? 1, ed.sh ?? 1, ed.sz ?? 1],
    data: {
      block: key, bid, i, h: d.h[i], levels: d.levels[i], typ,
      floors: ed.floors ?? null, floorH: ed.floorH ?? null, roof: ed.roof ?? '', roofMat: ed.roofMat ?? '',
      roofColour: ed.roofColour ?? '', wallColour: ed.wallColour ?? '', wallMat: ed.wallMat ?? '',
    },
  });
}

/** opening Buildings under a block in Layers: every building of it becomes an entity (no history step) */
export async function expandBuildings(key: string): Promise<void> {
  const s0 = useEditor.getState();
  s0.setStatus(`Reading the buildings of block ${key}…`);
  const d = await blockBuildings(key);
  const s = useEditor.getState();
  s.setStatus(d ? '' : `Block ${key} has no buildings`);
  if (!d || !s.entities[`block:${key}`]) return;
  const add: Record<string, EntityBase> = {};
  for (let i = 0; i < d.n; i++) {
    if (s.entities[idOf(key, d.ids[i])]) continue;
    const e = buildingEntity(key, i);
    if (e) add[e.id] = e;
  }
  useEditor.setState((st) => ({ entities: { ...st.entities, ...add } }));
}

/** whether `parent` is the block's row or something filed in it (a building or plant of the block may go only there) */
export function inBlock(parent: EntityBase | null, key: string): boolean {
  const all = useEditor.getState().entities;
  for (let p = parent, n = 0; p && n < 16; p = p.parentId ? all[p.parentId] ?? null : null, n++) if (p.id === `block:${key}`) return true;
  return false;
}

/** the edit an entity says (only what differs from the data) */
function editOf(e: EntityBase): BuildingEdit {
  const key = String(e.data.block), i = Number(e.data.i);
  const d = loadedBuildings(key);
  const out: BuildingEdit = {};
  if (!shown(e)) out.hidden = true;
  if (d) {
    const w = worldOf(e);
    const dx = w.x - d.cx[i], dy = -w.z - d.cy[i];
    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) { out.dx = +dx.toFixed(2); out.dy = +dy.toFixed(2); }
    if (Math.abs(w.rotationY) > 0.0005) out.turn = +w.rotationY.toFixed(4);
  }
  // stretched with the gizmo: its footprint along its own axes, its height
  const [sx, sh, sz] = e.scale;
  if (Math.abs(sx - 1) > 0.001) out.sx = +sx.toFixed(3);
  if (Math.abs(sz - 1) > 0.001) out.sz = +sz.toFixed(3);
  if (Math.abs(sh - 1) > 0.001) out.sh = +sh.toFixed(3);
  const x = e.data;
  if (x.floors !== null && x.floors !== undefined) out.floors = Number(x.floors);
  if (x.floorH !== null && x.floorH !== undefined) out.floorH = Number(x.floorH);
  for (const k of ['roof', 'roofMat', 'roofColour', 'wallColour', 'wallMat'] as const) if (x[k]) out[k] = String(x[k]);
  return out;
}

function writeEdit(e: EntityBase): void {
  const key = String(e.data.block), bid = String(e.data.bid);
  const blocks = host().worldEdits.data.blocks;
  const want = editOf(e);
  const cur = blocks[key]?.buildings?.[bid];
  if (JSON.stringify(cur ?? {}) === JSON.stringify(want)) return;
  const b = (blocks[key] ??= {});
  const all = (b.buildings ??= {});
  if (Object.keys(want).length) all[bid] = want; else delete all[bid];
  if (!Object.keys(all).length) delete b.buildings;
  if (!Object.keys(b).length) delete blocks[key];
  // (the authored buildings' small parts too: 'hdetail' is the same buildings again, near the camera)
  regenBlock(key, ['buildings', 'bdetail', 'hdetail']);
}

// ------------------------------------------------------------------ the outline of the one being edited
const outline = new THREE.Group();
outline.name = 'editor_building';
let outlineLines: THREE.LineSegments | null = null;
const outlineMat = new THREE.LineBasicMaterial({ color: 0xf06808, depthTest: false, transparent: true });

/** a building's outline about its centroid: the footprint at the ground and at its top, and the corners */
function drawOutline(e: EntityBase | null): void {
  if (!outline.parent) host().scene.add(outline);
  if (outlineLines) { outline.remove(outlineLines); outlineLines.geometry.dispose(); outlineLines = null; }
  if (!e) { outline.visible = false; return; }
  if (isPlaced(e)) {
    // (a placed building: its footprint at its top, in world coordinates)
    outlineLines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(segs(placedOutline(e)), 3)), outlineMat);
    outlineLines.renderOrder = 999;
    outlineLines.frustumCulled = false;
    outline.add(outlineLines);
    outline.position.set(0, 0, 0);
    outline.rotation.set(0, 0, 0);
    outline.visible = true;
    return;
  }
  const key = String(e.data.block), i = Number(e.data.i), d = loadedBuildings(key);
  if (!d) return;
  const h = buildingHeight(e);
  const cx = d.cx[i], cy = d.cy[i], pts: number[] = [];
  const r0 = d.ringAt[i], r1 = d.ringAt[i + 1];
  for (let k = r0; k < r1; k += 2) {
    const n = k + 2 < r1 ? k + 2 : r0;
    const ax = d.ring[k] - cx, ay = d.ring[k + 1] - cy, bx = d.ring[n] - cx, by = d.ring[n + 1] - cy;
    pts.push(ax, 0, -ay, bx, 0, -by, ax, h, -ay, bx, h, -by, ax, 0, -ay, ax, h, -ay);
  }
  outlineLines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), outlineMat);
  outlineLines.renderOrder = 999;
  outlineLines.frustumCulled = false;
  outline.add(outlineLines);
  const w = worldOf(e);
  outline.position.set(w.x, w.y, w.z);
  outline.rotation.set(0, w.rotationY, 0);
  outline.visible = true;
}

/** a polyline as line segments */
function segs(pts: number[]): number[] {
  const out: number[] = [];
  for (let k = 0; k + 5 < pts.length; k += 3) out.push(pts[k], pts[k + 1], pts[k + 2], pts[k + 3], pts[k + 4], pts[k + 5]);
  return out;
}

function buildingHeight(e: EntityBase): number {
  const f = e.data.floors as number | null;
  return f ? 3.2 + (f - 1) * Number(e.data.floorH ?? 3.1) + 0.5 : Math.max(3, Number(e.data.h) || 6);
}

// ------------------------------------------------------------------ picking
const P = new THREE.Vector3();

function onRing(d: NonNullable<ReturnType<typeof loadedBuildings>>, i: number, x: number, y: number, pad: number): boolean {
  const r0 = d.ringAt[i], r1 = d.ringAt[i + 1];
  let inside = false, near = Infinity;
  for (let k = r0, j = r1 - 2; k < r1; j = k, k += 2) {
    const xi = d.ring[k], yi = d.ring[k + 1], xj = d.ring[j], yj = d.ring[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / l2));
    near = Math.min(near, Math.hypot(xi + dx * t - x, yi + dy * t - y));
  }
  return inside || near < pad;
}

/** the building of an isolated block under the pointer: the surface the depth buffer holds there, inside (or within
 *  60 cm of) a footprint, at a height the building reaches. A moved building is looked for where it now stands. */
function buildingHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState();
  if (!s.isolated.length) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const h = host();
  let best: { id: string; key: string; i: number; d: number } | null = null;
  for (const key of s.isolated) {
    const d = loadedBuildings(key);
    if (!d) { void blockBuildings(key); continue; }
    for (let i = 0; i < d.n; i++) {
      const ed = h.worldEdits.data.blocks[key]?.buildings?.[d.ids[i]];
      // into the building's own frame when it was moved or turned
      let x = p.x, y = -p.z;
      if (ed?.dx || ed?.dy || ed?.turn) {
        const cx = d.cx[i] + (ed.dx ?? 0), cy = d.cy[i] + (ed.dy ?? 0), c = Math.cos(-(ed.turn ?? 0)), sn = Math.sin(-(ed.turn ?? 0));
        const lx = x - cx, ly = y - cy;
        x = d.cx[i] + lx * c - ly * sn; y = d.cy[i] + lx * sn + ly * c;
      }
      if (Math.abs(x - d.cx[i]) > 120 || Math.abs(y - d.cy[i]) > 120) continue;
      if (!onRing(d, i, x, y, 0.6)) continue;
      const g = h.terrain.heightAt(d.cx[i], d.cy[i]);
      // (an authored building may stand much taller than the data says: anything over its outline up to 400 m is it)
      if (p.y < g - 2 || p.y > g + 400) continue;
      const dist = Math.hypot(x - d.cx[i], y - d.cy[i]);
      if (!best || dist < best.d) best = { id: idOf(key, d.ids[i]), key, i, d: dist };
    }
  }
  if (!best) return null;
  return { entityId: best.id, kind: 'building', subject: { key: best.key, i: best.i }, specificity: MENU_HIT.BODY, distance: probe.ray.origin.distanceTo(P.copy(p)) };
}

// ------------------------------------------------------------------ properties
const ROOFS = [{ value: '', label: 'as generated' }, { value: 'flat', label: 'Flat' }, { value: 'hip', label: 'Hip' }, { value: 'gable', label: 'Gable' }, { value: 'skillion', label: 'Shed (skillion)' }];
const ROOF_MATS = [{ value: '', label: 'as generated' }, { value: 'sheet', label: 'Metal sheet' }, { value: 'tile', label: 'Tile' }, { value: 'concrete', label: 'Concrete' }];
const WALL_MATS = [{ value: '', label: 'as generated' }, { value: 'render', label: 'Render' }, { value: 'block', label: 'Bare block' }, { value: 'glass', label: 'Glass' }, { value: 'metal', label: 'Metal' }];

function BuildingProps({ entity: e }: { entity: EntityBase }) {
  const d = e.data;
  const floors = (d.floors as number | null) ?? Math.max(1, Number(d.levels) || Math.round((Number(d.h) - 0.5) / 3.1) || 1);
  const reset = () => {
    const s = useEditor.getState();
    s.pushHistory(`Reset ${e.name}`);
    const bdata = loadedBuildings(String(d.block));
    const i = Number(d.i);
    s.updateEntity(e.id, {
      visible: true, rotation: [0, 0, 0],
      position: bdata ? [bdata.cx[i], e.position[1], -bdata.cy[i]] : e.position,
      data: { ...d, floors: null, floorH: null, roof: '', roofMat: '', roofColour: '', wallColour: '', wallMat: '' },
    });
  };
  return (
    <>
      <Section title="Building">
        <Row label="Id">{String(d.bid)}</Row>
        <Row label="In the data">{Number(d.h).toFixed(1)} m{Number(d.levels) ? `, ${String(d.levels)} levels` : ''}</Row>
        <HistorySlider label={`Floors${d.floors ? ' •' : ''}`} history="Floors" value={floors} min={1} max={40} step={1} onChange={(v) => setData(e.id, 'floors', v)} />
        <HistorySlider label={`Storey height (m)${d.floorH ? ' •' : ''}`} history="Storey height" value={Number(d.floorH ?? 3.1)} min={2.6} max={5} step={0.05} onChange={(v) => setData(e.id, 'floorH', v)} />
      </Section>
      <Section title="Roof">
        <Select label="Shape" value={String(d.roof ?? '')} options={ROOFS} onChange={(v) => setDataStep(e.id, 'roof', v, 'Roof shape')} />
        <Select label="Material" value={String(d.roofMat ?? '')} options={ROOF_MATS} onChange={(v) => setDataStep(e.id, 'roofMat', v, 'Roof material')} />
        <Color label="Colour" value={String(d.roofColour || '#8a8a86')} onChange={(v) => setDataStep(e.id, 'roofColour', v, 'Roof colour')} />
      </Section>
      <Section title="Walls">
        <Select label="Material" value={String(d.wallMat ?? '')} options={WALL_MATS} onChange={(v) => setDataStep(e.id, 'wallMat', v, 'Wall material')} />
        <Color label="Colour" value={String(d.wallColour || '#d8d2c4')} onChange={(v) => setDataStep(e.id, 'wallColour', v, 'Wall colour')} />
      </Section>
      <div className="btn-row">
        <Btn onClick={() => { const s = useEditor.getState(); s.pushHistory(e.visible ? 'Hide building' : 'Show building'); s.updateEntity(e.id, { visible: !e.visible }); }}>{e.visible ? 'Hide' : 'Show'}</Btn>
        <Btn onClick={reset}>Reset to the data</Btn>
      </div>
      <Note>Move (M) and Turn (R) place it; the block is generated again with each change, into its one merged mesh.</Note>
      {!host().q.m5 && <Note>This preset draws the plain shells: they take its height, roof, colours and place; the materials show on High and Ultra.</Note>}
    </>
  );
}

export function buildingsModule(): AccraModule {
  return {
    id: 'buildings',
    title: 'Buildings',
    kind: 'building',
    seed: seedPlaced,
    apply(e, prev) {
      if (isPlaced(e)) {
        applyPlaced(e, prev);
        if (useEditor.getState().selectedIds[0] === e.id) drawOutline(e);
        return;
      }
      if (!prev) return;                         // materialised as the data has it: nothing to write
      writeEdit(e);
      const s = useEditor.getState();
      if (s.selectedIds[0] === e.id) drawOutline(e);
    },
    removed(e) {
      if (isPlaced(e)) { removedPlaced(e); return; }
      if (teardown.on) return;
      // deleting one of the city's buildings hides it (undo brings it back)
      writeEdit({ ...e, visible: false });
    },
    // move, turn and stretch (sideways its footprint, upwards its height: a placed one's floors)
    gizmo: () => ({ translate: true, rotate: true, scale: true, planar: true }),
    createEntity: createPlaced,
    PanelComponent: BuildingsPanel,
    preview(e, o) {
      if (useEditor.getState().selectedIds[0] !== e.id) return;
      if (isPlaced(e)) return;
      outline.position.set(o.position.x, outline.position.y, o.position.z);
      outline.rotation.y = o.rotation.y;
    },
    bounds(e, out) {
      if (isPlaced(e)) {
        const r = recOf(e), g = host().terrain.heightAt(r.x, r.y), half = Math.hypot(r.w, r.d) / 2;
        out.set(new THREE.Vector3(r.x - half, g, -r.y - half), new THREE.Vector3(r.x + half, g + placedHeight(r), -r.y + half));
        return true;
      }
      const w = worldOf(e), h = buildingHeight(e);
      const key = String(e.data.block), i = Number(e.data.i), d = loadedBuildings(key);
      let r = 10;
      if (d) for (let k = d.ringAt[i]; k < d.ringAt[i + 1]; k += 2) r = Math.max(r, Math.hypot(d.ring[k] - d.cx[i], d.ring[k + 1] - d.cy[i]));
      out.set(new THREE.Vector3(w.x - r, w.y, w.z - r), new THREE.Vector3(w.x + r, w.y + h, w.z + r));
      return true;
    },
    editing(on) { if (!on) drawOutline(null); },
    // (a building is one of the city's: there is no new one to copy it into, and it stays in its block)
    // (a placed one is copied beside itself; one of the city's has nothing to copy into, and stays in its block)
    duplicable: (e) => isPlaced(e),
    canReparent: (e, parent) => isPlaced(e) || inBlock(parent, String(e.data.block)),
    materialise: materialiseBuilding,
    contextMenu: { hitTest: (p) => placedHit(p) ?? buildingHit(p), provider: () => null },
    PropertiesComponent: (props: { entity: EntityBase }) => (isPlaced(props.entity) ? <PlacedProps {...props} /> : <BuildingProps {...props} />),
  };
}

// the outline follows the selection
let lastSel = '';
useEditor.subscribe((s) => {
  const id = s.selectedIds[0] ?? '';
  if (id === lastSel) return;
  lastSel = id;
  const e = s.entities[id];
  drawOutline(e?.kind === 'building' && s.editing ? e : null);
});

/** materialise the building a click hit (it may not have been opened in Layers yet) */
export function materialiseBuilding(hit: MenuHitCandidate): void {
  const sub = hit.subject as { key: string; i: number };
  const e = buildingEntity(sub.key, sub.i);
  if (e) useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } }));
}
