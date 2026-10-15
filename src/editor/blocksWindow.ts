// Opening and closing the Blocks window (src/editor/ui/BlocksModal.tsx): G (or K, or the status bar's Blocks). The
// Blocks tool is armed while it is open, and closing it gives back the tool (or camera mode) that was in hand before
// (Kobina, 15 Oct 2026: closing it used to leave the grid tool and its cursor behind). The window's "pick in the
// view" closes it and keeps the Blocks tool instead.
import { useEditor } from '@sculptor/state/store';
import type { ToolId } from '@sculptor/core/types';
import { useTools } from './tools';

type Before = { tool: ToolId; nav: boolean; camera: 'orbit' | 'fly' | 'pan' };
let before: Before | null = null;

export function openBlocks(): void {
  const s = useEditor.getState(), t = useTools.getState();
  if (t.blocksOpen) return;
  before = { tool: s.activeTool, nav: s.navMode, camera: s.cameraMode };
  s.setTool('blocks');
  t.set({ blocksOpen: true });
}

/** close it; `keepTool` keeps the Blocks tool armed, for picking blocks in the view */
export function closeBlocks(keepTool = false): void {
  if (!useTools.getState().blocksOpen) return;
  useTools.getState().set({ blocksOpen: false });
  const b = before, s = useEditor.getState();
  before = null;
  if (keepTool || !b) return;
  if (b.nav) s.setCameraMode(b.camera);
  else s.setTool(b.tool);
}

export function toggleBlocks(): void {
  if (useTools.getState().blocksOpen) closeBlocks();
  else openBlocks();
}
