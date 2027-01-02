// What a list of the world answers so that its things can be pieces of a prefab (src/prefab/lay.ts): which rows are its, a row as its record,
// a record as a row, and to draw its list again. Each module says it for its own, once; a new kind of thing that says it can be in a prefab,
// and nothing else has to know.
import type { EntityBase } from '@sculptor/core/types';
import type { ListId, Rec } from '../../prefab/lay';
import { useEditor } from '@sculptor/state/store';

export interface Piecer {
  is(e: EntityBase): boolean;
  /** the row as the world keeps it, where it stands in the world */
  rec(e: EntityBase): object;
  /** its row, standing in the world (filed under its copy by whoever asks) */
  row(r: never): EntityBase;
  /** the row's id for a record's */
  key(id: string): string;
  /** the copies' pieces in this list are others now: what shows the list takes it from the world again */
  relay(): void;
  /** pieces of a copy as they are while it is dragged (none: they follow when it is let go) */
  drag?(l: readonly Rec[]): void;
}
export const PIECERS = new Map<ListId | 'copies', Piecer>();
export const piecer = (list: ListId | 'copies', p: Piecer): void => { PIECERS.set(list, p); };
export const listOf = (e: EntityBase): ListId | 'copies' | null => { for (const [k, p] of PIECERS) if (p.is(e)) return k; return null; };

/** the row a click on a thing of a list picks: its own, or the copy it is a piece of (the innermost that has a row) */
export function rowHit(own: string, id: string): string {
  const all = useEditor.getState().entities;
  if (all[own]) return own;
  for (let k = id; k.includes('~');) { k = k.slice(0, k.lastIndexOf('~')); const r = all[`copy:${k}`] ? `copy:${k}` : all[k] ? k : ''; if (r) return r; }
  return own;
}
