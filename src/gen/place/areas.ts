// A planted area's masks (src/editor/modules/vegAreas.tsx), made in the place worker: for each block its outline
// covers, the 5 m cells where it may plant (inside it, off water, off cells a quarter covered by the city's buildings,
// off the roads), as bits, base64 (what the generation workers scatter on: src/gen/worldEditsPlants.ts).
import { VEG_MASK_N, type VegAreaRec } from '../../data/worldEdits';
import type { FrameInfo } from '../../workers/place.worker';
import type { RoadIndex } from '../../editor/roadIndex';
import { bboxOf, inside } from './geom';

export function areaMasks(a: VegAreaRec, f: FrameInfo, classAt: (x: number, y: number) => number | null, roads: RoadIndex | null): Record<string, string> {
  const b = bboxOf(a.ring, 0), out: Record<string, string> = {}, c = f.chunk / VEG_MASK_N;
  for (let cj = Math.floor((b[1] - f.detail[1]) / f.chunk); cj <= Math.floor((b[3] - f.detail[1]) / f.chunk); cj++) {
    for (let ci = Math.floor((b[0] - f.detail[0]) / f.chunk); ci <= Math.floor((b[2] - f.detail[0]) / f.chunk); ci++) {
      if (ci < 0 || cj < 0 || ci >= f.chunksX || cj >= f.chunksY) continue;
      const x0 = f.detail[0] + ci * f.chunk, y0 = f.detail[1] + cj * f.chunk;
      const bits = new Uint8Array((VEG_MASK_N * VEG_MASK_N) >> 3);
      let any = false;
      for (let j = 0; j < VEG_MASK_N; j++) for (let i = 0; i < VEG_MASK_N; i++) {
        const x = x0 + (i + 0.5) * c, y = y0 + (j + 0.5) * c;
        if (x < b[0] || x > b[2] || y < b[1] || y > b[3] || !inside(x, y, a.ring)) continue;
        const g = classAt(x, y);
        if (g !== null && ((g & 15) === 9 || g >> 4 >= 4)) continue;
        if (roads?.nearest(x, y, 1.5)) continue;
        const o = j * VEG_MASK_N + i;
        bits[o >> 3] |= 1 << (o & 7);
        any = true;
      }
      if (!any) continue;
      let s = '';
      for (let k = 0; k < bits.length; k += 8192) s += String.fromCharCode(...bits.subarray(k, k + 8192));
      out[`${ci},${cj}`] = btoa(s);
    }
  }
  return out;
}
