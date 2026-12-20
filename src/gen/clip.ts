// Lines in parts, and which blocks they meet (worker-safe; the cutting itself is wasm/accra-gen/src/roads/clip.rs). What the editor draws or merges is one record however many blocks it
// crosses (src/editor/merge.ts; Kobina, 5 Nov 2026: "stored in our data as one entity instance"), and every block it
// crosses builds its own part of it (src/gen/worldEdits.ts blockEditsOf, src/gen/roads.ts, src/gen/walls.ts): so the
// street detail of the block the camera is in has it, whichever block keeps the record, and no part is built twice.

/** x0, y0, x1, y1 */
export type Rect = readonly [number, number, number, number];

/** whether the points' box meets the rect */
export function boxMeets(pts: readonly (readonly [number, number])[], r: Rect): boolean {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 >= r[0] && x0 <= r[2] && y1 >= r[1] && y0 <= r[3];
}

/**
 * Where an open line is broken (Kobina, 6 Nov 2026: a kerb, wall or drain may be one entity in several parts, "a path
 * has 2 or more disconnected parts"): a node listed has no run on to the next one. Ascending, each from 0 to the
 * line's node count - 2; none (or empty): the line runs through every node. Each part has two nodes at least.
 */
export type Gaps = readonly number[];

/** a line's parts: the first and last node of each run between its gaps (one run, the whole line, with none) */
export function runsOf(n: number, gaps?: Gaps | null): [number, number][] {
  if (!gaps?.length) return n ? [[0, n - 1]] : [];
  const out: [number, number][] = [];
  let from = 0;
  for (const k of gaps) {
    if (k < from || k >= n - 1) continue;
    out.push([from, k]);
    from = k + 1;
  }
  out.push([from, n - 1]);
  return out;
}
