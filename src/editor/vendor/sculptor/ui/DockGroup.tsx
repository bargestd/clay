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
import { dockTabIndex } from './dockTabs';
import { Icon } from './icons';

export interface DockGroupProps {
  readonly zone: DockZone;
}

export default function DockGroup({ zone }: DockGroupProps) {
  const zones = useDockZones((s) => s.zones);
  const minimise = useDockZones((s) => s.minimiseZone);
  const tabs = useMemo(() => dockTabIndex(), []);

  if (!isZoneOpen(zones, zone)) return null;
  const activeId = zones[zone].activeId!;
  const tab = tabs.get(activeId);
  if (!tab) return null;

  const Panel = tab.Component;
  const end = zoneEnd(zone);
  // The glyph says which way the panel goes when it shuts: a column folds back
  // to its own edge, a strip drops to the floor.
  const minimiseIcon =
    end === ZONE_ENDS.BOTTOM
      ? 'chevronDown'
      : zoneSide(zone) === DOCK_SIDES.LEFT
        ? 'panelLeftClose'
        : 'panelRightClose';

  return (
    <section className={`dock-group dock-group-${end}`} aria-label={tab.title}>
      <header className="dock-group-header">
        <Icon name={tab.icon} size={14} />
        <span className="dock-group-title">{tab.title}</span>
        {/* Quiet until the group is pointed at or focused — see the note above. */}
        <div className="dock-group-actions">
          <button
            type="button"
            className="dock-group-action"
            title={`Minimise ${tab.title}`}
            aria-label={`Minimise ${tab.title}`}
            onClick={() => minimise(zone)}
          >
            <Icon name={minimiseIcon} size={15} />
          </button>
        </div>
      </header>
      {/* The panel's container root. Everything about how a panel reflows keys
          off this element's inline size, so it — not the group, and not the
          header — is what carries `container-type` (see styles.css). */}
      <div className="dock-group-body su-thin">
        <Panel />
      </div>
    </section>
  );
}
