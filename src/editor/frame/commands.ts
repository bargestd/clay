// What each action of the keymap (./keys.ts) does, in one place: the hotkeys, the Clay menu and Find any tool run these.
import { useEditor } from '@sculptor/state/store';
import type { ToolId } from '@sculptor/core/types';
import { saveAll } from '../actions';
import { closeBlocks, openBlocks } from '../blocksWindow';
import { game } from '../game';
import { refuse } from '../refuse';
import { toolBlocked } from '../toolAvailability';
import { useTools } from '../tools';
import { CITY, bringFront, frontDoc } from './docs';
import { BRUSH_MAX, BRUSH_MIN, stepDown, stepUp } from './brush';
import { openModal, openWide, toggleList, useOpenNow } from './prefs';
import { ADAM, added } from './tools';
import { useSoundView } from './soundView';
import { KINDS, baseOf, setKind } from './kinds';

/** arm a tool, or say why it cannot be; whether it was */
export function takeTool(id: string): boolean {
  const tool = baseOf(id), kinds = KINDS[tool];
  if (tool !== id && kinds) {
    // (a kind: the next one made is of it)
    const why = toolBlocked((kinds.act ? 'place.bridge' : tool) as ToolId);
    if (why) { refuse(`Not available here: ${why}`); return false; }
    setKind(tool, id.slice(tool.length + 1));
    if (kinds.act) { kinds.act(); return true; }
    id = tool;
  }
  if (id === ADAM) { game().adam?.(); return !!game().adam; }
  const s = useEditor.getState(), why = toolBlocked(id as ToolId);
  if (why) { refuse(`Not available here: ${why}`); return false; }
  s.setTool(id as ToolId);
  return true;
}
const clamp = (v: number) => Math.max(BRUSH_MIN, Math.min(BRUSH_MAX, v));

const RUN: Record<string, () => void> = {
  save: () => { void saveAll(); },
  undo: () => useEditor.getState().undo(),
  redo: () => useEditor.getState().redo(),
  duplicate: () => { const s = useEditor.getState(); if (s.selectedIds.length) s.duplicateEntities(s.selectedIds); },
  delete: () => { const s = useEditor.getState(); if (s.selectedIds.length) s.removeEntities(s.selectedIds); },
  find: () => { if (useOpenNow.getState().modal === 'find') useOpenNow.setState({ modal: null }); else openModal('find'); },
  list: () => toggleList(frontDoc()?.kit?.useDock, frontDoc()?.kit?.home),
  settings: () => openModal('settings'),
  assets: () => { bringFront(CITY); openWide('assets'); },
  sounds: () => { bringFront(CITY); openWide('sound'); },
  soundview: () => { const v = useSoundView.getState(); v.put({ on: !v.on }); },
  blocks: () => { if (useTools.getState().blocksOpen && frontDoc()?.id === 'blocks') closeBlocks(); else openBlocks(); },
  isolate: () => { const s = useEditor.getState(); if (s.isolated.length) s.showWholeCity(); else s.isolate(s.blocks); },
  smaller: () => { const s = useEditor.getState(); s.setBrush({ radius: clamp(stepDown(s.brush.radius)) }); },
  bigger: () => { const s = useEditor.getState(); s.setBrush({ radius: clamp(stepUp(s.brush.radius)) }); },
  orbit: () => useEditor.getState().setCameraMode('orbit'),
  pan: () => useEditor.getState().setCameraMode('pan'),
  fly: () => useEditor.getState().setCameraMode('fly'),
};
const ON_BLOCKS = new Set(['blocks', 'isolate']), PLAYED = new Set(['sounds', 'soundview']);
/** whether it does anything here (a tool: one of those what is open has) */
export const can = (at: string): boolean => (at.startsWith('tool:') ? added(at.slice(5)) : at in RUN && (!!game().blocks || !ON_BLOCKS.has(at)) && (game().plays || !PLAYED.has(at)));
export function run(at: string): void {
  if (!can(at)) return;
  if (at.startsWith('tool:')) { takeTool(at.slice(5)); return; }
  RUN[at]?.();
}
