// Where the game's graphs are looked at (Kobina, 27 Dec 2026: along the bottom too, "as well as a way to toggle between the
// view options"): in the dock, in a window over the view, along the bottom, or in a tab of their own. One place at a
// time; the last one chosen is where they open next. The graph itself is src/editor/ui/GraphEditor.tsx.
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { cityKit, popOutTab } from '../ui/dockFloat';
import { groupOf } from './dock';
import { CITY, bringFront } from './docs';
import { setFrame, useFrame, useOpenNow, type GraphView } from './prefs';

export const GRAPHS = 'graphs';
export const GRAPH_VIEWS: readonly { id: GraphView; name: string; icon: string }[] = [
  { id: 'dock', name: 'In the dock', icon: 'gx.dock' }, { id: 'window', name: 'In a window', icon: 'gx.window' },
  { id: 'bottom', name: 'Along the bottom', icon: 'gx.bottom' }, { id: 'tab', name: 'In a tab of their own', icon: 'gx.tab' },
];

/** the tab of their own: open, and with changes not saved */
export const useGraphs = create<{ open: boolean; dirty: boolean }>(() => ({ open: false, dirty: false }));
/** the bottom pane's head, where the graph's own bar goes while it is there */
export const useLowBar = create<{ el: HTMLElement | null }>(() => ({ el: null }));
export const lowBarAt = (el: HTMLElement | null): void => useLowBar.setState({ el });

const docked = (): boolean => groupOf(cityKit.useDock.getState(), GRAPHS)?.active === GRAPHS;
/** where they are showing now, or null */
export function graphsAt(): GraphView | null {
  if (useGraphs.getState().open) return 'tab';
  if (useOpenNow.getState().low === GRAPHS) return 'bottom';
  if (cityKit.useFloat.getState().wins[GRAPHS]) return 'window';
  return docked() ? 'dock' : null;
}

export function showGraphs(v: GraphView): void {
  const s = useEditor.getState(), f = cityKit.useFloat.getState(), dock = cityKit.useDock.getState();
  if (!s.editing) s.setEditing(true);
  // (the new place first, so that what is drawn is moved there and not made again)
  if (v === 'tab') useGraphs.setState({ open: true });
  if (v === 'bottom') useOpenNow.setState({ low: GRAPHS });
  if (v === 'window') { if (f.wins[GRAPHS]) f.raise(GRAPHS); else popOutTab(GRAPHS); }
  if (v === 'dock') dock.show(GRAPHS);
  if (v !== 'tab') useGraphs.setState({ open: false });
  if (v !== 'bottom' && useOpenNow.getState().low === GRAPHS) useOpenNow.setState({ low: null });
  if (v !== 'window') f.shut(GRAPHS);
  if (v !== 'dock' && docked()) dock.shut(groupOf(cityKit.useDock.getState(), GRAPHS)!.id);
  bringFront(v === 'tab' ? GRAPHS : CITY);
  setFrame({ graphs: v });
}
/** the status bar's button: where they are, brought forward; the bottom pane shut again; else where they were last */
export function toggleGraphs(): void {
  const at = graphsAt();
  if (at === 'bottom' && useEditor.getState().editing) useOpenNow.setState({ low: null });
  else showGraphs(at ?? useFrame.getState().graphs);
}

// (shown in the dock or popped out by the dock's own buttons and menus: it leaves the bottom, and that is the place kept)
cityKit.useDock.subscribe((s, was) => {
  if (s.groups !== was.groups && s.groups.some((g) => g.active === GRAPHS) && !was.groups.some((g) => g.active === GRAPHS)) {
    if (useOpenNow.getState().low === GRAPHS) useOpenNow.setState({ low: null });
    if (!cityKit.useFloat.getState().wins[GRAPHS]) setFrame({ graphs: 'dock' });
  }
});
cityKit.useFloat.subscribe((s, was) => {
  if (s.wins[GRAPHS] && !was.wins[GRAPHS]) { if (useOpenNow.getState().low === GRAPHS) useOpenNow.setState({ low: null }); setFrame({ graphs: 'window' }); }
});
