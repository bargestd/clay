// Clay's street clips (public/data/v1/npc/clips.bin, the motions the street and the bars are drawn with; the player's own
// and the moves kit's beside it), read here a pose at a time and never written: the rig's 18 bones, 30 frames a second. The
// store keeps a motion by parts that clips share; wasm/accra-clips puts a pose together (src/npc/clips.ts has the street's).
import init, { Motions } from '../../wasm/clips/accra_clips.js';
import { poseOf, type PoseData } from '../../editor/rig/skeleton';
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
  /** frame `f` (whole) of a clip as the rig's matrices (18 × 12, 3 × 4 by rows): their turns and the hips' place are
   *  meant (ownMatrices and poseOf read only those two) */
  frame(c: ClipInfo, f: number, out?: Float32Array): Float32Array;
  /** time `t` (s) of a clip as a pose on the rig (its bones' own turns, the hips' move from the rig's rest), looped
   *  or held */
  poseAt(c: ClipInfo, t: number, loop?: boolean): PoseData;
}

const FPS = 30;

/** how high a seat a seated clip is shown on (m): a plastic chair's */
const SEAT = 0.41;
/** the files a caller may want: the street's and the bars'; the player's (src/npc/clips.ts); the moves kit's */
export const CLIP_FILES = ['clips', 'clips.game', 'clips.kit'] as const;

/** the clips of Clay's files at `root` (e.g. '/data/v1/npc/'): the street's alone, or `files` after one another */
export async function loadClips(root: string, files: readonly string[] = CLIP_FILES.slice(0, 1)): Promise<Clips> {
  const get = async (f: string) => { const r = await fetch(root + f); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r; };
  const [people, , ...packs] = await Promise.all([get('people.json').then((r) => r.json() as Promise<{ nb: number; bones: { head: number[] }[] }>), init(),
    ...files.map(async (f) => { const [j, b] = await Promise.all([get(f + '.json').then((r) => r.json() as Promise<{ fps: number; clips: ClipInfo[] }>), get(f + '.bin').then((r) => r.arrayBuffer())]); return { j, b: new Uint8Array(b) }; })]);
  if (people.nb !== N_BONE) throw new Error(`clips: the pack's rig has ${people.nb} bones, Clay's pose ${N_BONE}`);
  const rest = new Float32Array(people.bones.flatMap((b) => b.head)), of = new Map<ClipInfo, [Motions, number]>(), clips: ClipInfo[] = [];
  let row = 0;
  for (const { j, b } of packs) {
    const m = new Motions(b);
    j.clips.forEach((c, k) => { const t = { ...c, row }; row += c.len; of.set(t, [m, k]); clips.push(t); });
  }
  const byName = new Map(clips.map((c) => [c.name, c]));
  const at = (c: ClipInfo, f: number) => { const [m, k] = of.get(c) ?? of.get(byName.get(c.name)!)!; return m.pose(k, f, -1, SEAT); };
  const frame = (c: ClipInfo, f: number, out = new Float32Array(N_BONE * 12)) => { out.set(at(c, Math.max(0, Math.min(c.len - 1, f)))); return out; };
  const poseAt = (c: ClipInfo, t: number, loop = c.kind === 'loop') => {
    let fr = t * FPS;
    fr = loop ? ((fr % c.len) + c.len) % c.len : Math.max(0, Math.min(c.len - 1, fr));
    return poseOf(at(c, fr), rest);
  };
  return { clips, rest, fps: FPS, frame, poseAt };
}
