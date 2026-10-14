/**
 * A side's tab rail: a full-height icon strip pinned to the *outer* edge of the
 * window, split into a top cluster and a bottom cluster.
 *
 * The outer edge is the change. The old right dock put its rail on the inner
 * side, against the viewport, with the panel outboard of it — which meant the
 * two docks were mirror images of each other in a way that read as an accident,
 * and the rail moved every time the dock was resized. Both rails now sit at the
 * window edge and stay there: fixed furniture, with the panels inboard.
 *
 * Which cluster a tab is in *is* which zone owns it, so the rail is also the
 * only place a tab can be moved. Dragging an icon from one cluster to another
 * moves its panel between zones — including from a side column to the bottom
 * strip, which is the whole reason the panels had to become responsive.
 *
 * ## Why HTML5 drag and drop rather than pointer events
 *
 * The dock resizers use raw pointer capture, deliberately, because a resize is a
 * high-frequency drag against a WebGL canvas and must not go through React. A
 * tab move is the opposite: one discrete outcome per gesture, no per-frame work,
 * and it wants the platform's drag affordances (the cursor, the drag image, the
 * escape-to-cancel) for free. Those are what `draggable` gives.
 */
import { useMemo, useState } from 'react';
import {
  railTabs,
  zoneOf,
  ZONE_ENDS,
  type DockZone,
  type ZoneEnd,
} from '@sculptor/state/dockZones';
import { useDockZones } from '@sculptor/state/dockStore';
import type { DockSide } from '@sculptor/state/dockLayout';
import { dockTabIndex } from './dockTabs';
import { Icon } from './icons';

/**
 * A private mime type, so a drag from somewhere else in the editor — a Layers
 * row, a GLB from the desktop — cannot be mistaken for a tab and land a panel
 * in a rail. `text/plain` is set alongside only because Firefox will not start
 * a drag without it.
 */
const TAB_MIME = 'application/x-sculptor-dock-tab';

function readTabId(dataTransfer: DataTransfer): string | null {
  return dataTransfer.getData(TAB_MIME) || null;
}

interface ClusterProps {
  readonly zone: DockZone;
  readonly end: ZoneEnd;
}

function RailCluster({ zone, end }: ClusterProps) {
  const zones = useDockZones((s) => s.zones);
  const toggle = useDockZones((s) => s.toggleTab);
  const move = useDockZones((s) => s.moveTab);
  const tabs = useMemo(() => dockTabIndex(), []);
  /** Where the drop indicator sits: an index, or `null` for "not over me". */
  const [dropAt, setDropAt] = useState<number | null>(null);

  const entries = railTabs(zones, zone);

  const accept = (event: React.DragEvent, index: number) => {
    if (!event.dataTransfer.types.includes(TAB_MIME)) return;
    // Without preventDefault on dragover the browser refuses the drop outright.
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    event.stopPropagation();
    setDropAt(index);
  };

  const drop = (event: React.DragEvent, index: number) => {
    const tabId = readTabId(event.dataTransfer);
    setDropAt(null);
    if (tabId === null) return;
    event.preventDefault();
    event.stopPropagation();
    move(tabId, zone, index);
  };

  return (
    <div
      className={`dock-rail-cluster dock-rail-cluster-${end}`}
      data-drop-active={dropAt !== null ? 'true' : undefined}
      // The cluster itself is the append target — dropping on the empty run of
      // rail below the last icon puts the tab at the end, which is also the only
      // way to drop into a cluster that has no icons to aim at yet.
      onDragOver={(event) => accept(event, entries.length)}
      onDragLeave={() => setDropAt(null)}
      onDrop={(event) => drop(event, entries.length)}
    >
      {entries.map(({ id, active }, index) => {
        const tab = tabs.get(id);
        if (!tab) return null;
        return (
          <button
            key={id}
            type="button"
            className={`dock-rail-tab ${active ? 'dock-rail-tab-active' : ''}`}
            data-drop-before={dropAt === index ? 'true' : undefined}
            title={tab.title}
            aria-label={tab.title}
            aria-pressed={active}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData(TAB_MIME, id);
              event.dataTransfer.setData('text/plain', tab.title);
              event.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(event) => accept(event, index)}
            onDrop={(event) => drop(event, index)}
            onClick={() => toggle(zone, id)}
          >
            <Icon name={tab.icon} size={17} />
          </button>
        );
      })}
    </div>
  );
}

export interface DockRailProps {
  readonly side: DockSide;
}

export default function DockRail({ side }: DockRailProps) {
  return (
    <nav className={`dock-rail dock-rail-${side}`} aria-label={`${side} dock tabs`}>
      <RailCluster zone={zoneOf(side, ZONE_ENDS.TOP)} end={ZONE_ENDS.TOP} />
      <RailCluster zone={zoneOf(side, ZONE_ENDS.BOTTOM)} end={ZONE_ENDS.BOTTOM} />
    </nav>
  );
}
