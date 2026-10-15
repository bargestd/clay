// The editor's entry, its own chunk: main.ts loads it once the city is flyable. It mounts Clay's UI (copied from
// flight-sim's src/sculptor, src/editor/vendor) round the game's canvas: the status bar always, the toolbar, docks,
// Layers and Properties while editing (T). `__accra.editor` opens and closes it for scripts.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@sculptor/App';
import { installDevPerformanceBufferTrim } from '@sculptor/devPerformanceBuffer';
import { useEditor } from '@sculptor/state/store';
import { perfStats } from '@sculptor/viewport/perf';
import { setHost, type EditorHost } from './host';
import { registerAccraIcons } from './icons';
import { frameTick } from './frame';
import { BlocksModal } from './ui/BlocksModal';
import { CreditsModal } from './ui/Credits';
import { installWhiteBox } from './whitebox';
import { useTools } from './tools';
import { snapshot } from './actions';
import { roadIndex } from './modules/cityRoads';
import '@sculptor/styles.css';
import '@sculptor/ui/hierarchy.css';
import './editor.css';

interface Api { editor?: { setOpen(on: boolean): Promise<void>; open: boolean; store?: unknown; tools?: unknown; host?: EditorHost; snapshot?: () => string; roads?: unknown } }

export function boot(host: EditorHost, api: Api): void {
  setHost(host);
  registerAccraIcons();
  // React 19's dev Performance Tracks emit a `performance.measure()` per render, and nothing drains that buffer (Clay
  // measured it running out of memory): trimmed here as in Clay's main.tsx. A no-op in production.
  installDevPerformanceBufferTrim();
  installWhiteBox();
  host.setFrameHook((dt) => {
    perfStats.renders++;
    frameTick(dt);
  });
  const root = document.getElementById('ui');
  if (!root) throw new Error('editor: no #ui');
  createRoot(root).render(
    <StrictMode>
      <App />
      <BlocksModal />
      <CreditsModal />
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
    /** the editor's road index (src/editor/roadIndex.ts) */
    roads: roadIndex,
    get open() { return useEditor.getState().editing; },
    async setOpen(on: boolean) {
      useEditor.getState().setEditing(on);
      // let React lay the docks out and the canvas take its new size before the caller measures anything
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    },
  };
}
