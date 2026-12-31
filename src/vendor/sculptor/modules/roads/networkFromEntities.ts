/**
 * The editor's adapter onto the road graph.
 *
 * `network.ts` used to take `EntityBase[]` and read `entity.data` itself. That
 * bound the topology solver — the most reusable thing in this module, and the
 * part the game needs — to the sculptor's entity model and its Three.js
 * transform stack. Everything editor-shaped now lives here instead: what counts
 * as a road, how a composite part is lifted into world space, and where a
 * profile is resolved from an untyped payload.
 *
 * The split is the whole point. A world document carries road polylines and no
 * entities at all, so the game builds a `RoadNetworkInput` directly and never
 * loads this file.
 */
import type { EntityBase } from '@sculptor/core/types';
import { flattenComposites } from './compositeGroup';
import { resolveRoadProfile } from '../../../roads/roadClasses';
import {
  buildNetwork,
  type NetworkOptions,
  type RoadInput,
  type RoadNetwork,
  type RoadNetworkInput,
  type RoundaboutInput,
} from '../../../roads/three/network';
import { entityWorldPoints, roadPrimitiveOf, roundaboutRadius } from './roadEntity';

/** Resolve authored entities into the editor-free shape the solver takes. */
export const roadNetworkInputFromEntities = (
  entities: readonly EntityBase[],
): RoadNetworkInput => {
  // A part of a composite is authored in its root's frame, so resolve every
  // entity into world space before a single centreline is sampled. Idempotent
  // (see `flattenComposites`), so callers that already flattened pay only a scan.
  const world = flattenComposites(entities);
  const roads: RoadInput[] = [];
  const roundabouts: RoundaboutInput[] = [];

  for (const entity of world) {
    if (entity.kind !== 'road') continue;
    const primitive = roadPrimitiveOf(entity);
    if (primitive === 'road') {
      roads.push({
        id: entity.id,
        name: entity.name,
        points: entityWorldPoints(entity),
        closed: entity.data.closed === true,
        profile: resolveRoadProfile(entity.data),
      });
      continue;
    }
    if (primitive === 'roundabout') {
      // Visibility is the caller's filter (see `buildRoadMeshes`); the graph is
      // built from whatever it is handed, so tests can build one without a store.
      roundabouts.push({
        id: entity.id,
        x: entity.position[0],
        z: entity.position[2],
        radius: roundaboutRadius(entity),
      });
    }
  }

  return { roads, roundabouts };
};

/** Entities in, graph out — the signature the editor and the bridges module use. */
export const buildRoadNetwork = (
  entities: readonly EntityBase[],
  options: NetworkOptions,
): RoadNetwork => buildNetwork(roadNetworkInputFromEntities(entities), options);
