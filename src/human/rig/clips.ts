// Clay's street clips (src/npc/assets.ts loadPeople's: people.json and people.bin in Clay's public data, read here as
// the game reads them, never written): the rig's 18 bones a frame, 30 frames a second. Only the clips' part of the
// pack is kept: a frame is a row of 3 half-float RGBA texels a bone for the rig's own skeleton, then one texel a bone
// for each other skeleton (where it stands), Clay's layout before its banding for the GPU.
import type { DataTexture } from 'three';
import { clipMatrices, poseOf, type PoseData } from '../../editor/rig/skeleton';
import { N_BONE } from '../../npc/pose';

export interface ClipInfo {
  name: string; row: number; len: number; stride: number; kind?: string;
  /** how it was made (people.json's `made`): 'mixamo' motion capture, 'spiderbench' hand-keyed idles and gestures,
   *  'gait' the procedural gait's walks with a load; another, or none, is told as other */
  made?: string;
}
export interface Clips {
  clips: ClipInfo[];
  /** the rig's rest joints (18 × 3; people.json bones' heads), standing on y 0 */
  rest: Float32Array;
  /** frames a second */
  fps: number;
  /** frame `f` (whole) of a clip as the rig's matrices (18 × 12, 3 × 4 by rows), the head's scale taken out: their
   *  turns and the hips' place are meant (the other bones' places are the scaled head's; ownMatrices and poseOf read
   *  only those two) */
  frame(c: ClipInfo, f: number, out?: Float32Array): Float32Array;
  /** time `t` (s) of a clip as a pose on the rig (its bones' own turns, the hips' move from the rig's rest): the two
   *  nearest frames' matrices blended (as Clay's skinning does), looped or held */
  poseAt(c: ClipInfo, t: number, loop?: boolean): PoseData;
}

const FPS = 30;

/** the clips from Clay's people pack at `root` (e.g. '/data/v1/npc/') */
export async function loadClips(root: string): Promise<Clips> {
  const meta = await (await fetch(`${root}people.json`)).json() as { nb: number; skeletons?: number; frames: number; anim: number; bones: { head: number[] }[]; clips: ClipInfo[] };
  if (meta.nb !== N_BONE) throw new Error(`clips: the pack's rig has ${meta.nb} bones, Clay's pose ${N_BONE}`);
  const w = meta.nb * 3 + meta.nb * ((meta.skeletons ?? 1) - 1);
  const r = await fetch(`${root}people.bin`, { headers: { Range: `bytes=${meta.anim}-${meta.anim + meta.frames * w * 8 - 1}` } });
  const buf = await r.arrayBuffer();
  // (a server that ignores the range sends the whole pack)
  const data = new Uint16Array(r.status === 206 ? buf : buf.slice(meta.anim, meta.anim + meta.frames * w * 8));
  const tex = { image: { data, width: w } } as unknown as DataTexture;
  const rest = new Float32Array(meta.bones.flatMap((b) => b.head));
  const a = new Float32Array(N_BONE * 12), b = new Float32Array(N_BONE * 12), m = new Float32Array(N_BONE * 12);
  const frame = (c: ClipInfo, f: number, out = new Float32Array(N_BONE * 12)) => {
    clipMatrices(tex, 0, 0, c.row + Math.max(0, Math.min(c.len - 1, f)), out);
    unscale(out);
    return out;
  };
  const poseAt = (c: ClipInfo, t: number, loop = c.kind === 'loop') => {
    let fr = t * FPS;
    fr = loop ? ((fr % c.len) + c.len) % c.len : Math.max(0, Math.min(c.len - 1, fr));
    const f0 = Math.floor(fr), f1 = f0 + 1 >= c.len ? (loop ? 0 : f0) : f0 + 1, k = fr - f0;
    frame(c, f0, a);
    frame(c, f1, b);
    for (let i = 0; i < m.length; i++) m[i] = a[i] * (1 - k) + b[i] * k;
    unscale(m);
    return poseOf(m, rest);
  };
  return { clips: meta.clips, rest, fps: FPS, frame, poseAt };
}

/** each bone's 3 × 3 made a pure turn again (the clips draw the old people's head 6 % large; a blend shrinks a turn a
 *  little): its rows made orthonormal */
function unscale(m: Float32Array): void {
  for (let b = 0; b < N_BONE; b++) {
    const o = b * 12;
    const x = [m[o], m[o + 1], m[o + 2]], y = [m[o + 4], m[o + 5], m[o + 6]];
    const lx = Math.hypot(x[0], x[1], x[2]) || 1;
    for (let i = 0; i < 3; i++) x[i] /= lx;
    const d = x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    for (let i = 0; i < 3; i++) y[i] -= d * x[i];
    const ly = Math.hypot(y[0], y[1], y[2]) || 1;
    for (let i = 0; i < 3; i++) y[i] /= ly;
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    m.set(x, o); m.set(y, o + 4); m.set(z, o + 8);
  }
}
