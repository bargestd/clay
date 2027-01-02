/**
 * The right-click menu for the selection itself — whatever is selected, whatever
 * module owns it.
 *
 * Plan: `RIVERS_AND_CONTEXT_MENUS_PLAN.md` §10, task F4. It registers at
 * `MENU_ORDER.SELECTION`, so its rows land **underneath** whatever the subject's
 * own module contributed — which is the composition `core/contextMenu.ts`'s
 * header describes: every provider sees the same hit, including the ones that
 * did not find it, and this one deliberately ignores the hit entirely. Right-
 * click a river node and you get the river's rows *and* Duplicate · Delete,
 * without either provider knowing the other exists.
 *
 * ## Not a module
 *
 * There is no `selection` subsystem to hang an `EditorModule` off, so this
 * reaches the registry through `registerMenuProvider` directly, exactly as the
 * Phase E how-to says a non-module contribution should. `modules/index.ts`
 * calls {@link registerSelectionMenu} next to the modules it registers.
 *
 * ## Every row is a store action that already exists
 *
 * `duplicateEntities`, `groupEntities`, `ungroupEntities`, `mergeEntities` and
 * `removeEntities` are the same actions the Layers panel's buttons call, and
 * `planMerge` is the same planner it greys its Merge button from — so the reason
 * this menu gives for a refused merge is the reason the panel gives, word for
 * word, because it is the same string.
 *
 * Hide, Lock and Rename go through `updateEntities`, the store's undoable patch,
 * rather than the raw `updateEntity` a drag handler calls — which is exactly what
 * the Layers panel's eye, padlock and the Inspector's Name field do. They used to
 * be the only three that did: `patchAll` was a private `pushHistory`-then-
 * `updateEntity` pair here, so the same edit was undoable from the menu and not
 * from the panel. It is one action now, so the two cannot disagree again.
 */
import {
  MENU_ORDER,
  registerMenuProvider,
  type MenuProvider,
  type MenuSection,
} from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { ZOOM_COMMANDS, applyZoomCommand, getZoomApi } from '@sculptor/viewport/zoomShortcut';
import { menuAction, menuCheckbox, menuSection } from './menuBuilders';
import { NO_PROMPT_REASON, canPrompt, promptForText } from './menuPrompt';
import { planMerge } from './mergeEntities';
import { childIdsOf } from './sceneGraph';
import { useEditor } from './store';

/** The contribution's id. Unique across the registry. */
export const SELECTION_MENU_ID = 'selection';

/**
 * Frame whatever is selected, falling back to the world.
 *
 * The same `applyZoomCommand(SELECTION)` the ⌘⇧0 chord and the options bar's
 * ⤢ button run, so all three put the camera in the same place.
 */
export const frameSelection = (): void => {
  applyZoomCommand(getZoomApi(), ZOOM_COMMANDS.SELECTION);
};

/** Frame the whole world — the camera's "home". */
export const frameWorld = (): void => {
  applyZoomCommand(getZoomApi(), ZOOM_COMMANDS.RESET);
};

/** `undefined` while the viewport is still starting up; a row says so. */
export const noCameraReason = (): string | undefined =>
  (getZoomApi() === undefined ? 'the viewport is still starting up' : undefined);

/**
 * The live selection, as entities.
 *
 * Read from the store rather than from `ctx.selection`, which is the snapshot
 * the menu was *built* from — right for a label ("Delete 3 layers") and wrong
 * for an action that runs afterwards. See the Phase E doc's "What is deferred".
 */
const selectedEntities = (): EntityBase[] => {
  const state = useEditor.getState();
  return state.selectedIds
    .map((id) => state.entities[id])
    .filter((entity): entity is EntityBase => entity !== undefined);
};

const isProtected = (entity: EntityBase): boolean => entity.data?.undeletable === true;

const counted = (count: number, noun: string): string =>
  (count === 1 ? noun : `${count} ${noun}s`);

/** The store's undoable patch, over a whole selection, as one entry. */
const patchAll = (
  entities: readonly EntityBase[],
  label: string,
  patch: Partial<EntityBase>,
): void => {
  useEditor.getState().updateEntities(entities.map((entity) => entity.id), patch, label);
};

/* -------------------------------------------------------------------------- */
/*  The sections                                                              */
/* -------------------------------------------------------------------------- */

const editSection = (entities: readonly EntityBase[]): MenuSection => {
  const ids = entities.map((entity) => entity.id);
  const copyable = entities.filter((entity) => !isProtected(entity));
  const groupable = entities.filter(
    (entity) => !isProtected(entity) && entity.kind !== 'worldpart' && entity.kind !== 'terrain',
  );
  const map = useEditor.getState().entities;
  const groups = entities.filter(
    (entity) => entity.kind === 'group' && childIdsOf(entity.id, map).length > 0,
  );
  const merge = planMerge(ids, map);

  return menuSection('selection.edit', [
    menuAction({
      id: 'selection.duplicate',
      label: `Duplicate ${counted(entities.length, 'layer')}`,
      icon: 'duplicate',
      shortcut: '⌘D',
      disabled: copyable.length === 0
        ? 'these rows are handles onto one shared record — there is nothing a second copy would mean'
        : undefined,
      run: () => {
        useEditor.getState().duplicateEntities(ids);
      },
    }),
    menuAction({
      id: 'selection.group',
      label: `Group ${counted(groupable.length, 'layer')} into a folder`,
      icon: 'group',
      disabled: groupable.length === 0
        ? 'the Ground and an opened world’s parts cannot be filed into a folder'
        : undefined,
      run: () => {
        useEditor.getState().groupEntities(ids);
      },
    }),
    menuAction({
      id: 'selection.ungroup',
      label: 'Ungroup',
      icon: 'mn.ungroup',
      disabled: groups.length === 0
        ? 'select a folder with contents to ungroup'
        : undefined,
      run: () => {
        useEditor.getState().ungroupEntities(groups.map((entity) => entity.id));
      },
    }),
    menuAction({
      id: 'selection.merge',
      label: merge.ok ? merge.summary : 'Merge',
      icon: 'mn.merge',
      // The planner's own sentence, so the menu and the Layers panel's greyed
      // Merge button can never explain the same refusal two different ways.
      disabled: merge.ok ? undefined : merge.reason,
      run: () => {
        useEditor.getState().mergeEntities(ids);
      },
    }),
  ]);
};

const stateSection = (entities: readonly EntityBase[]): MenuSection => {
  const hidden = entities.every((entity) => !entity.visible);
  const locked = entities.every((entity) => entity.locked);
  const single = entities.length === 1 ? entities[0] : null;

  return menuSection('selection.state', [
    menuCheckbox({
      id: 'selection.hidden',
      label: 'Hidden',
      checked: hidden,
      run: () => {
        patchAll(entities, hidden ? 'Show' : 'Hide', { visible: hidden });
      },
    }),
    menuCheckbox({
      id: 'selection.locked',
      label: 'Locked',
      checked: locked,
      run: () => {
        patchAll(entities, locked ? 'Unlock' : 'Lock', { locked: !locked });
      },
    }),
    menuAction({
      id: 'selection.rename',
      label: single === null ? 'Rename…' : `Rename “${single.name}”…`,
      icon: 'mn.rename',
      disabled: single === null
        ? 'select a single layer to rename'
        : canPrompt() ? undefined : NO_PROMPT_REASON,
      run: () => {
        if (single === null) return;
        const name = promptForText('Layer name', single.name);
        if (name !== null) patchAll([single], 'Rename', { name });
      },
    }),
  ]);
};

const viewSection = (entities: readonly EntityBase[]): MenuSection =>
  menuSection('selection.view', [
    menuAction({
      id: 'selection.frame',
      label: `Frame ${counted(entities.length, 'layer')}`,
      icon: 'mn.frame',
      shortcut: '⌘⇧0',
      disabled: noCameraReason(),
      run: frameSelection,
    }),
  ]);

const deleteSection = (entities: readonly EntityBase[]): MenuSection => {
  const deletable = entities.filter((entity) => !isProtected(entity));
  return menuSection('selection.delete', [
    menuAction({
      id: 'selection.delete',
      label: `Delete ${counted(deletable.length || entities.length, 'layer')}`,
      icon: 'delete',
      shortcut: 'Del',
      destructive: true,
      disabled: deletable.length === 0
        ? `“${entities[0].name}” is a permanent row and cannot be deleted`
        : undefined,
      run: () => {
        useEditor.getState().removeEntities(deletable.map((entity) => entity.id));
      },
    }),
  ]);
};

/* -------------------------------------------------------------------------- */
/*  The provider                                                              */
/* -------------------------------------------------------------------------- */

/** Rows for the live selection, or `null` when nothing is selected. */
export const selectionMenuProvider: MenuProvider = (): readonly MenuSection[] | null => {
  const entities = selectedEntities();
  if (entities.length === 0) return null;
  return [
    editSection(entities),
    stateSection(entities),
    viewSection(entities),
    deleteSection(entities),
  ];
};

/** Register it. Returns the removal function, so a suite can undo exactly this. */
export const registerSelectionMenu = (): (() => void) =>
  registerMenuProvider({
    id: SELECTION_MENU_ID,
    order: MENU_ORDER.SELECTION,
    provider: selectionMenuProvider,
  });
