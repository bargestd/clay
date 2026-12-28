// What stands about a substation (src/editor/modules/substations.tsx): its walls, fences, gates and ground are the game's own, each
// filed under its row and marked with its id (WallLine.yard, GatePlace.yard, SurfArea.yard), so they move, turn, hide, copy and go with
// it, as a telecom mast's fence does with the mast. Here: whose a row is, and a record's place put into its owner's frame.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { worldOf } from './accra';
import { host } from './host';

/** where an owner stands (three.js coordinates and the turn about Y) and its row's id */
export interface Owner { row: string; x: number; y: number; z: number; turn: number; hidden: boolean }

export const yardIdOf = (e: EntityBase): string => (e.id.startsWith('sub:') ? e.id.slice(4) : e.id);
/** the substation a wall, a gate or a surface is filed under (its record's id), or undefined */
export function yardOver(e: EntityBase): string | undefined {
  const p = e.parentId ? useEditor.getState().entities[e.parentId] : undefined;
  return p?.kind === 'substation' ? yardIdOf(p) : undefined;
}
export const ownerOfRow = (e: EntityBase): Owner => { const w = worldOf(e); return { row: e.id, x: w.x, y: w.y, z: w.z, turn: w.rotationY, hidden: !e.visible }; };
/** where a substation stands: its row, or its record before the rows are there */
export function yardOwner(id: string | undefined): Owner | null {
  if (!id) return null;
  const all = useEditor.getState().entities, e = all[`sub:${id}`] ?? all[id];
  if (e) return ownerOfRow(e);
  const r = host().worldEdits.data.substations?.find((s) => s.id === id);
  return r ? { row: `sub:${id}`, x: r.at[0], y: host().terrain.heightAt(...r.at), z: -r.at[1], turn: ((r.turn_deg ?? 0) * Math.PI) / 180, hidden: !!r.hidden } : null;
}
/** a place on the map (east, north, height) and a turn about Y, in the owner's own frame */
export function within(m: Owner, x: number, y: number, h: number, turn = 0): { position: [number, number, number]; rotation: [number, number, number] } {
  const c = Math.cos(m.turn), s = Math.sin(m.turn), dx = x - m.x, dz = -y - m.z;
  return { position: [dx * c - dz * s, h - m.y, dx * s + dz * c], rotation: [0, turn - m.turn, 0] };
}
