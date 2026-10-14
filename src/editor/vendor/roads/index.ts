/**
 * `src/roads/` — the shared road library.
 *
 * A sibling of `src/world-format/`, `src/atmosphere/`, `src/rocks/` and
 * `src/water/`, and engine-free for the same reason they are: the game
 * (`src/features/flight-sim/`, an imperative Three.js loop) and the sculptor
 * (`src/sculptor/`, a React Three Fiber app) both need roads, and the only
 * honest way for two apps with opposite rendering styles to agree on what a
 * road *is* is to share the maths rather than the renderer.
 *
 * It exists because of a hard wall rather than a preference. `tsconfig.app.json`
 * excludes `src/sculptor` and `@sculptor/*` is aliased only in the sculptor
 * project, so the game could not import the editor's road module at all — and
 * REDESIGN_PLAN §3.3's "port that logic; do not rewrite it. One implementation,
 * two callers" was unbuildable until this directory existed.
 *
 * Everything reachable from this file is plain TypeScript — no `three`, no DOM,
 * no React — so a profile can be resolved or a drape sampled inside a Web Worker
 * or asserted in a Node test. The code that touches the renderer lives in
 * `src/roads/three/` and is imported **directly** by each app; it is
 * deliberately not re-exported here, because re-exporting even a type would make
 * every consumer of this entry point a consumer of `three`.
 * `engineFreedom.test.ts` enforces that, and records the one exception that is
 * still open.
 *
 * What is here, roughly in dependency order:
 *
 *   geometry2d        pure XZ polygon maths — hulls, clipping, winding
 *   surfaces          what a carriageway is made of (asphalt/concrete/gravel/dirt)
 *   roadClasses       what class of road it is, and every number geometry needs
 *   groundDrape       the lattice a road is grounded to, and its sampler
 *   furnitureLimits   how much street furniture a run may carry
 *   busStops, carPark placement maths for the two laid-out furniture kinds
 *
 * The topology solver (`three/network.ts`) is one import away from belonging
 * here too: it takes `RoadInput`, knows nothing of any entity model, and reaches
 * `three` only through `roadPath`'s use of `CatmullRomCurve3`. Replacing that
 * with a plain centripetal Catmull-Rom evaluator moves the graph builder — the
 * most reusable thing in the package — into the engine-free core.
 */
export * from './geometry2d';
export * from './surfaces';
export * from './roadClasses';
export * from './groundDrape';
export * from './furnitureLimits';
export * from './busStops';
export * from './carPark';
