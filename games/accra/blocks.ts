// The city's blocks for the Blocks window (src/editor/blockSource.ts): the 500 m grid the city is made and streamed in, a block without a name
// of its own going by the nearest town, suburb or neighbourhood. Names and locks are kept with a block's edits in public/edits/world.json
// (`blocks["ci,cj"].label`, `.locked`); they count as unsaved edits, and Save writes them.
import { useEditor } from '@sculptor/state/store';
import { cityMap } from '../../src/editor/blockData';
import type { BlockSource, Rect4 } from '../../src/editor/blockSource';
import { host } from '../../src/editor/host';
import { parseKey } from '../../src/editor/modules/blocks';
import { useTools } from '../../src/editor/tools';

/** the rectangles the city's data covers (the frame's `region`: since the east, the first city and the east beside
 *  it, with a corner of the grid in neither), or the whole grid when the data says nothing */
function regions(): Rect4[] {
  const h = host(), r = (h.manifest.frame as { region?: Rect4[] }).region;
  return r?.length ? r : [h.frame.detail as Rect4];
}

let mask: { frame: unknown; m: Uint8Array } | null = null;
/** over the city's data (a mask of the grid, made once) */
function has(key: string): boolean {
  const f = host().frame;
  if (mask?.frame !== f) {
    const m = new Uint8Array(f.chunksX * f.chunksY), regs = regions();
    for (let j = 0; j < f.chunksY; j++) for (let i = 0; i < f.chunksX; i++) {
      const [x0, y0, x1, y1] = f.chunkBounds(i, j);
      m[j * f.chunksX + i] = regs.some((r) => x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1]) ? 1 : 0;
    }
    mask = { frame: f, m };
  }
  const [ci, cj] = parseKey(key);
  return mask.m[cj * f.chunksX + ci] === 1;
}

/** the nearest town, suburb or neighbourhood to a block's middle, within 2 km ('' when none) */
const places = new Map<string, string>();
function place(key: string): string {
  let p = places.get(key);
  if (p !== undefined) return p;
  const h = host(), [ci, cj] = parseKey(key), [x, y] = h.frame.chunkCentre(ci, cj);
  let best = '', bd = 2000 * 2000;
  for (const pl of h.places) {
    if (pl.t > 1) continue;
    const d = (pl.x - x) ** 2 + (pl.y - y) ** 2;
    if (d < bd) { bd = d; best = pl.n; }
  }
  places.set(key, best);
  return best;
}

/** what a block's edits come to, in a few words ('' for none) */
function edits(key: string): string {
  const e = host().worldEdits.data.blocks[key];
  if (!e) return '';
  const nb = Object.keys(e.buildings ?? {}).length, np = (e.plants?.added?.length ?? 0) + (e.plants?.removed?.length ?? 0);
  const parts: string[] = [];
  if (nb) parts.push(`${nb} building${nb === 1 ? '' : 's'}`);
  if (np) parts.push(`${np} plant change${np === 1 ? '' : 's'}`);
  return parts.join(', ');
}

const all = () => host().worldEdits.data.blocks;
export const cityBlocks: BlockSource = {
  title: 'City blocks', whole: 'the whole city', opens: true, regions, has, place, edits,
  count: () => { const f = host().frame; return `${f.chunksX} × ${f.chunksY} blocks of 500 m; left out where they hold no city`; },
  said: (k) => k,
  edited: () => Object.keys(all()).filter((k) => edits(k)),
  words: { edits: 'Edits', edited: 'Edited', noPlace: 'no place nearby' },
  own: (k) => all()[k] ?? {},
  marked: () => Object.keys(all()).filter((k) => all()[k].label || all()[k].locked),
  mark(keys, patch) {
    for (const key of keys) host().worldEdits.editBlock(key, (b) => {
      if (patch.label !== undefined) { const l = patch.label.trim(); if (l) b.label = l; else delete b.label; }
      if (patch.locked !== undefined) { if (patch.locked) b.locked = true; else delete b.locked; }
    });
    useEditor.setState((s) => ({ dirty: s.dirty + keys.length }));
    useTools.getState().set({ blocksVersion: useTools.getState().blocksVersion + 1 });
  },
  ground: () => cityMap().then((image) => image && { image, rect: host().frame.detail as Rect4 }),
};
