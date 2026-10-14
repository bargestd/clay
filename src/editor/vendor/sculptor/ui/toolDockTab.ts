import type { ToolId } from '@sculptor/core/types';

/**
 * Which dock tab a tool belongs to.
 *
 * Activating the road tool used to reveal its contextual options bar but leave the dock on
 * whatever tab was last open, so the road panel — where the real controls live — stayed
 * hidden. The dock already had the mechanism for this (`TOOL_TAB`), but as a hand-written
 * table it had rotted to a single entry (`place.building`), which is exactly what a
 * hand-written table does.
 *
 * So it is derived instead. A tool id encodes the noun it acts on — `place.bridge`,
 * `spline.road`, `paint.vegetation` — and every module declares the entity `kind` it owns
 * (`bridges` owns `bridge`, `roads` owns `road`). Matching the two means a module that gains
 * a tool gets its tab wired up for free, and one that renames a kind fails loudly in the test
 * rather than silently stopping.
 */

/** A module as the dock sees it: its tab id and the entity kind it owns, if any. */
export interface DockModule {
  readonly id: string;
  readonly kind?: string;
}

/**
 * Tools whose noun is not an entity kind. Terrain sculpt/paint brushes all belong to the
 * terrain panel, and texture painting is a terrain operation rather than its own subsystem.
 */
const NOUN_OVERRIDES: Readonly<Record<string, string>> = {
  texture: 'terrain',
};

/** `place.bridge` -> `bridge`, `road.edit` -> `road`, `sculpt.raise` -> `sculpt`. */
export const toolNoun = (tool: ToolId): string => {
  const [head, tail] = tool.split('.');
  // `road.edit` puts the noun first; `place.bridge` puts it second. The verbs are a closed
  // set, so anything that is not a verb is the noun.
  const VERBS = new Set(['place', 'paint', 'sculpt', 'spline']);
  if (VERBS.has(head)) {
    return head === 'sculpt' ? 'sculpt' : (tail ?? head);
  }
  return head;
};

/**
 * The dock tab that should open when `tool` becomes active, or `null` to leave the dock
 * alone (select/move/rotate/scale are not owned by any module).
 */
export const dockTabForTool = (
  tool: ToolId,
  modules: readonly DockModule[],
): string | null => {
  const noun = toolNoun(tool);
  if (noun === 'sculpt') {
    return modules.some((m) => m.id === 'terrain') ? 'terrain' : null;
  }

  const override = NOUN_OVERRIDES[noun];
  if (override) {
    return modules.some((m) => m.id === override) ? override : null;
  }

  const owner = modules.find((m) => m.kind === noun);
  return owner ? owner.id : null;
};

/* --------------------------------------------------------------- entities */

/**
 * Which tab a *selected entity* belongs to.
 *
 * Selecting a thing should put the panel that authors it in front of you, the
 * same way activating its tool does. That cannot be derived from `kind` alone,
 * for two reasons the registry makes plain:
 *
 * - **Two modules claim `kind: 'weather'`.** Weather and Clouds are separate
 *   subsystems with separate panels, and `registry.byKind('weather')` answers
 *   with whichever registered first — so selecting Clouds opened the Weather
 *   panel. They are told apart by entity id, which `bootstrap.ts` fixes.
 * - **Some modules own no kind at all.** Settlements has a panel and no `kind`,
 *   so nothing links a `settlement` entity to it.
 *
 * Hence two small tables rather than pure derivation. They are the exceptions;
 * everything else still falls through to the same `kind` match, so a module that
 * declares a kind and ships a panel is wired up for free.
 */

/**
 * Singletons whose ids `bootstrap.ts` fixes, and whose kind is either shared
 * with another module or too generic to resolve.
 */
const ENTITY_ID_TABS: Readonly<Record<string, string>> = {
  ground: 'terrain',
  // The Sky group. Every row here is a handle onto a slice of
  // `store.atmosphere`, and each opens the panel that edits that slice — which
  // is why they are resolved by id: `weather` and `clouds` share a `kind`, and
  // three of the new rows share another, so the kind alone cannot say which
  // panel an author wants. See `state/coreLayers.ts`.
  sky: 'sky',
  // Four rows, one tab. Stars, Sky backdrop, Sun and Moon are cards of the Sky
  // panel now, and it opens the one whose row was selected —
  // `modules/sky/skyFocus.ts` is the list both ends read, so a row cannot come
  // to reveal a tab whose panel has no card for it.
  stars: 'sky',
  skyBackdrop: 'sky',
  sun: 'sky',
  moon: 'sky',
  weather: 'weather',
  clouds: 'clouds',
};

/** Kinds whose owning module does not declare them. */
const KIND_TABS: Readonly<Record<string, string>> = {
  settlement: 'settlements',
  // A landmass is authored on the Terrain tab, which owns no `landmass` kind —
  // the Terrain module claims `terrain`, and a landmass deliberately is not one
  // (see `core/types.ts`). So it is named here rather than derived.
  landmass: 'terrain',
};

/** An entity as the dock sees it. */
export interface DockEntity {
  readonly id: string;
  readonly kind: string;
}

/** The tab that authors this kind, or `null` when no module does. */
export const dockTabForKind = (
  kind: string,
  modules: readonly DockModule[],
): string | null => {
  const override = KIND_TABS[kind];
  if (override) return modules.some((m) => m.id === override) ? override : null;
  const owner = modules.find((m) => m.kind === kind);
  return owner ? owner.id : null;
};

/**
 * The tab to reveal when `entity` is selected, or `null` to leave the dock
 * where it is — which is the right answer for a bare group, whose contents are
 * authored by whatever module owns each child rather than by one panel.
 */
export const dockTabForEntity = (
  entity: DockEntity,
  modules: readonly DockModule[],
): string | null => {
  const byId = ENTITY_ID_TABS[entity.id];
  if (byId !== undefined) return modules.some((m) => m.id === byId) ? byId : null;
  return dockTabForKind(entity.kind, modules);
};
