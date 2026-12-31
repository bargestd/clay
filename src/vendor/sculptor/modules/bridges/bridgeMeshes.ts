/**
 * Every bridge in the scene → **two** buffer geometries.
 *
 * The same bargain the roads module makes, for the same measured reason: this
 * project is draw-call bound, so a mesh per bridge (times deck, piers, rails,
 * cables…) is the wrong shape. All structure lands in one `surfaces` buffer and
 * all deck paint in one `markings` buffer, both carrying a `color` vertex
 * attribute, so an interchange with a dozen decks is still two uploads.
 *
 * Picking survives the merge the same way: `surfaceOwners[triangleIndex]` names
 * the entity that emitted each triangle, so a raycast's `faceIndex` resolves to
 * a selection without splitting the buffer into material groups.
 */
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import type { GroundDrape } from '../../../roads/groundDrape';
import { MeshBuilder } from '../../../roads/three/meshBuilder';
import { flattenComposites } from '../roads/compositeGroup';
import type { BridgeSite } from './bridgeEntity';
import { resolveBridgeSite } from './bridgeEntity';
import { emitStructure } from './structures';

export interface BridgeBuildStats {
  readonly bridges: number;
  readonly overpasses: number;
  readonly piers: number;
  readonly towers: number;
  readonly carrying: number;
  readonly surfaceVertices: number;
  readonly surfaceTriangles: number;
  readonly markingVertices: number;
  readonly markingTriangles: number;
  readonly drawCalls: number;
  readonly buildMs: number;
  /** Steepest deck grade in the scene, as a percentage. */
  readonly maxGradePercent: number;
}

export interface BridgeBuildResult {
  readonly sites: readonly BridgeSite[];
  readonly surfaces: THREE.BufferGeometry;
  readonly markings: THREE.BufferGeometry;
  readonly surfaceOwners: readonly string[];
  readonly stats: BridgeBuildStats;
}

/**
 * Build every visible bridge. Called on an edit (entity, terrain, or tile
 * density change) — never per frame.
 */
export const buildBridgeMeshes = (
  entities: readonly EntityBase[],
  drape: GroundDrape,
): BridgeBuildResult => {
  const started = typeof performance !== 'undefined' ? performance.now() : 0;
  // An interchange's overpasses and the ramps they carry are parts of one
  // composite, so both have to be resolved into world space *together* — and by
  // the same call, or a deck would be placed in one frame and its road in
  // another. Idempotent, so a caller that already flattened pays only a scan.
  const world = flattenComposites(entities);
  const surfaces = new MeshBuilder();
  const markings = new MeshBuilder();
  const sites: BridgeSite[] = [];

  let piers = 0;
  let towers = 0;
  let overpasses = 0;
  let carrying = 0;
  let maxGrade = 0;

  for (const entity of world) {
    if (entity.kind !== 'bridge' || !entity.visible) continue;
    const site = resolveBridgeSite(entity, { entities: world, drape });
    if (site === null) continue;
    sites.push(site);
    surfaces.setOwner(entity.id);
    markings.setOwner(entity.id);
    emitStructure(site, { surfaces, markings, step: drape.step });
    for (const pier of site.spans.piers) {
      if (pier.suppressed) continue;
      if (pier.kind === 'tower') towers += 1;
      else if (pier.kind === 'pier') piers += 1;
    }
    if (site.primitive === 'overpass') overpasses += 1;
    if (site.carriedRoadId !== null) carrying += 1;
    if (site.alignment.maxGrade > maxGrade) maxGrade = site.alignment.maxGrade;
  }

  const buildMs = (typeof performance !== 'undefined' ? performance.now() : 0) - started;
  return {
    sites,
    surfaces: surfaces.toGeometry(),
    markings: markings.toGeometry(),
    surfaceOwners: surfaces.triangleOwners,
    stats: {
      bridges: sites.length,
      overpasses,
      piers,
      towers,
      carrying,
      surfaceVertices: surfaces.vertexCount,
      surfaceTriangles: surfaces.triangleCount,
      markingVertices: markings.vertexCount,
      markingTriangles: markings.triangleCount,
      drawCalls: (surfaces.triangleCount > 0 ? 1 : 0) + (markings.triangleCount > 0 ? 1 : 0),
      buildMs,
      maxGradePercent: maxGrade * 100,
    },
  };
};

/** Lateral extent of a built deck about its own centreline — used by tests. */
export const geometryLateralExtent = (geometry: THREE.BufferGeometry, axis: 'x' | 'z'): number => {
  const position = geometry.getAttribute('position');
  // An empty scene builds an empty buffer, and `max - min` over no vertices is
  // `-Infinity`, which propagates silently into whatever compares against it.
  if (!position || position.count === 0) return 0;
  const offset = axis === 'x' ? 0 : 2;
  let min = Infinity;
  let max = -Infinity;
  for (let index = 0; index < position.count; index += 1) {
    const value = position.array[index * 3 + offset];
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return max - min;
};
