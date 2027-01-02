// Any dock tab popped out as a window of its own (Kobina, 12 Dec 2026: "the ability to pop it out as a floating
// resizable modal-like window, a new feature to add to the dock tabs"). The window floats over the editor in the car
// editor's glass (carsLibrary.css .veh-*), is moved by its head, sized from any edge or corner, and docked back from
// its head (or from the dock's placeholder). Where each window stands is kept between sessions.
//
// What the tab holds stays as it was across the move: every tab's content is drawn once, into an element of its own
// (its slot), through a portal from one place (TabPortals); the dock or the window only lends that element a place in
// the page (SlotHost moves it in), so popping out or docking back moves the element and remounts nothing: a graph's
// view, a pane's open sections, a field being typed in keep their state.
//
// (26 Dec 2026, the new frame: a tab dragged out of the rail becomes a window, a window dropped on a group docks there,
// the rail leaves out a tab that is a window, and a tab or a whole group can be dismissed: src/editor/frame/dock.ts
// holds the groups, src/editor/frame/dockDrag.ts what is dropped where.)
//
// Cost: nothing a frame. A move or a resize writes the window's style directly while the pointer moves and the store
// once at the end; React draws the windows only when one is opened, docked, raised or let go.
import { feelSize } from '../../platform/haptics';
import { createContext, useContext, useLayoutEffect, useMemo, useRef, type ComponentType, type ReactNode, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { AllFields } from './ScrubField';
import { create } from 'zustand';
import { EllipsisVertical, PanelRightOpen, PictureInPicture2, X } from 'lucide-react';
import { Ray } from 'three';
import { MAX_GROUPS, createDock, groupOf, newOn, onSide, useDock, type Layout, type Side, type UseDock } from '../frame/dock';
import { openWide, setFrame, useFrame, useOpenNow } from '../frame/prefs';
import { LOWS, createLows, type Low, type UseLow } from '../frame/lows';
import { dropAt, hoverAt, showGhost } from '../frame/dockDrag';
import { MENU_ITEM, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { openMenuAt } from '@sculptor/ui/ContextMenu';
import './dockFloat.css';

export interface FloatRect {
  x: number; y: number; w: number; h: number;
  /** where it stood before it was made to fill the work area (the menu's Restore its size) */
  prev?: { x: number; y: number; w: number; h: number };
}

interface FloatState {
  /** the tabs popped out, by id, and where each window stands */
  wins: Record<string, FloatRect>;
  /** the windows' order, the last in front */
  order: string[];
  popOut(id: string, at: FloatRect): void;
  dockBack(id: string): void;
  /** the window gone, its tab left as it is in the dock (dropped into a group, or dismissed) */
  shut(id: string): void;
  place(id: string, at: FloatRect): void;
  raise(id: string): void;
}

const MIN_W = 280, MIN_H = 180;

function load(key: string): Pick<FloatState, 'wins' | 'order'> {
  try {
    const j = JSON.parse(localStorage.getItem(key) ?? 'null') as Pick<FloatState, 'wins' | 'order'> | null;
    if (j && typeof j.wins === 'object' && Array.isArray(j.order)) return { wins: j.wins, order: j.order.filter((id) => j.wins[id]) };
  } catch { /* none kept */ }
  return { wins: {}, order: [] };
}

const createFloat = (key: string, dock: UseDock) => create<FloatState>((set, get) => {
  const commit = (wins: Record<string, FloatRect>, order: string[]) => {
    set({ wins, order });
    try { localStorage.setItem(key, JSON.stringify({ wins, order })); } catch { /* private mode */ }
  };
  return {
    ...load(key),
    popOut: (id, at) => commit({ ...get().wins, [id]: at }, [...get().order.filter((x) => x !== id), id]),
    // (back in its group, shown)
    dockBack: (id) => { get().shut(id); dock.getState().show(id); },
    shut: (id) => {
      const { [id]: _gone, ...wins } = get().wins;
      commit(wins, get().order.filter((x) => x !== id));
    },
    place: (id, at) => { if (get().wins[id]) commit({ ...get().wins, [id]: at }, get().order); },
    raise: (id) => { const o = get().order; if (o[o.length - 1] !== id && get().wins[id]) commit(get().wins, [...o.filter((x) => x !== id), id]); },
  };
});

// ---------------------------------------------------------------------------------------------------- a dock's kit

/** one editor's dock: its groups, its windows, what its tabs are called, and each tab's content element, made once and
 *  moved between the dock and its window. The city has one, and so has each kind of document (frame/DocShell.tsx) */
export interface DockKit {
  id: string;
  useDock: UseDock;
  useFloat: ReturnType<typeof createFloat>;
  info: Map<string, { title: string; icon: string; C?: ComponentType; /** in its head: its own buttons, and how many it has */ acts?: ReactNode; count?: ReactNode }>;
  slots: Map<string, HTMLDivElement>;
  /** which rails it has */
  rails: 'right' | 'both';
  /** whether it has the options bar, until somebody turns it on or off for themselves (`barOn`) */
  bar: boolean;
  /** which places along the bottom its tabs can be put in, and what is in them */
  lows: readonly Low[];
  useLow: UseLow;
  /** the tab that is its list, where it has no list of the frame's: what the List key shows */
  home?: string;
}
/** what a window chooses of the frame (Kobina, 2 Jan 2027): one rail of tabs on the right or one on each side, the options bar or none. The frame's own
 *  list is asked for by giving one (`list`, DocShell.tsx); a window with a list of its own in a tab says which here */
export type Frame = Partial<Pick<DockKit, 'rails' | 'bar' | 'home' | 'lows'>> & { /** the tabs that begin along the bottom */ low?: Record<string, Low> };
const kitOf = (id: string, dock: UseDock, key: string, f: Frame = {}): DockKit => ({ rails: 'right', bar: true, lows: [], ...f, id, useLow: createLows(`clay.lows.${id}`, f.low), useDock: dock, useFloat: createFloat(key, dock), info: new Map(), slots: new Map() });
export const cityKit = kitOf('city', useDock, 'accra.dockFloat.v1');
export const makeKit = (id: string, first: (tabs: readonly string[]) => Layout, f: Frame = {}): DockKit => kitOf(id, createDock(`accra.dock.${id}`, first, f.rails === 'both'), `accra.dockFloat.${id}`, f);
/** whether a window's options bar shows: as it was set by hand, or as the window has it */
export const useBarOn = (kit: DockKit = cityKit): boolean => useFrame((s) => s.bars[kit.id] ?? kit.bar);
export const barOn = (kit: DockKit = cityKit): boolean => useFrame.getState().bars[kit.id] ?? kit.bar;
export function setBar(kit: DockKit, on: boolean): void { const { [kit.id]: _, ...bars } = useFrame.getState().bars; setFrame({ bars: on === kit.bar ? bars : { ...bars, [kit.id]: on } }); }
/** the dock what is drawn here belongs to */
export const KitCtx = createContext<DockKit>(cityKit);
export const useFloat = cityKit.useFloat;

// ---------------------------------------------------------------------------------------------------- the slots

function slotFor(id: string, kit: DockKit): HTMLDivElement {
  let el = kit.slots.get(id);
  if (!el) {
    el = document.createElement('div');
    el.className = 'dock-slot';
    el.dataset.tab = id;
    kit.slots.set(id, el);
  }
  return el;
}

/** sent on a tab's slot each time it is put in a host (the dock's pane or a window): a tab's content that holds on to
 *  the box round it listens on its nearest `.dock-slot` and looks again */
export const DOCK_MOVED = 'accra:dock-moved';

/** lends a tab's slot a place in the page (the dock's pane, or its window) */
export function SlotHost({ id, className }: { id: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null), kit = useContext(KitCtx);
  useLayoutEffect(() => {
    const host = ref.current, el = slotFor(id, kit);
    if (!host) return;
    host.appendChild(el);
    // (content that measures the scroll box round it, as Layers' windowed rows do, finds it again: DOCK_MOVED)
    el.dispatchEvent(new Event(DOCK_MOVED, { bubbles: false }));
    return () => { if (el.parentNode === host) host.removeChild(el); };
  }, [id, kit]);
  // (every panel but the list is drawn as Properties is: frame/props.css)
  return <div ref={ref} className={`${className ?? 'dock-slot-host'} ${id === 'layers' ? '' : 'fr-props'}`} />;
}

/** what a tab is called, its icon and what it draws (dockTabs.ts makes these known); the dock, a window, the list's pane
 *  and the frame's own windows each show it with SlotHost */
export function docked(id: string, title: string, icon: string, C: ComponentType): ComponentType {
  cityKit.info.set(id, { title, icon, C });
  function Docked() { return <SlotHost id={id} />; }
  Docked.displayName = `Docked(${id})`;
  return Docked;
}
export const tabInfo = (id: string, kit: DockKit = cityKit): { title: string; icon: string; acts?: ReactNode; count?: ReactNode } => kit.info.get(id) ?? { title: id, icon: 'group' };

/** bring what tab `id` shows on screen: its window in front, its tab in the dock, or, for Assets and Sounds, where they
 *  open; `soft` leaves a dismissed tab dismissed (a tool or a pick asked, not the person) */
export function showTab(id: string, soft = false, kit: DockKit = cityKit): void {
  const f = kit.useFloat.getState(), d = kit.useDock.getState();
  if (kit === cityKit && useOpenNow.getState().low === id) return;
  if (kit.useLow.getState().at[id]) kit.useLow.getState().show(id);
  else if (f.wins[id]) f.raise(id);
  else if (d.tabs.includes(id)) { if (soft) d.reveal(id); else d.show(id); }
  else if (kit === cityKit && (id === 'assets' || id === 'sound') && !soft) openWide(id);
}

/** every tab showing (in an open group, or in a window), drawn into its slot. Mounted after the docks and the windows,
 *  so a slot is in the page before what is drawn into it measures itself */
export function TabPortals() {
  const groups = useDock((s) => s.groups);
  const wins = useFloat((s) => s.wins);
  const list = useFrame((s) => s.list === 'left' && s.listOpen);
  const modal = useOpenNow((s) => s.modal), low = useOpenNow((s) => s.low);
  const shown = useMemo(() => {
    const ids = new Set<string>(Object.keys(wins));
    for (const g of groups) if (g.active) ids.add(g.active);
    if (list) ids.add('layers');
    if (modal) ids.add(modal);
    if (low) ids.add(low);
    return [...ids].filter((id) => cityKit.info.has(id));
  }, [groups, wins, list, modal, low]);
  return <>{shown.map((id) => { const C = cityKit.info.get(id)!.C!; return createPortal(<AllFields.Provider value={id !== 'layers'}><C /></AllFields.Provider>, slotFor(id, cityKit), id); })}</>;
}
/** the same for a document's dock, whose tabs are drawn by the document (`list`: the list's pane is open) */
export function KitPortals({ nodes, list }: { nodes: Record<string, ReactNode>; list: boolean }) {
  const kit = useContext(KitCtx), groups = kit.useDock((s) => s.groups), wins = kit.useFloat((s) => s.wins), low = kit.useLow((s) => s.on);
  const ids = new Set<string>(Object.keys(wins));
  for (const t of Object.values(low)) if (t) ids.add(t);
  for (const g of groups) if (g.active) ids.add(g.active);
  if (list) ids.add('layers');
  return <>{[...ids].filter((id) => id in nodes).map((id) => createPortal(<AllFields.Provider value={id !== 'layers'}>{nodes[id]}</AllFields.Provider>, slotFor(id, kit), id))}</>;
}

// ---------------------------------------------------------------------------------------------------- the button

/** where a tab's window first stands: by where it was in the dock (`from`, something in its group), a little in; Graphs a
 *  wide window, any other a narrow one; with nothing to go by, in the middle of the page */
function firstRect(id: string, from?: Element | null): FloatRect {
  const g = (from?.closest('.fr-dg') as HTMLElement | null)?.getBoundingClientRect();
  const wide = id === 'graphs';
  const w = wide ? Math.min(960, innerWidth - 120) : Math.min(Math.max((g?.width ?? 300) + 20, 320), 520);
  const h = wide ? Math.min(560, innerHeight - 160) : Math.min(620, innerHeight - 160);
  if (!g) return { x: Math.round((innerWidth - w) / 2), y: Math.round((innerHeight - h) / 2), w, h };
  return { x: Math.max(8, Math.min(g.left < innerWidth / 2 ? g.right + 16 : g.left - w - 16, innerWidth - w - 8)), y: Math.min(Math.max(92, g.top + 12), innerHeight - h - 44), w, h };
}

/** a docked tab into a window of its own, at `at` (its head under the pointer that dropped it) or by its group */
export function popOutTab(id: string, from?: Element | null, at?: { x: number; y: number }, kit: DockKit = cityKit): void {
  const r = firstRect(id, from);
  if (at) { r.x = Math.max(8, Math.min(at.x - 70, innerWidth - r.w - 8)); r.y = Math.max(8, Math.min(at.y - 18, innerHeight - 120)); }
  kit.useLow.getState().put(id, null);
  kit.useFloat.getState().popOut(id, r);
  const d = kit.useDock.getState(), g = groupOf(d, id);
  if (g?.active === id) d.shut(g.id);
}

/** a docked tab, or one in a window, to one of the places along the bottom */
export function lowTab(id: string, where: Low, kit: DockKit): void {
  kit.useLow.getState().put(id, where); kit.useFloat.getState().shut(id);
  const d = kit.useDock.getState(), g = groupOf(d, id);
  if (g?.active === id) d.shut(g.id);
}
/** shown where it is, or put out of sight there */
export function flipTab(id: string, kit: DockKit): void {
  const l = kit.useLow.getState(), w = l.at[id];
  if (w) { if (l.on[w] === id) l.hide(w); else l.show(id); } else if (kit.useFloat.getState().wins[id]) kit.useFloat.getState().raise(id); else kit.useDock.getState().toggle(id);
}
/** a tab put away until it is ticked again in the Clay menu */
export function dismissTab(id: string, kit: DockKit = cityKit): void { kit.useLow.getState().put(id, null); kit.useFloat.getState().shut(id); kit.useDock.getState().dismiss(id); }
/** a group and its tabs put away; the windows of its tabs stay open */
export const dismissGroup = (id: string, kit: DockKit = cityKit): void => kit.useDock.getState().dismissGroup(id, new Set(Object.keys(kit.useFloat.getState().wins)));

export function PopOutButton({ id, title }: { id: string; title: string }) {
  const kit = useContext(KitCtx);
  return (
    <button type="button" className="dock-group-action" title={`Pop ${title} out into a window`} aria-label={`Pop ${title} out into a window`}
      onClick={(e) => popOutTab(id, e.currentTarget, undefined, kit)}>
      <PictureInPicture2 size={14} />
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------- the menu
// (Kobina, 12 Dec 2026: "dock tabs (and by extension their windows) should now have a menu button after their minimise
// button for controlling them"): Clay's context menu, opened under the button

/** "Group 2: Graphs" */
export const groupName = (i: number, tabs: readonly string[], kit: DockKit = cityKit): string => `Group ${i + 1}${tabs.length ? `: ${tabs.map((t) => tabInfo(t, kit).title).slice(0, 2).join(', ')}${tabs.length > 2 ? '…' : ''}` : ''}`;

/** the work area a window may fill: the editor's workspace, under the toolbar and over the status bar */
function workArea(kit: DockKit): FloatRect {
  const r = document.querySelector(`.workspace[data-kit="${kit.id}"]`)?.getBoundingClientRect();
  return r && r.width > 0 ? { x: Math.round(r.left) + 6, y: Math.round(r.top) + 6, w: Math.round(r.width) - 12, h: Math.round(r.height) - 12 }
    : { x: 8, y: 48, w: innerWidth - 16, h: innerHeight - 88 };
}

/** every window docked back, every tab where it began */
export function resetDocks(kit: DockKit = cityKit): void {
  const f = kit.useFloat.getState();
  for (const id of Object.keys(f.wins)) f.shut(id);
  kit.useLow.getState().reset();
  kit.useDock.getState().reset();
}

export function dockSections(kit: DockKit = cityKit): MenuSection {
  const out = Object.keys(kit.useFloat.getState().wins).length, both = kit.rails === 'both';
  const more = (side: Side): MenuItem => { const n = onSide(kit.useDock.getState().groups, side).length; return { id: `addgroup-${side}`, kind: MENU_ITEM.ACTION, label: `New group${both ? ` on the ${side}` : ''} (${n} of ${MAX_GROUPS})`, icon: 'plus', disabled: n < MAX_GROUPS ? undefined : `${MAX_GROUPS} is the most there can be`, run: () => kit.useDock.getState().addGroup(side) }; };
  return { id: 'docks', label: 'Dock', items: [
    ...(both ? [more('left')] : []), more('right'),
    { id: 'allback', kind: MENU_ITEM.ACTION, label: 'Dock every window back', icon: 'dockBack',
      disabled: out ? undefined : 'No tab is in a window of its own', run: () => { const f = kit.useFloat.getState(); for (const id of Object.keys(f.wins)) f.dockBack(id); } },
    { id: 'reset', kind: MENU_ITEM.ACTION, label: 'Put every tab back where it began', icon: 'dockReset', run: () => resetDocks(kit) },
  ] };
}

/** the menu of tab `id`, docked in group `group` or (none) in its window */
export function openDockMenu(id: string, at: { x: number; y: number }, group?: string, kit: DockKit = cityKit): void {
  const f = kit.useFloat.getState(), d = kit.useDock.getState();
  const home = groupOf(d, id)?.id, win = f.wins[id], low = kit.useLow.getState().at[id];
  const items: MenuItem[] = [];
  if (group) items.push({ id: 'pop', kind: MENU_ITEM.ACTION, label: 'Pop out into a window', icon: 'popOut', run: () => popOutTab(id, document.querySelector(`[data-dock-menu="${id}"]`), undefined, kit) });
  else items.push({ id: 'back', kind: MENU_ITEM.ACTION, label: 'Dock it back', icon: 'dockBack', run: () => { kit.useLow.getState().put(id, null); f.dockBack(id); } });
  if (low) items.push({ id: 'pop', kind: MENU_ITEM.ACTION, label: 'Pop out into a window', icon: 'popOut', run: () => popOutTab(id, null, undefined, kit) });
  for (const l of LOWS) if (kit.lows.includes(l.id) && low !== l.id) items.push({ id: l.id, kind: MENU_ITEM.ACTION, label: l.name, icon: l.icon, run: () => lowTab(id, l.id, kit) });
  const to = (g: string) => { kit.useLow.getState().put(id, null); kit.useFloat.getState().shut(id); kit.useDock.getState().move(id, g); };
  items.push({
    id: 'move', kind: MENU_ITEM.SUBMENU, label: group ? 'Move to' : 'Dock it into', icon: 'dockMove',
    items: [
      ...(kit.rails === 'both' ? ['left', 'right'] as const : ['right'] as const).flatMap((side): MenuItem[] => { const l = onSide(d.groups, side), on = kit.rails === 'both' ? ` on the ${side}` : ''; return [
        ...l.map((g, i): MenuItem => ({ id: `to-${g.id}`, kind: MENU_ITEM.RADIO, label: `${kit.rails === 'both' ? (side === 'left' ? 'Left, ' : 'Right, ') : ''}${groupName(i, g.tabs.filter((t) => t !== id), kit)}`, checked: home === g.id, run: () => to(g.id) })),
        ...(l.length < MAX_GROUPS ? [{ id: `to-${newOn(side)}`, kind: MENU_ITEM.ACTION, label: `A new group${on}`, icon: 'plus', run: () => to(newOn(side)) } as MenuItem] : [])]; }),
    ],
  });
  if (group) {
    items.push({ id: 'min', kind: MENU_ITEM.ACTION, label: 'Minimise', icon: 'dockMinimise', run: () => d.shut(group) });
  } else if (win) {
    items.push(win.prev
      ? { id: 'restore', kind: MENU_ITEM.ACTION, label: 'Restore its size', icon: 'restoreSize', run: () => f.place(id, { ...win.prev! }) }
      : { id: 'fill', kind: MENU_ITEM.ACTION, label: 'Fill the work area', icon: 'fillArea', run: () => f.place(id, { ...workArea(kit), prev: { x: win.x, y: win.y, w: win.w, h: win.h } }) });
    items.push({ id: 'centre', kind: MENU_ITEM.ACTION, label: 'Back to its first size, in the middle', icon: 'centre', run: () => f.place(id, firstRect(id)) });
  }
  const away: MenuItem[] = [{ id: 'gone', kind: MENU_ITEM.ACTION, label: `Dismiss ${tabInfo(id, kit).title}`, icon: 'x', run: () => dismissTab(id, kit) }];
  if (group) away.push({ id: 'gonegroup', kind: MENU_ITEM.ACTION, label: 'Dismiss this group', icon: 'x', disabled: d.groups.length > 1 || d.groups[0].tabs.length ? undefined : 'It is the last one, and empty', run: () => dismissGroup(group, kit) });
  menuAt([{ id: 'tab', label: tabInfo(id, kit).title, items }, { id: 'away', items: away }, dockSections(kit)], at);
}
/** a menu of the frame's at a point of the page */
export function menuAt(sections: MenuSection[], at: { x: number; y: number }): void {
  // (about the frame, not what is picked: no name of it over the rows)
  openMenuAt(sections, at, { pointer: at, ray: new Ray(), selection: [], tool: useEditor.getState().activeTool, hit: null });
}

/** a dock or window head's right-click: the tab's menu where the pointer is (Kobina, 12 Dec 2026) */
export function dockHeadMenu(id: string, group?: string, kit: DockKit = cityKit) {
  return (e: RMouseEvent) => {
    e.preventDefault();
    openDockMenu(id, { x: e.clientX, y: e.clientY }, group, kit);
  };
}

/** the menu button: after a dock group's minimise button, and in a window's head after its Dock back button; a left
 *  or a right click opens it under the button */
export function DockMenuButton({ id, group, title, className }: { id: string; group?: string; title: string; className?: string }) {
  const kit = useContext(KitCtx);
  // (under the button, its right edges in line)
  const open = (b: HTMLElement) => {
    const r = b.getBoundingClientRect();
    openDockMenu(id, { x: Math.round(r.right - 200), y: Math.round(r.bottom + 4) }, group, kit);
  };
  return (
    <button
      type="button"
      className={className ?? 'dock-group-action'}
      title={`${title} menu: pop out or dock back, move to another group, dismiss`}
      aria-label={`${title} menu`}
      aria-haspopup="menu"
      data-dock-menu={id}
      onClick={(e) => open(e.currentTarget)}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); open(e.currentTarget); }}
    >
      <EllipsisVertical size={14} />
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------- the windows

type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw' | 'move';
const EDGES: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

function FloatWindow({ id, at, z }: { id: string; at: FloatRect; z: number }) {
  const kit = useContext(KitCtx), t = kit.info.get(id);
  const place = kit.useFloat((s) => s.place), raise = kit.useFloat((s) => s.raise), dockBack = kit.useFloat((s) => s.dockBack);
  const ref = useRef<HTMLDivElement>(null);
  // (kept on the screen when the page is smaller than when it was placed)
  const w = Math.max(MIN_W, Math.min(at.w, innerWidth - 16)), h = Math.max(MIN_H, Math.min(at.h, innerHeight - 16));
  const x = Math.max(8 - w + 120, Math.min(at.x, innerWidth - 120)), y = Math.max(0, Math.min(at.y, innerHeight - 40));

  const drag = (e: RPointerEvent, edge: Edge) => {
    if (e.button !== 0) return;
    if (edge === 'move' && (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const el = ref.current;
    if (!el) return;
    const start = { px: e.clientX, py: e.clientY, x, y, w, h };
    let now = { x, y, w, h };
    const wide = feelSize(w, MIN_W, Infinity), high = feelSize(h, MIN_H, edge.includes('n') ? y + h : Infinity);
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.px, dy = ev.clientY - start.py;
      let { x: nx, y: ny, w: nw, h: nh } = start;
      if (edge === 'move') { nx += dx; ny = Math.max(0, start.y + dy); } else {
        if (edge.includes('e')) nw = wide(start.w + dx);
        if (edge.includes('s')) nh = high(start.h + dy);
        if (edge.includes('w')) { nw = wide(start.w - dx); nx = start.x + start.w - nw; }
        if (edge.includes('n')) { nh = high(start.h - dy); ny = Math.max(0, start.y + start.h - nh); nh = start.y + start.h - ny; }
      }
      now = { x: nx, y: ny, w: nw, h: nh };
      // (the head carried over a group of the dock, its panel or its place in the rail: it lights up, and takes it)
      if (edge === 'move' && Math.hypot(dx, dy) > 4) { showGhost(null); el.classList.toggle('dfw-going', !!hoverAt(ev.clientX, ev.clientY, id)); }
      el.style.left = `${nx}px`; el.style.top = `${ny}px`; el.style.width = `${nw}px`; el.style.height = `${nh}px`;
    };
    const up = (ev: PointerEvent) => {
      const to = edge === 'move' && Math.hypot(ev.clientX - start.px, ev.clientY - start.py) > 4 && ev.type === 'pointerup' ? dropAt(ev.clientX, ev.clientY, id) : (dropAt(-1, -1, id), null);
      el.classList.remove('dfw-going');
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      if (to) { kit.useFloat.getState().shut(id); kit.useDock.getState().move(id, to.group, to.before); return; }
      place(id, now);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  if (!t) return null;
  return (
    <div ref={ref} className="dfw" role="dialog" aria-label={t.title} style={{ left: x, top: y, width: w, height: h, zIndex: 60 + z }}
      onPointerDownCapture={() => raise(id)}>
      <header className="dfw-head" onPointerDown={(e) => drag(e, 'move')} onContextMenu={dockHeadMenu(id, undefined, kit)} onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button')) dockBack(id); }}
        title="Drag to move, or onto a group to dock it there; double-click to dock it back; right-click for its menu">
        <Icon name={t.icon} size={14} />
        <span className="dfw-title">{t.title}{!!t.count && <small>{t.count}</small>}</span>
        {t.acts}
        <button type="button" className="dfw-btn" title={`Dock ${t.title} back`} aria-label={`Dock ${t.title} back`} onClick={() => dockBack(id)}>
          <PanelRightOpen size={15} />
        </button>
        <DockMenuButton id={id} title={t.title} className="dfw-btn" />
        <button type="button" className="dfw-btn" title={`Dismiss ${t.title}: tick it again in the Clay menu, Dock tabs`} aria-label={`Dismiss ${t.title}`} onClick={() => dismissTab(id, kit)}>
          <X size={15} />
        </button>
      </header>
      <SlotHost id={id} className="dfw-body dock-group-body su-thin" />
      {EDGES.map((d) => <div key={d} className={`dfw-edge dfw-${d}`} onPointerDown={(e) => drag(e, d)} />)}
    </div>
  );
}

/** the tabs popped out, each in its window (App.tsx, with the docks) */
export function FloatingDockWindows() {
  const kit = useContext(KitCtx), wins = kit.useFloat((s) => s.wins), order = kit.useFloat((s) => s.order);
  // (in a steady order, their stacking by z: raising one moves no element, so nothing in it is disturbed)
  return <>{Object.keys(wins).sort().map((id) => <FloatWindow key={id} id={id} at={wins[id]} z={Math.max(0, order.indexOf(id))} />)}</>;
}
