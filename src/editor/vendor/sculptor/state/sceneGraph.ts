/**
 * The scene graph, as the store actually keeps it.
 *
 * ## Two facts this file makes explicit
 *
 * 1. **`entities` is ordered.** It is a `Record<string, EntityBase>` and every
 *    consumer that lists siblings — `ui/Hierarchy.tsx`'s child rows,
 *    `io/serialize.ts`'s `Object.values`, the history snapshot, `undo`'s rebuild
 *    of `order` — reads it in key-insertion order. Entity ids are never
 *    integer-like strings (`e_lz4k_7`, `ix_ramp_3`, `ground`), so that order is
 *    guaranteed by the language rather than by luck. Reordering a row therefore
 *    means *rebuilding the record with the keys in the new order*, which is what
 *    {@link reinsertKeys} does, and it is the only representation that survives
 *    a save/load round-trip and an undo.
 * 2. **`order` is a projection, not a second source of truth.** It is exactly
 *    the record's top-level keys — {@link topLevelOrder}. `undo`/`redo` and
 *    `loadProject` already rebuild it that way; before this file, `reorderTopLevel`
 *    was the one action that edited `order` *without* touching the record, so its
 *    result was silently reverted by the next undo and lost by the next save.
 *
 * ## Transforms
 *
 * Nesting composes **rigid ground-plane frames** — a translation and a heading —
 * exactly as `modules/roads/compositeGroup.ts` does when it flattens a composite
 * for the renderer. That agreement is the whole point: a re-parent that computed
 * its own idea of "world position" would move the mesh the moment the author let
 * go of the mouse. Scale is deliberately not inherited (see `CompositeFrame`),
 * and rotation about X/Z rides along on the entity untouched.
 *
 * Pure: plain data in, plain data out. No store, no React, no THREE scene.
 */
import * as THREE from 'three';
import type { EntityBase, Vec3 } from '@sculptor/core/types';
import {
  IDENTITY_FRAME,
  MAX_COMPOSITE_DEPTH,
  composeFrames,
  isCompositeRoot,
  type CompositeFrame,
} from '@sculptor/modules/roads/compositeGroup';

export type EntityMap = Readonly<Record<string, EntityBase>>;

/**
 * An entity's own placement as a frame.
 *
 * A local copy of `compositeGroup`'s private `frameOf`. Duplicated rather than
 * exported from there because that module is shared with the renderer and is not
 * this track's to widen; the two are one four-field projection and are pinned
 * together by `sceneGraph.test.ts`, which checks a round-trip through
 * `composeFrames` — the function that *is* imported.
 */
export const frameOf = (entity: EntityBase): CompositeFrame => ({
  x: entity.position[0],
  y: entity.position[1],
  z: entity.position[2],
  rotationY: entity.rotation[1],
});

/**
 * `world` expressed *inside* `outer` — the inverse of {@link composeFrames}.
 *
 * This is what keeps a re-parent from teleporting its subject: the entity's world
 * placement is measured first, then re-expressed in the new parent's frame, so the
 * pixels do not move even though the numbers do.
 */
export const decomposeFrames = (outer: CompositeFrame, world: CompositeFrame): CompositeFrame => {
  const offset = new THREE.Vector3(world.x - outer.x, world.y - outer.y, world.z - outer.z).applyEuler(
    new THREE.Euler(0, -outer.rotationY, 0),
  );
  return {
    x: offset.x,
    y: offset.y,
    z: offset.z,
    rotationY: world.rotationY - outer.rotationY,
  };
};

/**
 * The ancestors of `id`, **outermost first**.
 *
 * Cycle-safe by construction: the walk stops the moment it revisits an id, so a
 * corrupt `a → b → a` in a loaded file costs two iterations rather than hanging
 * the editor. The depth clamp mirrors `MAX_COMPOSITE_DEPTH` on purpose — an
 * ancestor deeper than the renderer will compose is one the author would never
 * see applied, so agreeing on the bound keeps the panel honest about the picture.
 */
export const ancestorsOf = (id: string, entities: EntityMap): EntityBase[] => {
  const chain: EntityBase[] = [];
  const seen = new Set<string>([id]);
  let current = entities[id];
  if (current === undefined) return chain;
  for (let depth = 0; depth < MAX_COMPOSITE_DEPTH; depth += 1) {
    const parentId = current.parentId;
    if (parentId === null) break;
    const parent = entities[parentId];
    if (parent === undefined || seen.has(parent.id)) break;
    seen.add(parent.id);
    chain.push(parent);
    current = parent;
  }
  return chain.reverse();
};

/** The accumulated frame of every ancestor of `id`, outermost first. */
export const inheritedFrameOf = (id: string, entities: EntityMap): CompositeFrame => {
  let frame = IDENTITY_FRAME;
  for (const ancestor of ancestorsOf(id, entities)) frame = composeFrames(frame, frameOf(ancestor));
  return frame;
};

/** Where `id` actually stands, with every ancestor's placement folded in. */
export const worldFrameOf = (id: string, entities: EntityMap): CompositeFrame => {
  const entity = entities[id];
  if (entity === undefined) return IDENTITY_FRAME;
  return composeFrames(inheritedFrameOf(id, entities), frameOf(entity));
};

/** The frame a *child of* `parentId` is placed inside (identity at the root). */
export const parentWorldFrame = (parentId: string | null, entities: EntityMap): CompositeFrame =>
  parentId === null ? IDENTITY_FRAME : worldFrameOf(parentId, entities);

/**
 * The position/rotation `entity` needs under `newParentId` to stand exactly where
 * it stands now.
 *
 * X and Z rotation pass straight through: a composed frame carries a heading only,
 * so a tilted rock keeps its tilt whichever folder it is filed in.
 */
export const localTransformUnder = (
  entity: EntityBase,
  newParentId: string | null,
  entities: EntityMap,
): { position: Vec3; rotation: Vec3 } => {
  const local = decomposeFrames(parentWorldFrame(newParentId, entities), worldFrameOf(entity.id, entities));
  return {
    position: [local.x, local.y, local.z],
    rotation: [entity.rotation[0], local.rotationY, entity.rotation[2]],
  };
};

/**
 * Whether `candidateId` stands anywhere under `ancestorId`.
 *
 * The guard that stops a group being dropped into its own child — an operation
 * with no valid answer, which without this check would detach the whole branch
 * from the scene and leave a ring of entities pointing at each other. Termination
 * comes from the `seen` set (the graph is finite), not from a depth constant, so
 * it cannot be defeated by nesting things deeply.
 */
export const isDescendantOf = (candidateId: string, ancestorId: string, entities: EntityMap): boolean => {
  const seen = new Set<string>();
  let current = entities[candidateId];
  while (current !== undefined && current.parentId !== null) {
    if (current.parentId === ancestorId) return true;
    if (seen.has(current.parentId)) return false;
    seen.add(current.parentId);
    current = entities[current.parentId];
  }
  return false;
};

/** Direct children of `parentId` in sibling (record) order. `null` = the roots. */
export const childIdsOf = (parentId: string | null, entities: EntityMap): string[] => {
  const ids: string[] = [];
  for (const id in entities) if (entities[id].parentId === parentId) ids.push(id);
  return ids;
};

/**
 * Every parent's children, bucketed in one pass, keyed by parent id (`''` for
 * the roots).
 *
 * The alternative — calling {@link childIdsOf} once per node — rescans the whole
 * record per node, which is quadratic. That matters because the Layers panel
 * rebuilds its row list on **every** store update, including each frame of a
 * gizmo drag; a scene with an opened city's few hundred entities would spend the
 * frame walking the record instead of drawing.
 */
export const childIndexOf = (entities: EntityMap): ReadonlyMap<string, string[]> => {
  const index = new Map<string, string[]>();
  for (const id in entities) {
    const key = entities[id].parentId ?? '';
    const bucket = index.get(key);
    if (bucket === undefined) index.set(key, [id]);
    else bucket.push(id);
  }
  return index;
};

/** `order`: the record's top-level keys, in record order. */
export const topLevelOrder = (entities: EntityMap): string[] => childIdsOf(null, entities);

/** Every descendant id of `rootId`, parents before children. */
export const descendantIdsOf = (rootId: string, entities: EntityMap): string[] => {
  const children = childIndexOf(entities);
  const out: string[] = [];
  const frontier = [rootId];
  const seen = new Set<string>([rootId]);
  while (frontier.length > 0) {
    const parentId = frontier.shift() as string;
    for (const childId of children.get(parentId) ?? []) {
      if (seen.has(childId)) continue;
      seen.add(childId);
      out.push(childId);
      frontier.push(childId);
    }
  }
  return out;
};

/**
 * `ids` with anything that is already inside another member dropped.
 *
 * Every multi-entity action needs it: grouping a folder *and* one of its children
 * must not file the child twice, and duplicating both would copy it twice.
 */
export const topmostOf = (ids: readonly string[], entities: EntityMap): string[] => {
  const wanted = new Set(ids);
  return ids.filter((id) => {
    if (entities[id] === undefined) return false;
    for (const ancestor of ancestorsOf(id, entities)) if (wanted.has(ancestor.id)) return false;
    return true;
  });
};

/**
 * The record rebuilt with `movedIds` sitting immediately before `beforeId`.
 *
 * `beforeId === null` (or an id that is not in the record) appends. The moved keys
 * keep their relative order, so dragging a multi-selection stays coherent.
 */
export const reinsertKeys = (
  entities: EntityMap,
  movedIds: readonly string[],
  beforeId: string | null,
): Record<string, EntityBase> => {
  const moved = new Set(movedIds);
  const ordered = movedIds.filter((id) => entities[id] !== undefined);
  const out: Record<string, EntityBase> = {};
  let placed = false;
  for (const id in entities) {
    if (id === beforeId) {
      for (const movedId of ordered) out[movedId] = entities[movedId];
      placed = true;
    }
    if (moved.has(id)) continue;
    out[id] = entities[id];
  }
  if (!placed) for (const movedId of ordered) out[movedId] = entities[movedId];
  return out;
};

/** Ids that a deep copy replaced, old → new. */
export type IdRemap = ReadonlyMap<string, string>;

/**
 * Rewrite every id-shaped string inside a payload through `remap`.
 *
 * A copied subtree is only independent if its *cross-references* are too. An
 * overpass records `upperEntityId`/`lowerEntityId`/`roadId`; a rewrite that missed
 * them would leave the copy's decks grade-separating the **original's** roads —
 * invisible until someone moved one and the other's junctions dissolved. Rather
 * than enumerate the keys each module invented, this walks the payload and swaps
 * any string that names a copied entity, which is exactly the set that must change
 * and no more (an id that was not copied is not in the map, so it survives).
 */
export const remapIdsDeep = (value: unknown, remap: IdRemap): unknown => {
  if (typeof value === 'string') return remap.get(value) ?? value;
  if (Array.isArray(value)) return value.map((item) => remapIdsDeep(item, remap));
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = remapIdsDeep(item, remap);
    }
    return out;
  }
  return value;
};

export interface CloneSubtreeResult {
  /** The copies, root first, parents before children. */
  readonly clones: EntityBase[];
  readonly remap: IdRemap;
}

/**
 * Deep-copy `rootId` and everything under it, with fresh ids throughout.
 *
 * **Authored children are copied; generated ones are not.** A composite root (an
 * interchange) carries the recipe its parts were grown from, and copying the parts
 * would copy their cross-references with them. So the walk stops at every
 * composite root it meets — including `rootId` itself — and leaves it childless
 * for `rebuildCompositeParts` to regrow from the recipe with internally consistent
 * ids. Authored folders, whose children *are* the content, are copied whole.
 *
 * Two passes: ids are allocated for the entire subtree first, so a reference from
 * one child to a sibling copied later still resolves.
 */
export const cloneSubtree = (
  rootId: string,
  entities: EntityMap,
  mintId: (source: EntityBase) => string,
): CloneSubtreeResult => {
  const root = entities[rootId];
  if (root === undefined) return { clones: [], remap: new Map() };

  const sources: EntityBase[] = [root];
  if (!isCompositeRoot(root)) {
    const frontier = [rootId];
    const seen = new Set<string>([rootId]);
    while (frontier.length > 0) {
      const parentId = frontier.shift() as string;
      for (const childId of childIdsOf(parentId, entities)) {
        if (seen.has(childId)) continue;
        seen.add(childId);
        const child = entities[childId];
        sources.push(child);
        // A nested composite is regrown, not copied — same reason as the root.
        if (!isCompositeRoot(child)) frontier.push(childId);
      }
    }
  }

  const remap = new Map<string, string>();
  for (const source of sources) remap.set(source.id, mintId(source));

  const clones = sources.map((source) => {
    const copy = structuredClone(source) as EntityBase;
    copy.id = remap.get(source.id) as string;
    copy.parentId = source.parentId === null ? null : remap.get(source.parentId) ?? source.parentId;
    copy.data = remapIdsDeep(copy.data, remap) as Record<string, unknown>;
    return copy;
  });
  return { clones, remap };
};
