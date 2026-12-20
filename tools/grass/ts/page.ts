// The page's grass loops as they were in TypeScript before wasm/accra-ground turf.rs: src/grass/settings.ts patchCells,
// the outlines' triangles by three's ShapeUtils (src/render/grass.ts). Kept for
// tools/grass/portcheck.mjs only.
import { ShapeUtils, Vector2 } from 'three';
type GPt = [number, number];
interface GrassPatchIn { ring: readonly GPt[]; orig: readonly GPt[]; cover: number; hidden: boolean }
export function patchCells(list: readonly GrassPatchIn[], kinds: readonly number[], baseOf: (o: number) => number, w: number, h: number, x0: number, y1: number, cell = 10): Map<number, number> {
  const out = new Map<number, number>();
  const BARE = 1, GROWS = new Set([2, 3, 4, 6]), WATER = 9;
  const fill = (ring: readonly GPt[], cls: (o: number) => number | null) => {
    if (ring.length < 3) return;
    let ya = Infinity, yb = -Infinity;
    for (const [, y] of ring) { ya = Math.min(ya, y); yb = Math.max(yb, y); }
    const j0 = Math.max(0, Math.floor((y1 - yb) / cell)), j1 = Math.min(h - 1, Math.ceil((y1 - ya) / cell));
    const xs: number[] = [];
    for (let j = j0; j <= j1; j++) {
      const y = y1 - (j + 0.5) * cell;
      xs.length = 0;
      for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
        const [ax, ay] = ring[a], [bx, by] = ring[b];
        if ((ay > y) !== (by > y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k] - x0) / cell - 0.5)), i1 = Math.min(w - 1, Math.floor((xs[k + 1] - x0) / cell - 0.5));
        for (let i = i0; i <= i1; i++) { const o = j * w + i, c = cls(o); if (c !== null) out.set(o, c); }
      }
    }
  };
  for (const p of list) fill(p.orig, (o) => (GROWS.has(baseOf(o) & 15) ? BARE : null));
  list.forEach((p, n) => {
    const k = kinds[n] ?? 1, c = p.hidden ? BARE : k === 2 ? 3 : k === 3 ? 6 : p.cover >= 0.6 ? 2 : p.cover >= 0.2 ? 4 : BARE;
    fill(p.ring, (o) => ((baseOf(o) & 15) === WATER ? null : p.hidden && !GROWS.has(baseOf(o) & 15) ? null : c));
  });
  return out;
}
export function ringTris(ring: readonly GPt[], v: number): number[] {
  const out: number[] = [];
  for (const t of ShapeUtils.triangulateShape(ring.map(([x, y]) => new Vector2(x, y)), [])) for (const k of t) out.push(ring[k][0], ring[k][1], v);
  return out;
}
