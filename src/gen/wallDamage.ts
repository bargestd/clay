// What a crash did to a compound wall or a median barrier, as a record. Kobina, 15 Nov 2026: "when you hit a jersey barrier
// is should not get missing but rather crack most of the time, or have parts broken off, sometime, depending on impact. same
// should happen for regular house walls as, with the right impact result based on natural physics". The physics decides what
// happened (wasm/accra-phys lib.rs wall_hit, jersey_hit: EV_DAMAGE) and the page keeps it (src/game/barriers.ts); the cracks,
// the blocks gone, the rubble and the chips a record becomes are made with the wall in Rust (wasm/accra-gen src/crash.rs,
// since 19 Dec 2026), and its broken pieces in src/destruct.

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
