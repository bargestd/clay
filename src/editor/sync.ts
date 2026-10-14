// Keeps the game in step with the scene graph: every entity whose record changed (an edit, an add, an undo or a redo)
// is handed to its module's `apply`, every one that went to its `removed`. The store replaces a record whenever it
// changes it, so a change is a reference that differs: one pass over the keys per store change (a few thousand
// entities while blocks are isolated: well under a millisecond), and nothing at all on a frame where nothing changed.
import { useEditor } from '@sculptor/state/store';
import { descendantIdsOf } from '@sculptor/state/sceneGraph';
import { accraModules, moduleFor } from './accra';

let installed = false;

export function installSync(): void {
  if (installed) return;
  installed = true;
  let prev = useEditor.getState().entities;
  let editing = useEditor.getState().editing;
  // what is in the scene graph already (the seed, which carries the saved settings) reaches the game now
  for (const id in prev) moduleFor(prev[id].kind)?.apply?.(prev[id], undefined);
  useEditor.subscribe((s) => {
    if (s.editing !== editing) {
      editing = s.editing;
      for (const m of accraModules()) m.editing?.(editing);
    }
    if (s.entities === prev) return;
    const old = prev;
    prev = s.entities;
    for (const id in s.entities) {
      const e = s.entities[id], o = old[id];
      if (e === o) continue;
      moduleFor(e.kind)?.apply?.(e, o);
      // a group moved or turned: what is in it moved too, though its own records did not change
      if (o && e.kind === 'group' && (e.position !== o.position || e.rotation !== o.rotation)) {
        for (const d of descendantIdsOf(id, s.entities)) {
          const c = s.entities[d];
          if (c && c.kind !== 'group') moduleFor(c.kind)?.apply?.(c, c);
        }
      }
    }
    for (const id in old) if (!(id in s.entities)) moduleFor(old[id].kind)?.removed?.(old[id]);
  });
}
