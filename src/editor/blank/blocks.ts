// A project's own blocks for the Blocks window (src/editor/blockSource.ts): the floor's, said by where they are from the middle one ("0,0":
// east, north), as the Floor row and Share say them. A name and a lock are kept with the block in the project's world.json
// (`blocks["i,j"].label`, `.locked`), and while it is open on the Floor's row beside which blocks there are, so that undo, Save and the
// people in it have them as they have any setting (`withMarks`). The map is ./overhead.ts, the claims the room's (src/editor/live/room.ts).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import type { BlockEdits } from '../../data/worldEdits';
import { FLOOR, blocksOf, type Floor } from '../../render/floor';
import { worldOf, type AccraModule } from '../accra';
import { heldBy, ownLock } from '../blockMeta';
import type { BlockMark, BlockSource, Rect4 } from '../blockSource';
import { host } from '../host';
import { seeOnly } from '../inSight';
import { useTools } from '../tools';
import { claimBlocks, freeBlocks, heldMenu, lettersOf } from '../live/held';
import { colourOf } from '../live/over';
import { nameOf, useRoom } from '../live/room';
import { blocksChanged } from '../modules/blocks';
import { Overhead } from './overhead';

// ---- which there are
const middle = (): [number, number] => { const f = host().frame; return [(f.chunksX - 1) / 2, (f.chunksY - 1) / 2]; };
/** a block by its place from the middle one, as the frame's grid has it, and back */
const inGrid = (k: string): string => { const [i, j] = k.split(',').map(Number), [mx, my] = middle(); return `${i + mx},${j + my}`; };
const fromMiddle = (k: string): string => { const [i, j] = k.split(',').map(Number), [mx, my] = middle(); return `${i - mx},${j - my}`; };
const row = (): EntityBase | undefined => useEditor.getState().entities.floor;
let read: { s: string; keys: Set<string> } | null = null;
const keys = (): Set<string> => {
  const s = String(row()?.data.blocks ?? FLOOR.blocks);
  if (read?.s !== s) read = { s, keys: new Set(blocksOf(s).map((k) => inGrid(k.join()))) };
  return read!.keys;
};

/** what stands in each block and what is planted in it, by its place in the grid */
function counts(floor: Floor): Map<string, number> {
  const n = new Map<string, number>(), put = (k: string, more: number): void => { n.set(k, (n.get(k) ?? 0) + more); };
  for (const e of Object.values(useEditor.getState().entities)) {
    if (e.data.undeletable || e.kind === 'group' || e.kind === 'block') continue;
    const w = worldOf(e);
    put(inGrid(floor.keyAt(w.x, -w.z)), 1);
  }
  return n;
}
const planted = (k: string): number => { const p = host().worldEdits.data.blocks[k]?.plants; return (p?.added?.length ?? 0) + (p?.areas?.length ?? 0); };
let counted: { of: unknown; n: Map<string, number> } | null = null;
/** how many things are in a block (named as the Floor row names it: from the middle one) */
export function thingsIn(floor: Floor, key: string): number {
  const of = useEditor.getState().entities, k = inGrid(key);
  if (counted?.of !== of) counted = { of, n: counts(floor) };
  return Math.max(counted!.n.get(k) ?? 0, planted(k));
}

const reach = (): number => middle()[0];
/** where a block can be added, from the middle one: beside those there are */
export function freeBeside(has: ReadonlySet<string>): string[] {
  const out = new Set<string>();
  for (const k of has) {
    const [i, j] = k.split(',').map(Number);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = `${i + a},${j + b}`; if (!has.has(n) && Math.max(Math.abs(i + a), Math.abs(j + b)) <= reach()) out.add(n); }
  }
  return [...out];
}
/** blocks added or taken out as one step of the Floor's (named from the middle one), or why not */
export function changeBlocks(floor: Floor, add: string[], take: string[]): string | null {
  const e = row(), has = new Set([...keys()].map(fromMiddle));
  if (!e) return 'there is no floor';
  for (const k of take) {
    const n = thingsIn(floor, k), g = inGrid(k), who = heldBy(g);
    if (n) return `${take.length > 1 ? `Block ${k}` : 'That block'} is not empty: ${n} ${n === 1 ? 'thing stands' : 'things stand'} in it`;
    if (who) return `Block ${k} stays: ${who}`;
    if (ownLock(g)) return `${take.length > 1 ? `Block ${k}` : 'That block'} is locked: unlock it first`;
    has.delete(k);
  }
  if (!has.size) return 'A world has one block at least';
  for (const k of add) has.add(k);
  const s = useEditor.getState(), data: Record<string, unknown> = { ...e.data, blocks: [...has].join(' ') };
  // (what it was called goes with it, and comes back with an undo)
  for (const k of take) delete data[MARK + inGrid(k)];
  const n = add.length + take.length;
  s.pushHistory(`${take.length ? 'Take out' : 'Add'} ${n === 1 ? 'block' : `${n} blocks`}`);
  s.updateEntity(e.id, { data });
  return null;
}

// ---- their names and locks
const MARK = 'b:';
export const isMark = (k: string): boolean => k.startsWith(MARK);
const markOf = (k: string): BlockMark => (row()?.data[MARK + k] as BlockMark | undefined) ?? {};
const plain = (b: BlockMark | undefined): BlockMark => ({ ...(b?.label ? { label: b.label } : {}), ...(b?.locked ? { locked: true } : {}) });
const same = (a: BlockMark, b: BlockMark): boolean => a.label === b.label && !a.locked === !b.locked;

/** the Floor's row, with the blocks' names and locks beside which blocks there are */
export function withMarks(m: AccraModule): AccraModule {
  const seed = m.seed!.bind(m), apply = m.apply!.bind(m);
  let was: unknown = null;
  m.seed = () => {
    const l = seed();
    for (const [k, b] of Object.entries(host().worldEdits.data.blocks)) { const p = plain(b as BlockMark); if (p.label || p.locked) l[0].data[MARK + k] = p; }
    return l;
  };
  m.apply = (e, prev) => {
    apply(e, prev);
    const all = host().worldEdits.data.blocks;
    for (const k of new Set([...Object.keys(all), ...Object.keys(e.data).filter(isMark).map((d) => d.slice(MARK.length))])) {
      const now = plain(e.data[MARK + k] as BlockMark | undefined);
      if (same(now, plain(all[k] as BlockMark | undefined))) continue;
      host().worldEdits.editBlock(k, (b: BlockEdits) => { delete b.label; delete b.locked; Object.assign(b, now); });
    }
    // (after this change is all in: what is picked and isolated may have to follow)
    if (was !== null && was !== e.data) queueMicrotask(blocksChanged);
    was = e.data;
  };
  return m;
}

// ---- the source
export function blankBlocks(floor: Floor): BlockSource {
  const over = new Overhead(floor), room = () => useRoom.getState();
  const things = (k: string): string => { const n = thingsIn(floor, fromMiddle(k)); return n ? `${n} ${n === 1 ? 'thing' : 'things'}` : ''; };
  const held = (k: string): string | null => { const s = room(), h = s.on ? s.claims[`block:${k}`]?.holder : null; return h && h !== s.me ? `${nameOf(h)} has it`.replace(/^./, (c) => c.toUpperCase()) : null; };
  const extent = (): Rect4 => { const b = [...keys()].map((k) => { const [i, j] = k.split(',').map(Number); return host().frame.chunkBounds(i, j); }); return [Math.min(...b.map((r) => r[0])), Math.min(...b.map((r) => r[1])), Math.max(...b.map((r) => r[2])), Math.max(...b.map((r) => r[3]))]; };
  return {
    title: 'Blocks', whole: 'the whole world', opens: false, veil: { lift: 0.5 },
    words: { edits: 'In it', edited: 'With something in them', noPlace: 'no name yet' },
    count: () => { const n = keys().size; return `${n} block${n === 1 ? '' : 's'} of ${host().frame.chunk} m`; },
    regions: () => [...keys()].map((k) => { const [i, j] = k.split(',').map(Number); return host().frame.chunkBounds(i, j) as Rect4; }),
    has: (k) => keys().has(k), said: fromMiddle, place: () => '', edits: things, edited: () => [...keys()].filter((k) => things(k)),
    own: markOf, marked: () => [...keys()].filter((k) => { const m = markOf(k); return !!m.label || m.locked === true; }),
    mark(ks, patch, within) {
      const e = row();
      if (!e) return;
      const s = useEditor.getState(), data: Record<string, unknown> = { ...e.data }, l = ks.filter((k) => !held(k));
      if (l.length < ks.length) s.setStatus(held(ks.find((k) => held(k))!)!);
      let n = 0;
      for (const k of l) {
        const now = plain({ ...markOf(k), ...patch, ...(patch.label !== undefined ? { label: patch.label.trim() } : {}) });
        if (same(now, markOf(k))) continue;
        n++;
        if (now.label || now.locked) data[MARK + k] = now; else delete data[MARK + k];
      }
      if (!n) return;
      if (!within) s.pushHistory(patch.label !== undefined ? 'Name block' : patch.locked ? 'Lock blocks' : 'Unlock blocks');
      s.updateEntity(e.id, { data });
      useTools.getState().set({ blocksVersion: useTools.getState().blocksVersion + 1 });
    },
    held,
    ground: () => over.whole(extent()),
    near: (rect, w) => over.near(extent(), rect, w),
    only(ks) { over.keep(ks, extent()); seeOnly(ks); },
    shape: {
      free: () => freeBeside(new Set([...keys()].map(fromMiddle))).map(inGrid),
      add: (ks) => { const no = changeBlocks(floor, ks.map(fromMiddle), []); if (no) useEditor.getState().setStatus(no); },
      take: (ks) => changeBlocks(floor, [], ks.map(fromMiddle)),
    },
    claims: {
      on: () => room().on,
      of: (k) => { const s = room(), h = s.claims[`block:${k}`]?.holder; return h ? { name: nameOf(h), letters: lettersOf(h), colour: colourOf(h), mine: h === s.me } : null; },
      menu: (k) => heldMenu(`block:${k}`),
      claim: (ks) => claimBlocks(ks.map((k) => `block:${k}`)),
      release: (ks) => freeBlocks(ks.map((k) => `block:${k}`)),
    },
    watch: (f) => { useRoom.subscribe((s, was) => { if (s.claims !== was.claims || s.on !== was.on || s.people !== was.people) f(); }); },
  };
}
