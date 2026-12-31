// The trees somebody made with Eden Tree, a row each under My trees: what each is grown from. Grown again as its settings change, everywhere it is
// planted, by the Plants pack (src/player/packs/plants.ts). Saved in world.json `trees`. A project's (src/editor/blank/packs.ts).
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import { ownKey, type OwnTree } from '../../veg/own';
import { choices, become } from '../ext/plants/choice';
import { plantEntity } from '../ext/plants/module';
import { blockAt } from './blocks';

export const TREES = 'g:own-trees';
export const isOwnTree = (e: EntityBase): boolean => e.kind === 'tree' && e.id !== TREES;
const row = (t: OwnTree): EntityBase => entity({ id: `tree:${t.id}`, name: t.name, kind: 'tree', parentId: TREES, data: { like: t.like, metres: t.metres, opts: t.opts, leaf: t.leaf, bark: t.bark } });
export const treeOf = (e: EntityBase): OwnTree => {
  const d = e.data as unknown as OwnTree;
  return { id: e.id.slice(5), name: e.name, like: d.like, metres: d.metres, opts: d.opts, ...(d.leaf && { leaf: d.leaf }), ...(d.bark && { bark: d.bark }) };
};
const rows = (): OwnTree[] => Object.values(useEditor.getState().entities).filter(isOwnTree).map(treeOf);
let queued = false, by: { own(): unknown; came(id: string): { tris: number; ms: number } | null } | null = null;
/** what grows them (src/player/packs/plants.ts), and what each came to, near */
export const grownBy = (p: typeof by): void => { by = p; };
export const cameTo = (id: string): { tris: number; ms: number } | null => by?.came(ownKey(id)) ?? null;
const grow = (): void => { void by?.own(); };
/** the rows put into the world, once for all that changed together, and the trees grown from it */
function lay(): void {
  if (queued) return;
  queued = true;
  queueMicrotask(() => { queued = false; host().worldEdits.set('trees', rows()); grow(); });
}

/** a new tree, from the ready kind `like`; planted in the middle of the view, or in place of the plant `of` */
export async function newTree(like = 'neem', of?: string): Promise<void> {
  const { OWN_KINDS } = await import('../../veg/ownKinds.gen'), k = OWN_KINDS[like] ?? OWN_KINDS.neem, s = useEditor.getState(), n = rows().length + 1;
  const t: OwnTree = { id: nextId('t').replace(/[^a-z0-9-]/gi, '-'), name: `My tree ${n}`, like: OWN_KINDS[like] ? like : 'neem', metres: k.metres, opts: structuredClone(k.opts) }, e = row(t);
  s.pushHistory('New tree');
  useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } }));
  // (in the world at once, not a moment later: what is planted next is of it)
  host().worldEdits.set('trees', rows());
  const c = choices()?.find((x) => x.id === ownKey(t.id));
  if (c && of) become(of, c);
  else if (c) {
    const p = host().pick(innerWidth / 2, innerHeight / 2), x = p?.x ?? 0, y = p ? -p.z : 0;
    const made = plantEntity(nextId('plant'), blockAt(x, y), { x, y, sp: c.sp, k: c.k, w: 4, h: 1, tone: 0, tree: c.tree }, { placed: true });
    useEditor.setState((st) => ({ entities: { ...st.entities, [made.id]: made } }));
  }
  useEditor.getState().select([e.id]);
}
/** how many planted ones are of it */
export const plantedOf = (e: EntityBase): number => Object.values(useEditor.getState().entities).filter((p) => p.kind === 'plant' && p.data.tree === ownKey(e.id.slice(5))).length;

export function ownTreesModule(): AccraModule {
  const seed = (): EntityBase[] => [entity({ id: TREES, name: 'My trees', kind: 'tree', data: { undeletable: true } }), ...((host().worldEdits.data.trees ?? []) as OwnTree[]).map(row)];
  return {
    id: 'trees', title: 'My trees', kind: 'tree', seed, rows: seed,
    apply(e, prev) { if (prev && isOwnTree(e)) lay(); else if (isOwnTree(e) && !host().worldEdits.data.trees?.some((t) => t.id === e.id.slice(5))) lay(); },
    removed(e) { if (isOwnTree(e)) lay(); },
    laid() { grow(); },
    gizmo: () => null,
    duplicable: () => false,
    canReparent: (_, parent) => parent?.id === TREES,
  };
}
