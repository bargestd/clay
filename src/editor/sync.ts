// Keeps the game in step with the scene graph: every entity whose record changed (an edit, an add, an undo or a redo)
// is handed to its module's `apply`, every one that went to its `removed`. The store replaces a record whenever it
// changes it, so a change is a reference that differs: one pass over the keys per store change (a few thousand
// entities while blocks are isolated: well under a millisecond), and nothing at all on a frame where nothing changed.
// The Layers eye: on a row that only shows a view (the sky, a block: the module's `viewHide`, or a group whose
// `data.view` names its module) it shows or hides that view; on any other group it hides what the group holds, whose
// modules read it through `shown` and are handed their entities again.
import { useEditor } from '@sculptor/state/store';
import { descendantIdsOf } from '@sculptor/state/sceneGraph';
import { accraModules, moduleOf, type AccraModule } from './accra';

/** the module a row's eye belongs to: its kind's, or for a view group the module its `data.view` names */
function ownerOf(e: { id: string; kind: string; data: Record<string, unknown> }): AccraModule | undefined {
  return typeof e.data.view === 'string' ? accraModules().find((m) => m.id === e.data.view) : moduleOf(e as { id: string; kind: string });
}

let installed = false;

export function installSync(): void {
  if (installed) return;
  installed = true;
  let prev = useEditor.getState().entities;
  let editing = useEditor.getState().editing;
  // what is in the scene graph already (the seed, which carries the saved settings) reaches the game now
  for (const id in prev) moduleOf(prev[id])?.apply?.(prev[id], undefined);
  useEditor.subscribe((s) => {
    if (s.editing !== editing) {
      editing = s.editing;
      for (const m of accraModules()) m.editing?.(editing);
    }
    if (s.entities === prev) return;
    const old = prev;
    prev = s.entities;
    let same = true;
    for (const id in s.entities) {
      const e = s.entities[id], o = old[id];
      if (e === o) continue;
      same = false;
      moduleOf(e)?.apply?.(e, o);
      if (o && e.visible !== o.visible) {
        const m = ownerOf(e);
        if (m?.viewHide) m.viewHide(e, !e.visible);
        // a group shown or hidden: what it holds is shown or hidden with it
        else for (const d of descendantIdsOf(id, s.entities)) {
          const c = s.entities[d];
          if (c && c.kind !== 'group') moduleOf(c)?.apply?.(c, c);
        }
      }
      // a group (or a mast, with its fence) moved or turned: what is in it moved too, though its own records did not change
      if (o && (e.kind === 'group' || e.kind === 'asset' || e.kind === 'substation' || e.kind === 'prefab') && (e.position !== o.position || e.rotation !== o.rotation)) {
        for (const d of descendantIdsOf(id, s.entities)) {
          const c = s.entities[d];
          if (c && c.kind !== 'group') moduleOf(c)?.apply?.(c, c);
        }
      }
    }
    for (const id in old) if (!(id in s.entities)) { same = false; moduleOf(old[id])?.removed?.(old[id]); }
    // (the rows are the same ones in another order: moved in Layers, or that undone)
    if (same) for (const m of accraModules()) m.reordered?.();
  });
}
