// Buildings placed in the editor: Clay's Place Building (its categories, its Buildings panel) with the game's own kinds
// of building, built by the game's generators like any building of the city (src/gen/placedBuildings.ts) and merged
// into the block's mesh. Arm a category in the Buildings panel (or the Place Building tool's bar) and click the ground;
// move, turn and stretch it with the gizmo (stretching changes its footprint and, upwards, its floors); its floors,
// roof, walls and kind in Properties. A placed building can stand in for a hand-built model: linked to one, the model
// stands where the building is placed, turned and stretched with it, and the placeholder's shell is not built.
// Saved in world.json `blocks["ci,cj"].placed` (the block of its middle); "Placed buildings" in Layers holds them all.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Btn, Color, Section, Select } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { Icon } from '@sculptor/ui/icons';
import { entity, shown, teardown, worldOf } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { regenBlock } from '../regen';
import { useTools } from '../tools';
import { setData, setDataStep, Note, Row } from '../ui/props';
import { placedCorners, placedHeight } from '../../gen/placedBuildings';
import { CTX, TYP } from '../../gen/typology';
import type { BuildingPlace } from '../../data/worldEdits';
import { LANDMARKS } from '../../hero/landmarks.gen';

export const PLACED = 'g:placedbuildings';

/** what can be placed: Clay's categories (BUILDING_CATEGORIES: size w x h x d) as the game's kinds, and Accra's own */
export const CATEGORIES: Record<string, { label: string; w: number; d: number; floors: number; typ: number; roof?: string; roofMat?: string; ctx?: number; clay?: boolean }> = {
  // Clay's
  house: { label: 'House', w: 8, d: 8, floors: 2, typ: TYP.bungalow, roof: 'hip', roofMat: 'sheet', clay: true },
  cabin: { label: 'Cabin', w: 6, d: 7, floors: 1, typ: TYP.hut, roof: 'gable', roofMat: 'sheet', clay: true },
  barn: { label: 'Barn', w: 12, d: 16, floors: 2, typ: TYP.shed, roof: 'gable', roofMat: 'sheet', clay: true },
  farm: { label: 'Farm building', w: 10, d: 14, floors: 1, typ: TYP.shed, roof: 'gable', roofMat: 'sheet', clay: true },
  warehouse: { label: 'Warehouse', w: 20, d: 30, floors: 3, typ: TYP.warehouse, roof: 'gable', roofMat: 'sheet', ctx: CTX.industrial, clay: true },
  shop: { label: 'Shop', w: 10, d: 10, floors: 2, typ: TYP.retail, roof: 'flat', ctx: CTX.commercial, clay: true },
  industrial: { label: 'Industrial', w: 24, d: 24, floors: 4, typ: TYP.warehouse, roof: 'flat', ctx: CTX.industrial, clay: true },
  city: { label: 'City block', w: 14, d: 14, floors: 9, typ: TYP.midrise, roof: 'flat', ctx: CTX.commercial, clay: true },
  skyscraper: { label: 'Skyscraper', w: 16, d: 16, floors: 29, typ: TYP.tower, roof: 'flat', ctx: CTX.commercial, clay: true },
  // Accra's
  compound: { label: 'Compound house', w: 18, d: 16, floors: 1, typ: TYP.compound, roof: 'hip', roofMat: 'sheet', ctx: CTX.informal },
  bungalow: { label: 'Bungalow', w: 12, d: 10, floors: 1, typ: TYP.bungalow, roof: 'hip', roofMat: 'sheet' },
  villa: { label: 'Villa', w: 16, d: 12, floors: 2, typ: TYP.villa, roof: 'hip', roofMat: 'tile', ctx: CTX.estate },
  flats: { label: 'Block of flats', w: 22, d: 12, floors: 4, typ: TYP.block, roof: 'flat' },
  mixed: { label: 'Shops and flats', w: 16, d: 12, floors: 3, typ: TYP.mixed, roof: 'flat', ctx: CTX.commercial },
  office: { label: 'Office mid-rise', w: 26, d: 18, floors: 8, typ: TYP.midrise, roof: 'flat', ctx: CTX.commercial },
  tower: { label: 'Tower', w: 24, d: 24, floors: 20, typ: TYP.tower, roof: 'flat', ctx: CTX.commercial },
  hotel: { label: 'Hotel', w: 32, d: 18, floors: 7, typ: TYP.hotel, roof: 'flat', ctx: CTX.commercial },
  kiosk: { label: 'Kiosk', w: 6, d: 2.6, floors: 1, typ: TYP.kiosk, roof: 'flat', ctx: CTX.informal },
  church: { label: 'Church', w: 16, d: 30, floors: 3, typ: TYP.church, roof: 'gable', roofMat: 'sheet' },
  mosque: { label: 'Mosque', w: 18, d: 18, floors: 2, typ: TYP.mosque, roof: 'flat' },
  school: { label: 'School block', w: 36, d: 10, floors: 2, typ: TYP.school, roof: 'gable', roofMat: 'sheet' },
  market: { label: 'Market shed', w: 30, d: 20, floors: 1, typ: TYP.market, roof: 'gable', roofMat: 'sheet', ctx: CTX.commercial },
  fuel: { label: 'Fuel station', w: 20, d: 14, floors: 1, typ: TYP.fuel, roof: 'flat', ctx: CTX.commercial },
  unfinished: { label: 'Unfinished building', w: 14, d: 12, floors: 2, typ: TYP.unfinished, roof: 'flat' },
};

const ROOFS = [{ value: '', label: 'as its kind' }, { value: 'flat', label: 'Flat' }, { value: 'hip', label: 'Hip' }, { value: 'gable', label: 'Gable' }, { value: 'skillion', label: 'Shed (skillion)' }];
const ROOF_MATS = [{ value: '', label: 'as its kind' }, { value: 'sheet', label: 'Metal sheet' }, { value: 'tile', label: 'Tile' }, { value: 'concrete', label: 'Concrete' }];
const WALL_MATS = [{ value: '', label: 'as its kind' }, { value: 'render', label: 'Render' }, { value: 'block', label: 'Bare block' }, { value: 'glass', label: 'Glass' }, { value: 'metal', label: 'Metal' }];

const blockOf = (x: number, y: number): string | null => {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};

export const isPlaced = (e: EntityBase) => e.kind === 'building' && e.data.placed === true;

/** a placed building's id: its row's (a copy made with Duplicate has a row id of its own, so a record of its own) */
const pidOf = (e: EntityBase): string => (e.id.startsWith('bplace:') ? e.id.slice(7) : e.id);

/** a placed building as the world edits keep it, from its entity (its world placement; the gizmo's stretch folded in) */
export function recOf(e: EntityBase): BuildingPlace {
  const w = worldOf(e), d = e.data;
  const rec: BuildingPlace = {
    id: pidOf(e), category: String(d.category), x: +w.x.toFixed(2), y: +(-w.z).toFixed(2),
    w: +(Number(d.w) * e.scale[0]).toFixed(2), d: +(Number(d.d) * e.scale[2]).toFixed(2), turn: +w.rotationY.toFixed(4),
    floors: Math.max(1, Math.round(Number(d.floors) * e.scale[1])), typ: Number(d.typ),
  };
  if (e.name !== CATEGORIES[rec.category]?.label) rec.name = e.name;
  if (d.floorH) rec.floorH = Number(d.floorH);
  if (d.ctx !== undefined && d.ctx !== null) rec.ctx = Number(d.ctx);
  for (const k of ['roof', 'roofMat', 'roofColour', 'wallColour', 'wallMat', 'model'] as const) if (d[k]) rec[k] = String(d[k]);
  if (!shown(e)) rec.hidden = true;
  return rec;
}

/** a placed building's entity */
export function placedEntity(r: BuildingPlace): EntityBase {
  const g = host().terrain.heightAt(r.x, r.y);
  return entity({
    id: `bplace:${r.id}`, name: r.name ?? CATEGORIES[r.category]?.label ?? 'Building', kind: 'building', parentId: PLACED,
    position: [r.x, g, -r.y], rotation: [0, r.turn, 0], visible: !r.hidden,
    data: {
      placed: true, category: r.category, w: r.w, d: r.d, floors: r.floors, floorH: r.floorH ?? null, typ: r.typ, ctx: r.ctx ?? null,
      roof: r.roof ?? '', roofMat: r.roofMat ?? '', roofColour: r.roofColour ?? '', wallColour: r.wallColour ?? '', wallMat: r.wallMat ?? '', model: r.model ?? '',
    },
  });
}

/** where each placed building's record is kept now (its id -> block), to take it out of the old block when it moves */
const keptIn = new Map<string, string>();

/** the record into its block's list (and out of the one it was in); the blocks touched are built again */
export function writePlaced(e: EntityBase | null, rec: BuildingPlace | null, id: string): void {
  const blocks = host().worldEdits.data.blocks;
  const was = keptIn.get(id) ?? null, now = rec ? blockOf(rec.x, rec.y) : null;
  const take = (key: string) => {
    const b = blocks[key];
    if (!b?.placed) return;
    b.placed = b.placed.filter((p) => p.id !== id);
    if (!b.placed.length) delete b.placed;
    if (!Object.keys(b).length) delete blocks[key];
  };
  if (was) take(was);
  if (rec && now) {
    const b = (blocks[now] ??= {});
    (b.placed ??= []).push(rec);
    keptIn.set(id, now);
  } else keptIn.delete(id);
  for (const k of new Set([was, now])) if (k) regenBlock(k, ['buildings', 'bdetail']);
  if (e) linkModel(e, rec);
}

/** a placed building standing in for a hand-built model: the model's placement is the building's (where it stands,
 *  its turn, and the stretch the gizmo gave the placeholder); it is written into the model's own row, which saves it */
function linkModel(_e: EntityBase, rec: BuildingPlace | null): void {
  const m = rec?.model;
  if (!m?.startsWith('landmark:') || !rec) return;
  const l = LANDMARKS.find((x) => x.id === m.slice(9));
  const lm = useEditor.getState().entities[`lm:${l?.id}`];
  if (!l || !lm) return;
  // the model's own row takes the placement (its module writes it into the world edits and moves the model)
  const g = host().terrain.heightAt(rec.x, rec.y);
  const sc = _e.scale;
  queueMicrotask(() => useEditor.getState().updateEntity(lm.id, { position: [rec.x, g, -rec.y], rotation: [0, rec.turn, 0], scale: [sc[0], sc[1], sc[2]], visible: !rec.hidden }));
}

/** the placed buildings of world.json, as entities (with their group) */
export function seedPlaced(): EntityBase[] {
  const out: EntityBase[] = [entity({ id: PLACED, name: 'Placed buildings', kind: 'group', data: { undeletable: true } })];
  for (const [key, b] of Object.entries(host().worldEdits.data.blocks)) for (const r of b.placed ?? []) {
    // (a settlement's buildings are its row's, not rows of their own: src/editor/modules/settlements.tsx)
    if (r.settlement) continue;
    keptIn.set(r.id, key);
    out.push(placedEntity(r));
  }
  return out;
}

/** the Place Building tool's click: the armed category, there */
export function createPlaced(pos: readonly number[]): EntityBase {
  const t = useTools.getState(), c = CATEGORIES[t.buildingCategory] ?? CATEGORIES.house;
  const r: BuildingPlace = { id: nextId('pb'), category: t.buildingCategory, x: pos[0], y: -pos[2], w: c.w, d: c.d, turn: 0, floors: c.floors, typ: c.typ };
  if (c.roof) r.roof = c.roof;
  if (c.roofMat) r.roofMat = c.roofMat;
  if (c.ctx !== undefined) r.ctx = c.ctx;
  return placedEntity(r);
}

export function applyPlaced(e: EntityBase, prev: EntityBase | undefined): void {
  const rec = recOf(e), id = rec.id;
  if (!prev && keptIn.has(id)) {
    // (a row the editor opened with: its record is in the world edits already)
    const cur = host().worldEdits.data.blocks[keptIn.get(id)!]?.placed?.find((p) => p.id === id);
    if (cur && JSON.stringify(cur) === JSON.stringify(rec)) return;
  }
  writePlaced(e, rec, id);
}

export function removedPlaced(e: EntityBase): void {
  if (teardown.on) return;
  writePlaced(null, null, pidOf(e));
}

/** the placed building under the pointer: inside its footprint, at a height it reaches */
const P = new THREE.Vector3();
export function placedHit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z;
  let best: { id: string; d: number } | null = null;
  for (const e of Object.values(useEditor.getState().entities)) {
    if (!isPlaced(e) || !shown(e)) continue;
    const r = recOf(e);
    if (Math.abs(x - r.x) > r.w + r.d || Math.abs(y - r.y) > r.w + r.d) continue;
    // inside the turned rectangle (a metre of slack)?
    const c = Math.cos(-r.turn), s = Math.sin(-r.turn), u = (x - r.x) * c - (y - r.y) * s, v = (x - r.x) * s + (y - r.y) * c;
    if (Math.abs(u) > r.w / 2 + 1 || Math.abs(v) > r.d / 2 + 1) continue;
    const g = host().terrain.heightAt(r.x, r.y);
    if (p.y < g - 2 || p.y > g + placedHeight(r) + 6) continue;
    const dist = Math.hypot(u, v);
    if (!best || dist < best.d) best = { id: e.id, d: dist };
  }
  return best ? { entityId: best.id, kind: 'building', subject: null, specificity: MENU_HIT.BODY + 1, distance: probe.ray.origin.distanceTo(P.copy(p)) } : null;
}

/** the outline of a placed building (four corners, at its foot and its top) */
export function placedOutline(e: EntityBase): number[] {
  const r = recOf(e), g = host().terrain.heightAt(r.x, r.y), top = g + placedHeight(r), pts: number[] = [];
  const cs = placedCorners(r);
  for (let k = 0; k <= 4; k++) { const [x, y] = cs[k % 4]; pts.push(x, top + 0.5, -y); }
  return pts;
}

export function PlacedProps({ entity: e }: { entity: EntityBase }) {
  const d = e.data, r = recOf(e);
  const models = [{ value: '', label: 'none: the generator builds it' }, ...LANDMARKS.map((l) => ({ value: `landmark:${l.id}`, label: l.name.split(':')[0] }))];
  return (
    <>
      <Section title="Placed building">
        <Select label="Kind" value={String(d.category)} options={Object.entries(CATEGORIES).map(([k, c]) => ({ value: k, label: c.label + (c.clay ? ' (Clay)' : '') }))}
          onChange={(v) => { const c = CATEGORIES[v]; useEditor.getState().pushHistory('Kind'); useEditor.getState().updateEntity(e.id, { name: c.label, data: { ...d, category: v, typ: c.typ, ctx: c.ctx ?? null } }); }} />
        <Row label="Footprint">{r.w.toFixed(1)} × {r.d.toFixed(1)} m · {r.floors} floor{r.floors === 1 ? '' : 's'} · {placedHeight(r).toFixed(1)} m</Row>
        <HistorySlider label="Width (m)" history="Width" value={Number(d.w)} min={2} max={120} step={0.5} onChange={(v) => setData(e.id, 'w', v)} />
        <HistorySlider label="Depth (m)" history="Depth" value={Number(d.d)} min={2} max={120} step={0.5} onChange={(v) => setData(e.id, 'd', v)} />
        <HistorySlider label="Floors" history="Floors" value={Number(d.floors)} min={1} max={60} step={1} onChange={(v) => setData(e.id, 'floors', v)} />
      </Section>
      <Section title="Roof and walls">
        <Select label="Roof" value={String(d.roof ?? '')} options={ROOFS} onChange={(v) => setDataStep(e.id, 'roof', v, 'Roof')} />
        <Select label="Roof material" value={String(d.roofMat ?? '')} options={ROOF_MATS} onChange={(v) => setDataStep(e.id, 'roofMat', v, 'Roof material')} />
        <Color label="Roof colour" value={String(d.roofColour || '#8a5a3c')} onChange={(v) => setDataStep(e.id, 'roofColour', v, 'Roof colour')} />
        <Select label="Walls" value={String(d.wallMat ?? '')} options={WALL_MATS} onChange={(v) => setDataStep(e.id, 'wallMat', v, 'Walls')} />
        <Color label="Wall colour" value={String(d.wallColour || '#d8cfc0')} onChange={(v) => setDataStep(e.id, 'wallColour', v, 'Wall colour')} />
      </Section>
      <Section title="Stands in for">
        <Select label="Hand-built model" value={String(d.model ?? '')} options={models} onChange={(v) => setDataStep(e.id, 'model', v, 'Stands in for')} />
      </Section>
      <Note>Move (M), Turn (R) and Stretch (X) place it: stretching sideways changes its footprint, upwards its floors. Linked to a hand-built model, the model stands, turns and moves with it, and its own shell is not built.</Note>
      <div className="btn-row">
        <Btn onClick={() => useEditor.getState().duplicateEntities([e.id])}>Duplicate</Btn>
      </div>
    </>
  );
}

/** the Buildings panel: Clay's "Place Building" grid of categories, with the game's own kinds */
export function BuildingsPanel() {
  const tool = useEditor((s) => s.activeTool);
  const t = useTools();
  const arm = (k: string) => { t.set({ buildingCategory: k }); useEditor.getState().setTool('place.building'); };
  const n = useEditor((s) => Object.values(s.entities).filter(isPlaced).length);
  return (
    <div className="panel-body">
      <Section title="Place Building" wide>
        <div className="asset-grid">
          {Object.entries(CATEGORIES).map(([k, c]) => (
            <button key={k} type="button" className={`asset-card ${tool === 'place.building' && t.buildingCategory === k ? 'on' : ''}`}
              title={`${c.label}: ${c.w} × ${c.d} m, ${c.floors} floor${c.floors === 1 ? '' : 's'}${c.clay ? ' (Clay\'s category)' : ''} · click to arm, then click the ground`}
              onClick={() => arm(k)}>
              <Icon name="building" size={18} />
              <span className="asset-name">{c.label}</span>
              <span className="asset-sub">{c.w} × {c.d} m · {c.floors} fl</span>
            </button>
          ))}
        </div>
      </Section>
      <Note>{n} placed. They are built like the city's own buildings, into each block's one mesh; Layers → Placed buildings lists them.</Note>
    </div>
  );
}
