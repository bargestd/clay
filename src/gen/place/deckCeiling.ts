// The road over the ground, for the brush that raises the ground up to it (Raise to Road: src/editor/modules/sculpt.tsx,
// ./strokes.ts): the decks the road packs carry (bridge spans, the walled ramps up to them, the hand-drawn flyovers'
// bare decks, railway spans and banks: pipeline roads.py, pack.py; src/data/pack.ts), read in this worker for the packs
// under a stamp and a few of them kept. Editor-only: nothing here runs in the game.
import { fetchContainer } from '../../data/container';
import { decodePack, type DecodedPack } from '../../data/pack';
import type { FrameInfo } from '../../workers/place.worker';

/** a deck's centre line (local metres) with its surface's height at each vertex, and half its width */
export interface Deck { x: Float64Array; y: Float64Array; z: Float64Array; hw: number; bb: [number, number, number, number] }

/** chunks a side of a pack (pipeline frame.py CHUNKS_PER_PACK) */
const PACK_CHUNKS = 4;
/** packs kept (a brush works one place at a time) */
const KEEP = 6;
/** the surface as the game draws it is the pack's height less this (src/gen/roads.ts deckOf) */
const DRAWN = 0.1;
/** the deck's slab under its surface (wasm/accra-ground/src/deck.rs SLAB, and a little): the raised ground stops at its underside */
const SLAB = 0.35;
/** past a deck's edge the ground still counts as under it (its barrier's foot) */
const EDGE = 0.3;

const packs = new Map<string, Promise<Deck[]>>();

/** the cached decks go: the road packs may have been made again (the editor's Reload) */
export function decksForget(): void {
  packs.clear();
}

function decksOf(p: DecodedPack, f: FrameInfo): Deck[] {
  const rd = p.roads, out: Deck[] = [];
  if (!rd) return out;
  for (const s of p.chunks) {
    const ox = f.detail[0] + (s.ci + 0.5) * f.chunk, oy = f.detail[1] + (s.cj + 0.5) * f.chunk;
    for (let k = s.bridge.first; k < s.bridge.first + s.bridge.count; k++) {
      const n = rd.brLen[k], v0 = rd.brVert[k];
      if (n < 2) continue;
      const d: Deck = { x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n), hw: rd.brW[k] / 20, bb: [Infinity, Infinity, -Infinity, -Infinity] };
      for (let i = 0; i < n; i++) {
        const x = ox + rd.brVerts[(v0 + i) * 2] * p.quant, y = oy + rd.brVerts[(v0 + i) * 2 + 1] * p.quant;
        d.x[i] = x; d.y[i] = y; d.z[i] = rd.brZ[v0 + i] - DRAWN;
        d.bb[0] = Math.min(d.bb[0], x); d.bb[1] = Math.min(d.bb[1], y); d.bb[2] = Math.max(d.bb[2], x); d.bb[3] = Math.max(d.bb[3], y);
      }
      const r = d.hw + EDGE;
      d.bb[0] -= r; d.bb[1] -= r; d.bb[2] += r; d.bb[3] += r;
      out.push(d);
    }
  }
  return out;
}

function packDecks(dataRoot: string, f: FrameInfo, pi: number, pj: number): Promise<Deck[]> {
  const file = `packs/r_${pi}_${pj}.bin`;
  const hit = packs.get(file);
  if (hit) {
    packs.delete(file);
    packs.set(file, hit);                      // LRU touch
    return hit;
  }
  // (a pack with no roads has no file: no decks there)
  const p = fetchContainer(dataRoot + file).then(({ container, bytes }) => decksOf(decodePack(container, bytes), f), () => [] as Deck[]);
  packs.set(file, p);
  while (packs.size > KEEP) packs.delete(packs.keys().next().value as string);
  return p;
}

/** the decks that reach into the box [x0, y0, x1, y1] (local metres) */
export async function decksIn(dataRoot: string, f: FrameInfo, box: [number, number, number, number]): Promise<Deck[]> {
  const side = f.chunk * PACK_CHUNKS, out: Deck[] = [];
  const i0 = Math.floor((box[0] - f.detail[0]) / side), i1 = Math.floor((box[2] - f.detail[0]) / side);
  const j0 = Math.floor((box[1] - f.detail[1]) / side), j1 = Math.floor((box[3] - f.detail[1]) / side);
  const lists = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (i >= 0 && j >= 0) lists.push(packDecks(dataRoot, f, i, j));
  for (const ds of await Promise.all(lists)) {
    for (const d of ds) if (d.bb[0] <= box[2] && d.bb[2] >= box[0] && d.bb[1] <= box[3] && d.bb[3] >= box[1]) out.push(d);
  }
  return out;
}

/** the underside of the lowest deck over (x, y), or Infinity where no road stands over it */
export function ceilingAt(decks: Deck[], x: number, y: number): number {
  let best = Infinity;
  for (const d of decks) {
    if (x < d.bb[0] || x > d.bb[2] || y < d.bb[1] || y > d.bb[3]) continue;
    const r = d.hw + EDGE, n = d.x.length;
    for (let i = 0; i + 1 < n; i++) {
      const ax = d.x[i], ay = d.y[i], dx = d.x[i + 1] - ax, dy = d.y[i + 1] - ay, l2 = dx * dx + dy * dy;
      if (l2 < 1e-6) continue;
      const t = ((x - ax) * dx + (y - ay) * dy) / l2;
      // (square across its ends; at a bend the round joint fills the wedge outside both pieces)
      const tc = t < 0 ? (i === 0 ? -1 : 0) : t > 1 ? (i + 2 === n ? -1 : 1) : t;
      if (tc < 0) continue;
      const px = ax + dx * tc, py = ay + dy * tc;
      if ((x - px) ** 2 + (y - py) ** 2 > r * r) continue;
      best = Math.min(best, d.z[i] + (d.z[i + 1] - d.z[i]) * tc - SLAB);
    }
  }
  return best;
}
