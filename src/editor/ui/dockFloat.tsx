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
// Cost: nothing a frame. A move or a resize writes the window's style directly while the pointer moves and the store
// once at the end; React draws the windows only when one is opened, docked, raised or let go.
import { useLayoutEffect, useMemo, useRef, type ComponentType, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { PanelBottomOpen, PictureInPicture2 } from 'lucide-react';
import { useDockZones } from '@sculptor/state/dockStore';
import { ALL_ZONES, isZoneOpen, type DockZone } from '@sculptor/state/dockZones';
import { Icon } from '@sculptor/ui/icons';
import './dockFloat.css';

export interface FloatRect { x: number; y: number; w: number; h: number }

interface FloatState {
  /** the tabs popped out, by id, and where each window stands */
  wins: Record<string, FloatRect>;
  /** the windows' order, the last in front */
  order: string[];
  popOut(id: string, at: FloatRect): void;
  dockBack(id: string): void;
  place(id: string, at: FloatRect): void;
  raise(id: string): void;
}

const KEY = 'accra.dockFloat.v1';
const MIN_W = 280, MIN_H = 180;

function load(): Pick<FloatState, 'wins' | 'order'> {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Pick<FloatState, 'wins' | 'order'> | null;
    if (j && typeof j.wins === 'object' && Array.isArray(j.order)) return { wins: j.wins, order: j.order.filter((id) => j.wins[id]) };
  } catch { /* none kept */ }
  return { wins: {}, order: [] };
}

export const useFloat = create<FloatState>((set, get) => {
  const commit = (wins: Record<string, FloatRect>, order: string[]) => {
    set({ wins, order });
    try { localStorage.setItem(KEY, JSON.stringify({ wins, order })); } catch { /* private mode */ }
  };
  return {
    ...load(),
    popOut: (id, at) => commit({ ...get().wins, [id]: at }, [...get().order.filter((x) => x !== id), id]),
    dockBack: (id) => {
      const { [id]: _gone, ...wins } = get().wins;
      commit(wins, get().order.filter((x) => x !== id));
      // (back in its zone, shown: the zone was minimised when it went out)
      useDockZones.getState().revealTab(id);
    },
    place: (id, at) => { if (get().wins[id]) commit({ ...get().wins, [id]: at }, get().order); },
    raise: (id) => { const o = get().order; if (o[o.length - 1] !== id && get().wins[id]) commit(get().wins, [...o.filter((x) => x !== id), id]); },
  };
});

// ---------------------------------------------------------------------------------------------------- the slots

/** each tab's content element: made once, moved between the dock and its window */
const slots = new Map<string, HTMLDivElement>();
function slotFor(id: string): HTMLDivElement {
  let el = slots.get(id);
  if (!el) {
    el = document.createElement('div');
    el.className = 'dock-slot';
    el.dataset.tab = id;
    slots.set(id, el);
  }
  return el;
}

/** sent on a tab's slot each time it is put in a host (the dock's pane or a window): a tab's content that holds on to
 *  the box round it listens on its nearest `.dock-slot` and looks again */
export const DOCK_MOVED = 'accra:dock-moved';

/** the tabs' own components, by id (dockTabs.ts docked) */
const raw = new Map<string, { title: string; icon: string; C: ComponentType }>();

/** lends a tab's slot a place in the page (the dock's pane, or its window) */
function SlotHost({ id, className }: { id: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const host = ref.current, el = slotFor(id);
    if (!host) return;
    host.appendChild(el);
    // (content that measures the scroll box round it, as Layers' windowed rows do, finds it again: DOCK_MOVED)
    el.dispatchEvent(new Event(DOCK_MOVED, { bubbles: false }));
    return () => { if (el.parentNode === host) host.removeChild(el); };
  }, [id]);
  return <div ref={ref} className={className ?? 'dock-slot-host'} />;
}

/** the component the dock draws for tab `id` (dockTabs.ts): its slot, or, while it is popped out, a note saying so */
export function docked(id: string, title: string, icon: string, C: ComponentType): ComponentType {
  raw.set(id, { title, icon, C });
  function Docked() {
    const floating = useFloat((s) => !!s.wins[id]);
    const dockBack = useFloat((s) => s.dockBack), raise = useFloat((s) => s.raise);
    if (floating) {
      return (
        <div className="dock-float-away">
          <PictureInPicture2 size={20} />
          <p>{title} is in a window of its own.</p>
          <div>
            <button type="button" className="dock-float-btn" onClick={() => raise(id)}>Bring it forward</button>
            <button type="button" className="dock-float-btn on" onClick={() => dockBack(id)}>Dock it back</button>
          </div>
        </div>
      );
    }
    return <SlotHost id={id} />;
  }
  Docked.displayName = `Docked(${id})`;
  return Docked;
}

/** every tab showing (in an open group, or in a window), drawn into its slot. Mounted after the docks and the windows,
 *  so a slot is in the page before what is drawn into it measures itself */
export function TabPortals() {
  const zones = useDockZones((s) => s.zones);
  const wins = useFloat((s) => s.wins);
  const shown = useMemo(() => {
    const ids = new Set<string>(Object.keys(wins));
    for (const z of ALL_ZONES) if (isZoneOpen(zones, z) && zones[z].activeId) ids.add(zones[z].activeId!);
    return [...ids].filter((id) => raw.has(id));
  }, [zones, wins]);
  return <>{shown.map((id) => { const { C } = raw.get(id)!; return createPortal(<C />, slotFor(id), id); })}</>;
}

// ---------------------------------------------------------------------------------------------------- the button

/** the group head's pop-out button (DockGroup.tsx HeaderContent) */
export function PopOutButton({ id, zone, title }: { id: string; zone: DockZone; title: string }) {
  const popOut = useFloat((s) => s.popOut);
  const minimise = useDockZones((s) => s.minimiseZone);
  return (
    <button
      type="button"
      className="dock-group-action"
      title={`Pop ${title} out into a window`}
      aria-label={`Pop ${title} out into a window`}
      onClick={(e) => {
        // (by where the tab's header stands now, a little in; a side tab a narrow window, Graphs or a wide strip's tab
        // a wide one; the header sits straight in the workspace's grid, so its own box is the one there is)
        const g = (e.currentTarget.closest('.dock-group-header') as HTMLElement | null)?.getBoundingClientRect();
        const wide = id === 'graphs' || (g?.width ?? 0) > 600;
        const w = wide ? Math.min(960, innerWidth - 120) : Math.min(Math.max((g?.width ?? 300) + 60, 340), 520);
        const h = wide ? Math.min(560, innerHeight - 160) : Math.min(620, innerHeight - 160);
        const x = Math.min(Math.max(8, (g?.left ?? 80) + 24), innerWidth - w - 8);
        const y = Math.min(Math.max(48, (g?.top ?? 80) + 24), innerHeight - h - 40);
        popOut(id, { x, y, w, h });
        // (the group it leaves shuts, rather than keep a note where the tab was)
        minimise(zone);
      }}
    >
      <PictureInPicture2 size={14} />
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------- the windows

type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw' | 'move';
const EDGES: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

function FloatWindow({ id, at, z }: { id: string; at: FloatRect; z: number }) {
  const t = raw.get(id);
  const place = useFloat((s) => s.place), raise = useFloat((s) => s.raise), dockBack = useFloat((s) => s.dockBack);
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
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.px, dy = ev.clientY - start.py;
      let { x: nx, y: ny, w: nw, h: nh } = start;
      if (edge === 'move') { nx += dx; ny = Math.max(0, start.y + dy); } else {
        if (edge.includes('e')) nw = Math.max(MIN_W, start.w + dx);
        if (edge.includes('s')) nh = Math.max(MIN_H, start.h + dy);
        if (edge.includes('w')) { nw = Math.max(MIN_W, start.w - dx); nx = start.x + start.w - nw; }
        if (edge.includes('n')) { nh = Math.max(MIN_H, start.h - dy); ny = Math.max(0, start.y + start.h - nh); nh = start.y + start.h - ny; }
      }
      now = { x: nx, y: ny, w: nw, h: nh };
      el.style.left = `${nx}px`; el.style.top = `${ny}px`; el.style.width = `${nw}px`; el.style.height = `${nh}px`;
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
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
      <header className="dfw-head" onPointerDown={(e) => drag(e, 'move')} onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button')) dockBack(id); }}
        title="Drag to move; double-click to dock it back">
        <Icon name={t.icon} size={14} />
        <span className="dfw-title">{t.title}</span>
        <button type="button" className="dfw-btn" title={`Dock ${t.title} back`} aria-label={`Dock ${t.title} back`} onClick={() => dockBack(id)}>
          <PanelBottomOpen size={15} />
        </button>
      </header>
      <SlotHost id={id} className="dfw-body dock-group-body su-thin" />
      {EDGES.map((d) => <div key={d} className={`dfw-edge dfw-${d}`} onPointerDown={(e) => drag(e, d)} />)}
    </div>
  );
}

/** the tabs popped out, each in its window (App.tsx, with the docks) */
export function FloatingDockWindows() {
  const wins = useFloat((s) => s.wins), order = useFloat((s) => s.order);
  // (in a steady order, their stacking by z: raising one moves no element, so nothing in it is disturbed)
  return <>{Object.keys(wins).sort().map((id) => <FloatWindow key={id} id={id} at={wins[id]} z={Math.max(0, order.indexOf(id))} />)}</>;
}
