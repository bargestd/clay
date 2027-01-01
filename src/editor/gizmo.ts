// The editor's transform tools and gizmo, made in one place for the game's view (src/editor/interaction.ts, the toolbar)
// and the vehicles' viewer (src/editor/ui/VehiclesLibrary.tsx; Kobina, 21 Oct 2026: "make the main editor transform
// tools and gizmos reusable ... icons and mouse cursors should match"): the tools with their names and keys, the
// camera's orbit and pan, the cursor each shows over a view (its own toolbar icon: @sculptor/ui/cursors), and three's
// TransformControls as the editor sets them up (local axes, its size; the Stretch gizmo's yellow cube for all three ways
// at once; the turn rings of ../ui/turnGizmo.ts; the Move gizmo's turn ring for what floats).
import { BoxGeometry, type Camera, type MeshBasicMaterial, type Mesh, type Object3D, type Vector3 } from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { ToolId } from '@sculptor/core/types';
import { cursorFor } from '@sculptor/ui/cursors';
import { properTurn } from '../ui/turnGizmo';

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
  allWays(tc, dom);
  properTurn(tc);
  return tc;
}

/** pixels of drag that double (or halve) a size on the yellow cube */
const DOUBLE_PX = 150;

/** the Stretch gizmo's cube in its middle, for all three ways at once (Kobina, 31 Oct 2026: "the scale gizmo need the
 *  yellow one that scales x, y, z equally up and down"): yellow and larger than three's own small white one, and its drag
 *  is the editor's, not three's (which goes by the distance from the middle, so a press on the cube jumps and a drag
 *  across it turns the thing inside out): up or right larger, down or left smaller, each way alike from its sizes at the
 *  press, double or half every DOUBLE_PX pixels. Under the pointer it lights up as three's handles do */
function allWays(tc: TransformControls, dom: HTMLElement): void {
  const gizmo = (tc as unknown as { _gizmo: { gizmo: { scale: Object3D } } })._gizmo.gizmo.scale;
  gizmo.traverse((o) => {
    if (o.name !== 'XYZ') return;
    const h = o as Mesh;
    // (its own material: three's is shared with other handles)
    const m = (h.material as MeshBasicMaterial).clone();
    m.color.setHex(0xffb000);
    m.opacity = 0.9;
    h.material = m;
    h.geometry = new BoxGeometry(0.16, 0.16, 0.16);
  });
  const down = tc.pointerDown.bind(tc), move = tc.pointerMove.bind(tc);
  let from: { x: number; y: number; s: Vector3 } | null = null;
  tc.pointerDown = (p) => {
    down(p);
    from = p && tc.dragging && tc.mode === 'scale' && tc.axis === 'XYZ' && tc.object ? { x: p.x, y: p.y, s: tc.object.scale.clone() } : null;
  };
  tc.pointerMove = (p) => {
    const o = tc.object;
    if (!from || !p || !o || !tc.dragging || tc.axis !== 'XYZ' || tc.mode !== 'scale') { move(p); return; }
    // (three's own move asks the same: no button held means a move)
    if (p.button !== -1) return;
    const r = dom.getBoundingClientRect();
    const px = ((p.x - from.x) * r.width + (p.y - from.y) * r.height) / 2;
    o.scale.copy(from.s).multiplyScalar(2 ** (px / DOUBLE_PX));
    o.updateMatrixWorld();
    tc.dispatchEvent({ type: 'change' });
    tc.dispatchEvent({ type: 'objectChange' });
  };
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
