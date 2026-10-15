// A fishing beach's layout (src/editor/modules/aquatic.tsx), made in the place worker: canoes drawn up on the sand
// near the water with their bows down the beach, canoes afloat off it heading into the swell, smokers back from the
// water, umbrellas between; sand and sea told apart by the ground (below the sea's level, or the water class).
import { hash32 } from '../../core/hash';
import type { AquaticRec, AssetPlace } from '../../data/worldEdits';
import type { TerrainSampler } from '../terrainSampler';
import { bboxOf, inside, type Pt } from './geom';

const CANOES = ['accra/canoe#18', 'accra/canoe#19', 'accra/canoe#20', 'accra/canoe#21'];
/** the sea's level (m), and how deep a canoe afloat sits */
const SEA = 0, DRAFT = 0.38;



/** the way down to the sea at a point (unit vector, local), from the ground's slope */
function seaward(t: TerrainSampler, x: number, y: number): [number, number] {
  const e = 6;
  const gx = t.heightAt(x + e, y) - t.heightAt(x - e, y), gy = t.heightAt(x, y + e) - t.heightAt(x, y - e);
  const l = Math.hypot(gx, gy);
  return l > 1e-4 ? [-gx / l, -gy / l] : [0, -1];
}

export function aquaticLayout(d: AquaticRec, t: TerrainSampler, classAt: (x: number, y: number) => number | null): AssetPlace[] {
  const ring = d.ring as Pt[], b = bboxOf(ring, 0), out: AssetPlace[] = [];
  /** water at a point: below the sea's level, or the water class */
  const wet = (x: number, y: number) => { if (t.heightAt(x, y) < SEA + 0.15) return true; const g = classAt(x, y); return g !== null && (g & 15) === 9; };
  let state = (Number(d.seed) >>> 0) || 1;
  const rnd = () => ((state = hash32(state + 0x9e3779b9)) & 0xffffff) / 0x1000000;
  const placed: [number, number, number][] = [];
  const clear = (x: number, y: number, r: number) => placed.every(([px, py, pr]) => Math.hypot(px - x, py - y) > pr + r);
  const pick = (count: number, want: (x: number, y: number) => boolean, r: number, put: (x: number, y: number) => void) => {
    for (let k = 0, tries = 0; k < count && tries < count * 60; tries++) {
      const x = b[0] + rnd() * (b[2] - b[0]), y = b[1] + rnd() * (b[3] - b[1]);
      if (!inside(x, y, ring) || !want(x, y) || !clear(x, y, r)) continue;
      placed.push([x, y, r]);
      put(x, y);
      k++;
    }
  };
  let n = 0;
  const rec = (asset: string, x: number, y: number, turn: number, extra: Partial<AssetPlace> = {}): AssetPlace =>
    ({ id: `${d.id}~${n++}`, asset, x: +x.toFixed(2), y: +y.toFixed(2), dz: 0, turn: +turn.toFixed(4), scale: [1, 1, 1], zone: d.id, ...extra });
  // canoes drawn up: on the sand, near the water, bows (their -x) down the beach
  pick(Number(d.beached), (x, y) => !wet(x, y) && [[8, 0], [-8, 0], [0, 8], [0, -8], [16, 0], [-16, 0], [0, 16], [0, -16]].some(([dx, dy]) => wet(x + dx * 2, y + dy * 2)), 3.2, (x, y) => {
    const [sx, sy] = seaward(t, x, y), j = (rnd() - 0.5) * 0.35;
    out.push(rec(CANOES[Math.floor(rnd() * CANOES.length)], x, y, Math.atan2(-sy, -sx) + j));
  });
  // canoes afloat: on the water, heads to the swell (seaward, give or take), riding it
  const [ox, oy] = (() => { let ax = 0, ay = 0; for (const [x, y] of ring) { const s = seaward(t, x, y); ax += s[0]; ay += s[1]; } const l = Math.hypot(ax, ay) || 1; return [ax / l, ay / l]; })();
  pick(Number(d.afloat), (x, y) => wet(x, y) && t.heightAt(x, y) < SEA - 0.5, 6, (x, y) => {
    out.push(rec(CANOES[Math.floor(rnd() * CANOES.length)], x, y, Math.atan2(-oy, -ox) + (rnd() - 0.5) * 0.7, { float: true, abs: SEA - DRAFT }));
  });
  // smokers behind the canoes, umbrellas between
  pick(Number(d.smokers), (x, y) => !wet(x, y) && ![[10, 0], [-10, 0], [0, 10], [0, -10]].some(([dx, dy]) => wet(x + dx, y + dy)), 2.6, (x, y) => {
    out.push(rec('accra/fish-smoker', x, y, Math.atan2(-oy, -ox) + Math.PI / 2 + (rnd() - 0.5) * 0.4));
  });
  pick(Number(d.umbrellas), (x, y) => !wet(x, y), 2.2, (x, y) => out.push(rec(rnd() < 0.5 ? 'accra/umbrella#0' : 'accra/umbrella#1', x, y, rnd() * 6.28)));
  return out;
}

