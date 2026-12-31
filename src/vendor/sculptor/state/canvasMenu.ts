/**
 * The right-click menu for the ground itself — what can be done *here* when the
 * cursor is not on anything.
 *
 * Plan: `RIVERS_AND_CONTEXT_MENUS_PLAN.md` §10, task F5. Registered at
 * `MENU_ORDER.VIEW`, so its rows sit below the subject's and below the
 * selection's: view and camera are never what an author came to the menu for.
 *
 * ## "Empty" means no module claimed the cursor
 *
 * The condition is `ctx.hit === null`, which is the only thing a generic
 * provider can honestly ask. Today two modules bring a hit-test (rivers and
 * roads), so a right-click on a building still reads as empty canvas — and that
 * is the correct behaviour for it, because until the buildings module answers
 * "what is here?" there is nothing more specific to say. Every module that adds
 * a hit-test takes its own ground back automatically; this file needs no list.
 *
 * ## Where "here" is
 *
 * `placeAtPoint` wants a point on the terrain, and a `MenuProbe` carries a ray.
 * {@link groundPointUnder} finds where the two meet by iterating — see its own
 * comment. The alternative, intersecting the y = 0 plane and sampling the height
 * there, drops an object tens of metres from the cursor on any hillside, which
 * is exactly the bug click-to-place was written to fix.
 */
import {
  MENU_ORDER,
  registerMenuProvider,
  type MenuItem,
  type MenuProvider,
  type MenuSection,
} from '@sculptor/core/contextMenu';
import type { ToolId } from '@sculptor/core/types';
import { registry } from '@sculptor/core/moduleRegistry';
import { PLACE_TOOLS, placeAtPoint } from '@sculptor/modules/placement';
import { rayToPlaneXZ } from '@sculptor/modules/shared/planarTransform';
import { ZOOM_COMMANDS, applyZoomCommand, getZoomApi } from '@sculptor/viewport/zoomShortcut';
import * as THREE from 'three';
import { menuAction, menuRadio, menuSection, menuSubmenu } from './menuBuilders';
import { frameWorld, noCameraReason } from './selectionMenu';
import { useEditor } from './store';
import { maybeHost } from '../../../editor/host';

/** The contribution's id. Unique across the registry. */
export const CANVAS_MENU_ID = 'canvas';

/** How many times {@link groundPointUnder} re-intersects before giving up. */
const GROUND_ITERATIONS = 6;

/** Converged once two successive answers agree to within this, in metres. */
const GROUND_EPSILON = 0.05;

const A = new THREE.Vector3();
const B = new THREE.Vector3();

/**
 * Where the cursor's ray meets the terrain.
 *
 * The ray hits the ground where its own height equals the heightfield's, which
 * is a fixed point rather than a closed-form intersection: start on the y = 0
 * plane, sample the field there, re-intersect the ray with a plane at *that*
 * height, and repeat. It converges in two or three passes on anything short of
 * a cliff seen edge-on, and the cap stops a grazing ray iterating forever.
 *
 * A raycast against the drawn terrain mesh would be exact, but it needs the
 * scene — and a menu provider is handed a ray and a store, which is the whole
 * point of `MenuProbe` being renderer-free.
 */
export const groundPointUnder = (
  ray: THREE.Ray,
): { readonly x: number; readonly y: number; readonly z: number } | null => {
  // Accra Flight: the game's terrain (local x east, y north = three's -z) instead of Clay's heightfield
  const ground = maybeHost()?.terrain;
  let point = rayToPlaneXZ(ray, 0, A);
  if (point === null) return null;
  for (let pass = 0; pass < GROUND_ITERATIONS; pass += 1) {
    const height = ground ? Math.max(ground.heightAt(point.x, -point.z), 0) : 0;
    const next = rayToPlaneXZ(ray, height, B);
    if (next === null) break;
    const settled = Math.abs(next.x - point.x) < GROUND_EPSILON
      && Math.abs(next.z - point.z) < GROUND_EPSILON;
    point = A.copy(next);
    if (settled) break;
  }
  return { x: point.x, y: ground ? Math.max(ground.heightAt(point.x, -point.z), 0) : 0, z: point.z };
};

/** The toolbar's own label for a tool, so the row and the button agree. */
const toolDescriptor = (tool: ToolId) => registry.tools().find((entry) => entry.id === tool);

/* -------------------------------------------------------------------------- */
/*  The rows                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * *Place …  here* — the click-to-place gesture, reached from the menu.
 *
 * `placeAtPoint` is the same function `modules/terrain/TerrainRenderer` calls
 * when a place tool is active and the author clicks: one entry point, so a
 * landmass dropped from the menu rebuilds the coastline exactly as a clicked one
 * does.
 */
const placeRow = (tool: ToolId, at: { x: number; y: number; z: number } | null): MenuItem => {
  const descriptor = toolDescriptor(tool);
  const placeable = PLACE_TOOLS.has(tool);
  return menuAction({
    id: 'canvas.place',
    label: descriptor === undefined || !placeable
      ? 'Place the current tool’s entity here'
      : `Place ${descriptor.label} here`,
    icon: placeable ? tool : undefined,
    disabled: !placeable
      ? 'the active tool does not place anything — pick one from the Place group first'
      : at === null
        ? 'the cursor is not pointing at the ground'
        : undefined,
    run: () => {
      // Guarded as well as greyed. The component never runs a disabled row, but
      // a `run()` that acts anyway is one refactor away from being called by
      // something that does not know that.
      if (placeable && at !== null) placeAtPoint(tool, at.x, at.y, at.z);
    },
  });
};

const cameraSubmenu = (): MenuItem => {
  const mode = useEditor.getState().cameraMode;
  const stalled = noCameraReason();
  return menuSubmenu({
    id: 'canvas.camera',
    label: 'Camera',
    items: [
      menuRadio({
        id: 'canvas.camera.orbit',
        label: 'Orbit',
        icon: 'orbit',
        shortcut: 'O',
        checked: mode === 'orbit',
        run: () => {
          useEditor.getState().setCameraMode('orbit');
        },
      }),
      menuRadio({
        id: 'canvas.camera.pan',
        label: 'Pan',
        icon: 'pan',
        shortcut: 'H',
        checked: mode === 'pan',
        run: () => {
          useEditor.getState().setCameraMode('pan');
        },
      }),
      menuRadio({
        id: 'canvas.camera.fly',
        label: 'Fly',
        icon: 'fly',
        shortcut: 'F',
        checked: mode === 'fly',
        run: () => {
          useEditor.getState().setCameraMode('fly');
        },
      }),
      menuAction({
        id: 'canvas.camera.in',
        label: 'Zoom in',
        shortcut: '⌘+',
        disabled: stalled,
        run: () => {
          applyZoomCommand(getZoomApi(), ZOOM_COMMANDS.IN);
        },
      }),
      menuAction({
        id: 'canvas.camera.out',
        label: 'Zoom out',
        shortcut: '⌘−',
        disabled: stalled,
        run: () => {
          applyZoomCommand(getZoomApi(), ZOOM_COMMANDS.OUT);
        },
      }),
    ],
  });
};

/**
 * Rows for a right-click on nothing.
 *
 * `null` — no menu at all — when a module claimed the cursor, because the
 * subject's own provider and the selection's have already said everything worth
 * saying and a *Camera ▸* tacked onto them would be noise on every right-click
 * in the editor.
 */
export const canvasMenuProvider: MenuProvider = (ctx): readonly MenuSection[] | null => {
  if (ctx.hit !== null) return null;
  const at = groundPointUnder(ctx.ray);
  return [
    menuSection('canvas.place', [placeRow(ctx.tool, at)]),
    menuSection('canvas.view', [
      menuAction({
        id: 'canvas.frameAll',
        label: 'Frame all',
        shortcut: '⌘0',
        disabled: noCameraReason(),
        run: frameWorld,
      }),
      cameraSubmenu(),
    ], 'View'),
  ];
};

/** Register it. Returns the removal function, so a suite can undo exactly this. */
export const registerCanvasMenu = (): (() => void) =>
  registerMenuProvider({
    id: CANVAS_MENU_ID,
    order: MENU_ORDER.VIEW,
    provider: canvasMenuProvider,
  });
