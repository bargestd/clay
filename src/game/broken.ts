// The street furniture the game has knocked loose this session (src/game/game.ts adds each from the game worker's
// events): the renderers that draw it (src/render/props.ts, src/render/streetLights.ts, src/render/signs,
// src/traffic/signalPoles.ts and signalHeads.ts) leave it out where it stood when they next rebuild their instances, and src/game/draw.ts draws its loose body with the same model. A few dozen at most
// a session, filed in a grid of 4 m cells, so asking about a prop is a handful of comparisons (none while nothing is
// broken).
const CELL = 4;
const cells = new Map<number, number[]>();
const listeners = new Set<() => void>();
let n = 0;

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
  /** called whenever one is added */
  onChange(f: () => void): void { listeners.add(f); },
};
