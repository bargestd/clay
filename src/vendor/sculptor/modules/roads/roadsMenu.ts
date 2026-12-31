/**
 * The roads module's right-click menu — and the proof the menu API is not
 * river-shaped.
 *
 * Plan: `RIVERS_AND_CONTEXT_MENUS_PLAN.md` §10, task F3. That task exists as a
 * *test of the contract*: roads already had a node concept, a node selection and
 * a full set of editing functions long before there was a menu system, so if
 * putting a menu on them takes anything more than a hit-test and a provider then
 * `core/contextMenu.ts` was written around rivers and would have to be
 * generalised on the day a fourth module arrived. **Nothing in `modules/roads/`
 * changed to make this work** apart from one line on `RoadsModule` — every
 * `run()` below points at a function `roadEditing.ts` already exported and
 * `RoadsPanel.tsx` / `ui/ToolOptions.tsx` already call.
 *
 * *Smooth the road* and *Simplify the road* arrived later, and their history is
 * the rule being enforced twice. F3 named `smoothPath` and `simplifyXZ`, which
 * were *pure path functions* with no store-writing counterpart, so Phase F
 * omitted the rows rather than give them a `run()` that edited an entity from
 * the menu layer. They were then added anyway against a `roadEditing.ts` whose
 * matching exports were sitting **uncommitted** in a shared worktree, so the
 * branch compiled against work that was not part of it and `8c8bf67` rightly
 * stripped them back out — with the order to follow written into its message:
 * grow the undoable actions first, add the rows second. That is what happened
 * here. `smoothRoad` / `simplifyRoad` are exported, `ui/ToolOptions.tsx` calls
 * them, and only then does `pathShapeRows` exist again.
 *
 * ## The hit-test
 *
 * Two subjects, at two of the three `MENU_HIT` rungs:
 *
 * | subject        | rung   | what the author is pointing at   |
 * |----------------|--------|-----------------------------------|
 * | `road.node`    | HANDLE | one authored control point        |
 * | `road.ribbon`  | BODY   | the carriageway between two of them |
 *
 * Only the **selected** road is tested, for the reason `riverHitTest.ts` gives:
 * hit-testing the whole network on a right-click would answer questions about
 * roads whose handles are not drawn, and a menu offering "delete this point" for
 * a point nobody can see is worse than no menu.
 *
 * A composite's part is authored in its root's frame, so the world points come
 * from `compositeWorldMatrix` — the same matrix `RoadsScene` draws the handles
 * with. Using the entity's own transform instead would put the pick radius
 * several metres from the handle on any interchange ramp.
 */
import * as THREE from 'three';
import {
  MENU_HIT,
  type MenuHitCandidate,
  type MenuItem,
  type MenuProbe,
  type MenuProvider,
  type MenuSection,
} from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { menuAction, menuRadio, menuSection, menuSubmenu } from '@sculptor/state/menuBuilders';
import { useEditor } from '@sculptor/state/store';
import { ZOOM_COMMANDS, applyZoomCommand, getZoomApi } from '@sculptor/viewport/zoomShortcut';
import { MIN_PATH_NODES } from '../shared/pathNodes';
import { rayToPlaneXZ } from '../shared/planarTransform';
import { compositeWorldMatrix, indexEntities } from './compositeGroup';
import { readBusStops } from '../../../roads/busStops';
import { readSpeedRamps } from '../../../roads/three/furnitureConfig';
import { MARKING_STYLES, MARKING_STYLE_LABELS } from '../../../roads/three/markingStyles';
import { readDefaultMarkingStyle, readMarkingSpans } from '../../../roads/three/markingSpans';
import { getNodeSelection, selectionRange, setNodeSelection } from './nodeSelection';
import { resolveRoadProfile } from '../../../roads/roadClasses';
import {
  addBusStop,
  addRoadPoint,
  addSpeedRamp,
  assignMarkingSpan,
  breakRoadAtActive,
  clearMarkingSpans,
  clearRoadFurniture,
  applyStreetPreset,
  deleteRoadPoint,
  insertRoadPointAt,
  removeBusStop,
  removeSpeedRamp,
  removeMarkingSpan,
  removeRoadPoint,
  setActiveRoadHandle,
  setDefaultMarkingStyle,
  setRoadSurface,
  simplifyRoad,
  smoothRoad,
} from './roadEditing';
import { entityWorldPoints, roadPrimitiveOf } from './roadEntity';
import type { PlanarPoint } from '../../../roads/three/roadPath';
import { ROAD_SURFACES, ROAD_SURFACE_IDS, roadSurfaceOf } from '../../../roads/surfaces';

/** Must match `RoadsModule.id`. */
export const ROADS_MENU_ID = 'roads';

/** The tag every road subject carries, so a provider can switch on one field. */
export const ROAD_SUBJECTS = {
  NODE: 'road.node',
  RIBBON: 'road.ribbon',
} as const;

export interface RoadNodeSubject {
  readonly type: typeof ROAD_SUBJECTS.NODE;
  readonly roadId: string;
  readonly index: number;
}

export interface RoadRibbonSubject {
  readonly type: typeof ROAD_SUBJECTS.RIBBON;
  readonly roadId: string;
  /** Where on the carriageway the cursor is, so "insert point here" has a *here*. */
  readonly x: number;
  readonly z: number;
}

export type RoadSubject = RoadNodeSubject | RoadRibbonSubject;

/** Narrowing guard for a provider that has checked `hit.source === 'roads'`. */
export const isRoadSubject = (subject: unknown): subject is RoadSubject =>
  typeof subject === 'object'
  && subject !== null
  && typeof (subject as { type?: unknown }).type === 'string'
  && (subject as { type: string }).type.startsWith('road.');

/**
 * Pick tolerance in world units per unit of distance along the ray — the same
 * relationship `riverHitTest.ts` documents, and the same number, because both
 * modules draw their handles at the same constant pixel size through
 * `shared/screenScale.ts`.
 */
const HANDLE_PICK_RATIO = 0.014;

/** The road the menu is about: the selected one, editable, and a spline. */
const editableRoad = (): EntityBase | null => {
  const state = useEditor.getState();
  if (state.selectedIds.length !== 1) return null;
  const entity = state.entities[state.selectedIds[0]];
  if (entity === undefined || entity.kind !== 'road') return null;
  if (entity.locked || !entity.visible) return null;
  return roadPrimitiveOf(entity) === 'road' ? entity : null;
};

const GROUND = new THREE.Vector3();
const TARGET = new THREE.Vector3();
const NEAREST = new THREE.Vector3();

/** Perpendicular miss distance from a ray to a point, and how far along it sits. */
const rayMiss = (
  ray: THREE.Ray,
  x: number,
  y: number,
  z: number,
): { miss: number; along: number } => {
  TARGET.set(x, y, z);
  const along = Math.max(0, TARGET.dot(ray.direction) - ray.origin.dot(ray.direction));
  NEAREST.copy(ray.origin).addScaledVector(ray.direction, along);
  return { miss: NEAREST.distanceTo(TARGET), along };
};

/** Shortest distance from an XZ point to a polyline. */
const distanceToPath = (points: readonly PlanarPoint[], x: number, z: number): number => {
  let best = Infinity;
  for (let index = 0; index < points.length - 1; index += 1) {
    const a = points[index];
    const b = points[index + 1];
    const abX = b.x - a.x;
    const abZ = b.z - a.z;
    const lengthSq = abX * abX + abZ * abZ;
    const t = lengthSq <= 1e-12
      ? 0
      : Math.min(1, Math.max(0, ((x - a.x) * abX + (z - a.z) * abZ) / lengthSq));
    best = Math.min(best, Math.hypot(x - (a.x + abX * t), z - (a.z + abZ * t)));
  }
  return best;
};

/** World points of the selected road, in whatever frame it is authored in. */
const worldPointsOf = (entity: EntityBase): PlanarPoint[] => {
  const entities = Object.values(useEditor.getState().entities);
  return entityWorldPoints(entity, compositeWorldMatrix(entity, indexEntities(entities)));
};

/** What of the selected road is under the cursor, most specific first. */
export const roadsHitTest = (probe: MenuProbe, planeY = 0): MenuHitCandidate | null => {
  const entity = editableRoad();
  if (entity === null) return null;
  const points = worldPointsOf(entity);
  if (points.length < 2) return null;

  const ground = rayToPlaneXZ(probe.ray, planeY, GROUND);
  if (ground === null) return null;
  const alongRay = ground.distanceTo(probe.ray.origin);
  const handleRadius = alongRay * HANDLE_PICK_RATIO;

  let node: { index: number; miss: number; along: number } | null = null;
  points.forEach((point, index) => {
    const { miss, along } = rayMiss(probe.ray, point.x, planeY, point.z);
    if (miss > handleRadius) return;
    if (node === null || miss < node.miss) node = { index, miss, along };
  });

  if (node !== null) {
    const found: { index: number; miss: number; along: number } = node;
    return {
      entityId: entity.id,
      kind: 'road',
      subject: { type: ROAD_SUBJECTS.NODE, roadId: entity.id, index: found.index },
      specificity: MENU_HIT.HANDLE,
      distance: found.along,
    };
  }

  // The carriageway itself. Its half-width comes from the same profile resolver
  // the mesh is built from, so the menu opens over exactly the tarmac the author
  // can see rather than over a guessed corridor.
  const halfWidth = resolveRoadProfile(entity.data).surfaceHalfWidth;
  if (distanceToPath(points, ground.x, ground.z) > halfWidth) return null;
  return {
    entityId: entity.id,
    kind: 'road',
    subject: { type: ROAD_SUBJECTS.RIBBON, roadId: entity.id, x: ground.x, z: ground.z },
    specificity: MENU_HIT.BODY,
    distance: ground.distanceTo(probe.ray.origin),
  };
};

/* -------------------------------------------------------------------------- */
/*  The rows                                                                  */
/* -------------------------------------------------------------------------- */

const roadEntityOf = (id: string): EntityBase | null => {
  const entity = useEditor.getState().entities[id];
  return entity !== undefined && entity.kind === 'road' ? entity : null;
};

const nodeCountOf = (entity: EntityBase): number =>
  (Array.isArray(entity.data.points) ? (entity.data.points as number[][]).length : 0);

/** Frame the whole road — the ⌘⇧0 command, over the road the hit-test fired on. */
const frameRoadRow = (): MenuItem =>
  menuAction({
    id: 'road.frame',
    label: 'Frame road',
    icon: 'road',
    shortcut: '⌘⇧0',
    disabled: getZoomApi() === undefined ? 'the viewport is still starting up' : undefined,
    run: () => {
      applyZoomCommand(getZoomApi(), ZOOM_COMMANDS.SELECTION);
    },
  });

/**
 * …and frame one control point, on the subject that is one.
 *
 * *Point*, not *node*, because that is what every other row on this menu calls
 * them — "Add point before", "Delete point", "Select all N points". The river's
 * equivalent says *node* for the same reason.
 *
 * `fitPoint` is called directly rather than through `applyZoomCommand`: that
 * table maps a chord onto a nullary command and no chord carries a point, which
 * is also why this row names no shortcut. `y = 0` is the plane `roadsHitTest`
 * matched the ray against, so the camera lands on the handle the author
 * right-clicked. The whole road is still one row away — F4's selection section
 * composes underneath and frames it.
 */
const framePointRow = (points: readonly PlanarPoint[], index: number): MenuItem => {
  const point = points[index];
  return menuAction({
    id: 'road.view.framePoint',
    label: 'Frame point',
    icon: 'road',
    disabled: getZoomApi() === undefined ? 'the viewport is still starting up' : undefined,
    run: () => {
      if (point !== undefined) getZoomApi()?.fitPoint([point.x, 0, point.z]);
    },
  });
};

const surfaceSubmenu = (roadId: string, entity: EntityBase): MenuItem => {
  const current = roadSurfaceOf(entity.data).id;
  return menuSubmenu({
    id: 'road.surface',
    label: 'Surface',
    items: ROAD_SURFACE_IDS.map((id) =>
      menuRadio({
        id: `road.surface.${id}`,
        label: ROAD_SURFACES[id].label,
        checked: current === id,
        run: () => {
          setRoadSurface(roadId, id);
        },
      })),
  });
};

/**
 * *Markings ▸* — the road-wide style, and the per-section one.
 *
 * A span is authored against a **node range**, which is exactly what the node
 * selection already is, so the row reads the live selection rather than asking
 * for two numbers. Without a range it says so instead of guessing at one.
 */
const markingsSubmenu = (roadId: string, entity: EntityBase): MenuItem => {
  const spans = readMarkingSpans(entity.data);
  const fallback = readDefaultMarkingStyle(entity.data);
  const selection = getNodeSelection();
  const range = selection.roadId === roadId ? selectionRange(selection) : null;
  const noRange = 'select a run of control points first — shift-click a second handle';

  return menuSubmenu({
    id: 'road.markings',
    label: 'Markings',
    items: [
      ...MARKING_STYLES.map((style) =>
        menuRadio({
          id: `road.markings.default.${style}`,
          label: `Whole road: ${MARKING_STYLE_LABELS[style]}`,
          checked: fallback === style,
          run: () => {
            setDefaultMarkingStyle(roadId, style);
          },
        })),
      ...MARKING_STYLES.filter((style) => style !== 'default').map((style) =>
        menuAction({
          id: `road.markings.span.${style}`,
          label: range === null
            ? `Selected section: ${MARKING_STYLE_LABELS[style]}`
            : `Nodes ${range[0]}–${range[1]}: ${MARKING_STYLE_LABELS[style]}`,
          disabled: range === null ? noRange : undefined,
          run: () => {
            if (range !== null) assignMarkingSpan(roadId, range[0], range[1], style);
          },
        })),
      ...spans.map((span, index) =>
        menuAction({
          id: `road.markings.remove.${index}`,
          label: `Remove the ${MARKING_STYLE_LABELS[span.style]} section on nodes ${span.fromNode}–${span.toNode}`,
          destructive: true,
          run: () => {
            removeMarkingSpan(roadId, index);
          },
        })),
      menuAction({
        id: 'road.markings.clear',
        label: `Clear all ${spans.length} section markings`,
        destructive: true,
        disabled: spans.length === 0 ? 'this road carries no per-section markings' : undefined,
        run: () => {
          clearMarkingSpans(roadId);
        },
      }),
    ],
  });
};

const busStopSubmenu = (roadId: string, entity: EntityBase, index: number): MenuItem => {
  const furniture = typeof entity.data.furniture === 'object' && entity.data.furniture !== null
    ? (entity.data.furniture as Record<string, unknown>)
    : {};
  const stops = readBusStops(furniture);
  const here = stops
    .map((stop, at) => ({ stop, at }))
    .filter(({ stop }) => stop.node === index);

  return menuSubmenu({
    id: 'road.busStop',
    label: 'Bus stop at this point',
    items: [
      menuAction({
        id: 'road.busStop.left',
        label: 'Add on the left flank',
        disabled: here.some(({ stop }) => stop.side === -1)
          ? 'there is already a stop on this point’s left flank'
          : undefined,
        run: () => {
          addBusStop(roadId, index, -1);
        },
      }),
      menuAction({
        id: 'road.busStop.right',
        label: 'Add on the right flank',
        disabled: here.some(({ stop }) => stop.side === 1)
          ? 'there is already a stop on this point’s right flank'
          : undefined,
        run: () => {
          addBusStop(roadId, index, 1);
        },
      }),
      ...here.map(({ stop, at }) =>
        menuAction({
          id: `road.busStop.remove.${at}`,
          label: `Remove the ${stop.side === -1 ? 'left' : 'right'} stop`,
          destructive: true,
          run: () => {
            removeBusStop(roadId, at);
          },
        })),
    ],
  });
};

/** a speed ramp on this point (Ghana's paved table, its signs with it): put one here, or take it away */
const speedRampItem = (roadId: string, entity: EntityBase, index: number): MenuItem => {
  const here = readSpeedRamps(typeof entity.data.furniture === 'object' && entity.data.furniture !== null
    ? (entity.data.furniture as Record<string, unknown>) : {}).some((r) => r.node === index);
  return here
    ? menuAction({ id: 'road.speedRamp.remove', label: 'Remove the speed ramp here', destructive: true, run: () => removeSpeedRamp(roadId, index) })
    : menuAction({ id: 'road.speedRamp.add', label: 'Speed ramp at this point', run: () => addSpeedRamp(roadId, index) });
};

const furnitureSection = (roadId: string, entity: EntityBase): MenuSection => {
  const hasFurniture = typeof entity.data.furniture === 'object' && entity.data.furniture !== null;
  return menuSection('road.furniture', [
    surfaceSubmenu(roadId, entity),
    markingsSubmenu(roadId, entity),
    menuAction({
      id: 'road.furniture.street',
      label: 'Give it kerbs and footways',
      run: () => {
        applyStreetPreset(roadId);
      },
    }),
    menuAction({
      id: 'road.furniture.clear',
      label: 'Strip every piece of furniture',
      destructive: true,
      disabled: hasFurniture ? undefined : 'this road carries no furniture',
      run: () => {
        clearRoadFurniture(roadId);
      },
    }),
  ], 'Road');
};

/**
 * The two whole-road shape operations.
 *
 * Shared by both menus rather than written twice, because neither of them is
 * about the thing the menu opened on: smoothing a road from one of its control
 * points and smoothing it from its tarmac are the same edit, and a row that
 * exists on the handle but not on the ribbon reads as a bug to the author.
 *
 * The greyed case is the honest one — {@link smoothRoad} and
 * {@link simplifyRoad} both accept a two-point road and both do nothing to it
 * (there is no interior point to relax, and Douglas–Peucker keeps the two ends),
 * so the rows say that instead of spending an undo entry on a no-op.
 */
const pathShapeRows = (roadId: string, count: number): readonly MenuItem[] => {
  const tooShort = count <= MIN_PATH_NODES;
  return [
    menuAction({
      id: 'road.path.smooth',
      label: 'Smooth the road',
      disabled: tooShort
        ? 'a two-point road is already a straight line — it has no interior points to relax'
        : undefined,
      run: () => {
        smoothRoad(roadId);
      },
    }),
    menuAction({
      id: 'road.path.simplify',
      label: 'Simplify the road',
      disabled: tooShort
        ? 'a two-point road already carries the fewest points a road can have'
        : undefined,
      run: () => {
        simplifyRoad(roadId);
      },
    }),
  ];
};

const nodeSections = (subject: RoadNodeSubject, entity: EntityBase): readonly MenuSection[] => {
  const { roadId, index } = subject;
  const count = nodeCountOf(entity);
  const last = count - 1;
  const selection = getNodeSelection();
  const points = worldPointsOf(entity);
  const midpoint = (a: PlanarPoint, b: PlanarPoint): PlanarPoint =>
    ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });

  return [
    menuSection('road.path', [
      menuAction({
        id: 'road.path.before',
        label: 'Add point before',
        disabled: index <= 0
          ? 'this is the road’s first point — there is no span before it to divide'
          : undefined,
        run: () => {
          const at = midpoint(points[index - 1], points[index]);
          insertRoadPointAt(roadId, at.x, at.z);
        },
      }),
      menuAction({
        id: 'road.path.after',
        label: 'Add point after',
        run: () => {
          if (index >= last) {
            addRoadPoint(roadId);
            return;
          }
          const at = midpoint(points[index], points[index + 1]);
          insertRoadPointAt(roadId, at.x, at.z);
        },
      }),
      menuAction({
        id: 'road.path.delete',
        label: 'Delete point',
        icon: 'delete',
        destructive: true,
        disabled: count <= 2
          ? 'a road needs at least two points — delete the whole road instead'
          : undefined,
        run: () => {
          deleteRoadPoint(roadId, index);
        },
      }),
      menuAction({
        id: 'road.path.removeLast',
        label: 'Drop the last point',
        destructive: true,
        disabled: count <= 2 ? 'a road needs at least two points' : undefined,
        run: () => {
          removeRoadPoint(roadId);
        },
      }),
      menuAction({
        id: 'road.path.break',
        label: 'Break road here',
        disabled: index <= 0 || index >= last
          ? 'an end point cannot split a road — break at a point in the middle'
          : undefined,
        run: () => {
          // The split reads the *active* handle, which a viewport click sets and
          // a right-click never did.
          setActiveRoadHandle(roadId, index);
          breakRoadAtActive();
        },
      }),
      ...pathShapeRows(roadId, count),
    ]),
    menuSection('road.node', [busStopSubmenu(roadId, entity, index), speedRampItem(roadId, entity, index)], 'This point'),
    furnitureSection(roadId, entity),
    menuSection('road.view', [
      framePointRow(points, index),
      menuAction({
        id: 'road.view.selectAll',
        label: `Select all ${count} points`,
        icon: 'select',
        run: () => {
          setNodeSelection({
            roadId,
            anchor: 0,
            indices: Array.from({ length: count }, (_, at) => at),
          });
        },
      }),
      menuAction({
        id: 'road.view.deselect',
        label: 'Deselect the points',
        disabled: selection.roadId === roadId && selection.indices.length > 0
          ? undefined
          : 'no control points are selected',
        run: () => {
          setNodeSelection({ roadId: null, anchor: null, indices: [] });
        },
      }),
    ], 'View'),
  ];
};

const ribbonSections = (
  subject: RoadRibbonSubject,
  entity: EntityBase,
): readonly MenuSection[] => [
  menuSection('road.path', [
    menuAction({
      id: 'road.path.here',
      label: 'Insert point here',
      run: () => {
        insertRoadPointAt(subject.roadId, subject.x, subject.z);
      },
    }),
    menuAction({
      id: 'road.path.extend',
      label: 'Extend the road from its far end',
      run: () => {
        addRoadPoint(subject.roadId);
      },
    }),
    ...pathShapeRows(subject.roadId, nodeCountOf(entity)),
  ]),
  furnitureSection(subject.roadId, entity),
  menuSection('road.view', [frameRoadRow()], 'View'),
];

/**
 * The rows for whatever `roadsHitTest` found.
 *
 * `hit.source` is checked before `hit.subject` is read: a subject is opaque to
 * every other contribution, and duck-typing another module's payload is how two
 * modules come to share a bug.
 */
export const roadsMenuProvider: MenuProvider = (ctx) => {
  const hit = ctx.hit;
  if (hit === null || hit.source !== ROADS_MENU_ID || !isRoadSubject(hit.subject)) return null;
  const subject = hit.subject;
  const entity = roadEntityOf(subject.roadId);
  if (entity === null) return null;
  if (subject.type === ROAD_SUBJECTS.NODE) {
    return subject.index < nodeCountOf(entity) ? nodeSections(subject, entity) : null;
  }
  return ribbonSections(subject, entity);
};
