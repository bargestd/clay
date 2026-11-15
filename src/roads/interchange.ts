// Procedural interchanges: a kit of decks seeded from the pipeline's elevated parts (tools/roads/interchanges.py ->
// interchanges.gen.ts), built with the same structural deck builder as every flyover in the city (src/gen/deck.ts:
// box girders, F-shape barriers, hammerhead or portal piers clear of the roads below, panel-walled approaches, lamp
// posts, merges resolved), and placed like any structure: the toolbox moves, turns and stretches the whole kit, scales
// its levels, and raises, lowers, hides or re-types single decks to fit the real one. Its zone tells the road chunks to
// leave the pipeline's own decks out, so the kit merges with the ground roads where its ramps come down.
import { buildDeck, makeDeck, resolveDecks, type Deck, type DeckEnv } from '../gen/deck';
import type { InterchangeSite, StructureEdit } from './types';

export interface KitMeshes {
  solid: { positions: Float32Array; colors: Uint8Array; layers: Uint8Array; indices: Uint32Array } | null;
  decals: { positions: Float32Array; uvs: Float32Array; params: Uint8Array; indices: Uint32Array } | null;
  /** per triangle of `solid`: the deck it belongs to (index into deckIds) */
  triDeck: Uint16Array;
  deckIds: string[];
  /** the root's height: geometry is relative to it */
  z0: number;
  tris: number;
}

class Grow<T extends Float32Array | Uint8Array | Uint32Array | Uint16Array> {
  n = 0;
  constructor(public a: T) {}
  push(...v: number[]): void {
    if (this.n + v.length > this.a.length) {
      const b = new (this.a.constructor as new (n: number) => T)(Math.max(this.a.length * 2, this.n + v.length));
      b.set(this.a);
      this.a = b;
    }
    for (const x of v) this.a[this.n++] = x;
  }
  out(): T { return this.a.slice(0, this.n) as T; }
}

/** Deck edges as Street View shows them (Oct 2024): a low concrete parapet with a steel railing of posts and three rails
 *  instead of the default F-shape barrier. */
const EDGE: Record<string, 'f' | 'rail'> = { 'ic-circle': 'rail', 'ic-obetsebi': 'rail', 'ic-apenkwa': 'rail', 'ic-achimota': 'rail' };

/** Long spans that stay up between their ends, as Street View shows them (the elevation solve kept a long bridge only
 *  as high as the roads it crosses need, so the Achimota flyover sat 1 to 2.5 m above the ground for most of its 484 m
 *  and its girder became a wall; the real deck is about 6 m up on V piers, cars parked under it): a span deck longer
 *  than `minLen` rises from its ends at `grade` to `h` m above the ground and holds that height. Only for kits made
 *  before 29 Oct 2026 (no `z`): since then the pipeline lifts long spans itself (roads.py HOLD_*), lanes and all. */
const HOLD: Record<string, { h: number; grade: number; minLen: number }> = { 'ic-achimota': { h: 6.5, grade: 0.05, minLen: 200 } };

function held(path: [number, number][], e: number[], hold: { h: number; grade: number; minLen: number }): number[] {
  const s = [0];
  for (let i = 1; i < path.length; i++) s.push(s[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const L = s[s.length - 1];
  if (L < hold.minLen) return e;
  return e.map((h, i) => {
    const fromStart = s[i] < L - s[i];
    const end = fromStart ? e[0] : e[e.length - 1];
    return Math.max(h, Math.min(hold.h, end + hold.grade * (fromStart ? s[i] : L - s[i])));
  });
}

/**
 * Build a kit in its own axes: u along the heading, v to its left (the root object places it). `ground(u, v)` is the
 * terrain under a kit point, `inRoad(u, v)` whether a point is on a road below (piers keep clear). `inPlace`: the kit
 * stands where it was laid (not moved, turned or stretched): its decks then take the pipeline's absolute heights, as
 * the city's decks do (straight between their points, where the cars on them are), rather than following the ground.
 */
export function buildInterchange(site: InterchangeSite, e: StructureEdit | undefined, ground: (u: number, v: number) => number,
  inRoad: (u: number, v: number) => boolean, natural?: (u: number, v: number) => number, inPlace = false): KitMeshes {
  const [su, sh, sv] = e?.scale ?? [1, 1, 1];
  const levels = (e?.levels ?? 1) * sh;
  const z0 = ground(0, 0);
  const env: DeckEnv = { ground, inRoad, cut: () => false, natural, edge: EDGE[site.id] ?? 'f' };
  const decks: Deck[] = [];
  const deckIds: string[] = [];
  site.decks.forEach((kd, i) => {
    const de = e?.decks?.[kd.id];
    if (de?.hidden) return;
    const dh = de?.dh ?? 0;
    const span = de?.span ?? kd.span;
    const e0 = !kd.z && span && HOLD[site.id] ? held(kd.path, kd.e, HOLD[site.id]) : kd.e;
    // levels scale the height above the ground; a raised or lowered deck keeps its ends where they meet the ground
    const eh = e0.map((h) => {
      if (h < 0.05) return h;        // on or below the land as it was (a slip road down into a cutting): as given
      const base = Math.max(0.07, (h - 0.1) * levels);
      const tie = Math.min(1, Math.max(0, (h - 0.5) / 2.5));
      return Math.max(0.07, base + dh * tie);
    });
    // in place: the ground the pipeline set the deck on (z - e) and the height over it (as built: z - 0.1, as deckOf)
    const z = inPlace && kd.z?.length === kd.e.length ? eh.map((h, j) => kd.z![j] - kd.e[j] + h) : null;
    const d = makeDeck({ k: i, W: kd.w, span, layer: kd.mat, lanes: kd.lanes, oneway: kd.oneway,
      x: kd.path.map((p) => p[0] * su), y: kd.path.map((p) => p[1] * sv), ...(z ? { z } : { e: eh }), fl: kd.fl }, env);
    if (d) { decks.push(d); deckIds.push(kd.id); }
  });
  resolveDecks(decks);
  // where a deck passes over another (lamp posts are left out there): every deck's samples in a coarse grid
  const G = 16, grid = new Map<number, number[]>();
  const key = (x: number, y: number) => (Math.floor(x / G) + 4096) * 8192 + Math.floor(y / G) + 4096;
  for (const d of decks) {
    for (let i = 0; i < d.x.length; i++) {
      const k = key(d.x[i], d.y[i]);
      let a = grid.get(k);
      if (!a) grid.set(k, (a = []));
      a.push(d.x[i], d.y[i], d.z[i], d.hw + 0.6);
    }
  }
  env.overhead = (x, y, z0, z1) => {
    for (let gx = -1; gx <= 1; gx++) {
      for (let gy = -1; gy <= 1; gy++) {
        const a = grid.get(key(x + gx * G, y + gy * G));
        if (!a) continue;
        for (let j = 0; j < a.length; j += 4) {
          if (a[j + 2] > z0 && a[j + 2] < z1 && Math.hypot(a[j] - x, a[j + 1] - y) < a[j + 3]) return true;
        }
      }
    }
    return false;
  };
  const P = new Grow(new Float32Array(8192)), C = new Grow(new Uint8Array(8192)), Lr = new Grow(new Uint8Array(4096)), I = new Grow(new Uint32Array(8192));
  const T = new Grow(new Uint16Array(4096));
  const DP = new Grow(new Float32Array(4096)), DU = new Grow(new Float32Array(2048)), DM = new Grow(new Uint8Array(4096)), DI = new Grow(new Uint32Array(4096));
  let nv = 0, nd = 0, cur = 0;
  const sink = {
    v(x: number, y: number, h: number, layer: number, col: [number, number, number] = [255, 255, 255]): number {
      P.push(x, h - z0, -y); C.push(col[0], col[1], col[2]); Lr.push(layer);
      return nv++;
    },
    tri(a: number, b: number, c: number): void { I.push(a, b, c); T.push(cur); },
    quad(a: number, b: number, c: number, d: number): void { I.push(a, b, c, a, c, d); T.push(cur, cur); },
  };
  const decal = {
    v(x: number, y: number, h: number, u: number, w: number, kind: number, fade: number, seed: number, size: number): number {
      DP.push(x, h - z0, -y); DU.push(u, w); DM.push(kind, fade, seed, size);
      return nd++;
    },
    quadUp(a: number, b: number, c: number, d: number): void {
      // wound to face up whatever order the corners came in (local axes: x = u, z = -v)
      const pa = DP.a, ax = pa[a * 3], az = pa[a * 3 + 2];
      const cross = (pa[b * 3 + 2] - az) * (pa[c * 3] - ax) - (pa[b * 3] - ax) * (pa[c * 3 + 2] - az);
      if (cross >= 0) DI.push(a, b, c, a, c, d); else DI.push(a, c, b, a, d, c);
    },
  };
  decks.forEach((d, i) => { cur = i; buildDeck(env, sink, decal, d); });
  return {
    solid: I.n ? { positions: P.out(), colors: C.out(), layers: Lr.out(), indices: I.out() } : null,
    decals: DI.n ? { positions: DP.out(), uvs: DU.out(), params: DM.out(), indices: DI.out() } : null,
    triDeck: T.out(), deckIds, z0, tris: (I.n + DI.n) / 3,
  };
}

/** the kit's zone in world coordinates for a placement */
export function kitZone(site: InterchangeSite, x: number, y: number, heading: number, e?: StructureEdit): [number, number][] {
  const [su, , sv] = e?.scale ?? [1, 1, 1];
  const ch = Math.cos(heading), sh = Math.sin(heading);
  return site.zone.map(([u, v]) => [x + u * su * ch - v * sv * sh, y + u * su * sh + v * sv * ch] as [number, number]);
}
