/**
 * The **rendered** ground surface — the piecewise-linear triangle mesh the
 * player actually sees — as a sampler, plus the lattice description the ground
 * builders publish to define it.
 *
 * `getTerrainHeight` is the analytic multi-octave field. The ground mesh is a
 * triangulation of that field on a coarse lattice (130–521 m vertex spacing for
 * Summit's uniform plane, 24–84 m in Canyon's core with far coarser rings
 * beyond). Over convex terrain a drawn triangle is a *chord* under the analytic
 * curve, so the two surfaces disagree by tens of metres mid-triangle — measured
 * up to 249 m on Summit LOW. Collision tested against the analytic field
 * therefore fires while the aircraft is visibly in open air.
 *
 * The rule that came out of that fix, and which the vegetation fix extends:
 *
 * - **What exists and where** — gates, which trees spawn, their (x, z), the
 *   slope/altitude/zone tests that accept them, the water bodies and the mesh's
 *   own vertices — stays on the **analytic** field. It must not move when the
 *   player drags the graphics slider, and the analytic field is the one surface
 *   every tier agrees on.
 * - **What the world touches** — collision, ground-settle, and the height a
 *   plant or prop *stands at* — samples **this module**. Anchoring a plant to
 *   the analytic field while drawing a chord underneath it leaves it hanging in
 *   the air (measured p50 4.33 m, worst 207 m, at Summit LOW).
 *
 * Only Y moves. That keeps the world's layout tier-independent while every
 * plant still meets the ground the player can see.
 *
 * Deliberately dependency-free: the height field is injected rather than
 * imported, so this module sits *below* both `engine/worlds/` (the dispatcher
 * binds the active world's field to it) and `engine/environment/groundMeshData`
 * (the mesher shares {@link groundGridLattice}) with no import cycle.
 */

/** Axis-aligned world-space rect that one ground piece was meshed over. */
export interface GroundGridRegion {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Vertex lattice a region resolves to at a given spacing. */
export interface GroundGridLattice {
  cols: number;
  rows: number;
  stepX: number;
  stepZ: number;
}

/**
 * How a region + requested spacing becomes an actual vertex lattice. The
 * requested spacing rarely divides the region exactly, so the real step is the
 * span divided by the rounded column/row count — the mesher and the sampler
 * must agree on this or the sampler reads the wrong cell. Single source of
 * truth for both (`buildGroundGridData` and {@link createRenderedGroundSampler}).
 */
export const groundGridLattice = (region: GroundGridRegion, spacing: number): GroundGridLattice => {
  const spanX = region.maxX - region.minX;
  const spanZ = region.maxZ - region.minZ;
  const cols = Math.max(2, Math.round(spanX / spacing) + 1);
  const rows = Math.max(2, Math.round(spanZ / spacing) + 1);
  return { cols, rows, stepX: spanX / (cols - 1), stepZ: spanZ / (rows - 1) };
};

/** One meshed piece of ground: the rect it covers and the spacing it was meshed at. */
export interface RenderedGroundPiece {
  readonly region: GroundGridRegion;
  readonly spacing: number;
}

/**
 * The drawn ground surface as the exact set of pieces its builder emitted.
 * Both ground builds collapse to this one shape: Summit's uniform
 * `PlaneGeometry(groundSize, groundSize, seg, seg)` is a single piece spanning
 * the world at `groundSize / seg` spacing, and Canyon's chunked LOD is one
 * piece per core chunk plus one per mid/outer ring rect — at the spacing
 * `ringSpacingFor`'s vertex budget actually settled on, never a recomputed one.
 * Pieces tile the meshed footprint without overlapping.
 */
export interface RenderedGroundLattice {
  readonly pieces: readonly RenderedGroundPiece[];
}

export type GroundHeightSampler = (x: number, z: number) => number;

/**
 * Direct-mapped cache of the four corner heights of the lattice cell a query
 * landed in, so a repeat visit to a cell costs a hash instead of four runs of
 * the (~1.35 µs) multi-octave field. Power of two so the slot mask is a
 * bitwise AND.
 *
 * Sized for the *scattered* consumer, not the local one. The flight loop asks
 * for a couple of dozen points inside a handful of metres and would be happy
 * with eight slots; **placement** grounds a whole streamed chunk's worth of
 * plants (up to 3800 blades over a 2000 m chunk) in random order, which touches
 * every lattice cell in that chunk — ~1300 of them at the finest tier. Measured
 * over one such chunk at ULTRA: 8 slots 21.3 ms, 1024 slots 10.8 ms, 4096 slots
 * 4.0 ms. 4096 costs ~180 KB per sampler (one per thread) and changes nothing
 * for the flight loop, whose working set still occupies a handful of slots.
 */
const CELL_CACHE_SLOTS = 4096;
const CELL_CACHE_MASK = CELL_CACHE_SLOTS - 1;

/**
 * Build a sampler for the surface described by `lattice`, evaluating corner
 * heights with `sampleAnalyticHeight` (the active world's `getTerrainHeight` —
 * the same function the mesher fed into the vertex buffer, so the sampler and
 * the drawn mesh cannot disagree at a vertex).
 *
 * The returned closure allocates nothing per call: piece descriptions are
 * flattened into typed arrays up front and the hot path is pure scalar math.
 */
export const createRenderedGroundSampler = (
  lattice: RenderedGroundLattice,
  sampleAnalyticHeight: GroundHeightSampler,
): GroundHeightSampler => {
  const count = lattice.pieces.length;
  if (count === 0) {
    // No ground was meshed (nothing drawn to collide with) — the analytic field
    // is the only surface there is.
    return sampleAnalyticHeight;
  }

  const pieceMinX = new Float64Array(count);
  const pieceMaxX = new Float64Array(count);
  const pieceMinZ = new Float64Array(count);
  const pieceMaxZ = new Float64Array(count);
  const pieceStepX = new Float64Array(count);
  const pieceStepZ = new Float64Array(count);
  const pieceLastCol = new Int32Array(count);
  const pieceLastRow = new Int32Array(count);

  let worldMinX = Number.POSITIVE_INFINITY;
  let worldMaxX = Number.NEGATIVE_INFINITY;
  let worldMinZ = Number.POSITIVE_INFINITY;
  let worldMaxZ = Number.NEGATIVE_INFINITY;

  for (let index = 0; index < count; index += 1) {
    const { region, spacing } = lattice.pieces[index];
    const grid = groundGridLattice(region, spacing);
    pieceMinX[index] = region.minX;
    pieceMaxX[index] = region.maxX;
    pieceMinZ[index] = region.minZ;
    pieceMaxZ[index] = region.maxZ;
    pieceStepX[index] = grid.stepX;
    pieceStepZ[index] = grid.stepZ;
    // Index of the last *cell* (quad), not the last vertex.
    pieceLastCol[index] = grid.cols - 2;
    pieceLastRow[index] = grid.rows - 2;
    worldMinX = Math.min(worldMinX, region.minX);
    worldMaxX = Math.max(worldMaxX, region.maxX);
    worldMinZ = Math.min(worldMinZ, region.minZ);
    worldMaxZ = Math.max(worldMaxZ, region.maxZ);
  }

  // Pieces are visited in flight order, so the piece a query lands in is almost
  // always the previous one; the linear scan is the (rare) fallback. On a LOD
  // seam — the shared edge of a fine and a coarse piece — either answer is a
  // real drawn surface, and the mesh's skirts already cover the crack between
  // them, so resolving to whichever piece owns the point is correct.
  let lastPiece = 0;
  const pieceAt = (x: number, z: number): number => {
    if (
      x >= pieceMinX[lastPiece] && x <= pieceMaxX[lastPiece]
      && z >= pieceMinZ[lastPiece] && z <= pieceMaxZ[lastPiece]
    ) {
      return lastPiece;
    }
    for (let index = 0; index < count; index += 1) {
      if (
        x >= pieceMinX[index] && x <= pieceMaxX[index]
        && z >= pieceMinZ[index] && z <= pieceMaxZ[index]
      ) {
        lastPiece = index;
        return index;
      }
    }
    return -1;
  };

  const cachePiece = new Int32Array(CELL_CACHE_SLOTS).fill(-1);
  const cacheCol = new Int32Array(CELL_CACHE_SLOTS);
  const cacheRow = new Int32Array(CELL_CACHE_SLOTS);
  const cacheHeights = new Float64Array(CELL_CACHE_SLOTS * 4);

  return (x: number, z: number): number => {
    // Outside the meshed footprint there is no drawn ground; clamp onto its
    // edge so the surface stays continuous rather than snapping to a different
    // (analytic) value at the boundary.
    const sampleX = x < worldMinX ? worldMinX : (x > worldMaxX ? worldMaxX : x);
    const sampleZ = z < worldMinZ ? worldMinZ : (z > worldMaxZ ? worldMaxZ : z);
    const piece = pieceAt(sampleX, sampleZ);
    if (piece < 0) {
      return sampleAnalyticHeight(x, z);
    }

    const originX = pieceMinX[piece];
    const originZ = pieceMinZ[piece];
    const stepX = pieceStepX[piece];
    const stepZ = pieceStepZ[piece];
    const gridX = (sampleX - originX) / stepX;
    const gridZ = (sampleZ - originZ) / stepZ;

    // Containment guarantees gridX/gridZ >= 0, so truncation is floor.
    let col = gridX | 0;
    let row = gridZ | 0;
    const lastCol = pieceLastCol[piece];
    const lastRow = pieceLastRow[piece];
    if (col > lastCol) col = lastCol;
    if (row > lastRow) row = lastRow;

    const slot = ((col * 73856093) ^ (row * 19349663) ^ (piece * 83492791)) & CELL_CACHE_MASK;
    const base = slot * 4;
    let h00: number;
    let h10: number;
    let h11: number;
    let h01: number;
    if (cachePiece[slot] === piece && cacheCol[slot] === col && cacheRow[slot] === row) {
      h00 = cacheHeights[base];
      h10 = cacheHeights[base + 1];
      h11 = cacheHeights[base + 2];
      h01 = cacheHeights[base + 3];
    } else {
      const x0 = originX + col * stepX;
      const x1 = originX + (col + 1) * stepX;
      const z0 = originZ + row * stepZ;
      const z1 = originZ + (row + 1) * stepZ;
      h00 = sampleAnalyticHeight(x0, z0);
      h10 = sampleAnalyticHeight(x1, z0);
      h11 = sampleAnalyticHeight(x1, z1);
      h01 = sampleAnalyticHeight(x0, z1);
      cachePiece[slot] = piece;
      cacheCol[slot] = col;
      cacheRow[slot] = row;
      cacheHeights[base] = h00;
      cacheHeights[base + 1] = h10;
      cacheHeights[base + 2] = h11;
      cacheHeights[base + 3] = h01;
    }

    const fx = gridX - col;
    const fz = gridZ - row;
    // Both builders split every quad along the same diagonal, from the
    // (col, row+1) corner to the (col+1, row) corner: THREE.PlaneGeometry emits
    // (a, b, d) / (b, c, d) with a=(ix,iy), b=(ix,iy+1), c=(ix+1,iy+1),
    // d=(ix+1,iy), and buildGroundGridData emits (a, d, b) / (b, d, e) with
    // a=(col,row), b=(col+1,row), d=(col,row+1), e=(col+1,row+1). So the
    // near-corner triangle is {h00, h10, h01} whenever fx + fz <= 1.
    if (fx + fz <= 1) {
      return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    }
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  };
};
