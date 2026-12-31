// The editor's edits keyed by an index in the packs (world.json blocks[k]: kerbs, surfaces and furniture by their place
// among the block's in its road pack, walls and gates in its wall pack), carried by a bake to the numbering of the packs
// it swapped (tools/editor/bakepacks.py; written into world.json as they went live): this page takes them in place of
// its own, so its next Save writes them, not the old numbering. Each module that keeps such a part says how
// (carriedKind); src/editor/reloadCanvas.tsx reloadPacks hands a swap's here before a chunk is made again.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { teardown } from './accra';
import { stable, type CarriedParts } from './bake';
import { host } from './host';
import { regenBlock } from './regen';
import type { LayerKind } from '../workers/protocol';

type Part = keyof CarriedParts;
/** a drawn (or placed) one, kept by its id */
interface Drawn { id: string }
type Rec = { edits?: Record<string, unknown>; added?: Drawn[] };

/** how a module keeps a part */
export interface CarriedKind {
  /** its city rows' id prefix (`${row}:${block}:${index}`) */
  row: string;
  /** what a change to it makes again */
  layers: LayerKind[];
  /** the part is its edits by index itself (furniture), not { edits, added } */
  flat?: boolean;
  /** its drawn ones: their rows' prefix, where each is kept (its id -> block), one kept there (answering the blocks
   *  that make it), and its row */
  drawn?: { row: string; kept: Map<string, { key: string }>; keep(key: string, r: Drawn): Iterable<string>; entity(r: Drawn): EntityBase };
}
const kinds = new Map<Part, CarriedKind>();
export function carriedKind(part: Part, k: CarriedKind): void { kinds.set(part, k); }

/** a part that is a list of the editor's own records by id (the dropped kerbs), which a bake only adds to (the dropped
 *  kerbs it lays once at the zebra crossings: tools/editor/bakepacks.py): what to make again, the rows' prefix, a
 *  record's row, and where one is kept (answering the blocks that make it) */
export interface CarriedList { layers: LayerKind[]; entity(r: Drawn): EntityBase; keep(key: string, r: Drawn): Iterable<string> }
const lists = new Map<Part, CarriedList>();
export function carriedList(part: Part, k: CarriedList): void { lists.set(part, k); }

/**
 * The carried parts taken. A block takes the carried edits of its city things, and its drawn ones as carried with this
 * page's own changes to them since its last Save. An edit of a city thing made here since then was made on the old
 * numbering: it is dropped, and its block is returned. The blocks' rows are made again (no history step): a city
 * thing's row is made anew when it is picked or its block opened.
 */
export function takeCarried(carried: Record<string, { before: CarriedParts; after: CarriedParts }>): string[] {
  const blocks = host().worldEdits.data.blocks as unknown as Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  const put = (key: string, part: Part, v: unknown) => host().worldEdits.editBlock(key, (b) => { const o = b as Record<string, unknown>; if (v) o[part] = v; else delete o[part]; });
  const st = useEditor.getState(), lost = new Set<string>(), drop = new Set<string>(), add: Record<string, EntityBase> = {};
  const regen = new Map<string, Set<LayerKind>>();
  const again = (key: string, layers: LayerKind[]) => { const s = regen.get(key) ?? new Set<LayerKind>(); for (const l of layers) s.add(l); regen.set(key, s); };
  for (const [key, { before, after }] of Object.entries(carried)) for (const part of Object.keys(before) as Part[]) {
    // (a list the bake added to: this page keeps its own, unsaved changes and all, and takes the records it has not got)
    const l = lists.get(part);
    if (l) {
      const cur = (blocks[key]?.[part] as Drawn[] | undefined) ?? [], have = new Set(cur.map((r) => r.id));
      const was = new Set(((before[part] as Drawn[] | null | undefined) ?? []).map((r) => r.id));
      const fresh = ((after[part] as Drawn[] | null | undefined) ?? []).filter((r) => !was.has(r.id) && !have.has(r.id));
      if (!fresh.length) continue;
      put(key, part, [...cur, ...fresh]);
      for (const r of fresh) {
        const e = l.entity(r);
        add[e.id] = e;
        for (const b of l.keep(key, r)) again(b, l.layers);
      }
      continue;
    }
    const k = kinds.get(part);
    const cur = blocks[key]?.[part] as Rec | undefined, was = before[part] as Rec | null | undefined, now = after[part] as Rec | null | undefined;
    const edits = (r: Rec | null | undefined) => (k?.flat ? r : r?.edits) ?? {};
    if (stable(edits(cur)) !== stable(edits(was))) lost.add(key);
    let rec: Rec | null = now && Object.keys(now).length ? now : null;
    if (k && !k.flat) {
      // the drawn ones: the carried ones, with what this page added, changed or took out since its last Save
      const wasD = new Map((was?.added ?? []).map((r) => [r.id, r])), mine = new Map((cur?.added ?? []).map((r) => [r.id, r]));
      const added: Drawn[] = [];
      for (const r of now?.added ?? []) {
        const m = mine.get(r.id);
        if (!wasD.has(r.id)) added.push(r);
        else if (m) added.push(stable(m) === stable(wasD.get(r.id)) ? r : m);
      }
      for (const [id, r] of mine) if (!wasD.has(id)) added.push(r);
      rec = {};
      if (Object.keys(now?.edits ?? {}).length) rec.edits = now!.edits;
      if (added.length) rec.added = added;
      if (!Object.keys(rec).length) rec = null;
      if (k.drawn) {
        const d = k.drawn, ids = new Set(added.map((r) => r.id));
        for (const [id, w] of d.kept) if (w.key === key && !ids.has(id)) { drop.add(`${d.row}:${id}`); d.kept.delete(id); }
        for (const r of added) {
          const reach = d.keep(key, r), m = mine.get(r.id);
          if (st.entities[`${d.row}:${r.id}`] && m && stable(m) === stable(r)) continue;
          for (const b of reach) again(b, k.layers);
          const e = d.entity(r);
          add[e.id] = e;
        }
      }
    }
    if (rec || blocks[key]) put(key, part, rec);
    if (!k) continue;
    // (the city things' rows go: their numbers are the old ones)
    for (const id in st.entities) if (id.startsWith(`${k.row}:${key}:`)) drop.add(id);
    again(key, k.layers);
  }
  for (const [key, layers] of regen) regenBlock(key, [...layers]);
  // (rows taken away are not things taken out of the city)
  teardown.on = true;
  try {
    useEditor.setState((s) => {
      const entities = { ...s.entities };
      for (const id of drop) delete entities[id];
      Object.assign(entities, add);
      return { entities, selectedIds: s.selectedIds.filter((id) => !drop.has(id)) };
    });
  } finally {
    teardown.on = false;
  }
  return [...lost];
}
