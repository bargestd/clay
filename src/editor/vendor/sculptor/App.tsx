// Accra Flight (src/editor): copied from flight-sim's src/sculptor/App.tsx. The viewport is the game's own canvas
// (src/editor/GameViewport.tsx) rather than Clay's R3F one, Clay's world menu is gone (the game's world is its data),
// and the chrome shows only while editing: in play mode the page is the game and the status bar.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { registry } from '@sculptor/core/moduleRegistry';
import { bootstrapScene, installHotkeys } from '@sculptor/state/bootstrap';
import { useEditor } from '@sculptor/state/store';
import { useModel } from '../../model/doc';
import Toolbar from '@sculptor/ui/Toolbar';
import ToolOptions from '@sculptor/ui/ToolOptions';
import StatusBar from '@sculptor/ui/StatusBar';
import { ContextMenuHost } from '@sculptor/ui/ContextMenu';
import DockRail from '@sculptor/ui/DockRail';
import DockGroup, { DockGroupHeader } from '@sculptor/ui/DockGroup';
import { StripHeightResizer, StripSplitResizer } from '@sculptor/ui/StripResizer';
import { DockResizer } from '@sculptor/ui/DockResizer';
import { buildDockTabs, defaultZoneFor } from '@sculptor/ui/dockTabs';
import { dockTabForTool } from '@sculptor/ui/toolDockTab';
import { DOCK_SIDES, dockWidthVariable, useDockLayout } from '@sculptor/state/dockLayout';
import { useDockZones } from '@sculptor/state/dockStore';
import {
  bottomSplitVariable,
  DOCK_ZONES,
  openBottomZones,
  sideHasColumn,
  stripHeightVariable,
} from '@sculptor/state/dockZones';
import GameViewport from '../../GameViewport';
import { registerAccraModules } from '../../modules';
import { placeAsset } from '../../modules/assets';
// (Accra Flight, Kobina 12 Dec 2026: dock tabs popped out into windows, src/editor/ui/dockFloat.tsx)
import { FloatingDockWindows, TabPortals } from '../../ui/dockFloat';

export default function App() {
  const [ready, setReady] = useState(false);
  const activeTool = useEditor((s) => s.activeTool);

  const dockWidths = useDockLayout((s) => s.widths);
  const setDockWidth = useDockLayout((s) => s.setWidth);
  const resetDockWidth = useDockLayout((s) => s.resetWidth);

  const zones = useDockZones((s) => s.zones);
  const bottom = useDockZones((s) => s.bottom);
  const installZones = useDockZones((s) => s.install);
  const setBottomHeight = useDockZones((s) => s.setBottomHeight);
  const setBottomSplit = useDockZones((s) => s.setBottomSplit);
  const revealTab = useDockZones((s) => s.revealTab);

  const editing = useEditor((s) => s.editing);

  useEffect(() => {
    registerAccraModules();
    bootstrapScene();
    installHotkeys();
    // Only now can the layout be reconciled: "which tabs exist" is exactly what
    // reconciliation needs, and it is the registry that knows.
    installZones(buildDockTabs().map((tab) => tab.id), defaultZoneFor);
    setReady(true);
  }, [installZones]);

  /**
   * Activating a tool brings its own panel on screen, wherever the author has
   * dragged it to — including out of a minimised group. This used to live inside
   * the tool dock and could only switch tabs within itself; with four zones the
   * panel may be anywhere, so the lookup is the dock model's `revealTab`.
   */
  useEffect(() => {
    if (!ready) return;
    const tab = dockTabForTool(activeTool, registry.all());
    if (tab) revealTab(tab);
  }, [activeTool, ready, revealTab]);

  /**
   * …and so does selecting a thing. Clicking a lake should put the Water panel
   * in front of you, not leave you on whichever tab happened to be open.
   *
   * Keyed on the first selected id rather than the array, so re-selecting the
   * same object — which happens on every drag, every gizmo nudge and every
   * Layers re-render — does not re-reveal a tab the author may have just
   * navigated away from. A multi-selection follows its first member, which is
   * also the entity the options bar and the Inspector describe.
   */
  const modelOpen = useModel((m) => m.open !== null);
  const primaryId = useEditor((s) => s.selectedIds[0] ?? null);
  useEffect(() => {
    if (!ready || primaryId === null) return;
    /*
     * Read through `getState()`, NOT through a selector.
     *
     * This effect already refused to depend on `entities` — the comment below
     * says why, and it is right — but the component still *subscribed* to the
     * whole map to get it. `entities` is a fresh object on every scene edit, so
     * that subscription re-rendered **the entire editor** on every one: the
     * toolbar, the world menu, the tool options, every dock and every panel,
     * for a value this effect had already decided not to react to.
     *
     * Measured before the change: ~64 ms of long task per `updateEntity`, and a
     * gizmo drag is dozens of them — 10 long tasks totalling 640 ms from a
     * 24-step drag, still landing seconds after the gesture ended. A frame
     * itself is cheap (five seconds of continuous rendering produced no long
     * task at all), so this was the whole of "the app has become slow in many
     * places".
     *
     * A snapshot read has exactly the semantics wanted here: the latest value,
     * at the moment the selection changed, with no subscription.
     */
    const entity = useEditor.getState().entities[primaryId];
    if (!entity) return;
    // Accra Flight: every kind's properties are drawn by the Inspector, so selecting puts it in front
    if (registry.propertiesFor(entity.kind)) revealTab('inspector');
  }, [primaryId, ready, revealTab]);

  const bottomZones = useMemo(() => openBottomZones(zones), [zones]);
  const leftColumn = sideHasColumn(zones, DOCK_SIDES.LEFT);
  const rightColumn = sideHasColumn(zones, DOCK_SIDES.RIGHT);

  if (!ready) return null;
  // (Accra Flight, Kobina 19 Nov 2026: while a model is open in the model editor, whose window covers the editor, the
  // main editor's toolbox, options and docks are not kept mounted)
  const chrome = editing && !modelOpen;

  return (
    <div className={`editor clay ${editing ? 'editing' : 'playing'}`}>
      {chrome && <Toolbar />}
      {chrome && <ToolOptions />}
      {/* Every dock dimension rides as a CSS custom property rather than as a
          width on each element: a resize drag then only has to touch this one
          node, which is what keeps it off React's render path entirely. */}
      <div
        className="workspace"
        style={
          {
            [dockWidthVariable(DOCK_SIDES.LEFT)]: `${dockWidths.left}px`,
            [dockWidthVariable(DOCK_SIDES.RIGHT)]: `${dockWidths.right}px`,
            [stripHeightVariable()]: `${bottom.height}px`,
            [bottomSplitVariable()]: `${bottom.split}`,
          } as CSSProperties
        }
      >
        {/* (Accra Flight: one grid, styles.css, so that each side column's group header is a row of its own over
            that side's rail and pane, and stays, empty, while the group is minimised: Kobina, 16 Oct 2026) */}
        {chrome && <DockGroupHeader zone={DOCK_ZONES.LEFT_TOP} />}
        {chrome && <DockRail side={DOCK_SIDES.LEFT} />}
        {chrome && leftColumn && (
          <>
            <aside className="left-dock">
              <DockGroup zone={DOCK_ZONES.LEFT_TOP} headless />
            </aside>
            <DockResizer
              side={DOCK_SIDES.LEFT}
              width={dockWidths.left}
              onCommit={setDockWidth}
              onReset={resetDockWidth}
            />
          </>
        )}
        {/* (Accra Flight: the canvas fills this box and takes its cursor per tool from CSS, src/editor/editor.css:
            Clay baked its tool glyphs into cursors with renderToStaticMarkup, a render inside this one) */}
        <main
          className="viewport-host"
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
          }}
          onDrop={(e) => {
            e.preventDefault();
            const pick = (window as any).__gwmPick;
            const point = pick?.(e.clientX, e.clientY) ?? null;
            // (Accra Flight: no GLB import; the game places its own archetypes)
            const assetId = e.dataTransfer.getData('text/plain');
            if (assetId && point) placeAsset(assetId, point);
          }}
        >
          <GameViewport />
        </main>
        {chrome && rightColumn && (
          <>
            <DockResizer
              side={DOCK_SIDES.RIGHT}
              width={dockWidths.right}
              onCommit={setDockWidth}
              onReset={resetDockWidth}
            />
            <aside className="right-dock">
              <DockGroup zone={DOCK_ZONES.RIGHT_TOP} headless />
            </aside>
          </>
        )}
        {chrome && <DockGroupHeader zone={DOCK_ZONES.RIGHT_TOP} />}
        {chrome && <DockRail side={DOCK_SIDES.RIGHT} />}
        {/* The bottom strip spans the whole width between the two rails, the
            way IntelliJ opens the Terminal — not the width of one dock. With
            one zone showing it takes the lot; with two it splits. */}
        {chrome && bottomZones.length > 0 && (
          <>
            <StripHeightResizer height={bottom.height} onCommit={setBottomHeight} />
            <div className="dock-strip" data-zones={bottomZones.length}>
              {bottomZones.includes(DOCK_ZONES.LEFT_BOTTOM) && (
                <div className="dock-strip-pane dock-strip-pane-left">
                  <DockGroup zone={DOCK_ZONES.LEFT_BOTTOM} />
                </div>
              )}
              {bottomZones.length === 2 && (
                <StripSplitResizer split={bottom.split} onCommit={setBottomSplit} />
              )}
              {bottomZones.includes(DOCK_ZONES.RIGHT_BOTTOM) && (
                <div className="dock-strip-pane dock-strip-pane-right">
                  <DockGroup zone={DOCK_ZONES.RIGHT_BOTTOM} />
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {/* (Accra Flight: the tabs popped out, then every tab showing drawn into its own element, last, so the docks and
          the windows have put those elements in the page before what is drawn there measures itself) */}
      {chrome && <FloatingDockWindows />}
      {chrome && <TabPortals />}
      <StatusBar />
      <ContextMenuHost />
    </div>
  );
}
