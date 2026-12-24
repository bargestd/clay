// Buildings placed in the editor: Clay's Place Building (its categories, its Buildings panel) with the game's own kinds
// of building, built by the game's generators like any building of the city (src/gen/placedBuildings.ts) and merged
// into the block's mesh. Arm a category in the Buildings panel (or the Place Building tool's bar) and click the ground;
// move, turn and stretch it with the gizmo (stretching changes its footprint and, upwards, its floors); its floors,
// roof, walls and kind in Properties (src/editor/panels/building.tsx). A placed building can stand in for a hand-built
// model: linked to one, the model stands where the building is placed, turned and stretched with it, and the
// placeholder's shell is not built.
// Saved in world.json `blocks["ci,cj"].placed` (the block of its middle); "Placed buildings" in Layers holds them all.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Section } from '@sculptor/ui/controls';
import { Icon } from '@sculptor/ui/icons';
import { entity, shown, teardown, worldOf } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { regenBlock } from '../regen';
import { useTools } from '../tools';
import { Note } from '../ui/props';
import { placedHeight, placedRings } from '../../gen/placedBuildings';
import { CTX, TYP } from '../../gen/typology';
import type { BuildingPlace } from '../../data/worldEdits';
import { surfaceLookOf } from '../../surface/look';
import { LANDMARKS } from '../../hero/landmarks.gen';

export const PLACED = 'g:placedbuildings';

/** what can be placed (src/gen/place/kinds.ts) */
export { CATEGORIES } from '../../gen/place/kinds';
import { CATEGORIES } from '../../gen/place/kinds';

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
  if (d.roofMat === 'thatch' && Number(d.roofAge) >= 0) rec.roofAge = +Number(d.roofAge).toFixed(2);
  // (its outline reshaped, src/editor/modules/buildingShape.tsx: the gizmo's stretch folded in, as into w and d)
  const sh = d.shape as number[][] | null | undefined;
  if (Array.isArray(sh) && sh.length) rec.shape = sh.map((r) => r.map((v, k) => +(v * (k & 1 ? e.scale[2] : e.scale[0])).toFixed(2)));
  const conc = surfaceLookOf(d);
  if (conc) rec.surfaceLook = conc;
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
      roof: r.roof ?? '', roofMat: r.roofMat ?? '', roofAge: r.roofAge ?? -1, roofColour: r.roofColour ?? '', wallColour: r.wallColour ?? '', wallMat: r.wallMat ?? '', model: r.model ?? '',
      shape: r.shape ?? null, surfaceLook: r.surfaceLook ?? null,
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
  for (const k of new Set([was, now])) if (k) regenBlock(k, ['buildings', 'bdetail', 'rparts']);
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

/** how far a placed building's footprint reaches from its middle (m) */
export function placedReach(r: BuildingPlace): number {
  let m = 0;
  for (const [x, y] of placedRings(r)[0]) m = Math.max(m, Math.hypot(x - r.x, y - r.y));
  return m;
}

/** whether (x, y) is inside a ring (world local metres) or within `pad` of it */
function onRing(ring: [number, number][], x: number, y: number, pad: number): boolean {
  let inside = false, near = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / l2));
    near = Math.min(near, Math.hypot(xi + dx * t - x, yi + dy * t - y));
  }
  return inside || near < pad;
}

/** the placed building under the pointer: inside its footprint (its outline as reshaped; a metre of slack), at a
 *  height it reaches */
const P = new THREE.Vector3();
export function placedHit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z;
  let best: { id: string; d: number } | null = null;
  for (const e of Object.values(useEditor.getState().entities)) {
    if (!isPlaced(e) || !shown(e)) continue;
    const r = recOf(e), reach = placedReach(r) + 1;
    if (Math.abs(x - r.x) > reach || Math.abs(y - r.y) > reach) continue;
    if (!onRing(placedRings(r)[0], x, y, 1)) continue;
    const g = host().terrain.heightAt(r.x, r.y);
    if (p.y < g - 2 || p.y > g + placedHeight(r) + 6) continue;
    const dist = Math.hypot(x - r.x, y - r.y);
    if (!best || dist < best.d) best = { id: e.id, d: dist };
  }
  return best ? { entityId: best.id, kind: 'building', subject: null, specificity: MENU_HIT.BODY + 1, distance: probe.ray.origin.distanceTo(P.copy(p)) } : null;
}

/** the outline of a placed building as line segments (x, y, z pairs): each ring of its footprint at its top */
export function placedOutline(e: EntityBase): number[] {
  const r = recOf(e), g = host().terrain.heightAt(r.x, r.y), top = g + placedHeight(r) + 0.5, pts: number[] = [];
  for (const ring of placedRings(r)) for (let k = 0; k < ring.length; k++) {
    const [ax, ay] = ring[k], [bx, by] = ring[(k + 1) % ring.length];
    pts.push(ax, top, -ay, bx, top, -by);
  }
  return pts;
}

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
      <Note>{n} placed. They are built like the city's own buildings, into each block's one mesh; Entities → Placed buildings lists them.</Note>
    </div>
  );
}
