// The editor's entry, its own chunk: main.ts loads it once the city is flyable. It mounts Clay's UI (copied from
// flight-sim's src/sculptor, src/vendor) round the game's canvas: the status bar always, the toolbar, docks,
// Layers and Properties while editing (T). `__accra.editor` opens and closes it for scripts.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@sculptor/App';
import { installDevPerformanceBufferTrim } from '@sculptor/devPerformanceBuffer';
import { useEditor } from '@sculptor/state/store';
import { perfStats } from '@sculptor/viewport/perf';
import { setGame, type EditorGame } from './game';
import { setHost, type EditorHost } from './host';
import { registerAccraIcons } from './icons';
import { frameTick } from './frame';
import { CreditsModal } from './ui/Credits';
import { GraphsDoc } from './ui/GraphEditor';
import { EngineUi, startEngineUi } from './engine';
import { ModelEditorHost } from './model/ModelEditor';
import { ReloadVeil } from './reloadCanvas';
import { PrefabBar } from './panels/prefab';
import { InspectBar } from './inspect';
import { installWhiteBox } from './whitebox';
import { useTools } from './tools';
import { snapshot } from './actions';
import { startAccent } from './frame/accent';
import { menuNow, startAppMenu } from './frame/appMenu';
import { startMotion } from './frame/motion';
import { roadIndex } from './roadEdit';
import { feelSliders, setFeel } from '../platform/haptics';
import { useFrame } from './frame/prefs';
import { readResume, writeLeft, writeResume } from '../core/resume';
import type { ToolId } from '@sculptor/core/types';
import '@sculptor/styles.css';
import '@sculptor/ui/hierarchy.css';
import './editor.css';

interface Api { editor?: { setOpen(on: boolean): Promise<void>; open: boolean; store?: unknown; tools?: unknown; host?: EditorHost; snapshot?: () => string; roads?: unknown; menus?: unknown } }

/** `on`: what it is open on, its rows and tools (src/editor/game.ts); `editing`: open from the start */
export function boot(host: EditorHost, api: Api, on: EditorGame, editing = false): void {
  setHost(host);
  setGame(on);
  registerAccraIcons();
  // React 19's dev Performance Tracks emit a `performance.measure()` per render, and nothing drains that buffer (Clay
  // measured it running out of memory): trimmed here as in Clay's main.tsx. A no-op in production.
  installDevPerformanceBufferTrim();
  installWhiteBox();
  startMotion();
  startAccent();
  startEngineUi();
  host.setFrameHook((dt) => {
    perfStats.renders++;
    frameTick(dt);
  });
  const root = document.getElementById('ui');
  if (!root) throw new Error('editor: no #ui');
  createRoot(root).render(
    <StrictMode>
      <App />
      <CreditsModal />
      {on.Windows && <on.Windows />}
      <GraphsDoc />
      <EngineUi />
      <ModelEditorHost />
      <ReloadVeil />
      <InspectBar />
      <PrefabBar />
    </StrictMode>,
  );
  api.editor = {
    /** the scene graph and the editor's state, for scripted checks (tools/editor/check.mjs) */
    store: useEditor,
    /** the game's own tool settings (src/editor/tools.ts: the armed building kind, white box…) */
    tools: useTools,
    host,
    /** the world edits as Save would write them (nothing is written) */
    snapshot,
    /** the desktop apps' menus as the editor fills them (src/editor/frame/appMenu.ts) */
    menus: menuNow,
    /** the editor's road index (src/roads/roadIndex.ts) */
    roads: roadIndex,
    get open() { return useEditor.getState().editing; },
    async setOpen(on: boolean) {
      useEditor.getState().setEditing(on);
      // let React lay the docks out and the canvas take its new size before the caller measures anything
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    },
  };
  // a page reloaded while editing opens editing again, with the tool it had (main.ts put the camera back where it was);
  // as the page goes, what to come back to is kept (src/core/resume.ts)
  const resume = readResume();
  if (editing) useEditor.getState().setEditing(true);
  if (resume) {
    const s = useEditor.getState();
    s.setEditing(true);
    if (resume.tool) s.setTool(resume.tool as ToolId);
  }
  startAppMenu();
  setFeel(useFrame.getState().feel);
  useFrame.subscribe((s) => setFeel(s.feel));
  feelSliders();
  const view = () => { const p = host.camera.position; return { x: p.x, y: p.y, z: p.z, yaw: host.cam.yaw, pitch: host.cam.pitch }; };
  const keep = () => {
    const s = useEditor.getState(), pose = view();
    if (s.editing) writeLeft(pose);
    writeResume(s.editing ? { pose, tool: s.activeTool, at: Date.now() } : null);
  };
  // (the view as one leaves the editor for the game, which takes the camera: a page closed in play opens there)
  useEditor.subscribe((s, was) => { if (was.editing && !s.editing) writeLeft(view()); });
  addEventListener('pagehide', keep);
  addEventListener('beforeunload', keep);
}
