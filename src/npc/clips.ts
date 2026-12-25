// The people's motions (wasm/accra-clips): kept once, by parts (the hips, each leg, the trunk, each arm) that clips share, in
// public/data/v1/npc/clips.bin (tools/npc/clips.py), and made here into what each reader wants. For the street and the bars:
// the rows its shader blends (src/npc/materials.ts boneRow), once at load, in a worker that ends when they are out
// (src/workers/clips.worker.ts; 15 ms). For Adam's playground, the People window and the tools: a pose at a time, on the page.
//
// Where a pose is in the texture: a skeleton's rows start `frames` after the one's before; the clips' rows first, then those
// of the legs of who sits (their upper body is a clip, their legs a still pose at their seat's height: a row each, from
// `legsAt`). The rows stand in bands ANIM_BAND high, side by side. A record says which row, how many, how fast, and the legs'.
import type { ClipRowsAnswer, ClipRowsAsk } from '../workers/clips.worker';

/** the clips' texture's rows a band (WebGL2 promises 2048 rows; so high and no more that the last band wastes little) */
export const ANIM_BAND = 512;
/** clips at most, in the simulation's order (wasm/accra-sim lib.rs N_CLIP; tools/npc/clips.py STREET) */
export const N_CLIP = 128;
/** the sets a clip is of (tools/npc/clips.py): the street's, those who sit, the bars' that stand (drinking, dancing) */
export const SET = { street: 1, seats: 2, bars: 4 } as const;
/** the flags a clip carries (wasm/accra-clips store.rs F_*) */
export const CLIP = { loop: 1, planted: 2, prop: 4, seated: 8, low: 1024, sips: 4096 } as const;

export interface StoredClip {
  name: string; len: number; stride: number; kind?: string; made?: string; src?: string;
  /** a seated one's legs, by name (`legs` of the file) */ legs?: string[];
}
export interface ClipsJson { nb: number; fps: number; grips?: Record<string, number>; legs?: string[]; clips: StoredClip[] }

export interface ClipRows {
  meta: ClipsJson;
  /** the texture: RGBA halves, `width` x `height`; a band's width in texels */
  texels: Uint16Array; width: number; height: number; bandW: number;
  /** rows a skeleton; the first of the legs' */
  frames: number; legsAt: number;
  /** six numbers a clip: its first row, its length (frames at 30 a second), its stride (m), its rows, its flags, its legs */
  table: Float32Array;
  /** the legs' poses and each body's hip joints, for the simulation (wasm/accra-sim set_clips) */
  seats: Float32Array;
  /** which way the head goes in each motion of those who sit (set_looks) */
  looks: Float32Array;
  download: number;
}

/** `bars`: Quality.barLife: 0 the street's alone, 1 and those who sit, in fewer rows, 2 every motion in full */
export async function loadClipRows(root: string, bars: number): Promise<ClipRows> {
  const w = new Worker(new URL('../workers/clips.worker.ts', import.meta.url), { type: 'module', name: 'clips' });
  try {
    const at = new URL(root, location.href).href;
    const [meta, a] = await Promise.all([
      fetch(at + 'clips.json').then((r) => { if (!r.ok) throw new Error(`clips.json: HTTP ${r.status}`); return r.json() as Promise<ClipsJson>; }),
      new Promise<ClipRowsAnswer>((ok, no) => {
        w.onmessage = (e: MessageEvent<ClipRowsAnswer | { error: string }>) => ('error' in e.data ? no(new Error(e.data.error)) : ok(e.data));
        w.onerror = (e) => no(new Error(`clips worker: ${e.message}`));
        w.postMessage({ url: at + 'clips.bin', sets: SET.street | (bars > 0 ? SET.seats : 0) | (bars > 1 ? SET.bars : 0), low: bars < 2, band: ANIM_BAND } satisfies ClipRowsAsk);
      }),
    ]);
    return { meta, ...a };
  } finally { w.terminate(); }
}
