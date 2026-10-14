/**
 * Composites: one root entity, many part entities.
 *
 * ## The problem
 *
 * Some things an author places are not one object. An interchange is a mainline,
 * a cross road, four to six ramps and an overpass for every crossing the layout
 * produces. Placed as loose siblings they were twelve rows in the Layers panel:
 * hiding "the interchange" meant hiding twelve things by hand, moving it moved
 * one ramp, and duplicating it was not a meaningful operation at all.
 *
 * The editor core already has the mechanism — `EntityBase.parentId`, the store's
 * cascade delete, and `ui/Hierarchy.tsx`'s recursive rows — and `io/worldParts.ts`
 * already uses exactly that shape for an opened game world's airport and city.
 * This file is the same shape applied to editor-authored content, and the two
 * differ in only one respect: a world part is a *handle on a document*, whereas a
 * composite part is a real, editable entity that the root knows how to rebuild.
 *
 * ## The contract
 *
 * A **composite root** is an entity of kind `group` whose `data.composite` names
 * a {@link CompositeKind}. It carries:
 *
 *  - the **placement** of the whole thing, in its own transform, and
 *  - the **recipe** the parts were generated from, in its `data`.
 *
 * Its parts are ordinary entities of ordinary kinds (`road`, `bridge`) whose
 * `parentId` is the root and whose transforms are **local to the root**. Nothing
 * downstream of {@link flattenComposites} has to know a composite exists.
 *
 * Three behaviours fall straight out of that:
 *
 *  - **Hide the root, hide the parts.** Flattening folds a root's `visible` into
 *    every descendant, and every consumer already filters on `entity.visible`.
 *  - **Move the root, move the composite.** Flattening composes the root's frame
 *    onto each part, so the parts keep their relative placement for free.
 *  - **Duplicate the root, get a whole second composite.** The store's
 *    `duplicateEntities` copies the entities it is handed and nothing else, so a
 *    copied root arrives childless — and a *deep* copy would be worse than none,
 *    because an overpass's `upperEntityId`/`lowerEntityId` would still name the
 *    original's roads. Instead the copy is **regrown from the recipe** with fresh
 *    ids and internally consistent cross-references (`rebuildComposite` in
 *    `modules/bridges/bridgeEditing.ts`). The recipe, not the geometry, is what
 *    gets duplicated.
 *
 * ## Why this file lives under `roads/`
 *
 * Bridges already depends on roads (a ramp *is* a road); roads must not depend on
 * bridges or the import graph becomes a cycle. Roads is therefore the lower of
 * the two layers and the only place both can share from.
 *
 * Pure: plain entities in, plain entities out. No store, no React.
 */
import * as THREE from 'three';
import type { EntityBase, Vec3 } from '@sculptor/core/types';
import { entityXZMatrix } from './roadEntity';

/**
 * The entity kind a composite root uses.
 *
 * `group` is an existing member of the core `EntityKind` union, which matters
 * more than it looks: an entity whose kind is absent or unrecognised is invisible
 * to both the Layers panel and selection — a bug this editor has already shipped
 * once. A composite root is a first-class, selectable, hideable, deletable row.
 */
export const COMPOSITE_ROOT_KIND = 'group' as const;

/** Recipes a composite root can be regrown from. */
export const COMPOSITE_KINDS = ['interchange'] as const;

export type CompositeKind = (typeof COMPOSITE_KINDS)[number];

/** Which composite an entity is the root of, or `null` if it is not one. */
export const compositeKindOf = (entity: EntityBase): CompositeKind | null => {
  if (entity.kind !== COMPOSITE_ROOT_KIND) return null;
  const declared = entity.data.composite;
  return typeof declared === 'string' && (COMPOSITE_KINDS as readonly string[]).includes(declared)
    ? (declared as CompositeKind)
    : null;
};

export const isCompositeRoot = (entity: EntityBase): boolean => compositeKindOf(entity) !== null;

export type EntityIndex = ReadonlyMap<string, EntityBase>;

export const indexEntities = (entities: readonly EntityBase[]): EntityIndex => {
  const index = new Map<string, EntityBase>();
  for (const entity of entities) index.set(entity.id, entity);
  return index;
};

/**
 * Deepest ancestor chain this module will walk.
 *
 * A bound, not a feature limit: `parentId` is author-editable data that also
 * arrives from a saved file, and a cycle (`a → b → a`) or a pathological chain
 * would otherwise hang the walk. Composites shipped today are two levels deep, so
 * this is generous by a factor of four. Truncation is silent on purpose — it is
 * unreachable from any authored scene, and a per-entity console warning inside a
 * function called once per entity per rebuild is a console flood.
 */
export const MAX_COMPOSITE_DEPTH = 8;

/**
 * The ancestors of `entity`, **outermost first**.
 *
 * Bounded and cycle-guarded: the loop counts to {@link MAX_COMPOSITE_DEPTH}
 * rather than "until `parentId` is null", so termination is a property of the
 * arithmetic and not of the data — the same discipline `furnitureLimits.ts`
 * enforces on the generation loops.
 */
export const ancestorsOf = (entity: EntityBase, index: EntityIndex): EntityBase[] => {
  const chain: EntityBase[] = [];
  const seen = new Set<string>([entity.id]);
  let current = entity;
  for (let depth = 0; depth < MAX_COMPOSITE_DEPTH; depth += 1) {
    const parentId = current.parentId;
    if (parentId === null) break;
    const parent = index.get(parentId);
    // A dangling parentId (the parent was deleted out from under it, or the file
    // is partial) leaves the entity standing where it is rather than vanishing.
    if (parent === undefined || seen.has(parent.id)) break;
    seen.add(parent.id);
    chain.push(parent);
    current = parent;
  }
  return chain.reverse();
};

/**
 * The outermost composite root above `entity`, or `null`.
 *
 * Outermost rather than nearest, because "select the interchange" must mean the
 * whole interchange even from a part two levels down.
 */
export const compositeRootOf = (entity: EntityBase, index: EntityIndex): EntityBase | null => {
  for (const ancestor of ancestorsOf(entity, index)) {
    if (isCompositeRoot(ancestor)) return ancestor;
  }
  return null;
};

/**
 * Composite roots with nothing under them — a composite that has lost its parts.
 *
 * Two things produce one: a duplicated root (the store copies the entity it is
 * handed and not its children) and a project saved from a build that wrote the
 * root but not the parts. Both are repaired by regrowing from the root's recipe.
 *
 * "No parts at all" is the trigger, not "fewer parts than the recipe makes", and
 * that is the whole rule an author needs: deleting one ramp deletes one ramp, and
 * an interchange with no parts left is not a thing — delete the root instead.
 */
export const childlessCompositeRoots = (entities: readonly EntityBase[]): EntityBase[] => {
  const parented = new Set<string>();
  for (const entity of entities) if (entity.parentId !== null) parented.add(entity.parentId);
  return entities.filter((entity) => isCompositeRoot(entity) && !parented.has(entity.id));
};

/** Every descendant of `rootId`, bounded by the same depth rule. */
export const descendantsOf = (rootId: string, entities: readonly EntityBase[]): EntityBase[] => {
  const index = indexEntities(entities);
  return entities.filter((entity) => {
    if (entity.id === rootId) return false;
    return ancestorsOf(entity, index).some((ancestor) => ancestor.id === rootId);
  });
};

/**
 * A rigid placement on the ground plane: a translation and a heading.
 *
 * Deliberately *rigid* — no scale. A composite root's scale is not propagated to
 * its parts, and that is a decision rather than an omission: a road's width comes
 * from its class profile, not from its transform, so scaling the layout without
 * scaling the carriageways would stretch the ramp centrelines while their lane
 * markings, shoulders and junction pads stayed the size they were. A rotation
 * composed with a *non-uniform* scale is also a shear, which a
 * position/rotation/scale triple cannot represent — so the flattened part would
 * be drawn differently depending on which consumer resolved it.
 */
export interface CompositeFrame {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Heading in radians, in the same (left-handed) sense `entityXZMatrix` uses. */
  readonly rotationY: number;
}

export const IDENTITY_FRAME: CompositeFrame = { x: 0, y: 0, z: 0, rotationY: 0 };

const frameOf = (entity: EntityBase): CompositeFrame => ({
  x: entity.position[0],
  y: entity.position[1],
  z: entity.position[2],
  rotationY: entity.rotation[1],
});

/**
 * `outer` applied to `inner` — the placement of something placed at `inner`
 * within a parent placed at `outer`.
 *
 * The rotation goes through `THREE.Vector3.applyEuler` rather than a hand-written
 * pair of sin/cos terms so it agrees with `entityXZMatrix` *by construction*.
 * That convention is left-handed (see `bridgeEntity.straightFrames`), and getting
 * the sign wrong here would rotate a composite the opposite way from the parts
 * inside it — visible only once someone rotated one.
 */
export const composeFrames = (outer: CompositeFrame, inner: CompositeFrame): CompositeFrame => {
  const offset = new THREE.Vector3(inner.x, inner.y, inner.z).applyEuler(
    new THREE.Euler(0, outer.rotationY, 0),
  );
  return {
    x: outer.x + offset.x,
    y: outer.y + offset.y,
    z: outer.z + offset.z,
    // Two rotations about the same axis add, whichever handedness the axis has.
    rotationY: outer.rotationY + inner.rotationY,
  };
};

/**
 * Whether `entity` is locked, or stands inside something that is.
 *
 * Locking a composite has to lock its parts, or "lock the interchange" is a
 * label on a button that does nothing: the parts are still individually
 * selectable rows, and each of them would still hand out drag handles.
 */
export const effectiveLocked = (entity: EntityBase, index: EntityIndex): boolean =>
  entity.locked || ancestorsOf(entity, index).some((ancestor) => ancestor.locked);

/** The accumulated frame of every ancestor of `entity`, outermost first. */
export const inheritedFrame = (entity: EntityBase, index: EntityIndex): CompositeFrame => {
  let frame = IDENTITY_FRAME;
  for (const ancestor of ancestorsOf(entity, index)) frame = composeFrames(frame, frameOf(ancestor));
  return frame;
};

/** A rigid frame as a matrix. Scale is deliberately identity — see {@link CompositeFrame}. */
export const frameMatrix = (frame: CompositeFrame): THREE.Matrix4 =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(frame.x, frame.y, frame.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, frame.rotationY, 0)),
    new THREE.Vector3(1, 1, 1),
  );

/**
 * The matrix that takes an entity's *local* control points to world XZ, with
 * every ancestor's placement folded in.
 *
 * The editing affordances need this in both directions: a drag handle is drawn at
 * the world position of a control point, and the position it is dragged to has to
 * come back through the inverse before it is written into the entity's own local
 * points. Using the entity's own matrix alone would draw a composite's handles
 * back at the interchange's local origin.
 */
export const compositeWorldMatrix = (entity: EntityBase, index: EntityIndex): THREE.Matrix4 => {
  const own = entityXZMatrix(entity);
  const frame = inheritedFrame(entity, index);
  if (frame === IDENTITY_FRAME) return own;
  return frameMatrix(frame).multiply(own);
};

/**
 * Entities in world space, with inherited visibility and locking folded in.
 *
 * The returned list is the same length and order as the input. An entity with no
 * ancestors is passed through **by reference**, so a scene with no composites in
 * it allocates nothing and every downstream `useMemo` keeps its identity.
 *
 * ### Idempotent by construction
 *
 * A flattened part has `parentId: null`, because its parent's placement is
 * already baked into its transform. Flattening twice therefore changes nothing —
 * which matters, because `buildRoadMeshes` flattens and then calls
 * `buildRoadNetwork`, which flattens again. Without that property the composite
 * would be displaced by its own offset once per layer of the call stack.
 *
 * The copies are shallow: `data` is shared with the original, deliberately. It is
 * read-only to every consumer of this list, and cloning a road's control points
 * on every rebuild is exactly the per-frame allocation this module avoids.
 */
export const flattenComposites = (entities: readonly EntityBase[]): EntityBase[] => {
  // Cheap pre-pass: a scene with no parented entities — the overwhelmingly common
  // case — must not pay for an index, a walk, or a copy.
  let anyParented = false;
  for (const entity of entities) {
    if (entity.parentId !== null) {
      anyParented = true;
      break;
    }
  }
  if (!anyParented) return entities.slice();

  const index = indexEntities(entities);
  return entities.map((entity) => {
    const chain = ancestorsOf(entity, index);
    if (chain.length === 0) return entity;
    let frame = IDENTITY_FRAME;
    let visible = entity.visible;
    let locked = entity.locked;
    for (const ancestor of chain) {
      frame = composeFrames(frame, frameOf(ancestor));
      if (!ancestor.visible) visible = false;
      if (ancestor.locked) locked = true;
    }
    const placed = composeFrames(frame, frameOf(entity));
    const position: Vec3 = [placed.x, placed.y, placed.z];
    const rotation: Vec3 = [entity.rotation[0], placed.rotationY, entity.rotation[2]];
    return { ...entity, parentId: null, visible, locked, position, rotation };
  });
};

/**
 * Which entity a click on `clickedId` should select: the composite, or the part.
 *
 * "Act on the whole thing by default, drill in when you want one ramp." The first
 * click on any part of an interchange selects the interchange; a second click,
 * while that interchange (or one of its parts) is already selected, selects the
 * part actually under the cursor. A part with no composite above it is returned
 * unchanged, so nothing about clicking an ordinary road changes.
 */
export const resolveCompositeClick = (
  clickedId: string,
  index: EntityIndex,
  selectedIds: readonly string[],
): string => {
  const clicked = index.get(clickedId);
  if (clicked === undefined) return clickedId;
  const root = compositeRootOf(clicked, index);
  if (root === null) return clickedId;
  // Already inside this composite (the root itself, or any of its parts): the
  // author has drilled in, so give them the piece they pointed at.
  for (const selectedId of selectedIds) {
    if (selectedId === root.id) return clickedId;
    const selected = index.get(selectedId);
    if (selected !== undefined && compositeRootOf(selected, index)?.id === root.id) return clickedId;
  }
  return root.id;
};
