/** The bars' motions (sitting, drinking, dancing: tools/npc/people/bar.py, Quality.barLife) after the street people's own
 *  clips: rows laid out as people.bin's are, the clips that go there and back kept as their first half. Only copies: the
 *  rows are made whole here once, at load. */
import type { FingerMeta } from './fingers';

export interface BarMeta { nb: number; skeletons: number; frames: number; grips: Record<string, number>; clips: { name: string; at: number; row: number; len: number; keep: number; stride: number }[] }
export interface BarPack { meta: BarMeta; bin: ArrayBuffer }

/** null where the file is not there or is another people pack's (its skeletons are others). `most`: Quality.barLife, 1 the
 *  few rows of those who sit (bar.low.bin), 2 every motion in full */
export async function fetchBar(root: string, nb: number, skeletons: number, most: number): Promise<BarPack | null> {
  try {
    const of = root + (most > 1 ? 'bar' : 'bar.low'), [m, b] = await Promise.all([fetch(of + '.json'), fetch(of + '.bin')]);
    if (!m.ok || !b.ok) return null;
    const meta = await m.json() as BarMeta;
    return meta.nb === nb && meta.skeletons === skeletons ? { meta, bin: await b.arrayBuffer() } : null;
  } catch { return null; }
}

/** `src`, `frames` rows of `w` texels, with the bars' after them */
export function withBar(src: Uint16Array, frames: number, w: number, bar: BarPack): Uint16Array {
  const n = w * 4, out = new Uint16Array((frames + bar.meta.frames) * n), b = new Uint16Array(bar.bin);
  out.set(src.subarray(0, frames * n));
  for (const c of bar.meta.clips) for (let f = 0; f < c.len; f++) {
    const at = (c.at + (f < c.keep ? f : c.len - f)) * n;
    out.set(b.subarray(at, at + n), (frames + c.row + f) * n);
  }
  return out;
}

/** the clips and which hands hold something in them, after the pack's own */
export function barMeta<C extends { name: string; row: number; len: number; stride: number }>(clips: readonly C[], frames: number, fingers: FingerMeta | undefined, bar: BarPack): { clips: { name: string; row: number; len: number; stride: number }[]; fingers: FingerMeta | undefined } {
  return { clips: [...clips, ...bar.meta.clips.map((c) => ({ name: c.name, row: frames + c.row, len: c.len, stride: c.stride }))], fingers: fingers && { ...fingers, grips: { ...fingers.grips, ...bar.meta.grips } } };
}
