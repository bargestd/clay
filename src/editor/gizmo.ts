// The editor's transform tools and gizmo, made in one place for the game's view (src/editor/interaction.ts, the toolbar)
// and the vehicles' viewer (src/editor/ui/VehiclesLibrary.tsx; Kobina, 21 Oct 2026: "make the main editor transform
// tools and gizmos reusable ... icons and mouse cursors should match"): the tools with their names and keys, the
// camera's orbit and pan, the cursor each shows over a view (its own toolbar icon: @sculptor/ui/cursors), and three's
// TransformControls as the editor sets them up (local axes, its size; the Move gizmo's turn ring for what floats).
import type { Camera } from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { ToolId } from '@sculptor/core/types';
import { cursorFor } from '@sculptor/ui/cursors';

/** the transform tools, as the toolbar shows them */
export const TRANSFORM_TOOLS: readonly { id: ToolId; label: string; key: string }[] = [
  { id: 'select', label: 'Select (V)', key: 'v' },
  { id: 'move', label: 'Move (M)', key: 'm' },
  { id: 'rotate', label: 'Turn (R)', key: 'r' },
  { id: 'scale', label: 'Stretch (S)', key: 's' },
];

/** the camera's tools (the icon is the tool's id) */
export const CAMERA_TOOLS: readonly { id: 'orbit' | 'pan'; label: string; key: string }[] = [
  { id: 'orbit', label: 'Orbit Camera (O): drag orbits', key: 'o' },
  { id: 'pan', label: 'Pan Camera (H): drag pans', key: 'h' },
];

/** the gizmo's mode for a transform tool (null: none) */
export const gizmoMode = (tool: string): 'translate' | 'rotate' | 'scale' | null =>
  tool === 'move' ? 'translate' : tool === 'rotate' ? 'rotate' : tool === 'scale' ? 'scale' : null;

/** the cursor over a view for a tool or a camera tool, as the game's view shows it */
export const toolCursor = (tool: string): string =>
  tool === 'orbit' ? cursorFor('select', true, 'orbit') : tool === 'pan' ? cursorFor('select', true, 'pan') : cursorFor(tool as ToolId, false, '');

/** the gizmo's size, and the Move gizmo's turn ring's */
export const GIZMO_SIZE = 0.9;
export const TURN_RING_SIZE = 1.35;

/** the editor's gizmo on `camera` over `dom`: local axes, the editor's size, off until something is attached */
export function makeGizmo(camera: Camera, dom: HTMLElement): TransformControls {
  const tc = new TransformControls(camera, dom);
  tc.setSpace('local');
  tc.size = GIZMO_SIZE;
  tc.enabled = false;
  tc.getHelper().visible = false;
  return tc;
}

/** the ring the Move gizmo carries for what floats: turning about the vertical only */
export function makeTurnRing(camera: Camera, dom: HTMLElement): TransformControls {
  const tc = makeGizmo(camera, dom);
  tc.setMode('rotate');
  tc.size = TURN_RING_SIZE;
  tc.showX = false;
  tc.showZ = false;
  return tc;
}
