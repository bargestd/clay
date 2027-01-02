// The engine's windows, all of them: mounted beside the editor (src/editor/boot.tsx).
import { useEditor } from '@sculptor/state/store';
import { addDebugSection } from '../extensions';
import { FaultsDoc } from './Faults';
import { KeepChanges, registerPlayMenu } from './Play';
import { PanelsDoc } from './Panels';
import { ShapesDebug } from './Shapes';
import { TablesDoc } from './Tables';
import { HelpDoc } from '../help/Help';
import { PluginsDoc } from '../plugins/Plugins';
import { ScriptsDoc } from '../scripts/Scripts';
import { withGame } from '../scripts/play';
import { startUnsaved, UnsavedWindows } from '../unsaved';

let made = false;
export function startEngineUi(): void {
  if (made) return;
  made = true;
  addDebugSection({ order: 5, title: 'Physics shapes', Component: ShapesDebug });
  registerPlayMenu();
  startUnsaved();
  withGame();
  // (the editor opened over a game being played: the mouse is let go of)
  useEditor.subscribe((n, o) => { if (n.editing && !o.editing && document.pointerLockElement) document.exitPointerLock(); });
}
export const EngineUi = () => <><TablesDoc /><ScriptsDoc /><PluginsDoc /><HelpDoc /><PanelsDoc /><FaultsDoc /><KeepChanges /><UnsavedWindows /></>;
