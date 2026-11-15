// What a crash does to a compound wall or a median barrier, as shapes for the walls mesh (src/gen/walls.ts). Kobina,
// 15 Nov 2026: "when you hit a jersey barrier is should not get missing but rather crack most of the time, or have parts
// broken off, sometime, depending on impact. same should happen for regular house walls as, with the right impact result
// based on natural physics". The physics decides what happened (wasm/accra-phys lib.rs wall_hit, jersey_hit: EV_DAMAGE)
// and the page keeps it (src/game/barriers.ts); here each record becomes:
//   - a crack: thin dark lines branching from where it was struck over the face (both faces of a wall, the struck one
//     of a barrier), longer the harder the blow;
//   - a hole knocked in a wall, or the wall broken through: blocks gone course by course (stretcher bond: each course
//     its own span, ragged at the ends; a breach runs from the ground to the top and widens upwards, the blocks over the
//     gap having fallen), with the wall's ends at the gap drawn as broken block (the walls' rough finish) and rubble on
//     the ground; a sheet or a railing goes cleanly;
//   - a jersey unit's piece broken off: its top on the struck side knocked down over a short length (or a large part
//     of it over a metre or two), the break rough.
// Everything here is decided by the record and its own dice, so a wall made again (a chunk streamed back, another blow
// beside it) breaks the same way.

/** a damage record (local metres): x, y where it was struck, its height (m, absolute), the way it was pushed (x, y,
 *  unit), its level (1 cracked, 2 a hole or pieces broken off, 3 broken through or a large part broken off), what it
 *  was (0 a compound wall, 1 a jersey unit), the blow's energy (kJ), its serial (the session's count of them: its
 *  pieces are made once, src/destruct/pieces.ts) */
export const DMG_REC = 9;

/** a small, fast generator from a seed (mulberry32) */
export function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** a record's own seed (from where it was struck: each 10 cm its own) */
export const seedOf = (x: number, y: number, k = 0): number => (Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(y * 10), 19349663) ^ Math.imul(k + 1, 83492791)) >>> 0;

/**
 * A crack's lines on a face, in the face's own metres from where it was struck (u along the wall, v up): polylines of
 * (u, v, half width) triples. `size` the reach of its longest branch (m). Four to seven branches from the blow, each
 * wandering a little at every step, thinning to a hair, some forking once.
 */
export function crackLines(seed: number, size: number): number[][] {
  const r = dice(seed), out: number[][] = [];
  const n = 4 + Math.floor(r() * 4);
  const branch = (u: number, v: number, ang: number, len: number, w: number, depth: number) => {
    const line = [u, v, w], steps = Math.max(3, Math.round(len / 0.07));
    let a = ang;
    for (let k = 1; k <= steps; k++) {
      a += (r() - 0.5) * 0.9;
      const step = len / steps;
      u += Math.cos(a) * step; v += Math.sin(a) * step;
      const ww = w * (1 - k / steps) + 0.0015;
      line.push(u, v, ww);
      if (depth === 0 && k > steps * 0.3 && k < steps * 0.7 && r() < 0.18) branch(u, v, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * (0.3 + 0.3 * r()), ww * 0.8, 1);
    }
    out.push(line);
  };
  for (let b = 0; b < n; b++) branch(0, 0, (b / n) * Math.PI * 2 + (r() - 0.5) * 0.8, size * (0.45 + 0.55 * r()), 0.006 + 0.004 * r(), 0);
  return out;
}

/** a course of a damaged wall: from v0 to v1 (m above the ground at the wall), the span gone (u along the wall from where
 *  it was struck) */
export interface Course { v0: number; v1: number; a: number; b: number }

/**
 * The blocks a blow took out of a wall, course by course (`block` its course height and block length: 0.225 by 0.45
 * for sandcrete, 0.6 by 1.2 for a precast panel's pieces), from where it was struck (`at`: m above the ground) for a
 * hole, from the ground to its top (`top`) for a breach (`half`: half the gap at the ground). A hole: an uneven oval of
 * blocks about the blow, wider the harder (kJ). A breach: the gap at the ground widening by up to a block a course
 * upwards on each side (the blocks over it fell).
 */
export function courses(seed: number, level: number, kJ: number, at: number, top: number, half: number, block: [number, number]): Course[] {
  const r = dice(seed ^ 0x5bd1e995), [ch, bl] = block, out: Course[] = [];
  if (level >= 3) {
    // (each side's edge course by course: most courses lose a block or part of one more than the course under them, some
    // none, now and then one hangs on a little further in; to whole and half blocks of the bond)
    let a = -half, b = half;
    const step = (): number => { const q = r(); return q < 0.18 ? -bl / 2 : q < 0.4 ? 0 : q < 0.85 ? bl / 2 : bl; };
    for (let v = -0.25; v < top; v += ch) {
      out.push({ v0: v, v1: Math.min(top, v + ch), a, b });
      a = Math.min(-half * 0.85, a - step()); b = Math.max(half * 0.85, b + step());
    }
    return out;
  }
  const rx = Math.min(1.1, 0.35 + kJ / 60), ry = Math.min(0.75, 0.22 + kJ / 120);
  const c0 = Math.max(0, at - ry), c1 = Math.min(top - ch, at + ry);
  for (let v = Math.floor(c0 / ch) * ch; v < c1; v += ch) {
    const dv = (v + ch / 2 - at) / ry, w = rx * Math.sqrt(Math.max(0, 1 - dv * dv));
    if (w < bl * 0.3) continue;
    // (to whole blocks of this course: stretcher bond, every other course offset by half a block)
    const off = (Math.round(v / ch) & 1) * bl / 2;
    const a = Math.floor((-w * (0.8 + 0.4 * r()) - off) / bl) * bl + off, b = Math.ceil((w * (0.8 + 0.4 * r()) - off) / bl) * bl + off;
    out.push({ v0: v, v1: v + ch, a, b });
  }
  return out;
}

/** rubble where a wall was broken through: blocks on the ground in the gap and spilled beyond it, as boxes (u along the
 *  wall from the gap's middle, w across it: positive the way the car went; their sizes; a turn) */
export function rubble(seed: number, half: number, kJ: number, block: [number, number]): { u: number; w: number; l: number; d: number; h: number; turn: number }[] {
  const r = dice(seed ^ 0x27d4eb2f), n = Math.min(18, 6 + Math.round(kJ / 8)), out = [];
  for (let k = 0; k < n; k++) {
    const s = 0.6 + 0.6 * r();
    out.push({ u: (r() - 0.5) * half * 2.2, w: (r() - 0.25) * 2.5, l: block[1] * s, d: 0.15 * s, h: block[0] * s, turn: r() * Math.PI });
  }
  return out;
}

/** a jersey unit's piece broken off by a blow at `s` along it (m), on its `side` (1: the left of its line, -1 the
 *  right): from s0 to s1 its top on that side is knocked down by `drop` and in to `inset` of its top's half width */
export interface Chip { s0: number; s1: number; side: number; drop: number; inset: number;
  /** how far each end's break slopes (m): a broken edge is not a sawn one */
  ea: number; eb: number }
export function chipOf(seed: number, level: number, kJ: number, s: number, side: number): Chip {
  const r = dice(seed ^ 0x165667b1);
  const half = level >= 3 ? 0.5 + 0.5 * r() + Math.min(0.5, kJ / 600) : 0.15 + 0.25 * r();
  const s0 = s - half * (0.7 + 0.6 * r()), s1 = s + half * (0.7 + 0.6 * r()), room = (s1 - s0) * 0.4;
  return { s0, s1, side, drop: level >= 3 ? 0.3 + 0.15 * r() : 0.07 + 0.1 * r(), inset: level >= 3 ? 0.1 : 0.45,
    ea: Math.min(room, level >= 3 ? 0.12 + 0.23 * r() : 0.04 + 0.08 * r()), eb: Math.min(room, level >= 3 ? 0.12 + 0.23 * r() : 0.04 + 0.08 * r()) };
}
