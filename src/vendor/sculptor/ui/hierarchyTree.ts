/**
 * The Layers panel as data: which rows are on screen, and what a drop on one means.
 *
 * Kept out of the component because every interesting question here is arithmetic
 * with an off-by-one waiting in it, and because the panel's display order is
 * **not** the model's:
 *
 *  - top-level rows are shown *reversed* (Photoshop's "top layer first"), so the
 *    row above a target is the entity **after** it in the record;
 *  - a group's children are shown in record order, unreversed, because a folder's
 *    contents have no draw-order meaning to invert.
 *
 * Every drop therefore has to be translated from what the author sees to what the
 * store stores. That translation lives in {@link resolveDrop} and nowhere else.
 */
import type { EntityBase } from '@sculptor/core/types';
import { childIdsOf, childIndexOf, type EntityMap } from '@sculptor/state/sceneGraph';
import { isCompositeRoot } from '@sculptor/modules/roads/compositeGroup';

export interface HierarchyRow {
  readonly id: string;
  readonly entity: EntityBase;
  readonly depth: number;
  readonly parentId: string | null;
  /** True when this row has (or can grow) children. */
  readonly expandable: boolean;
  readonly open: boolean;
}

/** Rows that can take a dropped entity as a child. */
export const canAcceptChildren = (entity: EntityBase): boolean => entity.kind === 'group';

/**
 * Whether a row shows its contents when the author has not said either way.
 *
 * Authored folders open — they were just made, and their contents are the point.
 * A generated composite stays **shut**: an interchange is a dozen ramps and decks
 * that exist to be moved as one thing, and expanding it by default buries every
 * other layer in the scene below the fold.
 */
// (Accra Flight: and a group whose contents would bury the rest, the Sea's thirteen kinds of fish: `data.startShut`)
export const defaultOpen = (entity: EntityBase): boolean => !isCompositeRoot(entity) && entity.data.startShut !== true;

/**
 * The visible rows, top to bottom.
 *
 * `overrides` holds only the rows the author has explicitly opened or shut;
 * everything else answers to {@link defaultOpen}. Storing overrides rather than
 * "the open set" is what lets a newly created folder and a newly placed
 * interchange each get their own default without the panel being told about
 * them — and it is why opening a *lazy* world-part group (which has no children
 * until it is opened) survives the children arriving a tick later.
 */
export const flattenHierarchy = (
  entities: EntityMap,
  overrides: ReadonlyMap<string, boolean>,
  maxDepth = 32,
): HierarchyRow[] => {
  const index = childIndexOf(entities);
  const rows: HierarchyRow[] = [];
  const visit = (parentId: string | null, depth: number) => {
    if (depth > maxDepth) return;
    const siblings = index.get(parentId ?? '') ?? [];
    // Top level only: the panel lists the last-drawn layer first.
    const ordered = parentId === null ? [...siblings].reverse() : siblings;
    for (const id of ordered) {
      const entity = entities[id];
      // Accra Flight: rows kept out of Layers (the fuel stations, six hundred and more: found with a click or Fly-to)
      if (entity.data.offLayers === true) continue;
      const children = index.get(id) ?? [];
      const open = children.length > 0 && (overrides.get(id) ?? defaultOpen(entity));
      rows.push({
        id,
        entity,
        depth,
        parentId,
        expandable: children.length > 0 || entity.data.expandable === true,
        open,
      });
      if (open) visit(id, depth + 1);
    }
  };
  visit(null, 0);
  return rows;
};

export type DropZone = 'before' | 'into' | 'after';

/** Fraction of a row's height that counts as its top / bottom reorder edge. */
export const EDGE_FRACTION = 0.28;

/**
 * Which third of a row the pointer is over.
 *
 * A row that cannot take children has no middle: the whole row splits in two, so
 * there is never a dead band where a drop does nothing.
 */
export const dropZoneFor = (offsetY: number, height: number, acceptsChildren: boolean): DropZone => {
  if (height <= 0) return acceptsChildren ? 'into' : 'before';
  const t = Math.min(1, Math.max(0, offsetY / height));
  if (!acceptsChildren) return t < 0.5 ? 'before' : 'after';
  if (t < EDGE_FRACTION) return 'before';
  if (t > 1 - EDGE_FRACTION) return 'after';
  return 'into';
};

export interface DropTarget {
  readonly parentId: string | null;
  /** Insert immediately before this sibling in **record** order; `null` = last. */
  readonly beforeId: string | null;
}

/**
 * The store-level move a drop on `targetId` in `zone` should perform.
 *
 * `'into'` files the entity as the target's last child. The reorder zones are
 * expressed in what the author sees — `'before'` means "the row above the target"
 * — and are inverted here for top-level rows, which are displayed back to front.
 */
export const resolveDrop = (targetId: string, zone: DropZone, entities: EntityMap): DropTarget | null => {
  const target = entities[targetId];
  if (target === undefined) return null;
  if (zone === 'into') {
    return canAcceptChildren(target) ? { parentId: targetId, beforeId: null } : null;
  }
  const siblings = childIdsOf(target.parentId, entities);
  const at = siblings.indexOf(targetId);
  if (at < 0) return null;
  const reversed = target.parentId === null;
  const insertBeforeTarget = reversed ? zone === 'after' : zone === 'before';
  return {
    parentId: target.parentId,
    beforeId: insertBeforeTarget ? targetId : siblings[at + 1] ?? null,
  };
};

/**
 * Every row from `anchorId` to `focusId` inclusive — shift-click's range.
 *
 * Over the *displayed* rows, so the range is exactly what the author swept over,
 * children included, rather than a range in some hidden model order.
 */
export const rowsBetween = (
  rows: readonly HierarchyRow[],
  anchorId: string,
  focusId: string,
): string[] => {
  const a = rows.findIndex((row) => row.id === anchorId);
  const b = rows.findIndex((row) => row.id === focusId);
  if (a < 0 || b < 0) return b < 0 ? [] : [focusId];
  const [from, to] = a <= b ? [a, b] : [b, a];
  return rows.slice(from, to + 1).map((row) => row.id);
};
