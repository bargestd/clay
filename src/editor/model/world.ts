// A model edited where it stands in the game (Kobina, 18 Nov 2026: "hand edit a model, in game (with only the blocks
// where it appears showing)"): the game's renderer, camera and the hand-built models' own materials draw the objects in
// hand, placed as the game places a model's file (src/gen/landmark.ts buildLandmark, whose rules are followed here: the
// anchor's ground, objects named ground-<group>-* on the ground under their group, drape* over the terrain vertex by
// vertex, instances under perch* on their group's base or the terrain, then the model as moved in the editor,
// src/render/landmarks.ts placeLandmark). The game's own copy of the model is hidden while this one is shown, and only
// the blocks the model stands in are drawn.
import * as THREE from 'three';
import { useEditor } from '@sculptor/state/store';
import type { CarMesh } from '../carMesh';
import { FIN, sanitize } from '../../gen/landmark';
import type { LandmarkEntry } from '../../hero/landmarks.gen';
import { viewRect } from '../../ui/viewport';
import { host } from '../host';
import { blockAt } from '../modules/blocks';
import { meshOf, type Doc, type ModelOpen, type Obj } from './doc';
import { lookOf } from './looks';
import type { Placer, StageView } from './stage';
import { instanceMatrices } from './studio';

const MURAL0 = 49, MURALS = 16;
interface Box { x0: number; x1: number; z0: number; z1: number }

/** the names an object answers to, nearest first: its mesh's where it has several materials (the game's reader makes a
 *  part of each, named after the mesh), its own, its ancestors' */
function namesOf(o: Obj, slots: number): string[] {
  return [...(slots > 1 ? [sanitize(o.meshName)] : []), sanitize(o.name), ...o.path.map(sanitize)];
}
const groupOf = (names: readonly string[]): string | null => {
  for (const n of names) { const m = /^ground-([A-Za-z0-9]+)/.exec(n); if (m) return m[1]; }
  return null;
};

export class WorldPlacer implements Placer {
  readonly moved = new THREE.Matrix4();
  private g0 = 0;
  private readonly boxes = new Map<string, Box>();
  private readonly bases = new Map<string, number>();
  private readonly how = new Map<string, { drape: boolean; group: string | null; names: string[] }>();

  constructor(readonly entry: LandmarkEntry) { this.place0(); }

  /** the model as moved, turned or stretched in the editor (src/render/landmarks.ts placeLandmark) */
  private place0(): void {
    const h = host(), e = h.worldEdits.data.landmarks[this.entry.id], [ax, ay] = this.entry.anchor;
    if (!e) { this.moved.identity(); return; }
    const sc = e.scale ?? [1, 1, 1], dz = h.terrain.heightAt(ax + (e.dx ?? 0), ay + (e.dy ?? 0)) - h.terrain.heightAt(ax, ay);
    this.moved.makeTranslation(ax + (e.dx ?? 0), dz, -(ay + (e.dy ?? 0)))
      .multiply(new THREE.Matrix4().makeRotationY(e.turn ?? 0)).multiply(new THREE.Matrix4().makeScale(sc[0], sc[1], sc[2])).multiply(new THREE.Matrix4().makeTranslation(-ax, 0, ay));
  }

  begin(doc: Doc): void {
    const t = host().terrain, [ax, ay] = this.entry.anchor, g = this.entry.ground ?? [0, 0];
    this.place0();
    this.g0 = t.heightAt(ax + g[0], ay + g[1]);
    this.boxes.clear(); this.bases.clear(); this.how.clear();
    for (const k of doc.order) {
      const o = doc.objs[k], m = meshOf(o), used = new Set<number>();
      for (let i = 0; i < m.idx.length; i += 3) used.add(m.pm[m.idx[i] * 2]);
      const names = namesOf(o, used.size), group = o.inst ? null : groupOf(names);
      this.how.set(k, { drape: names.some((n) => n.startsWith('drape')), group, names });
      if (!group) continue;
      let b = this.boxes.get(group);
      if (!b) this.boxes.set(group, b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });
      for (let i = 0; i < m.idx.length; i++) {
        const v = m.idx[i] * 3, x = m.pos[v], z = m.pos[v + 2];
        if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x;
        if (z < b.z0) b.z0 = z; if (z > b.z1) b.z1 = z;
      }
    }
    for (const [k, b] of this.boxes) {
      let lo = Infinity, sum = 0;
      for (const [fx, fz] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) {
        const h = t.heightAt(ax + b.x0 + (b.x1 - b.x0) * fx, ay - (b.z0 + (b.z1 - b.z0) * fz));
        lo = Math.min(lo, h);
        sum += h;
      }
      this.bases.set(k, k.startsWith('mid') ? sum / 5 : lo);
    }
  }

  private level(o: Obj): number { const g = this.how.get(o.key)?.group; return g ? this.bases.get(g) ?? this.g0 : this.g0; }

  place(o: Obj, m: CarMesh): { pos: Float32Array; uv: Float32Array | null } {
    const nv = m.pos.length / 3, uv = new Float32Array(nv * 2);
    // (an instanced shape stays in its own axes: its instances place it; its facade's uv on its own coordinates)
    const own = !!o.inst, t = host().terrain, [ax, ay] = own ? [0, 0] : this.entry.anchor, oy = own ? 0 : this.level(o), drape = !own && !!this.how.get(o.key)?.drape;
    const pos = own ? m.pos : new Float32Array(nv * 3), box = o.uvBox;
    const tex = o.mats.map((name) => { const a = lookOf(name); return !a.glass && !a.clear && ((a.a >= MURAL0 && a.a < MURAL0 + MURALS) || a.a === FIN.pitch || a.a === FIN.gravel); });
    for (let v = 0; v < nv; v++) {
      const x = m.pos[v * 3] + ax, z = m.pos[v * 3 + 2] - ay, y = m.pos[v * 3 + 1] + (drape ? t.heightAt(x, -z) : oy);
      if (!own) { pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; }
      const nl = Math.hypot(m.nrm[v * 3], m.nrm[v * 3 + 1], m.nrm[v * 3 + 2]) || 1, nx = m.nrm[v * 3] / nl, ny = m.nrm[v * 3 + 1] / nl, nz = m.nrm[v * 3 + 2] / nl;
      if (box && m.uv && tex[m.pm[v * 2]]) {
        uv[v * 2] = box[0] + (m.uv[v * 2] / 65535) * (box[2] - box[0]);
        uv[v * 2 + 1] = 1 - (box[1] + (m.uv[v * 2 + 1] / 65535) * (box[3] - box[1]));
        continue;
      }
      const hl = Math.hypot(nx, nz) || 1, wall = Math.abs(ny) < 0.7;
      uv[v * 2] = wall ? x * (-nz / hl) + z * (nx / hl) : x;
      uv[v * 2 + 1] = wall ? y - oy : -z;
    }
    return { pos, uv };
  }

  frame(o: Obj, out: THREE.Matrix4, near?: THREE.Vector3): THREE.Matrix4 {
    const [ax, ay] = this.entry.anchor;
    if (o.inst) return out.makeTranslation(ax, this.g0, -ay);
    const drape = this.how.get(o.key)?.drape && near;
    return out.makeTranslation(ax, drape ? host().terrain.heightAt(ax + near.x, ay - near.z) : this.level(o), -ay);
  }

  instances(o: Obj): { matrices: Float32Array; count: number; at: THREE.Vector3 } | null {
    if (!o.inst) return null;
    const m = instanceMatrices(o), [ax, ay] = this.entry.anchor, names = this.how.get(o.key)?.names ?? namesOf(o, 1), t = host().terrain;
    if (names.some((n) => n.startsWith('perch'))) {
      const onTerrain = names.some((n) => n.startsWith('perchT'));
      for (let i = 0; i < o.inst.count; i++) {
        const x = m[i * 16 + 12], z = m[i * 16 + 14];
        let base: number | null = null, bd = Infinity;
        if (!onTerrain) for (const [k, b] of this.boxes) {
          if (x < b.x0 - 0.5 || x > b.x1 + 0.5 || z < b.z0 - 0.5 || z > b.z1 + 0.5) continue;
          const d = Math.hypot(x - (b.x0 + b.x1) / 2, z - (b.z0 + b.z1) / 2);
          if (d < bd) { bd = d; base = this.bases.get(k)!; }
        }
        m[i * 16 + 13] += (base ?? t.heightAt(ax + x, ay - z)) - this.g0;
      }
    }
    return { matrices: m, count: o.inst.count, at: new THREE.Vector3(ax, this.g0, -ay) };
  }
}

/** a model of the asset library where it stands in the game (src/editor/model/assetModel.ts): its own frame put at its
 *  spot, turned and stretched as its placement is (`moved`); no ground rules of a landmark's */
export class SpotPlacer implements Placer {
  readonly moved = new THREE.Matrix4();
  constructor(spot: NonNullable<ModelOpen['spot']>) {
    this.moved.compose(new THREE.Vector3(spot.x, spot.z, -spot.y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spot.turn), new THREE.Vector3(...spot.scale))
      .multiply(new THREE.Matrix4().makeTranslation(0, spot.lift, 0));
  }
  begin(_doc: Doc): void { /* nothing the whole model decides */ }
  place(_o: Obj, m: CarMesh): { pos: Float32Array; uv: Float32Array | null } {
    // (the game's materials' texture coordinates as the landmarks' are: walls along themselves, the rest from above)
    const nv = m.pos.length / 3, uv = new Float32Array(nv * 2);
    for (let v = 0; v < nv; v++) {
      const x = m.pos[v * 3], y = m.pos[v * 3 + 1], z = m.pos[v * 3 + 2];
      const nl = Math.hypot(m.nrm[v * 3], m.nrm[v * 3 + 1], m.nrm[v * 3 + 2]) || 1, nx = m.nrm[v * 3] / nl, ny = m.nrm[v * 3 + 1] / nl, nz = m.nrm[v * 3 + 2] / nl;
      const hl = Math.hypot(nx, nz) || 1, wall = Math.abs(ny) < 0.7;
      uv[v * 2] = wall ? x * (-nz / hl) + z * (nx / hl) : x;
      uv[v * 2 + 1] = wall ? y : -z;
    }
    return { pos: m.pos, uv };
  }
  frame(_o: Obj, out: THREE.Matrix4): THREE.Matrix4 { return out.identity(); }
  instances(o: Obj): { matrices: Float32Array; count: number; at: THREE.Vector3 } | null {
    return o.inst ? { matrices: instanceMatrices(o), count: o.inst.count, at: new THREE.Vector3() } : null;
  }
}

export class WorldView implements StageView {
  readonly renderer = host().renderer;
  readonly camera = host().camera;
  readonly scene: THREE.Object3D = host().scene;
  readonly overlay: THREE.Object3D = host().overlay;
  readonly dom: HTMLElement = host().canvas;
  readonly occlude = true;
  readonly names: [string, string, string] = ['landmark_', 'landmarkglass_', 'landmarkclear_'];
  size(): { w: number; h: number } { return { w: Math.max(1, viewRect.w), h: Math.max(1, viewRect.h) }; }
  materials(): [THREE.Material, THREE.Material, THREE.Material] { const m = host().landmarkMats; return [m.landmark, m.landmarkGlass, m.landmarkClear]; }
  /** (the game is held still while a model is in hand: it draws when the picture changed) */
  redraw(): void { host().holdDraw(3); }
}

// ---- the game's own copy of the model hidden, and only its blocks shown, while it is in hand

const isGames = (name: string, id: string): boolean =>
  /^landmark(glass|clear|seat)?_/.test(name) && !name.endsWith('__m') && !name.endsWith('__mi') && (name.endsWith(`_${id}`) || name.endsWith(`_${id}_inst`));

let held: { id: string; was: string[]; timer: number } | null = null;

/** the blocks a model stands in */
export function blocksOf(entry: LandmarkEntry): string[] {
  const [x0, y0, x1, y1] = entry.bounds, step = 100, keys = new Set<string>();
  for (let x = x0; x <= x1 + step; x += step) for (let y = y0; y <= y1 + step; y += step) {
    const k = blockAt(Math.min(x, x1), Math.min(y, y1));
    if (k) keys.add(k);
  }
  return [...keys];
}

function hideGames(id: string, hidden: boolean): void {
  const e = host().worldEdits.data.landmarks[id];
  for (const o of host().scene.children) {
    if (!isGames(o.name, id)) continue;
    // (hidden in hand; let go, as its own placement has it: the model's near parts come back by their own reach)
    o.userData.hidden = hidden || !!e?.hidden;
    if (hidden) o.visible = false; else if (!o.userData.near) o.visible = !e?.hidden;
  }
}

/** the game shown round model `entry` alone: its blocks isolated, its own copy hidden (kept hidden as the game brings
 *  it in again), the camera brought to it */
export function enterWorld(entry: LandmarkEntry): void {
  leaveWorld();
  const s = useEditor.getState(), was = [...s.isolated];
  s.select([]);
  s.setTool('select');
  s.isolate(blocksOf(entry));
  const [x0, y0, x1, y1] = entry.bounds, r = Math.hypot(x1 - x0, y1 - y0) / 2;
  // (after the isolation's own framing of the blocks: nearer, on the model)
  window.setTimeout(() => host().flyTo((x0 + x1) / 2, (y0 + y1) / 2, Math.max(25, r * 0.9), Math.max(40, r * 1.7)), 60);
  hideGames(entry.id, true);
  held = { id: entry.id, was, timer: window.setInterval(() => hideGames(entry.id, true), 250) };
}

/** the game shown round a spot alone (an asset's model: src/editor/model/assetModel.ts): the blocks within `r` metres
 *  of it isolated, the camera brought to it */
export function enterSpot(x: number, y: number, r: number): void {
  leaveWorld();
  const s = useEditor.getState(), was = [...s.isolated], keys = new Set<string>(), step = 100;
  s.select([]);
  s.setTool('select');
  for (let bx = x - r; bx <= x + r + step; bx += step) for (let by = y - r; by <= y + r + step; by += step) {
    const k = blockAt(Math.min(bx, x + r), Math.min(by, y + r));
    if (k) keys.add(k);
  }
  s.isolate([...keys]);
  window.setTimeout(() => host().flyTo(x, y, Math.max(12, r * 0.9), Math.max(20, r * 1.8)), 60);
  held = { id: '', was, timer: 0 };
}

export function leaveWorld(): void {
  if (!held) return;
  window.clearInterval(held.timer);
  if (held.id) hideGames(held.id, false);
  const s = useEditor.getState();
  if (s.editing) s.isolate(held.was);
  held = null;
}

/** the game's own copy of the model made again from its file (after a save) */
export function refreshGame(entry: LandmarkEntry): void {
  const [x0, y0, x1, y1] = entry.bounds;
  host().streaming.refresh(['landmark'], x0, y0, x1, y1);
}
