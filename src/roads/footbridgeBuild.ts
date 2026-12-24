// A footbridge's meshes, from its settings (./footbridge.ts) and the ground under it: the hand-over to Rust
// (wasm/accra-structs footbridge.rs). Only the structures worker loads this.
import { footbridgeMeshes } from '../gen/structs';
import { packConcrete } from '../surface/look';
import { footbridgeBox, PIERS, RAILS, STYLES, WAYS, type FootbridgeParams, type StructureMeshes } from './footbridge';
import type { FootbridgeSite } from './types';

/** the road material's clean concrete, on the presets without the concrete program (src/gen/roadKinds.ts L.concreteClean:
 *  the plain one is a warm brown, read as earth on a whole bridge) */
const CONCRETE_LAYER = 8;
/** the terrain's samples under a bridge (m) */
const CELL = 1.5;

/** a paint's colour as the vertices hold it (linear light, as three reads them) */
const rgb = (hex: string): number[] => { const n = parseInt(hex.replace('#', ''), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => 255 * ((v / 255 + 0.055) / 1.055) ** 2.4); };

/**
 * Build a footbridge (src/workers/structures.worker.ts). `ground(u, v)` is the terrain's height under a point in the
 * bridge's axes (the caller maps it to the world with the placement). The meshes are relative to z0, the walking surface.
 * `concrete`: its concrete in the concrete program's vertices, with its look (Quality.concrete).
 */
export function buildFootbridge(site: FootbridgeSite, p: FootbridgeParams, ground: (u: number, v: number) => number, concrete: boolean): StructureMeshes {
  const [su, sh, sw] = p.scale;
  const [u0, u1, v0, v1] = footbridgeBox(site, p);
  const nu = Math.ceil((u1 - u0) / CELL) + 2, nv = Math.ceil((v1 - v0) / CELL) + 2;
  const heights = new Float32Array(nu * nv);
  for (let j = 0, k = 0; j < nv; j++) for (let i = 0; i < nu; i++) heights[k++] = ground(u0 + i * CELL, v0 + j * CELL);
  const opt = Float32Array.of(STYLES.indexOf(p.style), p.deckH * sh, RAILS.indexOf(p.rail), PIERS.indexOf(p.pier), p.slope / 100, p.legs,
    WAYS.indexOf(p.stairs[0]), WAYS.indexOf(p.stairs[1]), WAYS.indexOf(p.ramp[0]), WAYS.indexOf(p.ramp[1]), p.width * sw, p.stairW, p.rampW, ...rgb(p.paint));
  // (stretched along the span, a way up moves with its end and keeps its size)
  const ways = site.ways.flatMap((w) => [w.end, w.kind === 'ramp' ? 1 : 0, w.line.length, ...w.line.flatMap(([u, v]) => [w.line[0][0] * su + u - w.line[0][0], v])]);
  return footbridgeMeshes([opt, Float32Array.from(site.path.flatMap(([u, v]) => [u * su, v])), site.main[0] * su, site.main[1] * su,
    Float32Array.from(site.roads.flatMap(([a, b]) => [a * su, b * su])), Float32Array.from(ways), heights, u0, v0, nu, CELL],
  concrete ? packConcrete(p.look) : null, CONCRETE_LAYER);
}
