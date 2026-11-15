// The street furniture the game has knocked loose this session (src/game/game.ts adds each from the game worker's
// events): the renderers that draw it (src/render/props.ts, src/render/streetLights.ts, src/render/signs,
// src/traffic/signalPoles.ts and signalHeads.ts) leave it out where it stood when they next rebuild their instances, and src/game/draw.ts draws its loose body with the same model. A few dozen at most
// a session, filed in a grid of 4 m cells, so asking about a prop is a handful of comparisons (none while nothing is
// broken). Utility poles leant over and still standing (wasm/accra-phys lib.rs pole_hit) are filed the same way: the props
// draw them leant, the cables (src/game/cables.ts) and the editor's power lines (src/render/powerLines.ts) hang from
// their tops where they went.
const CELL = 4;
const cells = new Map<number, number[]>();
const listeners = new Set<() => void>();
let n = 0;
/** the leant poles, per cell: east, north, the way the top went (east, north, unit), how far (radians) */
const leanCells = new Map<number, number[]>();
let leanN = 0;

const key = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);

export const broken = {
  /** how many are down */
  get count(): number { return n; },
  /** where the last one stood (east, north) */
  lastX: 0,
  lastY: 0,
  /** knocked loose where it stood (east, north) */
  add(x: number, y: number): void {
    const k = key(Math.floor(x / CELL), Math.floor(y / CELL));
    const l = cells.get(k) ?? [];
    l.push(x, y);
    cells.set(k, l);
    n++;
    broken.lastX = x; broken.lastY = y;
    for (const f of listeners) f();
  },
  /** whether something knocked loose stood within `r` m (at most CELL) of (east, north) */
  near(x: number, y: number, r = 0.6): boolean {
    if (!n) return false;
    const r2 = r * r;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const l = cells.get(key(cx + i, cy + j));
        if (!l) continue;
        for (let k = 0; k < l.length; k += 2) if ((l[k] - x) ** 2 + (l[k + 1] - y) ** 2 < r2) return true;
      }
    }
    return false;
  },
  /** how many lean over */
  get leans(): number { return leanN; },
  /** a utility pole at (east, north) leant over: the way its top went (east, north, unit), how far it leans now
   *  (radians); one leant again keeps its place, its lean replaced */
  lean(x: number, y: number, dx: number, dy: number, a: number): void {
    const k = key(Math.floor(x / CELL), Math.floor(y / CELL));
    const l = leanCells.get(k) ?? [];
    leanCells.set(k, l);
    let i = -1;
    for (let j = 0; j < l.length; j += 5) if ((l[j] - x) ** 2 + (l[j + 1] - y) ** 2 < 0.36) { i = j; break; }
    if (i < 0) {
      i = l.length;
      l.push(x, y, 0, 0, 0);
      leanN++;
    }
    l[i + 2] = dx; l[i + 3] = dy; l[i + 4] = a;
    broken.lastX = x; broken.lastY = y;
    for (const f of listeners) f();
  },
  /** the lean of a pole leant within `r` m (at most CELL) of (east, north), written into `out` (where its foot is, east
   *  and north; the way its top went, east and north, unit; the angle, radians): whether there is one */
  leanAt(x: number, y: number, out: { x: number; y: number; dx: number; dy: number; a: number }, r = 0.6): boolean {
    if (!leanN) return false;
    const r2 = r * r, cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const l = leanCells.get(key(cx + i, cy + j));
        if (!l) continue;
        for (let k = 0; k < l.length; k += 5) {
          if ((l[k] - x) ** 2 + (l[k + 1] - y) ** 2 >= r2) continue;
          out.x = l[k]; out.y = l[k + 1]; out.dx = l[k + 2]; out.dy = l[k + 3]; out.a = l[k + 4];
          return true;
        }
      }
    }
    return false;
  },
  /** what the game did to street furniture, as records of six (east, north, then for one leant over the way its top
   *  went, east and north, and the angle; 1 for one down, 0 leant), or null with nothing done: for a worker job (src/
   *  render/powerLines.ts) */
  knocked(): Float32Array | null {
    if (!n && !leanN) return null;
    const out = new Float32Array((n + leanN) * 6);
    let w = 0;
    for (const l of cells.values()) for (let k = 0; k < l.length; k += 2) { out[w] = l[k]; out[w + 1] = l[k + 1]; out[w + 5] = 1; w += 6; }
    for (const l of leanCells.values()) for (let k = 0; k < l.length; k += 5) { out.set(l.slice(k, k + 5), w); w += 6; }
    return out;
  },
  /** called whenever one is added */
  onChange(f: () => void): void { listeners.add(f); },
};
