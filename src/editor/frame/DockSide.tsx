// The dock: the panels on the right, one over the other, and the rail of their tabs on the outer edge, and the same on the left where
// a window asks for both (`rails`); and the list's
// own pane on the left (Kobina, 26 Dec 2026). A click on a tab shows or minimises it; a drag moves it along the rail, to
// another group or a new one, or out into a window; the line between two panels sizes them, a double-click evens them.
import { useContext, useRef, type CSSProperties, type ReactNode, type PointerEvent as RPointerEvent } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { DockResizer } from '@sculptor/ui/DockResizer';
import { DOCK_SIDES, useDockLayout } from '@sculptor/state/dockLayout';
import { DockMenuButton, KitCtx, cityKit, PopOutButton, SlotHost, dockHeadMenu, menuAt, dockSections, openDockMenu, popOutTab, tabInfo, type DockKit } from '../ui/dockFloat';
import { tipAttrs } from '../ui/ToolTip';
import { MAX_GROUPS, newOn, onSide, type Group, type Side } from './dock';
import { carryTab, type Drop } from './dockDrag';
import { setFrame, useFrame, useOpenNow } from './prefs';
import { keyOf, shown } from './keys';

const land = (id: string, kit: DockKit) => (to: Drop | null, at: { x: number; y: number }) => {
  if (to) kit.useDock.getState().move(id, to.group, to.before); else popOutTab(id, null, at, kit);
};

function Panel({ g, id }: { g: Group; id: string }) {
  const kit = useContext(KitCtx), t = tabInfo(id, kit), shut = kit.useDock((s) => s.shut);
  return (
    <section className="fr-dg" data-dock-group={g.id} style={{ flexGrow: g.share }} aria-label={t.title}>
      <header className="dock-group-header" onContextMenu={dockHeadMenu(id, g.id, kit)} onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button')) shut(g.id); }}
        onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('button')) carryTab(e, id, t.title, land(id, kit)); }}
        title="Double-click to minimise; drag to another group, or out into a window; right-click for its menu">
        <Icon name={t.icon} size={14} />
        <h2 className="dock-group-title">{t.title}{!!t.count && <small>{t.count}</small>}</h2>
        <span className="dock-group-actions">
          {t.acts}
          {/* (with buttons of its own, this one is in the menu beside it) */}
          {!t.acts && <PopOutButton id={id} title={t.title} />}
          <button type="button" className="dock-group-action" title={`Minimise ${t.title}`} aria-label={`Minimise ${t.title}`} onClick={() => shut(g.id)}><Icon name="g:min" size={14} /></button>
          <DockMenuButton id={id} group={g.id} title={t.title} />
        </span>
      </header>
      <SlotHost id={id} className="dock-group-body su-thin" />
    </section>
  );
}

/** the line between two panels */
function Split({ a, b }: { a: Group; b: Group }) {
  const ref = useRef<HTMLDivElement>(null), dock = useContext(KitCtx).useDock;
  const drag = (e: RPointerEvent<HTMLDivElement>) => {
    const el = ref.current, up = el?.previousElementSibling as HTMLElement | null, dn = el?.nextElementSibling as HTMLElement | null;
    if (e.button !== 0 || !el || !up || !dn) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const h0 = up.offsetHeight, sum = h0 + dn.offsetHeight, share = a.share + b.share, y0 = e.clientY;
    let s = a.share;
    const move = (ev: PointerEvent) => {
      const h = Math.max(90, Math.min(sum - 90, h0 + ev.clientY - y0));
      s = (h / sum) * share;
      up.style.flexGrow = String(s); dn.style.flexGrow = String(share - s);
    };
    const end = () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end);
      dock.getState().shares({ [a.id]: s, [b.id]: share - s });
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  };
  return <div ref={ref} className="fr-spl" role="separator" aria-orientation="horizontal" onPointerDown={drag} onDoubleClick={() => dock.getState().shares({ [a.id]: 1, [b.id]: 1 })} title="Drag to size; double-click for equal heights" />;
}

export function DockPanels({ side = 'right' }: { side?: Side }) {
  const kit = useContext(KitCtx), groups = onSide(kit.useDock((s) => s.groups), side), wins = kit.useFloat((s) => s.wins), lows = kit.useLow((s) => s.at);
  const width = useDockLayout((s) => s.widths[side]), setWidth = useDockLayout((s) => s.setWidth), reset = useDockLayout((s) => s.resetWidth);
  const open = groups.filter((g) => g.active && !wins[g.active] && !lows[g.active]);
  if (!open.length) return null;
  return (
    <aside className={side === 'left' ? 'left-dock fr-ld' : 'right-dock'}>
      <DockResizer side={side === 'left' ? DOCK_SIDES.LEFT : DOCK_SIDES.RIGHT} width={width} onCommit={setWidth} onReset={reset} />
      {open.map((g, i) => [i > 0 && <Split key={`s${g.id}`} a={open[i - 1]} b={g} />, <Panel key={g.id} g={g} id={g.active!} />])}
    </aside>
  );
}

export function DockRail({ side = 'right' }: { side?: Side }) {
  const kit = useContext(KitCtx), groups = onSide(kit.useDock((s) => s.groups), side), wins = kit.useFloat((s) => s.wins), lows = kit.useLow((s) => s.at);
  // (one along the bottom is not on the rail, as one in a window is not)
  const low = useOpenNow((s) => (kit === cityKit ? s.low : null));
  return (
    <nav className={`fr-rail ${side === 'left' ? 'left' : ''}`} aria-label={kit.rails === 'both' ? `Dock tabs on the ${side}` : 'Dock tabs'} onContextMenu={(e) => { if (!(e.target as HTMLElement).closest('button')) { e.preventDefault(); menuAt([dockSections(kit)], { x: e.clientX, y: e.clientY }); } }}>
      {groups.map((g) => {
        const tabs = g.tabs.filter((t) => !wins[t] && !lows[t] && t !== low);
        return (
          <div key={g.id} className={`fr-cl ${tabs.length ? '' : 'mt'}`} data-dock-group={g.id} title={tabs.length ? undefined : 'An empty group: drop a tab here'}>
            {tabs.map((id) => {
              const t = tabInfo(id, kit), on = g.active === id;
              return (
                <button key={id} type="button" className={`fr-tl ${on ? 'on' : ''}`} data-dock-tab={id} aria-pressed={on}
                  {...tipAttrs({ name: t.title, side: side === 'left' ? 'right' : 'left' })}
                  onPointerDown={(e) => carryTab(e, id, t.title, land(id, kit), () => kit.useDock.getState().toggle(id))}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); kit.useDock.getState().toggle(id); } }}
                  onContextMenu={(e) => { e.preventDefault(); openDockMenu(id, { x: e.clientX, y: e.clientY }, g.id, kit); }}>
                  <Icon name={t.icon} />
                </button>
              );
            })}
          </div>
        );
      })}
      {groups.length < MAX_GROUPS && <div className="fr-cl plus" data-dock-group={newOn(side)} aria-hidden="true"><Icon name="plus" size={14} /></div>}
    </nav>
  );
}

/** the list (a model's objects, the vehicles…), in a pane of its own (Settings can make it a tab of the dock instead); `acts` are its own
 *  buttons, in its head. With no title it is the city's, whose head is its row of tabs (SceneList.tsx) */
export function ListPane({ title, acts, count }: { title?: string; acts?: ReactNode; count?: ReactNode }) {
  const on = useFrame((s) => s.list === 'left' && s.listOpen);
  const width = useDockLayout((s) => s.widths.left), setWidth = useDockLayout((s) => s.setWidth), reset = useDockLayout((s) => s.resetWidth);
  if (!on) return null;
  const hide = () => setFrame({ listOpen: false });
  return (
    <aside className="left-dock fr-list" aria-label={title ?? 'The list'}>
      {title && <header onDoubleClick={hide} title={`Double-click to hide the list${keyOf('list') ? ` (${shown(keyOf('list'))})` : ''}`}><h2>{title}{count}</h2>{acts}</header>}
      <SlotHost id="layers" className="dock-group-body su-thin" />
      <DockResizer side={DOCK_SIDES.LEFT} width={width} onCommit={setWidth} onReset={reset} />
    </aside>
  );
}
/** the sizes the panes read, as custom properties on the workspace (a resize touches that one element) */
export const dockVars = (w: { left: number; right: number }): CSSProperties => ({ '--dock-w-left': `${w.left}px`, '--dock-w-right': `${w.right}px` } as CSSProperties);
