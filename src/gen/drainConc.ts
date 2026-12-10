// The drains drawn in the editor in the concrete library's look (Quality.concrete, High and Ultra; Kobina, 10 Dec 2026:
// "all of them have this aged rotten concrete look. let's adopt a cleaner default concrete texture for all of them with
// moderate wear"), as the city's road drains are (src/gen/roads.ts drainLookOn): their concrete (walls, floors, copings,
// lips, ends) goes to the library's program with the drains' look (src/gen/drainLook.ts), and a covered drain's top
// (Quality.drainCover) to the covered drains' traced shader (src/render/drainCover.ts): precast slabs with their slots,
// or cast over and brushed, a stretch at a time as the editor sets (DrainLine `cover`; Kobina: "some parts are fully
// covered and some with slabs. just like we did for the bridges"). What is left (the water, stones pitched in mortar)
// stays with the drains' own shader (src/render/lines.ts), as everything does on Low and Medium.
// Only the generation worker loads this: it holds the road generator's sinks (src/gen/lines.ts setDrainCut).
import type { DrainLine } from '../data/worldEdits';
import { hash32, rand01 } from '../core/hash';
import { packConcrete } from '../surface/look';
import { drainLook } from './drainLook';
import { DS, type DrainBuilt, type DrainMesh } from './drains';
import { boundsOf, type Indexed } from './lines';
import { ConcSolid, COVER, CoverSolid, coverTracedOn, type ConcMesh, type CoverMesh } from './roads';

export interface DrainCutter { cut(b: DrainBuilt): DrainMesh | null; conc(): ConcMesh | null; cover(): CoverMesh | null }

/** a chunk's drains (`list`, as buildDrains takes them) cut into the library's concrete (its weather measured from the
 *  channel's floor, as a road drain's), the traced covers and the rest */
export function cutDrains(list: readonly Indexed<DrainLine>[]): DrainCutter {
  let fz = 0;
  const cs = new ConcSolid(() => fz), cv = coverTracedOn() ? new CoverSolid() : null;
  // (each line's slabs: whole, 0.5 to 0.75 m long, counted from its start, as a road drain's)
  const slabLen = list.map((il) => {
    const total = il.at[il.at.length - 1] || 1, h = hash32((Math.imul(il.seed, 7919) + 17) >>> 0);
    return total / Math.max(1, Math.round(total / (0.5 + rand01(h, 7) * 0.25)));
  });
  return {
    cut(b) {
      const P = b.positions, S = b.surf, nv = S.length / 4, I = b.indices;
      const inConc = new Int32Array(nv).fill(-1), kept = new Int32Array(nv).fill(-1);
      const keep: number[] = [];
      let nk = 0, looked = -1;
      const concV = (v: number): number => {
        if (inConc[v] >= 0) return inConc[v];
        const li = b.line[v];
        if (li !== looked) { packConcrete(drainLook(list[li].seed), cs.look); looked = li; }
        // (down in the channel darker the deeper and the more shut in, as the drains' own shader has it: the light that
        // reaches the floor of a narrow U is a little of the sky's)
        fz = b.floor[v];
        // (its joints as the drain's own shader had them, a spacing an edge: precast U sections every metre, a V's 2 m,
        // a storm drain's panels 3 m, its upright walls 4 m; decimetres, as the look keeps them)
        cs.look[11] = S[v * 4] === DS.concrete ? S[v * 4 + 3] : 0;
        const dep = S[v * 4 + 1] / 255, occl = S[v * 4 + 2] / 255, f = 1 - (1 - (0.62 + (0.16 - 0.62) * occl)) * Math.sqrt(dep);
        return (inConc[v] = cs.v(P[v * 3], -P[v * 3 + 2], P[v * 3 + 1], [Math.round(214 * f), Math.round(212 * f), Math.round(206 * f)]));
      };
      const conc = (s: number) => s === DS.concrete || s === DS.coping || (s === DS.slab && !cv);
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t], c = I[t + 1], d = I[t + 2], sa = S[a * 4], sc = S[c * 4], sd = S[d * 4];
        if (cv && sa === DS.slab && sc === DS.slab && sd === DS.slab) {
          // a covered drain's top: its stretch's cover (stations stand at every node, so no triangle crosses one)
          const li = b.line[a], il = list[li], m = (b.along[a] + b.along[c] + b.along[d]) / 3;
          let g = 0;
          while (g < il.at.length - 2 && il.at[g + 1] <= m) g++;
          // (a drawn drain's own, 0, is slabs between its walls, as Kobina's picture: COVER.inset)
          const cg = il.line.cover?.[g] ?? 0, kind = cg === 2 ? COVER.cast : cg === 1 ? COVER.slabs : COVER.inset, ls = slabLen[li];
          // (its edges where the shader has a road drain's, 12 cm past the channel's half-width: section() lays the slabs
          // 10 cm past the walls)
          const par = [kind, Math.round(ls * 100), il.seed & 255, Math.min(255, Math.round(Math.max(0.13, Math.max(0.15, il.line.w / 2) - 0.02) * 100))];
          // (each corner's place along its stretch: the stations' along is their centre's, and at a corner the section is
          // mitred, its ends further along on the outside of the bend, so the slabs' joints bent at the triangles' seam.
          // The stretch's way is from the triangle's earlier station's centre to its later's)
          const lo = b.along[a] <= b.along[c] ? (b.along[a] <= b.along[d] ? a : d) : (b.along[c] <= b.along[d] ? c : d);
          const hi = b.along[a] >= b.along[c] ? (b.along[a] >= b.along[d] ? a : d) : (b.along[c] >= b.along[d] ? c : d);
          let tx = b.cx[hi] - b.cx[lo], ty = b.cy[hi] - b.cy[lo];
          const tl = Math.hypot(tx, ty) || 1;
          tx /= tl; ty /= tl;
          const q = [a, c, d].map((v) => {
            const x = P[v * 3], y = -P[v * 3 + 2], u = b.along[v] + (x - b.cx[v]) * tx + (y - b.cy[v]) * ty;
            return cv.v(x, y, P[v * 3 + 1], u / ls, b.across[v], par);
          });
          cv.i.push3(q[0], q[1], q[2]);
        } else if (conc(sa) && conc(sc) && conc(sd)) cs.tri(concV(a), concV(c), concV(d));
        else for (const v of [a, c, d]) { if (kept[v] < 0) kept[v] = nk++; keep.push(kept[v]); }
      }
      if (!keep.length) return null;
      const positions = new Float32Array(nk * 3), uvs = new Float32Array(nk * 2), surf = new Uint8Array(nk * 4);
      for (let v = 0; v < nv; v++) {
        const k = kept[v];
        if (k < 0) continue;
        positions.set(P.subarray(v * 3, v * 3 + 3), k * 3); uvs.set(b.uvs.subarray(v * 2, v * 2 + 2), k * 2); surf.set(S.subarray(v * 4, v * 4 + 4), k * 4);
      }
      return { positions, uvs, surf, indices: nk < 65536 ? new Uint16Array(keep) : new Uint32Array(keep), bounds: boundsOf(positions) };
    },
    conc: () => cs.out(),
    cover: () => cv?.out() ?? null,
  };
}
