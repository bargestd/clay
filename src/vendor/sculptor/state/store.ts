/**
 * The editor's state: the scene graph (entities, selection, grouping), the armed tool, and undo/redo.
 *
 * Accra Flight (src/editor): copied from flight-sim's `src/sculptor/state/store.ts` and cut down to what does not
 * belong to Clay's own world. Removed: the heightfield, terrain generation and sculpting, landmasses, rivers, the
 * atmosphere spec and its presets, world documents and world parts, post FX and Clay's render-performance settings
 * (the game has its own sky, ground and quality presets, edited through entities instead). Added: whether the editor
 * is open, the grid blocks picked and isolated, and a count of unsaved edits; back from Clay for its roads (14 Oct 2026):
 * the road paint settings and a `heightfield`, which here is the game's ground (src/editor/modules/drawnRoads.tsx sets
 * it). A history entry keeps the entities
 * record by reference rather than cloning every entity: every action replaces the record and the entities it
 * changes, none mutates one in place, so the old record is already a snapshot (and an isolated block holds thousands
 * of buildings and plants, where cloning each on every edit cost milliseconds and megabytes).
 */
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { bus } from '@sculptor/core/eventBus';
import { DEFAULT_ZOOM_SPEED, clampZoomSpeed } from '@sculptor/viewport/zoomGesture';
import type { EntityKind } from '@sculptor/core/types';
import type { BrushSettings, EntityBase, ToolId } from '@sculptor/core/types';
import { additiveModifierHeld } from './selectionModifier';
import { planMerge } from './mergeEntities';
import type { AnalyticHeightField } from '../../roads/groundDrape';
import {
  childIdsOf,
  cloneSubtree,
  decomposeFrames,
  descendantIdsOf,
  isDescendantOf,
  localTransformUnder,
  parentWorldFrame,
  reinsertKeys,
  topLevelOrder,
  topmostOf,
  worldFrameOf,
} from './sceneGraph';

let uid = 0;
export const nextId = (prefix = 'e') => `${prefix}_${Date.now().toString(36)}_${uid++}`;

export interface DebugState {
  showStats: boolean;
  wireframe: boolean;
  showChunks: boolean;
  showNormals: boolean;
  showColliders: boolean;
  showGrid: boolean;
}

interface HistoryEntry {
  label: string;
  /** the entities record as it was: by reference (see the header) */
  entities: Record<string, EntityBase>;
  /** Accra Flight: how many of other people's changes it has in it (`takeTheirs`) */
  seen: number;
}

/** Accra Flight: a row as somebody else has changed it: what they set, what they took out of its data, and whether they
 *  added it or took it out as a whole */
interface Theirs { id: string; set: Partial<EntityBase>; data: Record<string, unknown>; gone: string[]; row: EntityBase | null; was: boolean }
/** other people's changes, in the order they came; `first`: how many are no longer needed by any step kept */
let theirs: Theirs[] = [], first = 0;

/** Accra Flight: the rows of a step as it was kept, with what other people have done since laid over it: an undo takes back
 *  this person's own work and nobody else's. Where both changed one field of a row, theirs stays */
function withTheirs(h: HistoryEntry): Record<string, EntityBase> {
  const from = Math.max(0, h.seen - first);
  if (from >= theirs.length) return h.entities;
  const out = { ...h.entities };
  for (const t of theirs.slice(from)) {
    const r = out[t.id];
    if (!t.row) delete out[t.id];
    else if (!t.was) out[t.id] = t.row;
    else if (r) {
      const data = { ...r.data, ...t.data };
      for (const k of t.gone) delete data[k];
      out[t.id] = { ...r, ...t.set, data };
    }
  }
  return out;
}

export interface EditorState {
  entities: Record<string, EntityBase>;
  order: string[]; // top-level draw/outliner order
  selectedIds: string[];
  activeTool: ToolId;
  brush: BrushSettings;
  /** plant species placed by the Place Plant tool (src/veg/species.ts) */
  paintSpecies: string;
  /** scrubby-zoom sensitivity for the zoom tool — see viewport/zoomGesture.ts */
  zoomSpeed: number;
  cameraMode: 'orbit' | 'fly' | 'pan';
  /** true while a camera mode button is active */
  navMode: boolean;
  debug: DebugState;
  past: HistoryEntry[];
  future: HistoryEntry[];

  /** Accra Flight: the editor's chrome is open (play mode shows the status bar only) */
  editing: boolean;
  /** Accra Flight: grid blocks picked with the Blocks tool, as "ci,cj" */
  blocks: string[];
  /** Clay's road paint tool: point spacing, smoothing, and whether the stroke keeps every point */
  roadPaint: { spacing: number; smoothing: number; spline: boolean };
  /** the ground roads stand on (Clay: its sculpted heightfield; here the game's terrain, three.js X and Z) */
  heightfield: AnalyticHeightField;
  /** Accra Flight: the blocks isolated for editing (empty: none, the whole city shows) */
  isolated: string[];
  /** Accra Flight: edits since the last save (0: saved) */
  dirty: number;
  /** Accra Flight: the status bar's message ("Saved to public/edits", "Loading block 12,7…") */
  status: string;

  // --- actions ---
  setTool: (t: ToolId) => void;
  setBrush: (b: Partial<BrushSettings>) => void;
  setPaintSpecies: (s: string) => void;
  setZoomSpeed: (v: number) => void;
  setCameraMode: (m: 'orbit' | 'fly' | 'pan') => void;
  setDebug: (d: Partial<DebugState>) => void;

  addEntity: (e: EntityBase, select?: boolean, label?: string) => void;
  /**
   * Add many at once — one history step, one re-render, one `entity:added` per id.
   *
   * `selectIds` replaces the selection when given; omitted, the selection is
   * left alone (an import should not steal the author's focus).
   */
  addEntities: (list: readonly EntityBase[], selectIds?: string[], label?: string) => void;
  removeEntities: (ids: string[]) => void;
  updateEntity: (id: string, patch: Partial<EntityBase>) => void;
  /**
   * Patch several entities as ONE history step (or none, with `label` null —
   * for a caller that has already opened the entry itself).
   */
  updateEntities: (
    ids: readonly string[],
    patch: Partial<EntityBase>,
    label: string | null,
  ) => void;
  duplicateEntities: (ids: string[]) => void;
  select: (ids: string[], additive?: boolean) => void;
  reparent: (id: string, parentId: string | null) => void;
  reorderTopLevel: (dragId: string, targetId: string) => void;
  /**
   * File `ids` under `parentId` (null: the top level), immediately before
   * `beforeId` among its children (null: at the end). One history step.
   */
  moveEntities: (ids: string[], parentId: string | null, beforeId: string | null) => void;
  /** Dissolve each group in `ids`, its children taking its place. */
  ungroupEntities: (ids: string[]) => void;
  /** Wrap `ids` in a new group at their centre; returns its id, or null. */
  groupEntities: (ids: string[], name?: string) => string | null;
  mergeEntities: (ids: string[]) => void;
  /**
   * Opening a Layers row with `data.expandable` makes its children real entities
   * (Clay: a world part's pieces; Accra Flight: an isolated block's buildings and
   * plants). Whoever owns the row's kind registers how, with `registerExpander`.
   */
  expandWorldPart: (id: string) => void;

  pushHistory: (label: string) => void;
  undo: () => void;
  redo: () => void;
  /** Accra Flight: the last `n` steps undone, or the next `n` redone, as one change of the scene graph (the toolbar's
   *  lists of changes: src/editor/ui/HistoryMenu.tsx); the lists end as `n` undos or redos would leave them */
  undoSteps: (n: number) => void;
  redoSteps: (n: number) => void;
  /** Accra Flight: rows as somebody else has made them (null: taken out): in the scene graph now, no step of this
   *  person's, and still there after this person's undos and redos */
  takeTheirs: (rows: Record<string, EntityBase | null>) => void;
  /** Accra Flight: the undo list, the redo list or both emptied (the scene graph stays as it is) */
  clearHistory: (which: 'undo' | 'redo' | 'all') => void;

  loadProjectState: (s: Partial<EditorState>) => void;

  /** Accra Flight: open or close the editor's chrome */
  setEditing: (on: boolean) => void;
  /** Accra Flight: pick grid blocks; `additive` toggles them into the picked set */
  setBlocks: (keys: string[], additive?: boolean) => void;
  setRoadPaint: (p: Partial<{ spacing: number; smoothing: number; spline: boolean }>) => void;
  /** Accra Flight: isolate these blocks for editing (empty: show the whole city again) */
  isolate: (keys: string[]) => void;
  /** Accra Flight: the whole city again, nothing isolated and no block picked (Kobina, 4 Nov 2026: the picks stayed) */
  showWholeCity: () => void;
  /** Accra Flight: the edits were saved */
  markSaved: () => void;
  setStatus: (status: string) => void;
}

const expanders = new Map<string, (e: EntityBase) => void>();
/** Accra Flight: how a row of `kind` with `data.expandable` materialises its children when opened in Layers */
export function registerExpander(kind: EntityKind, fn: (e: EntityBase) => void): void { expanders.set(kind, fn); }

/** A snapshot of the scene graph: the record itself (see the header). */
function snapshot(s: EditorState, label: string): HistoryEntry {
  return { label, entities: s.entities, seen: first + theirs.length };
}

const HISTORY_LIMIT = 60;

/**
 * Accra Flight: what the game allows of the structural actions, set by src/editor (modules/index.ts). Clay's actions
 * act on any entity; the game's are not all free-standing objects: a building of an isolated block cannot be copied
 * (there is no new building to make) or filed outside its block, and deleting a block's row means "stop isolating it",
 * not deleting what it holds. Each hook may narrow what the action takes; none set means Clay's behaviour.
 */
export interface EditPolicy {
  /** the ids a delete really removes (the rest it may handle itself, as un-isolating a block) */
  remove?(ids: string[]): string[];
  /** whether this entity may be copied */
  canCopy?(e: EntityBase, entities: Record<string, EntityBase>): boolean;
  /** whether this entity may be filed under `parentId` (null: the top) */
  canMove?(e: EntityBase, parentId: string | null, entities: Record<string, EntityBase>): boolean;
}
let policy: EditPolicy = {};
export const setEditPolicy = (p: EditPolicy): void => { policy = p; };

export const useEditor = create<EditorState>((set, get) => ({
  entities: {},
  order: [],
  selectedIds: [],
  activeTool: 'select',
  // Accra Flight: the falloff is the brush's feather (modules/terrain/sculpt.ts featherWeight); 0.3 is the edge Clay's 0.7 made
  brush: { radius: 24, strength: 0.5, falloff: 0.3 },
  paintSpecies: 'street',
  zoomSpeed: DEFAULT_ZOOM_SPEED,
  cameraMode: 'orbit',
  navMode: false,
  debug: {
    showStats: true,
    wireframe: false,
    showChunks: false,
    showNormals: false,
    showColliders: false,
    showGrid: true,
  },
  past: [],
  future: [],
  editing: false,
  blocks: [],
  roadPaint: { spacing: 8, smoothing: 0.5, spline: false },
  heightfield: { size: 80000, sampleWorld: () => 0 },
  isolated: [],
  dirty: 0,
  status: '',

  // picking an editing tool exits navigation mode so only it highlights
  setTool: (t) => {
    set({ activeTool: t, navMode: false });
    bus.emit('tool:changed', { tool: t });
  },
  setBrush: (b) => set((s) => ({ brush: { ...s.brush, ...b } })),
  setPaintSpecies: (sp) => set({ paintSpecies: sp }),
  // Clamped at the store, not just at the slider: the gesture exponentiates it,
  // so a stray NaN or a hand-typed 500 would put the camera at infinity.
  setZoomSpeed: (v) => set({ zoomSpeed: clampZoomSpeed(v) }),
  // choosing a camera mode enters nav mode + neutralizes the editing tool so
  // brush/transform tools never intercept navigation drags
  setCameraMode: (m) => {
    set({ cameraMode: m, navMode: true, activeTool: 'select' });
    bus.emit('tool:changed', { tool: 'select' });
  },
  setDebug: (d) => set((s) => ({ debug: { ...s.debug, ...d } })),

  addEntity: (e, select = true, label) => {
    get().pushHistory(label ?? 'Add ' + e.kind);
    set((s) => ({
      entities: { ...s.entities, [e.id]: e },
      order: e.parentId ? s.order : [...s.order, e.id],
      selectedIds: select ? [e.id] : s.selectedIds,
    }));
    bus.emit('entity:added', { id: e.id });
  },

  addEntities: (list, selectIds, label) => {
    if (list.length === 0) return;
    get().pushHistory(label ?? 'Add ' + list[0].kind);
    set((s) => {
      const entities = { ...s.entities };
      const order = [...s.order];
      for (const e of list) {
        entities[e.id] = e;
        if (!e.parentId) order.push(e.id);
      }
      return { entities, order, selectedIds: selectIds ?? s.selectedIds };
    });
    for (const e of list) bus.emit('entity:added', { id: e.id });
  },

  removeEntities: (ids) => {
    // never delete protected (undeletable) layers, e.g. the Ground
    ids = ids.filter((id) => !get().entities[id]?.data?.undeletable);
    // Accra Flight: the game's say on what a delete removes (EditPolicy)
    if (policy.remove) ids = policy.remove(ids);
    if (ids.length === 0) return;
    get().pushHistory('Delete');
    set((s) => {
      const entities = { ...s.entities };
      const kill = new Set(ids);
      // also remove descendants
      let changed = true;
      while (changed) {
        changed = false;
        for (const e of Object.values(entities)) {
          if (e.parentId && kill.has(e.parentId) && !kill.has(e.id)) {
            kill.add(e.id);
            changed = true;
          }
        }
      }
      kill.forEach((id) => delete entities[id]);
      return {
        entities,
        order: s.order.filter((id) => !kill.has(id)),
        selectedIds: s.selectedIds.filter((id) => !kill.has(id)),
      };
    });
    ids.forEach((id) => bus.emit('entity:removed', { id }));
  },

  updateEntity: (id, patch) =>
    set((s) => {
      const cur = s.entities[id];
      if (!cur) return {};
      return { entities: { ...s.entities, [id]: { ...cur, ...patch } } };
    }),

  updateEntities: (ids, patch, label) => {
    // Resolve before pushing: an entry that describes a write to entities that are not there would still cost a
    // slot on a thirty-deep stack — and an undo the author could not see.
    const present = get().entities;
    const targets = ids.filter((id) => present[id] !== undefined);
    if (targets.length === 0) return;
    if (label !== null) get().pushHistory(label);
    set((s) => {
      const entities = { ...s.entities };
      for (const id of targets) {
        const cur = entities[id];
        if (cur !== undefined) entities[id] = { ...cur, ...patch };
      }
      return { entities };
    });
  },

  duplicateEntities: (ids) => {
    /*
     * Singletons are not copyable, and the check has to be here rather than in
     * the UI. `removeEntities` already refuses to delete a row carrying
     * `undeletable`, so a copy of one is permanent: seven ghost Sky rows that no
     * renderer reads, that the author cannot remove, and that save into the
     * project file. There is nothing a second Sun *would* mean — these rows are
     * handles onto one shared record, not objects with payloads.
     */
    const copyable = ids.filter((id) => get().entities[id]?.data.undeletable !== true
      // Accra Flight: and what the game can make a copy of (EditPolicy)
      && (!policy.canCopy || policy.canCopy(get().entities[id], get().entities)));
    const roots = topmostOf(copyable, get().entities);
    if (roots.length === 0) return;
    get().pushHistory('Duplicate');
    const added: string[] = [];
    set((s) => {
      const entities = { ...s.entities };
      const newIds: string[] = [];
      for (const id of roots) {
        // Cloned against the pre-duplicate map: each source subtree is
        // independent, so a copy must never see another copy as a sibling.
        const { clones } = cloneSubtree(id, s.entities, (source) => nextId(source.kind));
        if (clones.length === 0) continue;
        const copy = clones[0];
        copy.name = `${copy.name} Copy`;
        // Only the top of the copied subtree is offset — its children are placed
        // relative to it and would otherwise drift apart by 4 m per level.
        copy.position = [copy.position[0] + 4, copy.position[1], copy.position[2] + 4];
        for (const clone of clones) {
          entities[clone.id] = clone;
          added.push(clone.id);
        }
        newIds.push(copy.id);
      }
      return { entities, order: topLevelOrder(entities), selectedIds: newIds };
    });
    for (const id of added) bus.emit('entity:added', { id });
  },

  select: (ids, additive) =>
    set((s) => {
      // An empty selection always replaces: Escape has to clear even mid-drag,
      // and "toggle nothing into the selection" is not an operation.
      const extend = ids.length > 0 && (additive ?? additiveModifierHeld());
      if (!extend) return { selectedIds: [...ids] };
      const next = [...s.selectedIds];
      for (const id of ids) {
        const at = next.indexOf(id);
        if (at >= 0) next.splice(at, 1);
        else next.push(id);
      }
      return { selectedIds: next };
    }),

  reparent: (id, parentId) => get().moveEntities([id], parentId, null),

  moveEntities: (ids, parentId, beforeId) => {
    const state = get();
    if (parentId !== null && state.entities[parentId] === undefined) return;
    const movable = topmostOf(ids, state.entities).filter(
      (id) =>
        id !== parentId &&
        // The cycle guard: a folder cannot be filed inside its own contents.
        !(parentId !== null && isDescendantOf(parentId, id, state.entities)) &&
        // Accra Flight: where the game lets it go (EditPolicy)
        (!policy.canMove || policy.canMove(state.entities[id], parentId, state.entities)),
    );
    if (movable.length === 0) return;
    if (movable.includes(beforeId ?? '')) return; // "before myself" is where it already is

    const reparents = movable.some((id) => state.entities[id].parentId !== parentId);
    const before = beforeId !== null && state.entities[beforeId] !== undefined ? beforeId : null;

    const patched: Record<string, EntityBase> = { ...state.entities };
    for (const id of movable) {
      const entity = state.entities[id];
      if (entity.parentId === parentId) continue;
      // Measured against the *pre-move* graph, so the entity keeps the world
      // placement the author can see while its local numbers change under it.
      const local = localTransformUnder(entity, parentId, state.entities);
      patched[id] = { ...entity, parentId, position: local.position, rotation: local.rotation };
    }
    const entities = reinsertKeys(patched, movable, before);

    // A drop that changes nothing must not burn a history slot.
    const keys = Object.keys(entities);
    const wasKeys = Object.keys(state.entities);
    if (!reparents && keys.length === wasKeys.length && keys.every((key, i) => key === wasKeys[i])) return;

    state.pushHistory(reparents ? 'Move layer' : 'Reorder layers');
    set(() => ({ entities, order: topLevelOrder(entities) }));
  },

  ungroupEntities: (ids) => {
    const state = get();
    const targets = ids.filter((id) => {
      const entity = state.entities[id];
      return entity !== undefined && entity.kind === 'group' && childIdsOf(id, state.entities).length > 0;
    });
    if (targets.length === 0) return;
    state.pushHistory(targets.length > 1 ? 'Ungroup layers' : 'Ungroup');
    const promoted: string[] = [];
    set((s) => {
      let entities: Record<string, EntityBase> = { ...s.entities };
      for (const groupId of targets) {
        const group = entities[groupId];
        if (group === undefined) continue;
        const children = childIdsOf(groupId, entities);
        for (const childId of children) {
          const child = entities[childId];
          const local = localTransformUnder(child, group.parentId, entities);
          entities[childId] = {
            ...child,
            parentId: group.parentId,
            position: local.position,
            rotation: local.rotation,
          };
        }
        // The children inherit the group's slot in the list, so the rows stay
        // where the author was looking instead of jumping to the top.
        entities = reinsertKeys(entities, children, groupId);
        delete entities[groupId];
        promoted.push(...children);
      }
      return { entities, order: topLevelOrder(entities), selectedIds: promoted };
    });
    for (const id of targets) bus.emit('entity:removed', { id });
  },

  groupEntities: (ids, name = 'Group') => {
    const state = get();
    const members = topmostOf(ids, state.entities).filter((id) => {
      const entity = state.entities[id];
      // The Ground and an opened world's part handles are not free-standing
      // objects — re-parenting them would orphan the export path that reads them.
      return entity.data?.undeletable !== true && entity.kind !== 'worldpart' && entity.kind !== 'terrain';
    });
    // Accra Flight: the folder is made where the members sit, so they must be allowed to go into a new one there
    // (EditPolicy: a building may be grouped with others of its block, inside the block)
    if (policy.canMove) {
      const at = new Set(members.map((id) => state.entities[id].parentId));
      const where = at.size === 1 ? (at.values().next().value as string | null) : null;
      const probe = { id: '__new_group__', parentId: where } as EntityBase;
      const all = { ...state.entities, [probe.id]: probe };
      if (members.some((id) => !policy.canMove!(state.entities[id], probe.id, all))) return null;
    }
    if (members.length === 0) return null;

    const parentIds = new Set(members.map((id) => state.entities[id].parentId));
    const parentId = parentIds.size === 1 ? (parentIds.values().next().value as string | null) : null;

    // The folder stands at the centre of what it holds, so rotating it turns the
    // group about itself rather than swinging it around the world origin.
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const id of members) {
      const frame = worldFrameOf(id, state.entities);
      cx += frame.x;
      cy += frame.y;
      cz += frame.z;
    }
    const centre = { x: cx / members.length, y: cy / members.length, z: cz / members.length, rotationY: 0 };
    const local = decomposeFrames(parentWorldFrame(parentId, state.entities), centre);

    const groupId = nextId('group');
    const group: EntityBase = {
      id: groupId,
      name,
      kind: 'group',
      parentId,
      visible: true,
      locked: false,
      position: [local.x, local.y, local.z],
      rotation: [0, local.rotationY, 0],
      scale: [1, 1, 1],
      data: {},
    };

    state.pushHistory('Group');
    set((s) => {
      const patched: Record<string, EntityBase> = { ...s.entities, [groupId]: group };
      for (const id of members) {
        const member = s.entities[id];
        const memberLocal = decomposeFrames(centre, worldFrameOf(id, s.entities));
        patched[id] = {
          ...member,
          parentId: groupId,
          position: [memberLocal.x, memberLocal.y, memberLocal.z],
          rotation: [member.rotation[0], memberLocal.rotationY, member.rotation[2]],
        };
      }
      // Group then members, at the end of the record — which is the *top* of the
      // Layers panel, where everything newly made appears.
      const entities = reinsertKeys(patched, [groupId, ...members], null);
      return { entities, order: topLevelOrder(entities), selectedIds: [groupId] };
    });
    bus.emit('entity:added', { id: groupId });
    return groupId;
  },

  mergeEntities: (ids) => {
    const state = get();
    const plan = planMerge(ids, state.entities);
    if (!plan.ok) return;
    state.pushHistory(plan.summary);
    set((s) => {
      const patched: Record<string, EntityBase> = { ...s.entities, [plan.merged.id]: plan.merged };
      for (const adoption of plan.adopted) {
        const child = patched[adoption.id];
        if (child === undefined) continue;
        patched[adoption.id] = {
          ...child,
          parentId: adoption.parentId,
          position: adoption.position,
          rotation: adoption.rotation,
        };
      }
      // Cascade computed *after* the adoptions, so a folder merge keeps the
      // members it just took over instead of deleting them with their old folder.
      const kill = new Set<string>(plan.consumedIds);
      for (const id of plan.consumedIds) for (const child of descendantIdsOf(id, patched)) kill.add(child);
      for (const id of kill) delete patched[id];
      return { entities: patched, order: topLevelOrder(patched), selectedIds: [plan.merged.id] };
    });
    for (const id of plan.consumedIds) bus.emit('entity:removed', { id });
  },

  /**
   * Drop `dragId` immediately before `targetId` in the top-level list.
   *
   * Now a thin wrapper over {@link EditorState.moveEntities}, which reorders the
   * **entities record** rather than the `order` array alone. That is not a
   * refactor for its own sake: `order` is rebuilt from the record by `undo`,
   * `redo` and `loadProject`, so an order-only reorder was silently reverted by
   * the next undo and lost by the next save.
   */
  reorderTopLevel: (dragId, targetId) => get().moveEntities([dragId], null, targetId),

  expandWorldPart: (id) => {
    const e = get().entities[id];
    if (e) expanders.get(e.kind)?.(e);
  },

  pushHistory: (label) =>
    set((s) => {
      const past = [...s.past, snapshot(s, label)];
      if (past.length > HISTORY_LIMIT) past.shift();
      return { past, future: [], dirty: s.dirty + 1 };
    }),

  undo: () =>
    set((s) => {
      const prev = s.past[s.past.length - 1];
      if (!prev) return {};
      const present = snapshot(s, prev.label);
      const entities = withTheirs(prev);
      return {
        entities,
        order: topLevelOrder(entities),
        past: s.past.slice(0, -1),
        future: [present, ...s.future],
        dirty: s.dirty + 1,
        /*
         * Keep the selection, minus anything the restore removed.
         *
         * Clearing it outright is safe but hostile: undoing a slider change
         * dropped the island you were editing, so the panel section you were
         * working in vanished and a second Ctrl-Z could not reach the same
         * control. Filtering is just as safe — an entity that no longer exists
         * cannot stay selected — and keeps you where you were for the ordinary
         * case, which is undoing an EDIT rather than a deletion.
         */
        selectedIds: s.selectedIds.filter((id) => entities[id] !== undefined),
      };
    }),

  redo: () =>
    set((s) => {
      const nxt = s.future[0];
      if (!nxt) return {};
      const present = snapshot(s, nxt.label);
      const entities = withTheirs(nxt);
      return {
        entities,
        order: topLevelOrder(entities),
        past: [...s.past, present],
        future: s.future.slice(1),
        dirty: s.dirty + 1,
        selectedIds: s.selectedIds.filter((id) => entities[id] !== undefined),
      };
    }),

  // Accra Flight: several steps at once. Each step undone goes to the redo list as `undo` would put it (its label, and
  // the record as it was after it), each redone back to the undo list as `redo` would; the game is brought up to date
  // once (src/editor/sync.ts compares the records), not once a step
  undoSteps: (n) =>
    set((s) => {
      const k = Math.min(Math.floor(n), s.past.length);
      if (k <= 0) return {};
      const at = s.past.length - k, back = s.past.slice(at);
      const redo = back.map((e, i) => (i + 1 < back.length ? { ...back[i + 1], label: e.label } : snapshot(s, e.label)));
      const entities = withTheirs(back[0]);
      return {
        entities,
        order: topLevelOrder(entities),
        past: s.past.slice(0, at),
        future: [...redo, ...s.future],
        dirty: s.dirty + 1,
        selectedIds: s.selectedIds.filter((id) => entities[id] !== undefined),
      };
    }),

  redoSteps: (n) =>
    set((s) => {
      const k = Math.min(Math.floor(n), s.future.length);
      if (k <= 0) return {};
      const fwd = s.future.slice(0, k);
      const undo = fwd.map((e, i) => (i === 0 ? snapshot(s, e.label) : { ...fwd[i - 1], label: e.label }));
      const entities = withTheirs(fwd[k - 1]);
      return {
        entities,
        order: topLevelOrder(entities),
        past: [...s.past, ...undo],
        future: s.future.slice(k),
        dirty: s.dirty + 1,
        selectedIds: s.selectedIds.filter((id) => entities[id] !== undefined),
      };
    }),

  takeTheirs: (rows) =>
    set((s) => {
      const entities = { ...s.entities }, eq = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
      const need = Math.min(first + theirs.length, ...s.past.map((h) => h.seen), ...s.future.map((h) => h.seen));
      if (need > first) { theirs = theirs.slice(need - first); first = need; }
      for (const [id, row] of Object.entries(rows)) {
        const was = entities[id];
        const t: Theirs = { id, set: {}, data: {}, gone: [], row, was: !!was };
        if (row && was) {
          for (const k of Object.keys(row) as (keyof EntityBase)[]) if (k !== 'data' && !eq(row[k], was[k])) (t.set as Record<string, unknown>)[k] = row[k];
          for (const k of Object.keys(row.data)) if (!eq(row.data[k], was.data[k])) t.data[k] = row.data[k];
          t.gone = Object.keys(was.data).filter((k) => !(k in row.data));
        }
        theirs.push(t);
        if (row) entities[id] = row; else delete entities[id];
      }
      return { entities, order: topLevelOrder(entities), selectedIds: s.selectedIds.filter((id) => entities[id] !== undefined) };
    }),

  clearHistory: (which) => set(() => (which === 'undo' ? { past: [] } : which === 'redo' ? { future: [] } : { past: [], future: [] })),

  loadProjectState: (partial) => set(() => ({ ...partial })),

  setEditing: (on) => set({ editing: on }),
  setRoadPaint: (p) => set((s) => ({ roadPaint: { ...s.roadPaint, ...p } })),
  setBlocks: (keys, additive) =>
    set((s) => {
      if (!additive) return { blocks: [...new Set(keys)] };
      const next = new Set(s.blocks);
      for (const k of keys) if (next.has(k)) next.delete(k); else next.add(k);
      return { blocks: [...next] };
    }),
  isolate: (keys) => set({ isolated: [...new Set(keys)] }),
  showWholeCity: () => set({ isolated: [], blocks: [] }),
  markSaved: () => set({ dirty: 0 }),
  setStatus: (status) => set({ status }),
}));

// selectors
export const selectSelected = (s: EditorState) =>
  s.selectedIds.map((id) => s.entities[id]).filter(Boolean);

/**
 * The selected entities, shallow-compared.
 *
 * `selectSelected` builds a fresh array on every call, so it must NOT be passed
 * straight to `useEditor` — zustand 5 dropped v4's built-in selector memoization
 * (it hands the selector to `useSyncExternalStore` directly), and an unstable
 * result makes React re-render forever ("The result of getSnapshot should be
 * cached"). Always subscribe through this hook.
 */
export function useSelectedEntities(): EntityBase[] {
  return useEditor(useShallow(selectSelected));
}

/**
 * Subscribe to just the *ids* of entities of one kind (shallow-compared), so a
 * module's scene container only re-renders when entities of that kind are
 * added/removed — NOT every time any single entity is transformed or painted.
 * Each child mesh then subscribes to its own entity by id.
 */
export function useEntityIds(kind: EntityKind): string[] {
  return useEditor(
    useShallow((s) => {
      const ids: string[] = [];
      for (const id in s.entities) if (s.entities[id].kind === kind) ids.push(id);
      return ids;
    }),
  );
}
