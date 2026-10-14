/**
 * Authoring operations: everything that mutates a bridge (or, for an
 * interchange, creates the roads that make one).
 *
 * Split out from the geometry the same way roads splits `roadEditing` from
 * `roadMeshes`, so every file that computes something stays pure and this is the
 * only place that touches the store or pushes history.
 */
import { nextId, useEditor } from '@sculptor/state/store';
import { bus } from '@sculptor/core/eventBus';
import type { EntityBase } from '@sculptor/core/types';
import { createGroundDrape, DEFAULT_TILE_SEGMENTS } from '../../../roads/groundDrape';
import type { GroundDrape } from '../../../roads/groundDrape';
import { buildRoadNetwork } from '../roads/networkFromEntities';
import { closestPointOnPath } from '../../../roads/three/roadPath';
import { compositeKindOf, flattenComposites } from '../roads/compositeGroup';
import type { BridgeMaterialId, BridgeStructureId } from './bridgeClasses';
import { applyBridgeStructure } from './bridgeClasses';
import { DEFAULT_BRIDGE_LENGTH, DEFAULT_CLEARANCE, DEFAULT_MAX_GRADE, roadFrames } from './bridgeEntity';
import type { CrossingSite } from './gradeSeparation';
import { DEFAULT_SEPARATION_RADIUS, separableCrossings } from './gradeSeparation';
import type { InterchangeForm, InterchangeSpec } from './interchanges';
import {
  INTERCHANGE_COMPOSITE,
  defaultInterchangeSpec,
  interchangeComposite,
  interchangeEntities,
  planInterchange,
  readInterchangeRecipe,
  specFromRecipe,
} from './interchanges';

/** The drape the editor's roads use, for a one-off operation outside the scene. */
export const currentDrape = (): GroundDrape => {
  const state = useEditor.getState();
  return createGroundDrape(
    state.heightfield,
    (state.entities['ground']?.data?.tileSegments as number | undefined) ?? DEFAULT_TILE_SEGMENTS,
  );
};

const bridgeEntity = (
  overrides: Partial<EntityBase> & { data: Record<string, unknown> },
): EntityBase => ({
  id: nextId('bridge'),
  name: 'Bridge',
  kind: 'bridge',
  parentId: null,
  visible: true,
  locked: false,
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  ...overrides,
});

/**
 * Default payload for a new bridge. Goes through {@link applyBridgeStructure}
 * so creating one and re-structuring one cannot drift apart — the same
 * discipline roads applies with `applyRoadClass`.
 */
export const bridgeDataFor = (
  structure: BridgeStructureId,
  material: BridgeMaterialId,
): Record<string, unknown> =>
  applyBridgeStructure(
    {
      primitive: 'bridge',
      material,
      length: DEFAULT_BRIDGE_LENGTH,
      width: 10,
      roadId: null,
      clearance: DEFAULT_CLEARANCE,
      maxGrade: DEFAULT_MAX_GRADE,
    },
    structure,
  );

/** Create (but do not add) a bridge at a world point. Used by click-to-place. */
export function createBridge(pos: [number, number, number]): EntityBase {
  return bridgeEntity({ name: 'Bridge', position: pos, data: bridgeDataFor('beam', 'concrete') });
}

/**
 * Attach a bridge to a road — or detach it with `null`.
 *
 * Attaching also snaps the bridge's XZ onto the road, because the deck window is
 * taken from the station nearest the bridge's position: leaving the entity 200 m
 * away would put the deck at the wrong end of the road with no visible cause.
 */
export const setCarriedRoad = (bridgeId: string, roadId: string | null): void => {
  const state = useEditor.getState();
  const bridge = state.entities[bridgeId];
  if (!bridge) return;
  state.pushHistory(roadId ? 'Carry road' : 'Detach road');
  if (roadId === null) {
    state.updateEntity(bridgeId, { data: { ...bridge.data, roadId: null } });
    return;
  }
  const road = state.entities[roadId];
  const frames = road ? roadFrames(road, currentDrape().step) : [];
  const hit = frames.length >= 2 ? closestPointOnPath(frames, bridge.position[0], bridge.position[2]) : null;
  state.updateEntity(bridgeId, {
    data: { ...bridge.data, roadId },
    position: hit ? [hit.x, bridge.position[1], hit.z] : bridge.position,
  });
};

/**
 * Every at-grade crossing in the current scene that could take a structure.
 *
 * The already-separated crossings are dissolved out of the network by
 * `separableCrossings`, so they do not reappear in the list every time the panel
 * refreshes — and neither do the crossings of roads the author has hidden.
 */
export const scanCrossings = (): CrossingSite[] =>
  separableCrossings(Object.values(useEditor.getState().entities), { step: currentDrape().step });

/**
 * Turn an at-grade crossing into an overpass.
 *
 * The deck height is not authored: `resolveBridgeSite` derives it from the
 * clearance and the ground, and derives the bridge's *length* from the grade
 * that clearance implies. All this records is which road goes over which.
 */
export const gradeSeparateCrossing = (
  crossing: CrossingSite,
  structure: BridgeStructureId = 'beam',
  material: BridgeMaterialId = 'concrete',
): string => {
  const state = useEditor.getState();
  const entity = bridgeEntity({
    name: 'Overpass',
    position: [crossing.x, 0, crossing.z],
    data: {
      ...applyBridgeStructure({ primitive: 'overpass', material }, structure),
      roadId: crossing.upperEntityId,
      upperEntityId: crossing.upperEntityId,
      lowerEntityId: crossing.lowerEntityId,
      clearance: DEFAULT_CLEARANCE,
      maxGrade: DEFAULT_MAX_GRADE,
      separationRadius: DEFAULT_SEPARATION_RADIUS,
    },
  });
  state.pushHistory('Grade separate crossing');
  state.addEntity(entity, true);
  return entity.id;
};

/** Swap which road of an existing overpass goes over the top. */
export const flipOverpass = (bridgeId: string): void => {
  const state = useEditor.getState();
  const bridge = state.entities[bridgeId];
  if (!bridge) return;
  const upper = bridge.data.upperEntityId;
  const lower = bridge.data.lowerEntityId;
  if (typeof upper !== 'string' || typeof lower !== 'string') return;
  state.pushHistory('Flip overpass');
  state.updateEntity(bridgeId, {
    data: { ...bridge.data, upperEntityId: lower, lowerEntityId: upper, roadId: lower },
  });
};

/**
 * Insert several entities as **one** store transaction.
 *
 * `addEntity` pushes a history entry of its own, which is right for a single
 * placement and wrong for a composite: a twelve-part interchange consumed
 * thirteen of the thirty history slots and took thirteen presses of Ctrl+Z to
 * remove. One transaction is one undo — and it also means no consumer ever
 * observes a composite root that momentarily has no parts, which is the state
 * {@link rebuildCompositeParts} treats as damage.
 */
const insertEntities = (created: readonly EntityBase[], selectId: string | null): void => {
  if (created.length === 0) return;
  useEditor.setState((state) => {
    const entities = { ...state.entities };
    const order = [...state.order];
    for (const entity of created) {
      entities[entity.id] = entity;
      // Parts are reached through their root, exactly as the store's own
      // `addEntity` does: only top-level entities take an outliner slot.
      if (entity.parentId === null) order.push(entity.id);
    }
    return { entities, order, selectedIds: selectId === null ? state.selectedIds : [selectId] };
  });
  for (const entity of created) bus.emit('entity:added', { id: entity.id });
};

/**
 * Drop a whole interchange into the scene as **one grouped entity**: a root that
 * carries the placement and the recipe, with the mainline, the cross road, every
 * ramp and every overpass parented under it.
 *
 * Returns the root id first, then the parts, so a caller that wants "the thing I
 * just made" can take `[0]`.
 */
export const addInterchange = (form: InterchangeForm, overrides: Partial<InterchangeSpec> = {}): string[] => {
  const state = useEditor.getState();
  const spec: InterchangeSpec = { ...defaultInterchangeSpec(form), ...overrides };
  const { root, parts } = interchangeComposite(spec, (key) => nextId(`ix_${key}`));
  state.pushHistory(`Add ${form} interchange`);
  insertEntities([root, ...parts], root.id);
  return [root.id, ...parts.map((entity) => entity.id)];
};

/**
 * Composite roots repaired in a single pass.
 *
 * A bound rather than a limit: this runs from an effect that re-fires while any
 * root is still childless, so a clamped pass simply leaves work for the next
 * one — the set shrinks every time, so it terminates. What it rules out is a
 * pasted or loaded scene with hundreds of empty roots regenerating thousands of
 * ramps inside one synchronous store update.
 */
export const MAX_COMPOSITE_REBUILDS_PER_PASS = 8;

/**
 * Regrow the parts of composite roots that have none.
 *
 * This is what makes **duplicate** work. The store's `duplicateEntities` copies
 * the entities it is handed and nothing else, so a copied interchange root
 * arrives childless. Deep-copying the parts instead would be worse than useless:
 * an overpass records `upperEntityId`/`lowerEntityId`, so the copy's decks would
 * still be grade-separating the *original's* roads. Regrowing from the root's
 * own recipe gives fresh ids and internally consistent cross-references, in the
 * root's own frame — a complete, independent second interchange.
 *
 * Deliberately pushes no history: it is a repair of the edit that just happened
 * (the duplicate, the paste, the load), and an entry of its own would make one
 * Ctrl+D take two Ctrl+Zs.
 */
export const rebuildCompositeParts = (rootIds: readonly string[]): string[] => {
  const state = useEditor.getState();
  const all = Object.values(state.entities);
  const parented = new Set<string>();
  for (const entity of all) if (entity.parentId !== null) parented.add(entity.parentId);

  const created: EntityBase[] = [];
  let rebuilt = 0;
  for (const rootId of rootIds) {
    if (rebuilt >= MAX_COMPOSITE_REBUILDS_PER_PASS) break;
    const root = state.entities[rootId];
    if (root === undefined || compositeKindOf(root) !== INTERCHANGE_COMPOSITE) continue;
    // Re-checked against live state rather than trusted from the caller: React's
    // StrictMode runs an effect twice in development with the same captured
    // arguments, and a root that has already been repaired must not grow a
    // second set of ramps on top of the first.
    if (parented.has(rootId)) continue;
    const recipe = readInterchangeRecipe(root.data);
    if (recipe === null) continue;
    const plan = planInterchange(specFromRecipe(recipe));
    created.push(...interchangeEntities(plan, (key) => nextId(`ix_${key}`), rootId));
    rebuilt += 1;
  }
  insertEntities(created, null);
  return created.map((entity) => entity.id);
};

/** Roads in the scene, for the panel's "carries" picker. */
export const roadOptions = (): { value: string; label: string }[] => {
  const state = useEditor.getState();
  const drape = currentDrape();
  const network = buildRoadNetwork(
    flattenComposites(Object.values(state.entities)).filter((entity) => entity.kind === 'road'),
    { step: drape.step },
  );
  const named = new Map<string, string>();
  for (const edge of network.edges) named.set(edge.entityId, `${edge.name} · ${edge.profile.label}`);
  return [...named.entries()].map(([value, label]) => ({ value, label }));
};
