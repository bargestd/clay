// The game's editor modules: Clay's `EditorModule` contract (a kind, tools, a panel, a factory, a right-click menu,
// and here a Properties component), plus what a module needs to drive the running game instead of an editor scene:
// apply an entity to the game when it changes (and again on undo), move with the gizmo, say what a click hit, save.
// Entity transforms are three.js coordinates (X east, Y up, Z = -north) as in Clay; a module reads an entity's world
// placement through Clay's scene graph (`worldOf`), so grouping in Layers never moves anything.
import type * as THREE from 'three';
import type { EditorModule } from '@sculptor/core/EditorModule';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { registry } from '@sculptor/core/moduleRegistry';
import { useEditor } from '@sculptor/state/store';
import { worldFrameOf } from '@sculptor/state/sceneGraph';
import type { Items } from './ui/panel/items';
import type { Inspection } from './inspect';
import { panelProps } from './ui/panel/props';

export interface Gizmo {
  translate?: boolean;
  rotate?: boolean;
  scale?: boolean;
  /** moves on the ground only (the height follows the terrain) */
  planar?: boolean;
  /** the Move gizmo turns it too, by a ring about the vertical round its arrows (what floats) */
  turn?: boolean;
}

export interface AccraModule extends EditorModule {
  /** entities this module puts in the scene graph when the editor first opens (the sky, the structures…) */
  seed?(): EntityBase[];
  /** the rows the world as it now stands gives, and nothing else done: for what other people change while this page is open
   *  (src/editor/live/room.ts). None: `seed`, where that does nothing else either */
  rows?(): EntityBase[];
  /** others' changes are in the rows: what this module keeps beside them is put in the world's order, `ids` */
  laid?(ids: string[]): void;
  /** make the game show this entity as it now is (it changed, was added, or came back with an undo); `prev` is
   *  what it was. Must be idempotent and cheap: a slider calls it on every move */
  apply?(e: EntityBase, prev: EntityBase | undefined): void;
  /** an entity of this module's was removed from the scene graph (deleted, or undone) */
  removed?(e: EntityBase): void;
  /** the rows were put in another order and none of them changed (a drag in Layers, or that undone): for a module whose
   *  things lie over one another in Layers' order */
  reordered?(): void;
  /** what the gizmo may do to this entity, or null when it does not move */
  gizmo?(e: EntityBase): Gizmo | null;
  /** live preview while the gizmo drags: `o` holds the entity's new world placement */
  preview?(e: EntityBase, o: THREE.Object3D): void;
  /** a click hit something of this module's that is not in the scene graph yet (a building of an isolated block):
   *  add it, without a history step */
  materialise?(hit: MenuHitCandidate): void;
  /** the box round an entity (three.js coordinates), for the selection outline and F */
  bounds?(e: EntityBase, out: THREE.Box3): boolean;
  /** the entity selected draws its own outline (a road's line, a wall's): no box round it (F still frames it) */
  ownOutline?(e: EntityBase): boolean;
  /** write this module's state into the edit files, just before they are saved */
  save?(): void;
  /** the edit files were saved (to the repository's files on the dev server, or this browser): what follows from it,
   *  as a few words for the status line */
  saved?(to: 'file' | 'browser'): string | void;
  /** the editor opened or closed */
  editing?(on: boolean): void;
  /** a left press in the view that this module takes for a drag of its own (a road's anchor, a road being painted):
   *  what the drag does, or null to leave the press to the tools and the camera */
  pressAt?(probe: MenuProbe, e: PointerEvent): PressDrag | null;
  /** a double-click in the view, before the camera flies there: true when this module took it */
  doubleClickAt?(probe: MenuProbe): boolean;
  /** whether Duplicate can make a copy of this entity (none: it cannot) */
  duplicable?(e: EntityBase): boolean;
  /** whether this entity may be filed under `parent` in Layers (none: anywhere) */
  canReparent?(e: EntityBase, parent: EntityBase | null): boolean;
  /** the Layers eye on this entity hides it only while editing (a view, not saved: the sky, a block); it is told
   *  here, and its descendants are left as they are */
  viewHide?(e: EntityBase, hidden: boolean): void;
  /** the selected entity's Properties as config (src/editor/ui/panel: panel groups, sections, inner sections,
   *  fields), drawn by the Inspector under its Object group; it may use hooks (it runs as the pane draws). A module's
   *  own pane is in src/editor/panels, attached by the module's id when it is registered (setPanes) */
  panel?(e: EntityBase): Items;
  /** how this row is looked at alone (src/editor/inspect.tsx: the row's Inspect button, its double-click), null: not */
  inspect?(e: EntityBase): Inspection | null;
}

export interface PressDrag {
  move(ray: THREE.Ray, e: PointerEvent): void;
  end(): void;
  /** a press that never moved is the view's click after all (a Ctrl or Cmd press off a path's nodes is a box round
   *  them only once it drags; as a click it picks, or unpicks, what is under the pointer: Kobina, 6 Nov 2026, "I can't
   *  seem to pick 2 walls") */
  clickThrough?: boolean;
}

const modules: AccraModule[] = [];

/** true while the editor itself takes entities out of the scene graph (a block leaving isolation): their modules'
 *  `removed` must not read it as the author deleting them */
export const teardown = { on: false };

/** each module's Properties pane by its id (src/editor/panels/index.ts), set before the modules are registered */
let panes: Readonly<Record<string, (e: EntityBase) => Items>> = {};
export function setPanes(p: Readonly<Record<string, (e: EntityBase) => Items>>): void { panes = p; }

/** more on every row's pane, whatever the row is (its scripts: src/editor/scripts/panel.tsx), set before the modules are registered */
const more: ((e: EntityBase) => Items)[] = [];
export function setMore(f: (e: EntityBase) => Items): void { more.push(f); }

export function registerAccra(m: AccraModule): void {
  if (modules.includes(m)) return;
  // (its pane, from src/editor/panels by its id, is the Inspector's Properties component)
  m.panel ??= panes[m.id];
  if (m.panel && !m.PropertiesComponent) { const own = m.panel.bind(m), also = [...more]; m.PropertiesComponent = panelProps((e) => [...own(e), ...also.flatMap((f) => f(e))]); }
  modules.push(m);
  registry.register(m);
}

export function accraModules(): readonly AccraModule[] { return modules; }

/** the module that owns entities of this kind */
export function moduleFor(kind: string): AccraModule | undefined {
  return modules.find((m) => m.kind === kind || m.kinds?.includes(kind as never));
}

/** the module that owns this entity: a singleton row's own (the sea and the inland water are both `water`), else its
 *  kind's */
export function moduleOf(e: { id: string; kind: string }): AccraModule | undefined {
  return modules.find((m) => m.id === e.id) ?? moduleFor(e.kind);
}

export function gizmoFor(e: EntityBase): Gizmo | null {
  if (lockedNow(e)) return null;
  return moduleOf(e)?.gizmo?.(e) ?? null;
}

/** an entity's world placement (three.js coordinates and the turn about Y), through any groups it sits in */
export function worldOf(e: EntityBase): { x: number; y: number; z: number; rotationY: number } {
  const entities = useEditor.getState().entities;
  return entities[e.id] ? worldFrameOf(e.id, entities) : { x: e.position[0], y: e.position[1], z: e.position[2], rotationY: e.rotation[1] };
}

/**
 * Shown: the entity, and every group it is filed in, visible. A hidden group hides what it holds (as Clay's road
 * network reads it), and so does a hidden mast its fence and a substation its walls; groups that only show or hide a view (a block's rows:
 * `data.view`) do not count.
 */
export function shown(e: EntityBase): boolean {
  if (!e.visible) return false;
  const all = useEditor.getState().entities;
  let p = e.parentId;
  for (let n = 0; p && n < 16; n++) {
    const g = all[p];
    if (!g) break;
    if (!g.visible && (g.kind === 'group' || g.kind === 'asset' || g.kind === 'substation' || g.kind === 'prefab') && !g.data.view) return false;
    p = g.parentId;
  }
  return true;
}

/** locked: the entity, or a group it is filed in (a locked block counts: nothing in it is picked or moved) */
export function lockedNow(e: EntityBase): boolean {
  if (e.locked) return true;
  const all = useEditor.getState().entities;
  let p = e.parentId;
  for (let n = 0; p && n < 16; n++) {
    const g = all[p];
    if (!g) break;
    if (g.locked) return true;
    p = g.parentId;
  }
  return false;
}

/** the rows that pass `test` in the order a module's seed lists them: the record's, reversed (src/editor/seed.ts fills
 *  the record from the end, so the first row is on top in Layers). A save lists its rows this way, so its seed reads
 *  them back into the same record and a Save with nothing changed writes the file as it was (in the record's own
 *  order every Save reversed them) */
export function seededRows(test: (e: EntityBase) => unknown): EntityBase[] {
  return Object.values(useEditor.getState().entities).filter(test).reverse();
}

/** a plain entity record */
export function entity(p: Partial<EntityBase> & Pick<EntityBase, 'id' | 'name' | 'kind'>): EntityBase {
  return { parentId: null, visible: true, locked: false, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], data: {}, ...p };
}
