// The grid's blocks: the 500 m chunks the city is generated and streamed in. With the Blocks tool (B) a click picks a
// block, Shift-click adds or removes one, Shift-drag picks a rectangle; Isolate (I) then shows only the picked blocks
// (every streamed layer outside them is hidden), frames them, and puts a row for each in Layers whose Buildings and
// Plants open into one entity per building and per plant: each selectable, editable and movable on its own. Saved,
// they go back into the block's merged meshes and instanced plants, so the game draws them in the draws it always did.
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import { registerExpander, useEditor } from '@sculptor/state/store';
import { Btn, Section } from '@sculptor/ui/controls';
import { entity, teardown, type AccraModule } from '../accra';
import { forgetBlock } from '../blockData';
import { host } from '../host';
import { onFrame } from '../frame';
import { Note, Row } from '../ui/props';
import { viewRect } from '../../ui/viewport';
import { expandBuildings } from './buildings';
import { blockGroupList } from '../extensions';

const ORANGE = 0xf06808;
const GRID_R = 6;                 // blocks either side of the camera's that the grid is drawn over
const GRID_STEP = 25;             // metres between the grid lines' points (they follow the ground)
export const BLOCKS_GROUP = 'g:blocks';

const keyOf = (ci: number, cj: number) => `${ci},${cj}`;
export const parseKey = (k: string): [number, number] => { const [a, b] = k.split(',').map(Number); return [a, b]; };

/** the block a local point (x east, y north) falls in, or null outside the grid */
export function blockAt(x: number, y: number): string | null {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? keyOf(ci, cj) : null;
}

/** a block's bounds in local metres: x0, y0, x1, y1 */
export function blockBounds(key: string): [number, number, number, number] {
  const [ci, cj] = parseKey(key);
  const b = host().frame.chunkBounds(ci, cj);
  return [b[0], b[1], b[2], b[3]];
}

const v = new THREE.Vector3();

/** the blocks whose middles fall in a rectangle of the screen (client pixels), near enough to matter */
export function blocksInRect(x0: number, y0: number, x1: number, y1: number): string[] {
  const h = host(), f = h.frame, cam = h.camera;
  const lx = Math.min(x0, x1), hx = Math.max(x0, x1), ly = Math.min(y0, y1), hy = Math.max(y0, y1);
  const out: string[] = [];
  for (let ci = 0; ci < f.chunksX; ci++) for (let cj = 0; cj < f.chunksY; cj++) {
    const [cx, cy] = f.chunkCentre(ci, cj);
    if (Math.hypot(cx - cam.position.x, cy + cam.position.z) > 12000) continue;
    v.set(cx, Math.max(h.terrain.heightAt(cx, cy), 0), -cy).project(cam);
    if (v.z > 1) continue;
    const sx = viewRect.x + ((v.x + 1) / 2) * viewRect.w, sy = viewRect.y + ((1 - v.y) / 2) * viewRect.h;
    if (sx >= lx && sx <= hx && sy >= ly && sy <= hy) out.push(keyOf(ci, cj));
  }
  return out;
}

/** the grid near the camera, and the picked and isolated blocks: built on a change, never per frame */
class Overlay {
  private readonly grid: THREE.LineSegments;
  private readonly fills = new THREE.Group();
  private readonly fillMat = new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  private readonly edgeMat = new THREE.LineBasicMaterial({ color: ORANGE, transparent: true, depthTest: false });
  private readonly fillGeo = new Map<string, THREE.BufferGeometry>();
  private centre = '';

  constructor() {
    this.grid = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
    this.grid.name = 'editor_grid';
    this.grid.frustumCulled = false;
    this.grid.renderOrder = 997;
    this.fills.name = 'editor_blocks';
    this.grid.visible = this.fills.visible = false;
    host().scene.add(this.grid, this.fills);
  }

  /** the grid follows the camera from block to block */
  tick(on: boolean): void {
    this.grid.visible = on;
    if (!on) return;
    const p = host().camera.position;
    const k = blockAt(p.x, -p.z) ?? '';
    if (k !== this.centre) { this.centre = k; this.buildGrid(); }
  }

  private buildGrid(): void {
    const h = host(), f = h.frame, t = h.terrain;
    if (!this.centre) return;
    const [ci, cj] = parseKey(this.centre);
    const i0 = Math.max(0, ci - GRID_R), i1 = Math.min(f.chunksX, ci + GRID_R + 1);
    const j0 = Math.max(0, cj - GRID_R), j1 = Math.min(f.chunksY, cj + GRID_R + 1);
    const x0 = f.detail[0] + i0 * f.chunk, x1 = f.detail[0] + i1 * f.chunk, y0 = f.detail[1] + j0 * f.chunk, y1 = f.detail[1] + j1 * f.chunk;
    const pts: number[] = [];
    const seg = (ax: number, ay: number, bx: number, by: number) => {
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / GRID_STEP));
      for (let s = 0; s < n; s++) {
        const xa = ax + ((bx - ax) * s) / n, ya = ay + ((by - ay) * s) / n, xb = ax + ((bx - ax) * (s + 1)) / n, yb = ay + ((by - ay) * (s + 1)) / n;
        pts.push(xa, Math.max(t.heightAt(xa, ya), 0) + 2, -ya, xb, Math.max(t.heightAt(xb, yb), 0) + 2, -yb);
      }
    };
    for (let i = i0; i <= i1; i++) seg(f.detail[0] + i * f.chunk, y0, f.detail[0] + i * f.chunk, y1);
    for (let j = j0; j <= j1; j++) seg(x0, f.detail[1] + j * f.chunk, x1, f.detail[1] + j * f.chunk);
    this.grid.geometry.dispose();
    this.grid.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }

  /** a block's draped fill (made once a block, kept while it is picked) */
  private fill(key: string): THREE.BufferGeometry {
    let g = this.fillGeo.get(key);
    if (g) return g;
    const [x0, y0, x1, y1] = blockBounds(key), t = host().terrain, n = 20;
    g = new THREE.PlaneGeometry(x1 - x0, y1 - y0, n, n);
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, 0, -(y0 + y1) / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, Math.max(t.heightAt(pos.getX(i), -pos.getZ(i)), 0) + 1.2);
    this.fillGeo.set(key, g);
    return g;
  }

  /** the picked blocks filled, the isolated ones outlined */
  draw(on: boolean, picked: string[], isolated: string[]): void {
    for (const c of [...this.fills.children]) { this.fills.remove(c); if (c instanceof THREE.LineLoop) c.geometry.dispose(); }
    this.fills.visible = on;
    if (!on) return;
    for (const k of picked) {
      const m = new THREE.Mesh(this.fill(k), this.fillMat);
      m.renderOrder = 996;
      this.fills.add(m);
    }
    const t = host().terrain;
    for (const k of isolated) {
      const [x0, y0, x1, y1] = blockBounds(k), pts: number[] = [];
      const edge = (ax: number, ay: number, bx: number, by: number) => {
        for (let s = 0; s < 20; s++) { const x = ax + ((bx - ax) * s) / 20, y = ay + ((by - ay) * s) / 20; pts.push(x, Math.max(t.heightAt(x, y), 0) + 2.5, -y); }
      };
      edge(x0, y0, x1, y0); edge(x1, y0, x1, y1); edge(x1, y1, x0, y1); edge(x0, y1, x0, y0);
      const l = new THREE.LineLoop(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), this.edgeMat);
      l.renderOrder = 999;
      l.frustumCulled = false;
      this.fills.add(l);
    }
    for (const [k, g] of this.fillGeo) if (!picked.includes(k)) { g.dispose(); this.fillGeo.delete(k); }
  }
}

/**
 * The streamed layers' objects (named `<layer>_<ci>_<cj>`) outside the isolated blocks are hidden while isolated. New
 * chunks are judged as they arrive: the streamer appends them to the scene, so a frame compares one number (the
 * scene's child count) and looks only at what is new. (Not three's `childadded` event: its event object is shared,
 * and a listener that adds to another scene, as the grass does, empties it for the listeners after it.)
 */
class Isolation {
  private readonly hidden = new Set<THREE.Object3D>();
  private keep: Set<string> | null = null;
  private seen = 0;

  /** per frame, while isolated */
  tick(): void {
    if (!this.keep) return;
    const ch = host().scene.children;
    if (ch.length === this.seen) return;
    // something was taken away as well: what came in may sit anywhere, so look at them all (the judged are skipped)
    const from = ch.length > this.seen ? this.seen : 0;
    for (let i = from; i < ch.length; i++) this.judge(ch[i]);
    this.seen = ch.length;
  }

  private judge(o: THREE.Object3D): void {
    if (!this.keep) return;
    const m = /_(\d+)_(\d+)$/.exec(o.name);
    if (!m || this.keep.has(`${m[1]},${m[2]}`) || !o.visible) return;
    o.visible = false;
    this.hidden.add(o);
  }

  set(keys: string[]): void {
    for (const o of this.hidden) o.visible = true;
    this.hidden.clear();
    this.keep = keys.length ? new Set(keys) : null;
    this.seen = 0;
    this.tick();
  }
}

/** a block's rows: the block (at the origin: Clay places a row's children relative to it, and its buildings and plants
 *  carry world positions), its Buildings and its Plants, which open into one entity each */
function blockEntity(key: string): EntityBase[] {
  const id = `block:${key}`;
  return [
    entity({ id, name: `Block ${key}`, kind: 'block', parentId: BLOCKS_GROUP, data: { key } }),
    entity({ id: `${id}:buildings`, name: 'Buildings', kind: 'group', parentId: id, data: { expandable: true, expands: 'buildings', key } }),
    // (what extensions add: the plants)
    ...blockGroupList().map((g) => entity({ id: `${id}:${g.key}`, name: g.title, kind: 'group', parentId: id, data: { expandable: true, expands: g.key, key } })),
  ];
}

let overlay: Overlay | null = null;
let isolation: Isolation | null = null;

/** isolated blocks into Layers (and out again), the city hidden round them, the camera framing them */
function isolationChanged(keys: string[]): void {
  isolation?.set(keys);
  const s = useEditor.getState();
  const want = new Set(keys.map((k) => `block:${k}`));
  const entities = { ...s.entities };
  let changed = false;
  // blocks no longer isolated leave Layers with what was opened in them (their edits are in the world edits already)
  for (const e of Object.values(s.entities)) {
    if (e.kind !== 'block' || want.has(e.id)) continue;
    for (const d of Object.values(s.entities)) if (d.id === e.id || d.id.startsWith(`${e.id}:`) || (d.data.block === e.data.key && (d.kind === 'building' || d.kind === 'plant'))) { delete entities[d.id]; changed = true; }
  }
  if (keys.length && !entities[BLOCKS_GROUP]) { entities[BLOCKS_GROUP] = entity({ id: BLOCKS_GROUP, name: 'Isolated blocks', kind: 'group', data: { undeletable: true } }); changed = true; }
  if (!keys.length && entities[BLOCKS_GROUP]) { delete entities[BLOCKS_GROUP]; changed = true; }
  for (const k of keys) if (!entities[`block:${k}`]) { for (const e of blockEntity(k)) entities[e.id] = e; changed = true; }
  if (changed) {
    const order = Object.values(entities).filter((e) => !e.parentId).map((e) => e.id);
    teardown.on = true;
    try { useEditor.setState({ entities, order, selectedIds: s.selectedIds.filter((id) => entities[id]) }); } finally { teardown.on = false; }
  }
  for (const e of Object.values(s.entities)) if (e.kind === 'block' && !want.has(e.id)) forgetBlock(String(e.data.key));
  if (!keys.length) return;
  // frame them
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const k of keys) { const b = blockBounds(k); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
  const r = Math.max(x1 - x0, y1 - y0);
  host().flyTo((x0 + x1) / 2, (y0 + y1) / 2, r * 0.75, r * 1.1);
}

function BlockProps({ entity: e }: { entity: EntityBase }) {
  const key = String(e.data.key);
  const edits = host().worldEdits.data.blocks[key];
  const nb = Object.keys(edits?.buildings ?? {}).length, np = (edits?.plants?.added?.length ?? 0) + (edits?.plants?.removed?.length ?? 0);
  return (
    <>
      <Section title="Block">
        <Row label="Grid">{key} (500 m)</Row>
        <Row label="Edited">{nb} building{nb === 1 ? '' : 's'}, {np} plant change{np === 1 ? '' : 's'}</Row>
      </Section>
      <Note>Open Buildings or Plants in Layers to edit them one by one; a click in the view picks one too.</Note>
      <div className="btn-row">
        <Btn onClick={() => { const s = useEditor.getState(); s.isolate(s.isolated.filter((k) => k !== key)); }}>Stop isolating this block</Btn>
      </div>
    </>
  );
}

export function blocksModule(): AccraModule {
  return {
    id: 'blocks',
    title: 'Blocks',
    kind: 'block',
    seed() {
      overlay ??= new Overlay();
      isolation ??= new Isolation();
      // the grid follows the camera while the Blocks tool is armed or blocks are isolated
      onFrame(() => {
        const s = useEditor.getState();
        if (!s.editing) { overlay?.tick(false); return; }
        overlay?.tick(s.debug.showGrid && (s.activeTool === 'blocks' || s.isolated.length > 0));
        isolation?.tick();
      });
      let last = { blocks: [] as string[], isolated: [] as string[], editing: false };
      useEditor.subscribe((s) => {
        if (s.blocks === last.blocks && s.isolated === last.isolated && s.editing === last.editing) return;
        const iso = s.isolated !== last.isolated;
        last = { blocks: s.blocks, isolated: s.isolated, editing: s.editing };
        overlay?.draw(s.editing, s.blocks, s.isolated);
        if (iso) isolationChanged(s.isolated);
      });
      registerExpander('group', (g) => {
        if (g.data.expands === 'buildings') void expandBuildings(String(g.data.key));
        else blockGroupList().find((x) => x.key === g.data.expands)?.expand(String(g.data.key));
      });
      return [];
    },
    editing(on) {
      // leaving the editor shows the whole city again (the picked blocks stay picked)
      if (!on) isolation?.set([]);
      else isolation?.set(useEditor.getState().isolated);
    },
    bounds(e, out) {
      const [x0, y0, x1, y1] = blockBounds(String(e.data.key));
      const g = host().terrain.heightAt((x0 + x1) / 2, (y0 + y1) / 2);
      out.set(new THREE.Vector3(x0, g - 20, -y1), new THREE.Vector3(x1, g + 120, -y0));
      return true;
    },
    PropertiesComponent: BlockProps,
  };
}
