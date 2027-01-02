// The editor's rows, tools and panes are its game's: the page that opens the editor says which game (src/editor/game.ts), and its list is
// registered here, plus Clay's own two context-menu contributions that belong to no subsystem (the selection's rows, the empty canvas's).
import { registerCanvasMenu } from '@sculptor/state/canvasMenu';
import { registerSelectionMenu } from '@sculptor/state/selectionMenu';
import { setEditPolicy, useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { moduleOf } from '../accra';
import { game } from '../game';
import { closeCopy, mayFile, removing, usePrefabs } from '../prefab/prefabs';

let done = false;

export function registerGame(): void {
  if (done) return;
  done = true;
  game().register();
  registerSelectionMenu();
  registerCanvasMenu();
  // what Layers' Group, Duplicate, Delete and drag may do to the game's rows (Clay's store asks: EditPolicy)
  setEditPolicy({
    remove: (ids) => removing(game().remove?.(ids) ?? ids),
    canCopy: (e, all) => {
      // (an open copy is copied shut: its pieces are no rows of the new one)
      if (usePrefabs.getState().open === e.id) closeCopy();
      if (copyable(e, all)) return true;
      useEditor.getState().setStatus(`${e.name} cannot be copied: it is one of ${game().place}'s own (Place tools make new things)`);
      return false;
    },
    canMove: (e, parentId, all) => {
      const may = mayFile(e, parentId ? all[parentId] ?? null : null);
      if (may !== null) return may;
      const m = moduleOf(e), ok = !m?.canReparent || m.canReparent(e, parentId ? all[parentId] ?? null : null);
      if (!ok) useEditor.getState().setStatus(e.kind === 'seapart' ? `${e.name} stays where it is: it is a part of the Sea` : `${e.name} stays where it is: a building or plant of a block is filed in its block`);
      return ok;
    },
  });
}

/** a row Duplicate can copy: one whose module makes copies (a structure, a drawn road), or a group of only those */
function copyable(e: EntityBase, all: Record<string, EntityBase>): boolean {
  if (e.kind === 'group') {
    if (e.data.view) return false;
    const kids = Object.values(all).filter((c) => c.parentId === e.id);
    return kids.length > 0 && kids.every((c) => copyable(c, all));
  }
  return moduleOf(e)?.duplicable?.(e) === true;
}
