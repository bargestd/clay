// The rivers' plants that Sea Life has none of (src/render/seaLife/models.ts makes the rest, tape grass among them), in
// its form so its plant material draws them (sway, colour a placement): reeds, papyrus and water lilies, as they grow
// in and by Ghana's rivers and lagoons. Unit height standing on y = 0 (a lily: its pads lie on y = 0, the water's
// surface). Made once, in the river's worker. Each vertex's flex: how far the sway moves it (0 at the root).
import { Mesh, mix3, ribbon, rng, tube, type V3 } from '../seaLife/models';
import type { SeaMesh } from '../seaLife/models';

/** a clump of reeds (Phragmites, the common reed of West Africa's margins): stiff tall leaves from the water, the old
 *  ones paler, a few plumes on top */
function reeds(): Mesh {
  const m = new Mesh(), r = rng(4421);
  for (let b = 0; b < 26; b++) {
    const a = r() * Math.PI * 2, rad = Math.sqrt(r()) * 0.22, len = 0.7 + 0.3 * r(), lean = 0.04 + 0.16 * r(), az = a + (r() - 0.5) * 0.8;
    const pts: V3[] = [];
    let p: V3 = [Math.cos(a) * rad, 0, Math.sin(a) * rad], tilt = lean * 0.3;
    for (let s = 0; s <= 6; s++) {
      pts.push(p);
      p = [p[0] + Math.cos(az) * Math.sin(tilt) * len / 6, p[1] + Math.cos(tilt) * len / 6, p[2] + Math.sin(az) * Math.sin(tilt) * len / 6];
      tilt += lean * 0.35;
    }
    const old = r() < 0.25, w = 0.018 + 0.01 * r();
    ribbon(m, pts, (f) => w * (1 - 0.85 * f * f), [-Math.sin(az), 0, Math.cos(az)], (r() - 0.5) * 1.5,
      (f) => (old ? mix3([0.56, 0.5, 0.34], [0.78, 0.7, 0.5], f) : mix3([0.3, 0.42, 0.18], [0.5, 0.62, 0.28], f)), (f) => Math.pow(f, 1.3), r());
    // (a plume of seed on the tallest: a soft purple-brown tuft)
    if (b % 7 === 0) {
      const top = pts[pts.length - 1], tip: V3 = [top[0] + 0.03, top[1] + 0.16, top[2]];
      tube(m, [top, [top[0] + 0.02, top[1] + 0.08, top[2]], tip], (f) => 0.03 * Math.sin(Math.PI * Math.min(1, 0.15 + f)), 5, () => [0.52, 0.4, 0.38], () => 1, r(), 0.9);
    }
  }
  m.normals();
  return m;
}

/** papyrus (Cyperus papyrus, in the swamps of the Volta and the lagoons' edges): bare three-sided stems, each crowned
 *  with a mop of fine rays */
function papyrus(): Mesh {
  const m = new Mesh(), r = rng(9071);
  for (let s = 0; s < 9; s++) {
    const a = r() * Math.PI * 2, rad = Math.sqrt(r()) * 0.18, h = 0.6 + 0.4 * r(), lean = (r() - 0.5) * 0.25, az = r() * Math.PI * 2;
    const base: V3 = [Math.cos(a) * rad, 0, Math.sin(a) * rad], top: V3 = [base[0] + Math.cos(az) * lean * h, h, base[2] + Math.sin(az) * lean * h];
    const mid: V3 = [(base[0] + top[0]) / 2, h / 2, (base[2] + top[2]) / 2];
    tube(m, [base, mid, top], (f) => 0.012 * (1 - 0.5 * f), 3, (f) => mix3([0.32, 0.42, 0.2], [0.44, 0.58, 0.26], f), (f) => Math.pow(f, 1.4), r(), 0.7, false);
    // the head: rays out and drooping from the stem's top
    const ph = r();
    for (let k = 0; k < 16; k++) {
      const ra = (k / 16) * Math.PI * 2 + r() * 0.3, L = 0.13 + 0.06 * r(), up = 0.3 + 0.3 * r();
      const tip: V3 = [top[0] + Math.cos(ra) * L, top[1] + up * L * 0.6 - 0.04, top[2] + Math.sin(ra) * L];
      const midR: V3 = [top[0] + Math.cos(ra) * L * 0.5, top[1] + up * L * 0.5, top[2] + Math.sin(ra) * L * 0.5];
      ribbon(m, [top, midR, tip], (f) => 0.012 * (1 - f), [-Math.sin(ra), 0, Math.cos(ra)], 0, (f) => mix3([0.42, 0.56, 0.24], [0.58, 0.68, 0.32], f), () => 1, ph);
    }
  }
  m.normals();
  return m;
}

/** water lilies (Nymphaea lotus, the white lotus of West Africa's still water): round pads with their notch lying on
 *  the surface, each a little turned and lapped over its neighbour, and a flower standing on one in three clumps (the
 *  placement's colour tints the pads; the flower keeps its own) */
function lilies(flower: boolean): Mesh {
  const m = new Mesh(), r = rng(flower ? 3317 : 2203);
  for (let p = 0; p < 5; p++) {
    const a = r() * Math.PI * 2, d = p === 0 ? 0 : 0.28 + 0.18 * r(), R = 0.12 + 0.1 * r(), turn = r() * Math.PI * 2, y = 0.004 * p;
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d, N = 14, notch = 0.35;
    const c = m.v([cx, y + 0.006, cz], [0, 1, 0], mix3([0.2, 0.36, 0.14], [0.3, 0.42, 0.16], r()), 0.2, r(), 0.35);
    let prev = -1;
    for (let k = 0; k <= N; k++) {
      const t = notch / 2 + (k / N) * (Math.PI * 2 - notch), x = cx + Math.cos(t + turn) * R, z = cz + Math.sin(t + turn) * R;
      const v = m.v([x, y + 0.012 * Math.sin(k * 1.7), z], [0, 1, 0], [0.22, 0.38, 0.15], 0.35, 0, 0.35);
      if (prev >= 0) m.tri(c, v, prev);
      prev = v;
    }
  }
  if (flower) {
    // (a white flower of pointed petals in two rings, a yellow heart)
    const ph = r();
    for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 8; k++) {
      const a = (k / 8 + ring / 16) * Math.PI * 2, L = 0.09 - ring * 0.02, up = 0.6 + ring * 0.5;
      const tip: V3 = [Math.cos(a) * L, 0.03 + up * L * 0.7, Math.sin(a) * L];
      ribbon(m, [[0, 0.03, 0], [tip[0] * 0.5, 0.04 + up * L * 0.3, tip[2] * 0.5], tip], (f) => 0.045 * Math.sin(Math.PI * Math.min(1, 0.2 + f * 0.9)), [-Math.sin(a), 0, Math.cos(a)], 0,
        () => [1.25, 1.25, 1.2], () => 0.4, ph, 0.5);
    }
    tube(m, [[0, 0.02, 0], [0, 0.06, 0]], () => 0.018, 6, () => [1.3, 1.1, 0.3], () => 0.4, ph, 0.6);
  }
  m.normals();
  return m;
}

/** the rivers' own plant kinds, by name: reeds, papyrus, lily pads, lily pads with a flower */
export const RIVER_PLANTS = ['reeds', 'papyrus', 'lily', 'lilyFlower'] as const;
export type RiverPlant = (typeof RIVER_PLANTS)[number];
/** how much the sway moves each (Sea Life's kinds' `sway`) */
const SWAY: Record<RiverPlant, number> = { reeds: 0.5, papyrus: 0.45, lily: 0.15, lilyFlower: 0.15 };

export function riverPlantModels(): SeaMesh[] {
  return RIVER_PLANTS.map((k) => {
    const g = (k === 'reeds' ? reeds() : k === 'papyrus' ? papyrus() : lilies(k === 'lilyFlower')).done();
    for (let v = 0; v < g.ext.length; v += 4) g.ext[v] = Math.round(g.ext[v] * SWAY[k]);
    return g;
  });
}
