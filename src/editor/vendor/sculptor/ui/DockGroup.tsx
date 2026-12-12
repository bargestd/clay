/**
 * One tab group: a header naming whatever tab is showing, and that tab's panel.
 *
 * There is exactly one header per *group* now, not per dock. The right dock used
 * to have a single header that doubled as the whole dock's chrome, and the left
 * dock's header was hard-wired to the word "Layers"; neither survives a model
 * where a side has two groups and either may hold any panel. So the header is
 * the group's, it names the active tab, and the control that shuts it minimises
 * that group alone.
 *
 * ## Why the actions hide until you point at the group
 *
 * A four-zone layout can have four headers on screen at once. Four permanently
 * visible button clusters is four times the chrome competing with the content
 * they frame, for controls that are used rarely and always deliberately. They
 * come back on hover *and* on `:focus-within`, so the keyboard can still reach
 * them — a hover-only reveal would make minimise unreachable without a mouse.
 */
import { useMemo } from 'react';
import {
  isZoneOpen,
  zoneEnd,
  zoneSide,
  ZONE_ENDS,
  type DockZone,
} from '@sculptor/state/dockZones';
import { DOCK_SIDES } from '@sculptor/state/dockLayout';
import { useDockZones } from '@sculptor/state/dockStore';
import { dockTabIndex, type DockTab } from './dockTabs';
import { Icon } from './icons';
// Accra Flight (Kobina, 12 Dec 2026): any tab pops out into a window of its own
import { DockMenuButton, PopOutButton, dockHeadMenu } from '../../../ui/dockFloat';

export interface DockGroupProps {
  readonly zone: DockZone;
  /**
   * (Accra Flight) Leave the header out: the side columns' groups have theirs in
   * a row of its own over the rail and the pane (`DockGroupHeader`, App.tsx).
   */
  readonly headless?: boolean;
}

/** The glyph says which way the panel goes when it shuts: a column folds back
 *  to its own edge, a strip drops to the floor. */
function minimiseIconFor(zone: DockZone): string {
  if (zoneEnd(zone) === ZONE_ENDS.BOTTOM) return 'chevronDown';
  return zoneSide(zone) === DOCK_SIDES.LEFT ? 'panelLeftClose' : 'panelRightClose';
}

/** What a header holds: the tab's glyph and name, and the control that shuts the group. */
function HeaderContent({ zone, tab }: { readonly zone: DockZone; readonly tab: DockTab }) {
  const minimise = useDockZones((s) => s.minimiseZone);
  return (
    <>
      <Icon name={tab.icon} size={14} />
      <span className="dock-group-title">{tab.title}</span>
      {/* (Accra Flight: always shown, Kobina 12 Dec 2026; see styles.css) */}
      <div className="dock-group-actions">
        <PopOutButton id={tab.id} zone={zone} title={tab.title} />
        <button
          type="button"
          className="dock-group-action"
          title={`Minimise ${tab.title}`}
          aria-label={`Minimise ${tab.title}`}
          onClick={() => minimise(zone)}
        >
          <Icon name={minimiseIconFor(zone)} size={15} />
        </button>
        {/* (Accra Flight, Kobina 12 Dec 2026: a menu for the tab and the docks, after minimise) */}
        <DockMenuButton id={tab.id} zone={zone} title={tab.title} />
      </div>
    </>
  );
}

/**
 * (Accra Flight) A side column's group header, as a row of its own over that
 * side's tab rail and the pane (Kobina, 16 Oct 2026: "2 rows (contextual header
 * row, and a row containing the 2 columns like exists now, tab bar and tab
 * pane)"). It names the tab showing; with the group minimised it stays, empty
 * and as wide as the rail, so the rail under it does not move.
 */
export function DockGroupHeader({ zone }: { readonly zone: DockZone }) {
  const zones = useDockZones((s) => s.zones);
  const tabs = useMemo(() => dockTabIndex(), []);
  const tab = isZoneOpen(zones, zone) ? tabs.get(zones[zone].activeId!) : undefined;
  return (
    <header
      className={`dock-group-header dock-head dock-head-${zoneSide(zone)}`}
      data-collapsed={tab ? undefined : 'true'}
      aria-label={tab?.title}
      onContextMenu={tab ? dockHeadMenu(tab.id, zone) : undefined}
    >
      {tab && <HeaderContent zone={zone} tab={tab} />}
    </header>
  );
}

export default function DockGroup({ zone, headless = false }: DockGroupProps) {
  const zones = useDockZones((s) => s.zones);
  const tabs = useMemo(() => dockTabIndex(), []);

  if (!isZoneOpen(zones, zone)) return null;
  const activeId = zones[zone].activeId!;
  const tab = tabs.get(activeId);
  if (!tab) return null;

  const Panel = tab.Component;
  const end = zoneEnd(zone);

  return (
    <section className={`dock-group dock-group-${end}`} aria-label={tab.title}>
      {!headless && (
        <header className="dock-group-header" onContextMenu={dockHeadMenu(tab.id, zone)}>
          <HeaderContent zone={zone} tab={tab} />
        </header>
      )}
      {/* The panel's container root. Everything about how a panel reflows keys
          off this element's inline size, so it — not the group, and not the
          header — is what carries `container-type` (see styles.css). */}
      <div className="dock-group-body su-thin">
        <Panel />
      </div>
    </section>
  );
}
