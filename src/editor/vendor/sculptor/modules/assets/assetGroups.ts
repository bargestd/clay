/**
 * Group assets: one library card that places a whole arrangement.
 *
 * "Beach" is not an asset, it is a *scene* — palms set back from the water,
 * coconuts fallen under them, a boat drawn up on the sand, weed at the tide
 * line. Authoring that one card at a time is the tedium this removes.
 *
 * WHAT A GROUP BECOMES. Not a new entity kind and not a baked mesh: a `group`
 * entity with ordinary `asset` children, so it drops straight into the scene
 * graph the editor already has (`state/sceneGraph.ts`). The author gets one
 * thing to select and move, an expandable node in Layers, and — crucially — the
 * ability to open it up and delete the one palm they did not want. A baked group
 * would take all of that away.
 *
 * DETERMINISM. Layouts come from `mulberry32` seeded off the group id and the
 * placement seed, never `Math.random()`. Two authors who place "Beach" with the
 * same seed get the same beach, and a screenshot taken today reproduces
 * tomorrow. The old `placeAsset` rotated by `Math.random()`, which meant an
 * asset's rotation could not be reasoned about at all.
 */
import { mulberry32, hashString } from '@sculptor/math/prng';
import type { AssetDef } from './assetRegistry';

/** One member slot in an arrangement. */
export interface GroupMember {
  /** Library asset id to place. */
  readonly assetId: string;
  /** How many to scatter (inclusive range; `[n, n]` for exactly n). */
  readonly count: readonly [number, number];
  /** Radial band from the group origin, in metres. */
  readonly radius: readonly [number, number];
  /** Uniform scale jitter applied on top of the asset's own fit. */
  readonly scale?: readonly [number, number];
  /**
   * Angular band in turns (0..1) measured from +X. Lets an arrangement have a
   * "seaward" side — a boat drawn up on the shore is not scattered all round.
   */
  readonly arc?: readonly [number, number];
  /**
   * Keep this far from other members **of the same asset**, in metres — the
   * anti-clumping distance. Deliberately not measured against the whole
   * arrangement: a street lamp wants 8 m from the next lamp, not 8 m of
   * clearance from every traffic cone, and the latter reading makes a late slot
   * with a large spacing effectively unplaceable.
   */
  readonly spacing?: number;
}

export interface AssetGroupDef {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly description: string;
  readonly members: readonly GroupMember[];
}

/** A resolved placement, in the group's local XZ frame. */
export interface PlacedMember {
  readonly assetId: string;
  readonly position: readonly [number, number, number];
  readonly rotationY: number;
  readonly scale: number;
}

const TWO_PI = Math.PI * 2;
/** Candidate positions tried per member before the constraints are given up on. */
const PLACEMENT_ATTEMPTS = 24;
/** Clearance kept from *every* other member, so nothing interpenetrates. */
const MIN_MEMBER_GAP = 0.6;

export const ASSET_GROUPS: readonly AssetGroupDef[] = [
  {
    id: 'beach',
    name: 'Beach',
    icon: '🏖',
    description: 'Palms, fallen coconuts, weed at the tide line and a boat drawn up on the sand.',
    members: [
      { assetId: 'beach/coconut-palm', count: [3, 5], radius: [6, 16], scale: [0.85, 1.25], spacing: 4 },
      { assetId: 'beach/green-coconut', count: [4, 8], radius: [3, 14], scale: [0.8, 1.2], spacing: 0.8 },
      { assetId: 'beach/sea-weed', count: [3, 6], radius: [14, 21], arc: [0.42, 0.58], spacing: 1.6 },
      { assetId: 'beach/fishing-boat-iii', count: [1, 1], radius: [12, 16], arc: [0.45, 0.55] },
      { assetId: 'proc/parasol', count: [1, 2], radius: [5, 11], spacing: 3 },
      { assetId: 'proc/deckchair', count: [2, 3], radius: [4, 10], spacing: 1.4 },
      { assetId: 'proc/driftwood', count: [2, 4], radius: [8, 18], spacing: 2.5 },
      { assetId: 'proc/rock', count: [3, 6], radius: [10, 20], scale: [0.6, 1.5], spacing: 2 },
    ],
  },
  {
    id: 'harbour',
    name: 'Harbour',
    icon: '⚓',
    description: 'Jetty posts, crab pots, barrels and a moored buoy.',
    members: [
      { assetId: 'proc/jetty-post', count: [4, 7], radius: [3, 12], spacing: 2.2 },
      { assetId: 'proc/crab-pot', count: [3, 6], radius: [2, 8], spacing: 1.3 },
      { assetId: 'proc/barrel', count: [2, 5], radius: [2, 7], spacing: 1.1 },
      { assetId: 'proc/crate', count: [2, 4], radius: [2, 6], spacing: 1.2 },
      { assetId: 'proc/buoy', count: [1, 2], radius: [9, 14], arc: [0.4, 0.6] },
      { assetId: 'beach/fishing-boat-iii', count: [1, 1], radius: [10, 14], arc: [0.42, 0.58] },
    ],
  },
  {
    id: 'roadside',
    name: 'Roadside',
    icon: '🚧',
    description: 'Cones, barriers and lamps — a works layout to drop along a road.',
    members: [
      { assetId: 'props/road-cone', count: [5, 9], radius: [2, 14], spacing: 1.6 },
      { assetId: 'proc/barrier', count: [2, 4], radius: [4, 12], spacing: 3 },
      { assetId: 'proc/lamp', count: [1, 2], radius: [6, 12], spacing: 8 },
      { assetId: 'proc/signpost', count: [1, 2], radius: [3, 10], spacing: 4 },
    ],
  },
  {
    id: 'car-park',
    name: 'Car Park',
    icon: '🅿️',
    description: 'Parked cars with bollards and a lamp.',
    members: [
      { assetId: 'vehicles/low-poly-cars-pack', count: [1, 2], radius: [2, 9], spacing: 6 },
      { assetId: 'vehicles/mazda-rx7', count: [1, 2], radius: [3, 11], spacing: 4 },
      { assetId: 'vehicles/mitsubishi-l200', count: [1, 1], radius: [4, 11], spacing: 4 },
      { assetId: 'proc/bollard', count: [4, 7], radius: [10, 14], spacing: 2.4 },
      { assetId: 'proc/lamp', count: [1, 1], radius: [6, 10] },
    ],
  },
  {
    id: 'rock-field',
    name: 'Rock Field',
    icon: '🪨',
    description: 'Scattered boulders and rocks with reeds between them.',
    members: [
      { assetId: 'proc/boulder', count: [2, 4], radius: [3, 16], scale: [0.7, 1.6], spacing: 5 },
      { assetId: 'proc/rock', count: [6, 12], radius: [2, 20], scale: [0.5, 1.8], spacing: 1.8 },
      { assetId: 'proc/reeds', count: [3, 7], radius: [4, 18], spacing: 2 },
    ],
  },
  {
    id: 'farmyard',
    name: 'Farmyard',
    icon: '🌾',
    description: 'Hay bales, pallets, a shed and fencing.',
    members: [
      { assetId: 'proc/shed', count: [1, 1], radius: [6, 9] },
      { assetId: 'proc/haybale', count: [3, 6], radius: [3, 13], spacing: 2 },
      { assetId: 'proc/pallet', count: [2, 4], radius: [2, 9], spacing: 1.6 },
      { assetId: 'proc/fence', count: [2, 4], radius: [12, 16], spacing: 5 },
      { assetId: 'proc/watertower', count: [0, 1], radius: [10, 14] },
    ],
  },
];

/** Integer in `[lo, hi]`, inclusive at both ends. */
const countIn = (rng: () => number, [lo, hi]: readonly [number, number]) =>
  Math.max(0, Math.round(lo + rng() * (hi - lo)));

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Resolve an arrangement into concrete local placements.
 *
 * Pure: no store, no three.js, no DOM — which is what lets the determinism and
 * spacing guarantees be asserted directly. Y is always 0; the caller drops each
 * member onto the terrain, because only the caller knows the heightfield.
 *
 * Positions are rejection-sampled under two constraints: `spacing` against
 * others of the same asset, and a small `MIN_MEMBER_GAP` against everything, so
 * nothing interpenetrates.
 *
 * Both constraints **relax as attempts run out** rather than the slot being
 * skipped. A skip loses a member the arrangement promised — "Beach" without its
 * boat — and it loses it silently, on some seeds only, which is the worst kind
 * of bug to notice. Degrading the spacing instead means every declared member
 * always appears, and a crowded group merely reads as crowded.
 */
export function resolveGroup(def: AssetGroupDef, seed: number): PlacedMember[] {
  const rng = mulberry32((hashString(def.id) ^ (seed * 2654435761)) >>> 0);
  const placed: PlacedMember[] = [];

  for (const member of def.members) {
    const n = countIn(rng, member.count);
    const [arcFrom, arcTo] = member.arc ?? [0, 1];
    const spacing = member.spacing ?? 0;

    for (let i = 0; i < n; i++) {
      for (let attempt = 0; attempt < PLACEMENT_ATTEMPTS; attempt++) {
        const angle = lerp(arcFrom, arcTo, rng()) * TWO_PI;
        // sqrt keeps the scatter uniform over the annulus rather than crowding
        // the inner edge, which is what a linear radius would do.
        const t = Math.sqrt(rng());
        const radius = lerp(member.radius[0], member.radius[1], t);
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const [sLo, sHi] = member.scale ?? [1, 1];
        const candidate: PlacedMember = {
          assetId: member.assetId,
          position: [x, 0, z],
          rotationY: rng() * TWO_PI,
          scale: lerp(sLo, sHi, rng()),
        };

        // 1 on the first attempt, 0 on the last: the final candidate is always
        // accepted, so a declared member can never go missing.
        const relax = 1 - attempt / (PLACEMENT_ATTEMPTS - 1);
        const sameKindMin = spacing * relax;
        const anyMin = MIN_MEMBER_GAP * relax;
        const crowded = placed.some((p) => {
          const d = Math.hypot(p.position[0] - x, p.position[2] - z);
          return d < (p.assetId === member.assetId ? Math.max(sameKindMin, anyMin) : anyMin);
        });
        if (crowded) continue;

        placed.push(candidate);
        break;
      }
    }
  }

  return placed;
}

/** Group definitions as library cards, so they shelve beside ordinary assets. */
export const groupAssetDefs = (): AssetDef[] =>
  ASSET_GROUPS.map((g) => ({
    id: `group/${g.id}`,
    name: g.name,
    category: 'Groups',
    icon: g.icon,
    kind: 'group' as const,
    group: g.id,
    tags: [...`${g.name} ${g.description}`.toLowerCase().split(/[^a-z]+/).filter((t) => t.length > 2), 'group'],
  }));

export const groupById = (id: string): AssetGroupDef | undefined => ASSET_GROUPS.find((g) => g.id === id);
