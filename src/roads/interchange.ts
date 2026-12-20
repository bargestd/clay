// Procedural interchanges: a kit of decks seeded from the pipeline's elevated parts (tools/roads/interchanges.py ->
// interchanges.gen.ts), built with the same structural deck builder as every flyover in the city (wasm/accra-ground/src/deck.rs:
// box girders, F-shape barriers, hammerhead or portal piers clear of the roads below, panel-walled approaches, lamp
// posts, merges resolved), and placed like any structure: the toolbox moves, turns and stretches the whole kit, scales
// its levels, and raises, lowers, hides or re-types single decks to fit the real one. Its zone tells the road chunks to
// leave the pipeline's own decks out, so the kit merges with the ground roads where its ramps come down.
import { GroundKit, type GroundTerrain } from '../wasm/ground/accra_ground.js';
import type { InterchangeSite, StructureEdit } from './types';

export interface KitMeshes {
  solid: { positions: Float32Array; colors: Uint8Array; layers: Uint8Array; indices: Uint32Array } | null;
  decals: { positions: Float32Array; uvs: Float32Array; params: Uint8Array; indices: Uint32Array } | null;
  /** per triangle of `solid`: the deck it belongs to (index into deckIds) */
  triDeck: Uint16Array;
  deckIds: string[];
  /** the root's height: geometry is relative to it */
  z0: number;
  tris: number;
}

/** Deck edges as Street View shows them (Oct 2024): a low concrete parapet with a steel railing of posts and three rails
 *  instead of the default F-shape barrier. */
const EDGE: Record<string, 'f' | 'rail'> = { 'ic-circle': 'rail', 'ic-obetsebi': 'rail', 'ic-apenkwa': 'rail', 'ic-achimota': 'rail' };

/** Long spans that stay up between their ends, as Street View shows them (the elevation solve kept a long bridge only
 *  as high as the roads it crosses need, so the Achimota flyover sat 1 to 2.5 m above the ground for most of its 484 m
 *  and its girder became a wall; the real deck is about 6 m up on V piers, cars parked under it): a span deck longer
 *  than `minLen` rises from its ends at `grade` to `h` m above the ground and holds that height. Only for kits made
 *  before 29 Oct 2026 (no `z`): since then the pipeline lifts long spans itself (roads.py HOLD_*), lanes and all. */
const HOLD: Record<string, { h: number; grade: number; minLen: number }> = { 'ic-achimota': { h: 6.5, grade: 0.05, minLen: 200 } };

/**
 * Build a kit in its own axes: u along the heading, v to its left (the root object places it), standing at (x, y) on
 * `ground` (wasm/accra-ground/src/kit.rs). Piers keep clear of the ground roads under it. Where it was laid (not moved,
 * turned or stretched) its decks take the pipeline's absolute heights, as the city's decks do (straight between their
 * points, where the cars on them are), rather than following the ground.
 */
export function buildInterchange(site: InterchangeSite, e: StructureEdit | undefined, ground: GroundTerrain, x: number, y: number, heading: number): KitMeshes {
  const [su, sh, sv] = e?.scale ?? [1, 1, 1];
  const inPlace = Math.hypot(x - site.x, y - site.y) < 0.05 && Math.abs(heading) < 1e-4 && su === 1 && sv === 1;
  const hold = HOLD[site.id];
  const at = [x, y, Math.cos(heading), Math.sin(heading), su, sv, (e?.levels ?? 1) * sh, inPlace ? 1 : 0, EDGE[site.id] === 'rail' ? 1 : 0,
    hold?.h ?? 0, hold?.grade ?? 0, hold?.minLen ?? 0];
  const rows: number[] = [], ids: string[] = [];
  site.decks.forEach((d, i) => {
    const de = e?.decks?.[d.id];
    if (de?.hidden) return;
    const z = d.z?.length === d.e.length ? d.z : null;
    rows.push(i, d.w, (de?.span ?? d.span) ? 1 : 0, d.mat, d.lanes, d.oneway ? 1 : 0, de?.dh ?? 0, d.path.length, z ? 1 : 0);
    for (const p of d.path) rows.push(p[0], p[1]);
    rows.push(...d.e, ...(d.fl ?? d.e.map(() => 0)), ...(z ?? []));
    ids.push(d.id);
  });
  const k = new GroundKit(ground, Float64Array.from(at), Float64Array.from(site.under.flat()), Float64Array.from(rows), ids.length);
  const built = k.built(), indices = k.indices(), paint = k.paint_indices();
  const out: KitMeshes = {
    solid: indices.length ? { positions: k.positions(), colors: k.colors(), layers: k.layers(), indices } : null,
    decals: paint.length ? { positions: k.paint_positions(), uvs: k.paint_uvs(), params: k.paint_params(), indices: paint } : null,
    triDeck: k.tri(), deckIds: ids.filter((_, i) => built[i]), z0: k.z0(), tris: (indices.length + paint.length) / 3,
  };
  k.free();
  return out;
}

/** the kit's zone in world coordinates for a placement */
export function kitZone(site: InterchangeSite, x: number, y: number, heading: number, e?: StructureEdit): [number, number][] {
  const [su, , sv] = e?.scale ?? [1, 1, 1];
  const ch = Math.cos(heading), sh = Math.sin(heading);
  return site.zone.map(([u, v]) => [x + u * su * ch - v * sv * sh, y + u * su * sh + v * sv * ch] as [number, number]);
}
