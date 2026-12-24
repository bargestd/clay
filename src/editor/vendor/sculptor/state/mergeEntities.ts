/**
 * Merge: several selected entities collapse into one.
 *
 * ## What "mergeable" means here
 *
 * Not "has geometry that could be welded" — the editor is a *parametric* scene
 * graph, and its entities are recipes (a road is a centreline and a class, a
 * vegetation layer is a scatter definition, a folder is a set of members). Two
 * things are mergeable when **one recipe of the same kind can express both
 * exactly**. Anything else would be a lossy re-authoring dressed up as an edit,
 * and the author would only find out later.
 *
 * That gives one rule and three strategies:
 *
 * > Entities merge when they are the same kind, share a parent, are unlocked, and
 * > that kind knows how to state the pair as a single instance of itself.
 *
 * | Kind | Merges when | Result |
 * |------|-------------|--------|
 * | `road` | all are plain roads (not roundabouts/car parks/signal schemes), share a road class, and their centrelines join **end to end** within {@link JOIN_TOLERANCE} | one road along the concatenated centreline |
 * | `vegetation` | same species, same scatter region (the layer transform) and the same height/slope/scale band | one layer: counts summed, painted instances concatenated |
 * | `group` | neither is a generated composite | one folder holding both folders' members, each keeping its world placement |
 *
 * Everything else is **refused with a reason**, which the Layers panel shows on
 * the disabled button. A silent no-op is the one outcome this must never have:
 * the previous version of this feature request was rejected precisely because a
 * greyed-out button that says nothing is indistinguishable from a broken one.
 *
 * ### Why not "same kind is enough"
 *
 * Two buildings, two rocks or two assets have no combined form — their entire
 * definition is one placement each, and "one entity in two places" is not
 * representable. Those are what **grouping** is for, and the refusal says so.
 *
 * Pure: entities in, a plan out. The store applies the plan; nothing here mutates.
 */
import type { EntityBase, Vec3 } from '@sculptor/core/types';
import { isCompositeRoot } from '@sculptor/modules/roads/compositeGroup';
import { roadClassOf } from '../../roads/roadClasses';
import { entityWorldPoints, recenter, roadPrimitiveOf } from '@sculptor/modules/roads/roadEntity';
import type { PlanarPoint } from '../../roads/three/roadPath';
import { ancestorsOf, childIdsOf, localTransformUnder, type EntityMap } from './sceneGraph';

/** How close two centreline ends must be to count as the same point, in metres. */
export const JOIN_TOLERANCE = 2;

export interface MergeAdoption {
  readonly id: string;
  readonly parentId: string;
  readonly position: Vec3;
  readonly rotation: Vec3;
}

export interface MergeAccepted {
  readonly ok: true;
  /** Replaces the first source in place — same id, so it keeps its row and slot. */
  readonly merged: EntityBase;
  /** Sources that disappear. Applied *after* {@link adopted}, so kept children survive. */
  readonly consumedIds: readonly string[];
  /** Entities that change parent (a folder merge adopts the other folders' members). */
  readonly adopted: readonly MergeAdoption[];
  /** One line for the history label and the button tooltip. */
  readonly summary: string;
}

export interface MergeRejected {
  readonly ok: false;
  readonly reason: string;
}

export type MergePlan = MergeAccepted | MergeRejected;

const reject = (reason: string): MergeRejected => ({ ok: false, reason });

/** Accra Flight seam: planners for the game's own kinds, by kind (src/editor/merge.ts registers them) */
export const accraMergePlanners = new Map<string, (sources: readonly EntityBase[], entities: EntityMap) => MergePlan>();

/** Kinds that are handles on something else, or singletons. Never merged. */
const UNMERGEABLE_KINDS = new Set(['terrain', 'weather', 'worldpart', 'light', 'seapart']);

/** Why a kind with no strategy cannot have one, in the author's terms. */
const NO_STRATEGY_REASON: Readonly<Record<string, string>> = {
  building: 'Two buildings have no combined form — group them into a folder instead.',
  rock: 'Two rocks have no combined form — group them into a folder instead.',
  asset: 'Imported models cannot be merged — group them into a folder instead.',
  water: 'Water bodies each have their own basin — group them into a folder instead.',
  aquatic: 'Aquatic zones each have their own volume — group them into a folder instead.',
  bridge: 'Bridges carry a specific road — group them into a folder instead.',
  tunnel: 'Tunnels carry a specific road — group them into a folder instead.',
  powerline: 'Power lines each have their own run — group them into a folder instead.',
  settlement: 'Towns are generated from their own seed — group them into a folder instead.',
};

const effectiveLocked = (entity: EntityBase, entities: EntityMap): boolean =>
  entity.locked || ancestorsOf(entity.id, entities).some((ancestor) => ancestor.locked);

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const sameNumbers = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((value, i) => value === b[i]);

/**
 * The plan for merging `ids`, or the reason there isn't one.
 *
 * Order matters: `ids[0]` survives (keeping its id, its name and its row), and
 * the rest fold into it.
 */
export const planMerge = (ids: readonly string[], entities: EntityMap): MergePlan => {
  const sources = ids.map((id) => entities[id]).filter((entity): entity is EntityBase => entity !== undefined);
  if (sources.length < 2) return reject('Select two or more entities to merge.');

  const locked = sources.find((entity) => effectiveLocked(entity, entities));
  if (locked !== undefined) return reject(`“${locked.name}” is locked — unlock it to merge.`);

  const kinds = Array.from(new Set(sources.map((entity) => entity.kind)));
  if (kinds.length > 1) {
    return reject(`Merge needs one kind at a time (selected: ${kinds.join(', ')}).`);
  }
  const kind = kinds[0];
  if (UNMERGEABLE_KINDS.has(kind)) return reject(`${kind} layers cannot be merged.`);

  // Accra Flight seam: the game's kerbs, walls, drains and surfaces merge by its own rules (src/editor/merge.ts), from
  // whichever groups they are in (a city kerb is filed under its block, a drawn one under "Drawn kerbs")
  const own = accraMergePlanners.get(kind);
  if (own) return own(sources, entities);

  const parentIds = new Set(sources.map((entity) => entity.parentId));
  if (parentIds.size > 1) {
    return reject('Merge only entities that sit in the same group.');
  }

  if (kind === 'road') return planRoadMerge(sources);
  if (kind === 'vegetation') return planVegetationMerge(sources);
  if (kind === 'group') return planGroupMerge(sources, entities);
  return reject(NO_STRATEGY_REASON[kind] ?? `${kind} entities cannot be merged.`);
};

// ---------------------------------------------------------------------------
// roads
// ---------------------------------------------------------------------------

const distance = (a: PlanarPoint, b: PlanarPoint): number => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * The polylines welded into one, or `null` if they do not form a single chain.
 *
 * Grows from **both ends** of the run built so far, so the selection order does
 * not have to be the road order — the author picks three segments in whatever
 * order they clicked them and gets the route they can see.
 */
export const chainPolylines = (
  polylines: readonly (readonly PlanarPoint[])[],
  tolerance = JOIN_TOLERANCE,
): PlanarPoint[] | null => {
  if (polylines.length === 0) return null;
  let chain = [...polylines[0]];
  const remaining = polylines.slice(1).map((line) => [...line]);

  while (remaining.length > 0) {
    const head = chain[0];
    const tail = chain[chain.length - 1];
    let joinedAt = -1;
    for (let i = 0; i < remaining.length; i += 1) {
      const line = remaining[i];
      const first = line[0];
      const last = line[line.length - 1];
      if (distance(tail, first) <= tolerance) chain = [...chain, ...line.slice(1)];
      else if (distance(tail, last) <= tolerance) chain = [...chain, ...[...line].reverse().slice(1)];
      else if (distance(head, last) <= tolerance) chain = [...line.slice(0, -1), ...chain];
      else if (distance(head, first) <= tolerance) chain = [...[...line].reverse().slice(0, -1), ...chain];
      else continue;
      joinedAt = i;
      break;
    }
    // Nothing left reaches either end: the selection is two runs, not one road.
    if (joinedAt < 0) return null;
    remaining.splice(joinedAt, 1);
  }
  return chain;
};

const planRoadMerge = (sources: readonly EntityBase[]): MergePlan => {
  const odd = sources.find((entity) => roadPrimitiveOf(entity) !== 'road');
  if (odd !== undefined) {
    return reject(`“${odd.name}” is a ${roadPrimitiveOf(odd)}, not a road — only plain roads merge.`);
  }
  const classes = Array.from(new Set(sources.map((entity) => roadClassOf(entity.data).id)));
  if (classes.length > 1) {
    return reject(`Merged roads must share a class (found ${classes.join(' and ')}).`);
  }
  const polylines = sources.map((entity) => entityWorldPoints(entity));
  const short = polylines.findIndex((line) => line.length < 2);
  if (short >= 0) return reject(`“${sources[short].name}” has no centreline to merge.`);

  const chain = chainPolylines(polylines);
  if (chain === null) return reject('These roads do not join end to end.');

  const first = sources[0];
  const { position, points } = recenter(chain);
  return {
    ok: true,
    merged: {
      ...first,
      // The chain is already in the parent's frame, so the merged road carries no
      // rotation or scale of its own — its points *are* the route.
      position,
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      data: { ...first.data, points },
    },
    consumedIds: sources.slice(1).map((entity) => entity.id),
    adopted: [],
    summary: `Merged ${sources.length} roads`,
  };
};

// ---------------------------------------------------------------------------
// vegetation
// ---------------------------------------------------------------------------

/** The fields that define *where and what* a layer scatters, beyond its species. */
const SCATTER_BAND = ['minHeight', 'maxHeight', 'maxSlope', 'minScale', 'maxScale', 'heightVar'] as const;

const planVegetationMerge = (sources: readonly EntityBase[]): MergePlan => {
  const first = sources[0];
  const species = first.data.species;
  const mismatch = sources.find((entity) => entity.data.species !== species);
  if (mismatch !== undefined) {
    return reject(`Vegetation layers merge only within one species (found ${String(species)} and ${String(mismatch.data.species)}).`);
  }
  for (const entity of sources.slice(1)) {
    if (
      !sameNumbers(entity.position, first.position) ||
      !sameNumbers(entity.rotation, first.rotation) ||
      !sameNumbers(entity.scale, first.scale)
    ) {
      return reject(`“${entity.name}” scatters over a different region — move it onto “${first.name}” first.`);
    }
    const differing = SCATTER_BAND.find((key) => finite(entity.data[key], 0) !== finite(first.data[key], 0));
    if (differing !== undefined) {
      return reject(`“${entity.name}” has a different ${differing} — the layers would not scatter the same.`);
    }
  }

  const painted: unknown[] = [];
  let count = 0;
  for (const entity of sources) {
    count += Math.max(0, finite(entity.data.count, 0));
    if (Array.isArray(entity.data.painted)) painted.push(...(entity.data.painted as unknown[]));
  }
  return {
    ok: true,
    merged: {
      ...first,
      data: { ...first.data, count, ...(painted.length > 0 ? { painted } : {}) },
    },
    consumedIds: sources.slice(1).map((entity) => entity.id),
    adopted: [],
    summary: `Merged ${sources.length} vegetation layers`,
  };
};

// ---------------------------------------------------------------------------
// groups
// ---------------------------------------------------------------------------

const planGroupMerge = (sources: readonly EntityBase[], entities: EntityMap): MergePlan => {
  const composite = sources.find((entity) => isCompositeRoot(entity));
  if (composite !== undefined) {
    return reject(`“${composite.name}” is generated from a recipe — ungroup it before merging.`);
  }
  const first = sources[0];
  const adopted: MergeAdoption[] = [];
  for (const donor of sources.slice(1)) {
    for (const childId of childIdsOf(donor.id, entities)) {
      const child = entities[childId];
      // World placement is preserved: the member does not move because its folder did.
      const local = localTransformUnder(child, first.id, entities);
      adopted.push({ id: childId, parentId: first.id, position: local.position, rotation: local.rotation });
    }
  }
  return {
    ok: true,
    merged: first,
    consumedIds: sources.slice(1).map((entity) => entity.id),
    adopted,
    summary: `Merged ${sources.length} groups`,
  };
};
