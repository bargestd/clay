/**
 * The editor's adapter onto the road geometry pass.
 *
 * `buildRoadMeshes` used to take `EntityBase[]` and read `entity.data` for
 * marking spans, furniture settings, the signal scheme and every car park's
 * outline. That put the whole geometry pipeline — ribbons, junction pads,
 * markings, kerbs, street furniture — behind the sculptor's entity model, and
 * the game cannot construct one.
 *
 * Everything entity-shaped now lives here: composite flattening, the visibility
 * filter, and the four `read*` calls that turn an untyped payload into settings.
 * `roadMeshes.ts` takes the result. Same split as `networkFromEntities.ts`, one
 * layer up.
 */
import type { EntityBase } from '@sculptor/core/types';
import { carParkSpecFromData } from '../../../roads/carPark';
import type { GroundDrape } from '../../../roads/groundDrape';
import { roadSurfaceOf } from '../../../roads/surfaces';
import { readRoadFurniture, type RoadFurnitureConfig } from '../../../roads/three/furnitureConfig';
import { readDefaultMarkingStyle, readMarkingSpans } from '../../../roads/three/markingSpans';
import {
  buildRoadMeshes,
  type CarParkInput,
  type RoadBuildResult,
  type RoadStyleInput,
} from '../../../roads/three/roadMeshes';
import { readSignalScheme, type SignalScheme } from '../../../roads/three/trafficSignals';
import { flattenComposites } from './compositeGroup';
import { roadNetworkInputFromEntities } from './networkFromEntities';
import { entityXZMatrix, roadPrimitiveOf } from './roadEntity';

/**
 * Entities in, geometry out — the signature the editor and the bridges module
 * have always called.
 *
 * The flatten and the visibility filter happen once, here, and both halves
 * matter: a composite's parts are authored in their root's frame, and
 * `flattenComposites` also folds the root's `visible` into them, which is the
 * whole of "hide the interchange and every ramp goes with it".
 */
export const buildRoadMeshesFromEntities = (
  entities: readonly EntityBase[],
  drape: GroundDrape,
): RoadBuildResult => {
  const visible = flattenComposites(entities).filter(
    (entity) => entity.kind === 'road' && entity.visible,
  );

  const styles = new Map<string, RoadStyleInput>();
  const furniture = new Map<string, RoadFurnitureConfig>();
  const carParks: CarParkInput[] = [];
  let signalScheme: SignalScheme | null = null;
  let schemeId = '';

  for (const entity of visible) {
    const primitive = roadPrimitiveOf(entity);
    if (primitive === 'signals') {
      // Deterministic when an author has more than one scheme entity: the
      // highest id wins, and ids are monotonic, so "the one you added last".
      if (entity.id >= schemeId) {
        schemeId = entity.id;
        signalScheme = readSignalScheme(entity.data);
      }
      continue;
    }
    if (primitive === 'carpark') {
      const spec = carParkSpecFromData(entity.data);
      carParks.push({
        id: entity.id,
        spec,
        matrix: entityXZMatrix(entity),
        surface: roadSurfaceOf(entity.data),
      });
      continue;
    }
    if (primitive !== 'road') continue;
    styles.set(entity.id, {
      markingSpans: readMarkingSpans(entity.data),
      defaultMarkingStyle: readDefaultMarkingStyle(entity.data),
    });
    furniture.set(entity.id, readRoadFurniture(entity.data));
  }

  return buildRoadMeshes(
    {
      // Already flattened above; `roadNetworkInputFromEntities` flattens again,
      // which is idempotent and costs one scan.
      network: roadNetworkInputFromEntities(visible),
      styles,
      furniture,
      signalScheme,
      carParks,
    },
    drape,
  );
};

/** Re-exported so a caller that only wants the result type need not reach past this file. */
export type { RoadBuildResult };
