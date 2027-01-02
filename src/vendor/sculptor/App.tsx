// Accra Flight (src/editor): copied from flight-sim's src/sculptor/App.tsx. The viewport is the game's own canvas
// (src/editor/GameViewport.tsx) rather than Clay's R3F one, Clay's world menu is gone (the game's world is its data),
// and the chrome shows only while editing: in play mode the page is the game and the status bar. The frame round the
// view is the game's own since 26 Dec 2026 (src/editor/frame: the top bar, the toolbox over the view, the list's pane,
// the dock's one side, Assets, Sounds, Settings; the drawing: docs/research/surfaces-editor/page/editor.html).
import { useEffect, useState, type CSSProperties } from 'react';
import { registry } from '@sculptor/core/moduleRegistry';
import { bootstrapScene, installHotkeys } from '@sculptor/state/bootstrap';
import { useEditor } from '@sculptor/state/store';
import { useModel } from '../../editor/model/doc';
import ToolOptions from '@sculptor/ui/ToolOptions';
import StatusBar from '@sculptor/ui/StatusBar';
import { ContextMenuHost } from '@sculptor/ui/ContextMenu';
import { dockIds, dockTabIndex } from '@sculptor/ui/dockTabs';
import { dockTabForTool } from '@sculptor/ui/toolDockTab';
import { useDockLayout } from '@sculptor/state/dockLayout';
import GameViewport from '../../editor/GameViewport';
import { registerGame } from '../../editor/modules';
import { placeAsset } from '../../editor/modules/assets';
// (Accra Flight, Kobina 12 Dec 2026: dock tabs popped out into windows, src/editor/ui/dockFloat.tsx)
import { FloatingDockWindows, TabPortals, showTab, useBarOn } from '../../editor/ui/dockFloat';
import { useDock } from '../../editor/frame/dock';
import { DockPanels, DockRail, ListPane, dockVars } from '../../editor/frame/DockSide';
import { CITY, useDocs } from '../../editor/frame/docs';
import { Find } from '../../editor/frame/Find';
import { registerFrameIcons } from '../../editor/frame/icons';
import { QuickMenuHost } from '../../editor/ui/QuickMenu';
import { installKeys } from '../../editor/frame/keys';
import { useFrame } from '../../editor/frame/prefs';
import { Settings } from '../../editor/frame/Settings';
import { CameraBar, Toolbox } from '../../editor/frame/Toolbox';
import { TopBar } from '../../editor/frame/TopBar';
import { LowPane, WideWindow } from '../../editor/frame/Wide';
import '../../editor/frame/font.css';
import '../../editor/frame/frame.css';
import '../../editor/frame/props.css';
import '../../editor/frame/menus.css';
import '../../editor/frame/docparts.css';
import '../../editor/frame/browse.css';
import '../../editor/frame/windows.css';

/** (Accra Flight: whether what is dragged over the view has a place to stand there, and when that was last looked at) */
const stand = { at: 0, on: false };

export default function App() {
  const [ready, setReady] = useState(false);
  const activeTool = useEditor((s) => s.activeTool);

  const widths = useDockLayout((s) => s.widths);
  const list = useFrame((s) => s.list), size = useFrame((s) => s.size), calm = useFrame((s) => s.calm);

  const editing = useEditor((s) => s.editing), bar = useBarOn();

  useEffect(() => {
    registerGame();
    bootstrapScene();
    registerFrameIcons();
    installKeys();
    installHotkeys();
    dockTabIndex();
    setReady(true);
  }, []);

  // Only once the modules are in can the layout be made good: "which tabs exist" is what that needs, and it is the
  // registry that knows. The list is one of them only where Settings puts it in the dock.
  useEffect(() => { if (ready) useDock.getState().install(dockIds(list)); }, [ready, list]);

  /**
   * Activating a tool brings its own panel on screen, whichever group or window
   * the author keeps it in; one that was dismissed stays dismissed.
   */
  useEffect(() => {
    if (!ready) return;
    const tab = dockTabForTool(activeTool, registry.all());
    if (tab) showTab(tab, true);
  }, [activeTool, ready]);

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
  const modelOpen = useModel((m) => m.open !== null), modelWorld = useModel((m) => m.open?.where === 'world'), front = useDocs((d) => d.front);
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
    // (unless Settings says not to)
    if (registry.propertiesFor(entity.kind) && useFrame.getState().openOnPick) showTab('inspector', true);
  }, [primaryId, ready]);

  if (!ready) return null;
  // (Accra Flight, Kobina 19 Nov 2026: while a model is open in the model editor, whose window covers the editor, the
  // main editor's toolbox, options and docks are not kept mounted; under any other document they are as they were)
  const chrome = editing && !(modelOpen && front === 'model'), covered = front !== CITY;
  // (a model edited where it stands: the game's view under it takes the pointer)
  const inGame = front === 'model' && modelWorld;

  return (
    <div className={`editor clay ${editing ? 'editing' : 'playing'} ${calm ? 'fr-calm' : ''}`} style={{ '--fr-tl': `${size}px` } as CSSProperties}>
      {editing && <TopBar />}
      {chrome && bar && <ToolOptions />}
      {/* Every pane's width rides as a CSS custom property rather than as a
          width on each element: a resize drag then only has to touch this one
          node, which is what keeps it off React's render path entirely. */}
      <div className="workspace" data-kit="city" inert={editing && covered && !inGame} style={dockVars(widths)}>
        {chrome && <ListPane />}
        {/* (Accra Flight: the canvas fills this box and takes its cursor per tool from CSS, src/editor/editor.css:
            Clay baked its tool glyphs into cursors with renderToStaticMarkup, a render inside this one) */}
        <main
          className="viewport-host"
          onDragOver={(e) => {
            e.preventDefault();
            // (Accra Flight: taken only where there is something to stand on, which the cursor and the finger are told. Looked for ten times a second)
            const now = performance.now();
            if (now - stand.at > 100) { stand.at = now; stand.on = !!(window as any).__gwmPick?.(e.clientX, e.clientY); }
            e.dataTransfer.dropEffect = stand.on ? 'copy' : 'none';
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
          {chrome && <Toolbox />}
          {chrome && <CameraBar />}
        </main>
        {chrome && <DockPanels />}
        {chrome && <DockRail />}
        {chrome && <LowPane />}
      </div>
      {/* (Accra Flight: the tabs popped out, then every tab showing drawn into its own element, last, so the docks and
          the windows have put those elements in the page before what is drawn there measures itself) */}
      {chrome && !covered && <FloatingDockWindows />}
      {chrome && !covered && <WideWindow />}
      {editing && <Settings />}
      {chrome && !covered && <Find />}
      {chrome && <TabPortals />}
      <StatusBar />
      <ContextMenuHost />
      <QuickMenuHost />
    </div>
  );
}
