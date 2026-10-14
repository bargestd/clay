/**
 * Roads — module entry point.
 *
 * The subsystem grew past one file, so this is now the registration surface and
 * the module's public API; the work lives in siblings:
 *
 * | file              | responsibility                                            |
 * |-------------------|-----------------------------------------------------------|
 * | `roadClasses`     | class table, lane maths, marking layout (pure)             |
 * | `surfaces`        | asphalt vs concrete: albedo, specular, slab joints (pure)  |
 * | `curbs`           | kerb cross-section + the band sweep primitive (pure)       |
 * | `paving`          | block layout in (arc length, lateral) (pure)               |
 * | `pavedAreas`      | footways and raised medians: which bands, and where they stand |
 * | `busStops`        | laybys as a kerb-line displacement (pure)                  |
 * | `trafficSignals`  | which junctions signalise, phases, timing, head placement (pure) |
 * | `planting`        | street trees, shrubs and hedge runs (pure)                 |
 * | `furnitureLimits` | the cap every generation loop counts against               |
 * | `propGeometry`    | instanced prop archetypes (one merged geometry each)       |
 * | `furnitureMeshes` | furniture → the shared buffers + instanced batches         |
 * | `markingStyles`   | solid / hatch / chevron layered on the lane lines (pure)   |
 * | `markingSpans`    | per-section styles: node ranges → arc-length windows (pure)|
 * | `nodeSelection`   | which nodes the author has selected, and the gestures      |
 * | `roadPath`        | control points → arc-length frames (pure)                  |
 * | `groundDrape`     | placement-vs-grounding: where a road *stands*              |
 * | `meshBuilder`     | the shared geometry accumulator (pure)                     |
 * | `network`         | entities → nodes + edges graph, and its export payload     |
 * | `junctions`       | trim distances, merged pads, marking breaks, roundabouts   |
 * | `carPark`         | bay/aisle layout and road snapping (pure)                  |
 * | `roadMeshes`      | the whole network → two buffer geometries                  |
 * | `roadEditing`     | every store mutation (create, edit, paint, split)          |
 * | `RoadsScene`      | R3F scene content                                          |
 * | `RoadsPanel`      | dock panel                                                 |
 *
 * The names re-exported below are the ones other parts of the editor already
 * import from this path (`ui/ToolOptions`, `modules/terrain/TerrainRenderer`),
 * so the split is invisible to them.
 */
import * as THREE from 'three';
import type { EditorModule } from '@sculptor/core/EditorModule';
// Accra Flight: no RoadsScene (an R3F scene: the game draws the network itself, src/editor/roadsScene.ts)
import RoadsPanel from './RoadsPanel';
import { roadsHitTest, roadsMenuProvider } from './roadsMenu';

export {
  ROAD_CLASSES,
  ROAD_CLASS_IDS,
  ROAD_TYPES,
  applyRoadClass,
  defaultSurfaceWidth,
  laneBoundaryOffsets,
  laneCenterOffsets,
  markingLayout,
  resolveRoadProfile,
  roadClassOf,
  surfaceBands,
} from '../../../roads/roadClasses';
export type { RoadClassId, RoadClassSpec, RoadMarking, RoadProfile } from '../../../roads/roadClasses';

export { ROAD_SURFACES, ROAD_SURFACE_IDS, roadSurfaceOf, slabJointStations } from '../../../roads/surfaces';
export type { RoadSurfaceId, RoadSurfaceSpec } from '../../../roads/surfaces';

export {
  MARKING_STYLES,
  MARKING_STYLE_LABELS,
  paintedAreas,
  styledMarkingLayout,
  wedgeHalfWidth,
} from '../../../roads/three/markingStyles';
export type { MarkingStyle, PaintedArea } from '../../../roads/three/markingStyles';

export {
  edgeStyleWindows,
  normalizeSpans,
  readDefaultMarkingStyle,
  readMarkingSpans,
  resolveSpanCoverage,
  roadStyleWindows,
} from '../../../roads/three/markingSpans';
export type { MarkingSpan, StyleWindow } from '../../../roads/three/markingSpans';

export {
  EMPTY_NODE_SELECTION,
  extendSelection,
  getNodeSelection,
  selectNode,
  selectionRange,
  setNodeSelection,
  useNodeSelection,
} from './nodeSelection';
export type { NodeSelection } from './nodeSelection';

export {
  addBusStop,
  addCarPark,
  addRoadPoint,
  addRoundabout,
  addSignalScheme,
  addSplineRoad,
  applyStreetPreset,
  assignMarkingSpan,
  breakRoadAtActive,
  clearMarkingSpans,
  clearRoadFurniture,
  patchRoadFurniture,
  patchSignalScheme,
  removeBusStop,
  deleteRoadPoint,
  getActiveRoadHandle,
  insertRoadPointAt,
  removeMarkingSpan,
  removeRoadPoint,
  roadPaintAppend,
  roadPaintEnd,
  roadPaintStart,
  setActiveRoadHandle,
  setDefaultMarkingStyle,
  setRoadSurface,
  simplifyRoad,
  smoothRoad,
  snapCarParkToNearestRoad,
} from './roadEditing';

export { DEFAULT_CURB, curbProfile, hedgeProfile, pavedTopHeight } from '../../../roads/three/curbs';
export type { BandStation, CurbSpec } from '../../../roads/three/curbs';
export { DEFAULT_PAVING, PAVING_BONDS, pavingBlocks } from '../../../roads/three/paving';
export type { PavingBlock, PavingSpec } from '../../../roads/three/paving';
export { MIN_MEDIAN_WIDTH, SIDE_MODES, pavedBandPlans, sidesOf } from '../../../roads/three/pavedAreas';
export type { PavedBandPlan, SideMode } from '../../../roads/three/pavedAreas';
export {
  DEFAULT_ROAD_FURNITURE,
  NEW_ROAD_FURNITURE,
  pavedSidesOf,
  readRoadFurniture,
} from '../../../roads/three/furnitureConfig';
export type { RoadFurnitureConfig } from '../../../roads/three/furnitureConfig';
export { bayDepthAt, busBaysOnRoad, clipBayToEdge, readBusStops } from '../../../roads/busStops';
export type { BusBay, BusStopConfig, BusStopSpec } from '../../../roads/busStops';
export {
  DEFAULT_SIGNAL_SCHEME,
  aspectAt,
  isSignalised,
  pedestrianWalkAt,
  planTrafficSignals,
  readSignalScheme,
  signalPhases,
  signalTiming,
} from '../../../roads/three/trafficSignals';
export type { SignalAspect, SignalScheme, SignalStage } from '../../../roads/three/trafficSignals';
export { DEFAULT_PLANTING, PLANT_SPECIES, hedgeRuns, plantPlacements } from '../../../roads/three/planting';
export type { PlantPlacement, PlantSpecies, PlantingConfig } from '../../../roads/three/planting';
export { FURNITURE_POOL_CAPS, FurnitureBudget, FurnitureLimitError } from '../../../roads/furnitureLimits';
export type { LimitNote } from '../../../roads/furnitureLimits';
export { buildRoadFurniture } from '../../../roads/three/furnitureMeshes';
export type { FurnitureStats, PropBatch } from '../../../roads/three/furnitureMeshes';
export { PROP_KINDS, propGeometry, propTriangles } from '../../../roads/three/propGeometry';
export type { PropKind } from '../../../roads/three/propGeometry';

export { ROAD_PRIMITIVES, roadPrimitiveOf } from './roadEntity';
export type { RoadPrimitive } from './roadEntity';

export { sampleFrontages, toRoadGraph } from '../../../roads/three/network';
export { buildRoadNetwork } from './networkFromEntities';
export type { RoadGraph, RoadGraphEdge, RoadGraphNode, RoadNetwork } from '../../../roads/three/network';
export { buildRoadMeshes } from '../../../roads/three/roadMeshes';
export { planJunctions } from '../../../roads/three/junctions';
export { carParkLayout } from '../../../roads/carPark';

/**
 * A road's spline, for the bridge and tunnel modules which straddle one.
 * Y is zero by construction — those modules resolve their own deck height.
 */
export function roadCurve(points: readonly (readonly number[])[]) {
  return new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(point[0], point[1], point[2])));
}

export {
  ROADS_MENU_ID,
  ROAD_SUBJECTS,
  isRoadSubject,
  roadsHitTest,
  roadsMenuProvider,
} from './roadsMenu';
export type { RoadNodeSubject, RoadRibbonSubject, RoadSubject } from './roadsMenu';

export const RoadsModule: EditorModule = {
  id: 'roads',
  title: 'Roads',
  kind: 'road',
  PanelComponent: RoadsPanel,
  contextMenu: { hitTest: roadsHitTest, provider: roadsMenuProvider },
};
