// Rows that only show what is already there (found 6 Nov 2026: a click on a city wall, then Cmd+Z on a change made
// before it, deleted the wall). The editor makes a row to show what the city has or what is saved (a click's
// `materialise`, a block's group opened in Entities, an isolated block's rows, the kerbs and pavements a rounded corner
// takes with it) outside the undo history: a step undone or redone to a record older than the row has no such row, and
// the modules read a row that goes as a delete (a city kerb's, wall's or building's edit `hidden`, a saved plant's
// record gone). So each such row is written into every record in the history that has none of it, as it was made: an
// undo or a redo keeps it as it was made (an edit to it since is a step of its own, undone in turn), and one a step made
// and then changed (a kerb rounded with its pavement) comes back as it was made. When a block leaves isolation, its
// rows go from those records again (`forgetShown`), so an undo after does not bring them back without their block.
// The history's records are written in place: they are no one's state (the scene graph's record is a new one whenever
// it changes), so nothing re-renders and nothing is copied. A few rows into at most 60 records each time.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';

type Rec = Record<string, EntityBase>;
/** the rows written into each history record here (by record), so they can be taken out again */
const filled = new WeakMap<Rec, Set<string>>();

/** the history's records, each once (consecutive steps can share one) */
function records(): Rec[] {
  const s = useEditor.getState(), seen = new Set<Rec>(), out: Rec[] = [];
  for (const h of [...s.past, ...s.future]) {
    const m = h.entities as Rec;
    if (!seen.has(m)) { seen.add(m); out.push(m); }
  }
  return out;
}

/** rows just made to show what is there, outside any step: into every history record that has none of them */
export function keepShown(rows: Iterable<EntityBase | undefined>): void {
  const list = [...rows].filter((e): e is EntityBase => !!e);
  if (!list.length) return;
  for (const m of records()) {
    for (const e of list) {
      if (e.id in m) continue;
      m[e.id] = e;
      let f = filled.get(m);
      if (!f) filled.set(m, (f = new Set()));
      f.add(e.id);
    }
  }
}

/** rows that stop being shown (a block leaving isolation): out of the history records they were written into here */
export function forgetShown(ids: Iterable<string>): void {
  const list = [...ids];
  if (!list.length) return;
  for (const m of records()) {
    const f = filled.get(m);
    if (!f) continue;
    for (const id of list) if (f.delete(id)) delete m[id];
  }
}
