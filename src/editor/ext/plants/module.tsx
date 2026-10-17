// Plants, one entity each: the pipeline's plants of an isolated block (Plants under the block in Layers, or a click on
// a crown), and plants placed with the Place Plant tool anywhere. Move one with the gizmo, change its species, size,
// shape and tone in Properties, hide or delete it. The block's plant edits (which of the pack's plants are taken out,
// which are added) go into the world edits and the block's plants are built again with them: drawn by the same
// instanced rungs and impostor blocks as every other plant, so placing a hundred trees adds no draw call.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Btn, Section, Select } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, shown, teardown, worldOf, type AccraModule } from '../../accra';
import { inBlock } from '../../modules/buildings';
import { host } from '../../host';
import { useTools } from '../../tools';
import { blockPlants, loadedPlants } from './data';
import { regenBlock } from '../../regen';
import { blockAt } from '../../modules/blocks';
import { setData, setDataStep, Note, Row } from '../../ui/props';
import type { PlantEdit } from '../../../data/worldEdits';
import { VEG_ARCH, VEG_BEND_MAX, VEG_BEND_STEP, VEG_HT, VEG_S0, VEG_SHAPE, VEG_SSTEP, VEG_WD0, VEG_WDSTEP } from '../../../veg/species';
import { VEG_MODEL_INFO } from '../../../veg/models.gen';
import { vegBendAt, vegPlantHash, vegYawOf } from '../../../gen/vegetation';
import { parseKey } from '../../modules/blocks';
import { plantGrid } from './data';

export { PLACED };
export const SPECIES_NAMES = ['Street tree (neem)', 'Park tree', 'Umbrella crown (flamboyant)', 'Small tree (mango)', 'Casuarina', 'Shrub', 'Coconut palm', 'Royal palm'];
const TONES = ['Green', 'Darker green', 'Lighter green', 'Yellow-green', 'Yellow flowers', 'Pink flowers', 'White flowers', 'Red flowers (flamboyant)'];

const PLACED = 'g:placed-plants';
const packId = (key: string, qx: number, qy: number) => `plant:${key}:${qx},${qy}`;

/** a plant: where, species, size class, crown width and height classes, tone; its trunk bend (steps of VEG_BEND_STEP
 *  degrees) and the way it faces (degrees), when set (otherwise its own, from where it stands) */
export interface Rec { x: number; y: number; sp: number; k: number; w: number; h: number; tone: number; bend?: number; yaw?: number }

/** the crown as a sphere (three.js coordinates): for picking and the selection box; where the trunk's bend carries it
 *  (`h`: the hash its own bend and facing come from, when they are not set) */
function crown(r: Rec, ground: number, h = 0): { c: THREE.Vector3; r: number; top: number } {
  const info = VEG_MODEL_INFO[VEG_ARCH[r.sp]] ?? VEG_MODEL_INFO[0];
  const s = VEG_S0 * Math.pow(VEG_SSTEP, r.k), ht = VEG_HT[r.h] ?? 1, wd = VEG_WD0 + r.w * VEG_WDSTEP, sh = VEG_SHAPE[r.sp] ?? [1, 1];
  const rad = Math.max(info.radii[0], info.radii[2]) * s * wd * sh[0];
  const cy = info.centre[1] * s * ht * sh[1], top = info.height * s * ht * sh[1];
  // (the bend as src/render/vegetation.ts vegBend makes it: the trunk an arc, the crown on its end, turned with it)
  const th = ((r.bend ?? vegBendAt(r.sp, h)) * VEG_BEND_STEP * Math.PI) / 180;
  let dx = 0, up = cy, upTop = top;
  if (th > 0) {
    const Ht = Math.max(0.5, info.trunk * s * ht * sh[1]), R = Ht / th, st = Math.sin(th), ct = Math.cos(th);
    dx = R * (1 - ct) + Math.max(0, cy - Ht) * st;
    up = R * st + Math.max(0, cy - Ht) * ct;
    upTop = R * st + Math.max(0, top - Ht) * ct;
  }
  const yaw = ((r.yaw ?? vegYawOf(h)) * Math.PI) / 180;
  return { c: new THREE.Vector3(r.x + dx * Math.cos(yaw), ground + up, -(r.y + dx * Math.sin(yaw))), r: Math.max(rad, 0.6), top: ground + upTop };
}
/** the hash of a plant at (x, y) in block `key`, by its place in the pack's grid (or where it stands) */
function hashIn(key: string, x: number, y: number, qx?: number, qy?: number): number {
  const [ci, cj] = parseKey(key);
  const [gx, gy] = qx !== undefined && qy !== undefined ? [qx, qy] : plantGrid(key, x, y);
  return vegPlantHash(gx, gy, ci * 4096 + cj);
}

const recOf = (e: EntityBase): Rec => {
  const w = worldOf(e);
  const opt = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  return { x: w.x, y: -w.z, sp: Number(e.data.sp), k: Number(e.data.k), w: Number(e.data.w ?? 4), h: Number(e.data.hc ?? 1), tone: Number(e.data.tone ?? 0), bend: opt(e.data.bend), yaw: opt(e.data.yaw) };
};

/** the hash a plant's own facing and bend come from: its place in its chunk's grid (the pack's, or where it stands) */
function hashOf(e: EntityBase, r: Rec): number {
  const key = String(e.data.block ?? blockAt(r.x, r.y) ?? '');
  if (!key) return 0;
  const [ci, cj] = parseKey(key);
  const [qx, qy] = e.data.qx !== undefined ? [Number(e.data.qx), Number(e.data.qy)] : plantGrid(key, r.x, r.y);
  return vegPlantHash(qx, qy, ci * 4096 + cj);
}

export function plantEntity(id: string, key: string | null, r: Rec, extra: Record<string, unknown>, visible = true): EntityBase {
  const g = host().terrain.heightAt(r.x, r.y);
  return entity({
    id, name: `${SPECIES_NAMES[r.sp] ?? 'Plant'}${extra.qx !== undefined ? ` ${String(extra.qx)},${String(extra.qy)}` : ''}`, kind: 'plant',
    parentId: key && useEditor.getState().entities[`block:${key}:plants`] ? `block:${key}:plants` : PLACED,
    position: [r.x, g, -r.y], visible,
    data: { block: key, sp: r.sp, k: r.k, w: r.w, hc: r.h, tone: r.tone, ...(r.bend !== undefined ? { bend: r.bend } : {}), ...(r.yaw !== undefined ? { yaw: r.yaw } : {}), ...extra },
  });
}

/** the pack's plants of a block as entities, as the world edits have them now */
export async function expandPlants(key: string): Promise<void> {
  useEditor.getState().setStatus(`Reading the plants of block ${key}…`);
  const d = await blockPlants(key);
  const s = useEditor.getState();
  s.setStatus(d ? '' : `Block ${key} has no plants`);
  if (!s.entities[`block:${key}`]) return;
  const pe = host().worldEdits.data.blocks[key]?.plants;
  const removed = new Set(pe?.removed ?? []);
  const replaced = new Map((pe?.added ?? []).filter((a) => a.id).map((a) => [a.id!, a]));
  const add: Record<string, EntityBase> = {};
  if (d) for (let i = 0; i < d.n; i++) {
    const q = `${d.qx[i]},${d.qy[i]}`, id = packId(key, d.qx[i], d.qy[i]);
    if (s.entities[id]) continue;
    const r = replaced.get(q);
    const rec: Rec = r ? { x: r.x, y: r.y, sp: r.sp, k: r.k, w: r.w ?? 4, h: r.h ?? 1, tone: r.tone ?? 0, bend: r.bend, yaw: r.yaw }
      : { x: d.x[i], y: d.y[i], sp: d.sp[i], k: d.k[i], w: d.w[i], h: d.hc[i], tone: d.tone[i] };
    add[id] = plantEntity(id, key, rec, { qx: d.qx[i], qy: d.qy[i], ox: d.x[i], oy: d.y[i], o: [d.sp[i], d.k[i], d.w[i], d.hc[i], d.tone[i]] }, !removed.has(q) || !!r);
  }
  // plants placed here before (saved in the world edits)
  for (const a of pe?.added ?? []) {
    // (a road's trees are the road's: its sides set them, src/editor/modules/roadSides.tsx)
    if (!a.id || a.id.includes(',') || a.id.startsWith('road:') || s.entities[a.id]) continue;
    add[a.id] = plantEntity(a.id, key, { x: a.x, y: a.y, sp: a.sp, k: a.k, w: a.w ?? 4, h: a.h ?? 1, tone: a.tone ?? 0, bend: a.bend, yaw: a.yaw }, { placed: true, saved: true });
  }
  useEditor.setState((st) => ({ entities: { ...st.entities, ...add } }));
}

/** a plant's entry in its block's plant edits: taken out of the pack (moved, changed or deleted) and/or added */
function writeEdit(e: EntityBase, gone = false): void {
  const r = recOf(e);
  const key = String(e.data.block ?? blockAt(r.x, r.y) ?? '');
  if (!key) return;
  const blocks = host().worldEdits.data.blocks;
  const b = (blocks[key] ??= {});
  const pe = (b.plants ??= {});
  const removed = new Set(pe.removed ?? []);
  const fromPack = e.data.qx !== undefined;
  const id = fromPack ? `${String(e.data.qx)},${String(e.data.qy)}` : e.id;
  let added = (pe.added ?? []).filter((a) => a.id !== id);
  const rec: PlantEdit = { id, x: +r.x.toFixed(2), y: +r.y.toFixed(2), sp: r.sp, k: r.k, w: r.w, h: r.h, tone: r.tone,
    ...(r.bend !== undefined ? { bend: r.bend } : {}), ...(r.yaw !== undefined ? { yaw: r.yaw } : {}) };
  if (fromPack) {
    const o = e.data.o as number[];
    const same = !gone && shown(e) && Math.abs(r.x - Number(e.data.ox)) < 0.05 && Math.abs(r.y - Number(e.data.oy)) < 0.05
      && o[0] === r.sp && o[1] === r.k && o[2] === r.w && o[3] === r.h && o[4] === r.tone && r.bend === undefined && r.yaw === undefined;
    if (same) removed.delete(id);
    else { removed.add(id); if (!gone && shown(e)) added.push(rec); }
  } else if (!gone && shown(e)) added.push(rec);
  added = added.sort((a, c) => (a.id ?? '').localeCompare(c.id ?? ''));
  pe.removed = [...removed].sort();
  pe.added = added;
  if (!pe.removed.length) delete pe.removed;
  if (!pe.added.length) delete pe.added;
  if (!Object.keys(pe).length) delete b.plants;
  if (!Object.keys(b).length) delete blocks[key];
  regenBlock(key, ['veg']);
}

// ------------------------------------------------------------------ picking
const ray = new THREE.Ray();
const hitP = new THREE.Vector3();

/** the crown the pointer's ray meets first, among the isolated blocks' plants and those placed by hand */
function plantHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState(), h = host();
  ray.copy(probe.ray);
  let best: { id: string; t: number; sub: unknown } | null = null;
  const test = (id: string, r: Rec, sub: unknown, hh: number) => {
    const g = h.terrain.heightAt(r.x, r.y), c = crown(r, g, hh);
    const sph = new THREE.Sphere(c.c, c.r);
    let p = ray.intersectSphere(sph, hitP);
    // the trunk too: a thin column under the crown (half way along a bent one)
    if (!p) { const tr = new THREE.Sphere(new THREE.Vector3((r.x + c.c.x) / 2, (g + c.c.y - c.r) / 2 + c.r * 0.2, (-r.y + c.c.z) / 2), Math.max(0.5, c.r * 0.2)); p = ray.intersectSphere(tr, hitP); }
    if (!p) return;
    const t = p.distanceTo(ray.origin);
    if (!best || t < best.t) best = { id, t, sub };
  };
  for (const key of s.isolated) {
    const d = loadedPlants(key);
    if (!d) { void blockPlants(key); continue; }
    const pe = h.worldEdits.data.blocks[key]?.plants;
    const removed = new Set(pe?.removed ?? []);
    for (let i = 0; i < d.n; i++) {
      const q = `${d.qx[i]},${d.qy[i]}`;
      if (removed.has(q)) continue;
      test(packId(key, d.qx[i], d.qy[i]), { x: d.x[i], y: d.y[i], sp: d.sp[i], k: d.k[i], w: d.w[i], h: d.hc[i], tone: d.tone[i] }, { key, i }, hashIn(key, d.x[i], d.y[i], d.qx[i], d.qy[i]));
    }
    for (const a of pe?.added ?? []) {
      if (a.id?.startsWith('road:')) continue;
      const id = a.id?.includes(',') ? packId(key, ...(a.id.split(',').map(Number) as [number, number])) : a.id ?? '';
      const [qx, qy] = a.id?.includes(',') ? a.id.split(',').map(Number) : [undefined, undefined];
      test(id, { x: a.x, y: a.y, sp: a.sp, k: a.k, w: a.w ?? 4, h: a.h ?? 1, tone: a.tone ?? 0, bend: a.bend, yaw: a.yaw }, { key, added: a }, hashIn(key, a.x, a.y, qx, qy));
    }
  }
  // placed plants already in the scene graph (outside isolated blocks too)
  for (const e of Object.values(s.entities)) if (e.kind === 'plant' && e.data.placed && e.visible) { const r = recOf(e); test(e.id, r, null, hashOf(e, r)); }
  const b = best as { id: string; t: number; sub: unknown } | null;
  return b ? { entityId: b.id, kind: 'plant', subject: b.sub, specificity: MENU_HIT.BODY, distance: b.t } : null;
}

function materialise(hit: MenuHitCandidate): void {
  const sub = hit.subject as { key: string; i?: number; added?: PlantEdit } | null;
  if (!sub) return;
  const d = loadedPlants(sub.key);
  let e: EntityBase | null = null;
  if (sub.i !== undefined && d) {
    const i = sub.i;
    e = plantEntity(hit.entityId, sub.key, { x: d.x[i], y: d.y[i], sp: d.sp[i], k: d.k[i], w: d.w[i], h: d.hc[i], tone: d.tone[i] },
      { qx: d.qx[i], qy: d.qy[i], ox: d.x[i], oy: d.y[i], o: [d.sp[i], d.k[i], d.w[i], d.hc[i], d.tone[i]] });
  } else if (sub.added && d) {
    const a = sub.added;
    const rec: Rec = { x: a.x, y: a.y, sp: a.sp, k: a.k, w: a.w ?? 4, h: a.h ?? 1, tone: a.tone ?? 0, bend: a.bend, yaw: a.yaw };
    if (a.id?.includes(',')) {
      const [qx, qy] = a.id.split(',').map(Number);
      let i = 0;
      for (; i < d.n; i++) if (d.qx[i] === qx && d.qy[i] === qy) break;
      e = plantEntity(hit.entityId, sub.key, rec, { qx, qy, ox: d.x[i], oy: d.y[i], o: [d.sp[i], d.k[i], d.w[i], d.hc[i], d.tone[i]] });
    } else e = plantEntity(hit.entityId, sub.key, rec, { placed: true, saved: true });
  }
  if (e) {
    const add = e;
    useEditor.setState((st) => ({ entities: { ...st.entities, [add.id]: add } }));
  }
}

// ------------------------------------------------------------------ properties
function PlantProps({ entity: e }: { entity: EntityBase }) {
  const d = e.data;
  const r = recOf(e);
  const s = VEG_S0 * Math.pow(VEG_SSTEP, r.k);
  const info = VEG_MODEL_INFO[VEG_ARCH[r.sp]] ?? VEG_MODEL_INFO[0];
  const h = hashOf(e, r), bend = r.bend ?? vegBendAt(r.sp, h), yaw = r.yaw ?? vegYawOf(h);
  return (
    <>
      <Section title="Plant">
        <Row label="From">{d.placed ? 'placed here' : `the pipeline (${String(d.qx)},${String(d.qy)} in block ${String(d.block)})`}</Row>
        <Select label="Species" value={String(r.sp)} options={SPECIES_NAMES.map((n, i) => ({ value: String(i), label: n }))} onChange={(v) => setDataStep(e.id, 'sp', +v, 'Species')} />
        <HistorySlider label={`Size (${(info.height * s * (VEG_HT[r.h] ?? 1)).toFixed(1)} m tall)`} history="Plant size" value={r.k} min={0} max={31} step={1} onChange={(v) => setData(e.id, 'k', v)} />
        <HistorySlider label="Crown width" history="Crown width" value={r.w} min={0} max={7} step={1} onChange={(v) => setData(e.id, 'w', v)} />
        <HistorySlider label="Height" history="Plant height" value={r.h} min={0} max={3} step={1} onChange={(v) => setData(e.id, 'hc', v)} />
        <Select label="Tone" value={String(r.tone)} options={TONES.map((n, i) => ({ value: String(i), label: n }))} onChange={(v) => setDataStep(e.id, 'tone', +v, 'Tone')} />
        {/* (Kobina, 17 Oct 2026: "a trunk bend setting"): the trunk an arc leaning that far by its top, towards where the
            plant faces; both its own from where it stands until set */}
        <HistorySlider label={`Trunk bend (${bend * VEG_BEND_STEP}°${r.bend === undefined ? ', its own' : ''})`} history="Trunk bend" value={bend} min={0} max={VEG_BEND_MAX} step={1} onChange={(v) => setData(e.id, 'bend', Math.round(v))} />
        <HistorySlider label={`Facing (${Math.round(yaw)}° from east${r.yaw === undefined ? ', its own' : ''})`} history="Plant facing" value={yaw} min={0} max={359} step={1} onChange={(v) => setData(e.id, 'yaw', Math.round(v))} />
      </Section>
      <div className="btn-row">
        <Btn onClick={() => { const st = useEditor.getState(); st.pushHistory(e.visible ? 'Hide plant' : 'Show plant'); st.updateEntity(e.id, { visible: !e.visible }); }}>{e.visible ? 'Hide' : 'Show'}</Btn>
        <Btn onClick={() => useEditor.getState().removeEntities([e.id])}>Delete</Btn>
      </div>
      <Note>Move (M) puts it elsewhere. Its sway comes from where it stands, as for every plant, and so do its facing and its trunk's bend until they are set (a coconut palm leans, a royal palm stands straight). Plants are drawn when Trees are on.</Note>
    </>
  );
}

export function plantsModule(): AccraModule {
  return {
    id: 'plants',
    title: 'Plants',
    kind: 'plant',
    seed() {
      return [entity({ id: PLACED, name: 'Placed plants', kind: 'group', data: { undeletable: true } })];
    },
    apply(e, prev) {
      // materialised as the data and the saved edits have it: nothing to write (a pack plant materialised hidden was
      // taken out by the paint brush: that is written)
      if (!prev && (e.data.placed ? e.data.saved : e.visible)) return;
      writeEdit(e);
    },
    removed(e) {
      if (teardown.on) return;
      // a pack plant the paint brush took out, gone from the scene graph again: an undo of the stroke, so it is back
      if (e.data.erased && !e.visible) { writeEdit({ ...e, visible: true }); return; }
      writeEdit(e, true);
    },
    gizmo: () => ({ translate: true, planar: true }),
    // (Place Plant makes new ones; a copy would be one more at the same spot)
    duplicable: () => false,
    // a plant of the city's stays in its block; one placed by hand may be filed anywhere
    canReparent: (e, parent) => !!e.data.placed || inBlock(parent, String(e.data.block)),
    bounds(e, out) {
      const r = recOf(e), g = host().terrain.heightAt(r.x, r.y), c = crown(r, g, hashOf(e, r));
      // (the stem's foot and the crown where the bend carries it)
      out.set(new THREE.Vector3(Math.min(r.x, c.c.x - c.r), g, Math.min(-r.y, c.c.z - c.r)), new THREE.Vector3(Math.max(r.x, c.c.x + c.r), c.top, Math.max(-r.y, c.c.z + c.r)));
      return true;
    },
    materialise,
    createEntity(pos) {
      const t = useTools.getState();
      const x = pos[0], y = -pos[2];
      const key = blockAt(x, y);
      return plantEntity(nextId('plant'), key, { x, y, sp: t.plantSpecies, k: t.plantSize, w: 4, h: 1, tone: 0, bend: t.plantBend >= 0 ? t.plantBend : undefined }, { placed: true });
    },
    contextMenu: { hitTest: plantHit, provider: () => null },
    PropertiesComponent: PlantProps,
  };
}
