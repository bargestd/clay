// The model editor lent to another tool (Kobina, 29 Nov 2026, of Adam's garments: "make me tools to edit the
// part myself, like we have in clay where I can select a part and reshape them"; then, of where: "option 1 [Clay's
// Model editor] but pieces are edited on the body, posable"). A host hands the editor a document of its own and says
// where it is saved, how its objects are drawn (a garment posed on its body: the placer), what is drawn round them (the
// body itself), and the tabs it adds; the toolbox, the panels, undo and the keys are the editor's own.
import type { ReactNode } from 'react';
import type * as THREE from 'three';
import type { MeshArrays } from '../carMesh';
import { docTris, useModel, type Doc } from './doc';
import { leaving } from './leave';
import type { Session } from './session';
import type { ModelStage, Placer } from './stage';
import type { Studio } from './studio';

/** lines over an object's surface (the model's frame): each its points, and whether its last joins its first */
export type Lines = { pts: [number, number, number][]; closed: boolean }[];

/** a way of its own a host offers to drop edges offset over an object's surface (the Offset tool with edges selected): a
 *  garment's stitching sewn along them. `drop` makes the document with them (null: nothing made, said why) */
export interface LineDrop {
  id: string; label: string; hint?: string;
  drop(doc: Doc, key: string, lines: Lines): { doc: Doc; label: string; osel?: string[] } | { why: string };
}

/** a model another can be added from (Add model): its name and a word on it */
export interface ModelSource { id: string; label: string; detail?: string }
/** an added model's objects: each its name, its triangles (the model's frame) and its looks */
export interface AddedPiece { name: string; base: MeshArrays; mats: readonly string[]; /** its UVs' range (the arrays' are a share of it) */ uvBox?: [number, number, number, number] | null }

/** a host's tab: its title and icon on the rails, its content */
export interface HostTab { title: string; icon: string; render(): ReactNode }

/** something a host draws round the objects that is not of the document (a garment's body), shown or hidden from the
 *  Objects list and the right-click menu (Kobina, 30 Nov 2026: "I should be able to hide the human") */
export interface Scenery {
  id: string;
  /** its name in the list ("Human"), and a word on what it is */
  label: string; detail: string;
  shown(): boolean;
  show(on: boolean): void;
  /** told when it is shown or hidden from elsewhere; the undoing */
  subscribe(fn: () => void): () => void;
}

export interface ModelHost {
  /** its title, and the file named beside it */
  title: string; file: string;
  /** the document opened */
  load(): Promise<Doc>;
  /** the document written: the line said in the status bar (throws when it was not saved) */
  save(doc: Doc): Promise<string>;
  /** where the objects are drawn (the studio's own placer where none is given) */
  placer?: Placer;
  /** the studio in hand: what the host draws round the objects, with the editor's parts it works with; its undoing */
  mount?(kit: { studio: Studio; stage: ModelStage; session: Session }): () => void;
  /** tabs of its own by key (the landmark's Model tab is not shown) */
  tabs?: Record<string, HostTab>;
  /** a key the host takes before the editor's own (true: taken) */
  key?(e: KeyboardEvent): boolean;
  /** what the camera frames as it opens (else the objects) */
  frame?(): THREE.Box3 | null;
  /** the floor's height (the studio's grid; 0 where none is given) */
  floor?: number;
  /** the Save button's title */
  saveHint?: string;
  /** what it draws round the objects, to show or hide */
  scenery?: Scenery[];
  /** the editor closed */
  closed?(): void;
  /** ways of its own to drop edges offset over a surface, offered beside Cut and Lines */
  lineDrops?: LineDrop[];
  /** the models it offers to add to the one in hand (Add model), and one's objects */
  models?: { list(): Promise<ModelSource[]>; load(id: string): Promise<{ name: string; pieces: AddedPiece[] }> };
}

let now: ModelHost | null = null;
/** the host of the document in hand (null: a landmark, or nothing open) */
export const hostNow = (): ModelHost | null => (useModel.getState().open?.kind === 'host' ? now : null);

/** a host's document opened in the editor's window */
export function openHosted(h: ModelHost): void {
  // (the same one opened again, its edits let go: what it was is not asked about)
  if (now && now.file === h.file) take(h); else leaving(() => take(h));
}
function take(h: ModelHost): void {
  if (now && now !== h) now.closed?.();
  now = h;
  const open = { kind: 'host' as const, id: h.file, level: 'full' as const, stem: h.file, title: h.title, where: 'window' as const };
  useModel.setState({ open, loading: `Opening ${h.title}…`, doc: null, saved: null, past: [], future: [], active: null, sel: [], vsel: [], esel: [], osel: [], status: '' });
  void (async () => {
    try {
      const doc = await h.load();
      if (useModel.getState().open !== open) return;
      useModel.setState({ doc, saved: doc, loading: null, tris0: docTris(doc), active: doc.order[0] ?? null, status: `${h.title}: ${doc.order.length} pieces, ${docTris(doc).toLocaleString()} triangles` });
    } catch (e) {
      if (useModel.getState().open === open) useModel.setState({ loading: `It could not be opened: ${(e as Error).message}` });
    }
  })();
}

let saving = false;
/** the host's document written (true: saved) */
export async function saveHosted(): Promise<boolean> {
  const s = useModel.getState(), h = hostNow(), doc = s.doc;
  if (!h || !doc || saving) return false;
  saving = true;
  s.say(`Saving ${h.title}…`);
  try {
    const line = await h.save(doc);
    useModel.setState({ saved: doc });
    useModel.getState().say(line);
    return true;
  } catch (e) {
    useModel.getState().say(`Not saved: ${(e as Error).message}`);
    return false;
  } finally { saving = false; }
}

/** the host let go (the window closed) */
export function closeHosted(): void { const h = now; now = null; h?.closed?.(); }
