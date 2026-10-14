/**
 * Where a road *stands*, as opposed to where it *is*.
 *
 * The game's rule (`engine/worlds/shared/renderedGround.ts`): the analytic
 * height field decides placement — what exists and where — while the height a
 * thing stands at comes from the **drawn triangulation**. Anchoring to the
 * analytic field while drawing a chord underneath leaves objects hanging in the
 * air; that mistake cost this project 249 m phantom crashes and 80% of its
 * vegetation floating.
 *
 * In the editor the analytic field is `Heightfield.sampleWorld` (bilinear over
 * the 257² sample grid) and the drawn surface is `buildTileGeometry`'s quadtree
 * triangulation of it. So the same split applies here:
 *
 * - **Route** — a road's control points, a car park's polygon, a junction's
 *   node position — is authored data in XZ only. Nothing in this module ever
 *   stores a Y.
 * - **Height** — every vertex the ribbon emits — comes from the sampler below,
 *   which is the game's own {@link createRenderedGroundSampler} pointed at the
 *   editor's tile lattice. The interpolation math is *reused*, not reimplemented:
 *   a second copy is exactly the drift this whole discipline exists to prevent.
 *
 * ## The one approximation, stated plainly
 *
 * The editor's drawn surface is camera-dependent: `TerrainRenderer` swaps tiles
 * between LODs as the camera moves, so "the drawn triangulation" is not one
 * surface. Re-draping every road each time a tile swaps would rebuild the whole
 * network's geometry mid-orbit. Roads therefore drape onto the **finest** LOD
 * lattice — the surface the author sees when actually inspecting a road, and the
 * only camera-independent choice. At a distant, coarse LOD a road can visibly
 * float above (or sink into) the tile chord by that LOD's own chord error; a
 * small constant lift keeps the *visible* failure the harmless one.
 *
 * None of that reaches the game: the exported network carries XZ centrelines and
 * widths only, so the runtime re-drapes against its own rendered ground.
 */
/**
 * What this module needs of a terrain source, structurally.
 *
 * The editor passes its `Heightfield`, which satisfies this without being told
 * to. Naming the two members used — rather than importing the class — is what
 * keeps this file free of the editor, so the game can drape a road against its
 * own analytic field without the sculptor coming along behind it.
 */
export interface AnalyticHeightField {
  /** World units per side. */
  readonly size: number;
  sampleWorld(x: number, z: number): number;
}
import {
  createRenderedGroundSampler,
  type GroundHeightSampler,
  type RenderedGroundLattice,
} from '../features/flight-sim/engine/worlds/shared/renderedGround';

export type { GroundHeightSampler };

/** `TerrainRenderer`'s tile-subdivision default (`entities.ground.data.tileSegments`). */
export const DEFAULT_TILE_SEGMENTS = 24;

/**
 * Deepest quadtree level `TerrainRenderer` will subdivide to.
 *
 * Mirrors the `maxLevel` computed in `TerrainRenderer.QuadTerrain`, which does
 * not export it. Duplicated deliberately and pinned by a test rather than
 * re-derived from a different rule — if the renderer's formula changes, the test
 * is the thing that should fail.
 */
export const terrainMaxLevel = (worldSize: number): number =>
  Math.min(12, Math.max(2, Math.ceil(Math.log2(worldSize / 48))));

/** Vertex spacing of the finest drawn tile — the lattice roads ground to. */
export const drapeSpacing = (worldSize: number, tileSegments: number): number => {
  const tiles = 2 ** terrainMaxLevel(worldSize);
  return worldSize / (tiles * Math.max(1, tileSegments));
};

/**
 * How far apart road cross-sections are placed.
 *
 * Matching the drape lattice means a ribbon has a station wherever the ground
 * has a vertex, so the strip follows every fold instead of chording across it.
 * Clamped: below a metre the vertex count stops buying accuracy, above four the
 * ribbon starts cutting corners on real terrain.
 */
export const sampleStepFor = (spacing: number): number => Math.min(4, Math.max(1, spacing));

/**
 * Lift applied to every road vertex.
 *
 * Small enough to read as "on the ground" at any camera distance, large enough
 * to beat depth-buffer precision on the terrain underneath (the surface also
 * renders with a polygon offset). Markings add a second, smaller lift over the
 * surface for the same reason.
 */
export const ROAD_SURFACE_LIFT = 0.18;
export const ROAD_MARKING_LIFT = 0.06;

/** The whole world as a single uniform lattice piece at the finest tile spacing. */
export const drapeLattice = (worldSize: number, tileSegments: number): RenderedGroundLattice => {
  const half = worldSize / 2;
  return {
    pieces: [
      {
        region: { minX: -half, maxX: half, minZ: -half, maxZ: half },
        spacing: drapeSpacing(worldSize, tileSegments),
      },
    ],
  };
};

export interface GroundDrape {
  /** Height of the drawn ground at a world XZ. */
  readonly sample: GroundHeightSampler;
  /** Distance between drape lattice vertices, world units. */
  readonly spacing: number;
  /** Recommended along-path sampling step for ribbons built against this drape. */
  readonly step: number;
}

/**
 * Build the drape for a heightfield. One per (heightfield, terrain version,
 * tile density) — the sampler owns a 4096-slot cell cache, so it is created once
 * and reused across every road, junction and car park in a rebuild.
 */
export const createGroundDrape = (hf: AnalyticHeightField, tileSegments = DEFAULT_TILE_SEGMENTS): GroundDrape => {
  const spacing = drapeSpacing(hf.size, tileSegments);
  const sample = createRenderedGroundSampler(drapeLattice(hf.size, tileSegments), (x, z) => hf.sampleWorld(x, z));
  return { sample, spacing, step: sampleStepFor(spacing) };
};
