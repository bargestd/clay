// A Layers row's right-click menu (Kobina, 15 Oct 2026): View (the camera flies to it, or to what a group holds), Hide
// or Show, Lock or Unlock, Duplicate and Delete where the row can be copied or removed (the store's EditPolicy and
// each module say so; otherwise the row says why not). Drawn by Clay's context menu.
import './frame/menuIcons';
import * as THREE from 'three';
import { MENU_ITEM, type MenuItem } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { openMenuAt } from '@sculptor/ui/ContextMenu';
import { moduleOf } from './accra';
import { flyToEntities } from './actions';
import { keyOf, shown } from './frame/keys';
import { inspect, inspectionOf } from './inspect';

interface RowActions {
  setVisible: (id: string, visible: boolean) => void;
  setLocked: (id: string, locked: boolean) => void;
  remove: (ids: string[]) => void;
}

/** rows of others on that menu (a script's: src/editor/scripts/panel.tsx) */
const others: ((e: EntityBase, at: { x: number; y: number }) => MenuItem[])[] = [];
export function addLayerItems(f: (typeof others)[number]): void { others.push(f); }

export function openLayerMenu(e: EntityBase, at: { x: number; y: number }, act: RowActions): void {
  const s = useEditor.getState();
  const mod = moduleOf(e);
  const copyable = e.kind === 'group' ? !e.data.undeletable : mod?.duplicable?.(e) ?? false;
  const items: MenuItem[] = [
    { id: 'view', kind: MENU_ITEM.ACTION, label: 'View', icon: 'fly', run: () => { if (!flyToEntities([e.id])) s.setStatus(`${e.name} has no place to fly to`); } },
    ...(inspectionOf(e) ? [{ id: 'inspect', kind: MENU_ITEM.ACTION, label: 'Inspect', icon: 'inspect', run: () => void inspect(e.id) } satisfies MenuItem] : []),
    { id: 'hide', kind: MENU_ITEM.ACTION, label: e.visible ? 'Hide' : 'Show', icon: e.visible ? 'eyeOff' : 'eye', run: () => act.setVisible(e.id, !e.visible) },
    { id: 'lock', kind: MENU_ITEM.ACTION, label: e.locked ? 'Unlock' : 'Lock', icon: e.locked ? 'unlock' : 'lock', run: () => act.setLocked(e.id, !e.locked) },
    ...others.flatMap((f) => f(e, at)),
    {
      id: 'duplicate', kind: MENU_ITEM.ACTION, label: 'Duplicate', icon: 'duplicate', shortcut: shown(keyOf('duplicate')),
      disabled: copyable ? undefined : 'The game has nothing to copy this into',
      run: () => useEditor.getState().duplicateEntities([e.id]),
    },
    {
      id: 'delete', kind: MENU_ITEM.ACTION, label: 'Delete', icon: 'delete', shortcut: 'Del', destructive: true,
      disabled: e.data.undeletable ? 'Part of the world: it can be hidden, not deleted' : undefined,
      run: () => act.remove([e.id]),
    },
  ];
  openMenuAt([{ id: 'layer', label: e.name, items }], at, {
    pointer: at, ray: new THREE.Ray(), selection: s.selectedIds, tool: s.activeTool, hit: null,
  });
}
