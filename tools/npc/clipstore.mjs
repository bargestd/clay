// The people's motions for the tools, out of the clips' store (public/data/v1/npc/clips.bin) by the game's own code
// (wasm/accra-clips): a clip at a frame on any of the bodies, as the street draws it.
//   import { openClips } from '../npc/clipstore.mjs';  const C = await openClips();  C.pose('walk', 12, 11)
import { readFileSync } from 'node:fs';
import init, { Clips } from '../../src/wasm/clips/accra_clips.js';

const here = (p) => new URL(`../../${p}`, import.meta.url), NB = 18;
const unhalf = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return s * (e ? 2 ** (e - 15) * (1 + f / 1024) : 2 ** -14 * (f / 1024)); };

export async function openClips(npc = here('public/data/v1/npc/')) {
  const wasm = await init({ module_or_path: readFileSync(here('src/wasm/clips/accra_clips_bg.wasm')) });
  const meta = JSON.parse(readFileSync(new URL('clips.json', npc))), all = new Clips(readFileSync(new URL('clips.bin', npc)), 7, false, 1 << 20);
  const W = all.width(), T = all.table(), tex = new Uint16Array(wasm.memory.buffer, all.texels_at(), all.texels_len()).slice(), bodies = all.bodies();
  const clips = meta.clips.map((c, k) => ({ ...c, row: T[k * 6], len: T[k * 6 + 1], stride: T[k * 6 + 2], rows: T[k * 6 + 3] }));
  all.free();
  const row = (r, sk) => {
    const m = new Float32Array(NB * 12), at = (x) => (r * W + x) * 4;
    for (let b = 0; b < NB; b++) for (let a = 0; a < 3; a++) {
      for (let k = 0; k < 4; k++) m[b * 12 + a * 4 + k] = unhalf(tex[at(b * 3 + a) + k]);
      if (sk) m[b * 12 + a * 4 + 3] = unhalf(tex[at(NB * 3 + (sk - 1) * NB + b) + a]);
    }
    return m;
  };
  return {
    meta, clips, bodies,
    /** a body's rows in the street's texture (the next body's start that many on) */
    frames: tex.length / 4 / W,
    clip: (name) => clips.find((c) => c.name === name),
    /** clip `name` at frame `f` (30 a second) on body `sk` (people.json skeletons; 0 the rig): 18 matrices, 3 x 4 by rows,
     *  between the rows the street blends */
    pose(name, f, sk = 0) {
      const c = this.clip(name), x = ((f / c.len) * c.rows) % c.rows, i = Math.floor(x), t = x - i, a = row(c.row + i, sk);
      if (t < 1e-4) return a;
      const b = row(c.row + ((i + 1) % c.rows), sk);
      return a.map((v, k) => v + (b[k] - v) * t);
    },
  };
}
