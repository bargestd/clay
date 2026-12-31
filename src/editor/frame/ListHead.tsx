// The city's list's own part of its head: how many things are in it, and its menu.
import { useMemo } from 'react';
import { MENU_ITEM } from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { menuAt } from '../ui/dockFloat';
import { setFrame, useFrame } from './prefs';

/** every row the list can show, folders and what they hold */
export function ListCount() {
  const all = useEditor((s) => s.entities);
  const n = useMemo(() => { let c = 0; for (const id in all) if (all[id].data.offLayers !== true) c++; return c; }, [all]);
  return <small>{n.toLocaleString()}</small>;
}

const openAll = (open: boolean) => dispatchEvent(new CustomEvent('accra:list-open', { detail: open }));
export function ListMenu() {
  const show = (b: HTMLElement) => {
    const r = b.getBoundingClientRect(), left = useFrame.getState().list === 'left';
    menuAt([{ id: 'list', label: 'Scene entities', items: [
      { id: 'open', kind: MENU_ITEM.ACTION, label: 'Open every folder', icon: 'chevronDown', run: () => openAll(true) },
      { id: 'shut', kind: MENU_ITEM.ACTION, label: 'Close every folder', icon: 'chevronRight', run: () => openAll(false) },
      { id: 'dock', kind: MENU_ITEM.ACTION, label: left ? 'Put the list in the dock' : 'Put the list on the left', icon: 'dockMove', run: () => setFrame({ list: left ? 'dock' : 'left', listOpen: true }) },
      ...(left ? [{ id: 'hide', kind: MENU_ITEM.ACTION, label: 'Hide the list', icon: 'x', run: () => setFrame({ listOpen: false }) } as const] : []),
    ] }], { x: Math.round(r.left), y: Math.round(r.bottom + 4) });
  };
  return <button type="button" className="fr-ib" title="The list's menu" aria-label="The list's menu" aria-haspopup="menu" onClick={(e) => show(e.currentTarget)}><Icon name="fr.more" size={14} /></button>;
}
