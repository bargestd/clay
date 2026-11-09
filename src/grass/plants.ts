// The plants that grow in the grass (src/grass/settings.ts PLANT_KINDS), made in the grass worker: each kind one model at
// two levels of detail (near: every leaf, petal and floret; far: a third of the leaves, larger, the flowers kept, for
// they are what reads at a distance), drawn instanced by src/render/grassPlants.ts. Geometry only, coloured by vertex
// (no texture, so no pixel is thrown away: an alpha-tested leaf costs the whole screen area it covers): leaves are
// strips folded along their midrib, drooping, toothed or lobed by their outline; stems are thin tubes; flowers are
// petals round an eye, florets in flat heads, puffs of stamens or trumpets. A flower vertex carries a shade instead of a
// colour (its alpha 255): the layer gives each plant one of its kind's colours.
//   Vertices: position (m, the plant's foot at the origin, y up), colour (linear rgb; a: 0 as it is, 255 a flower's
//   shade in r, 128 a flower's part in its own colour: an eye, a throat), sway (0 at the foot .. 1 at the tips: how far
//   the wind moves it). With the flowers off the layer drops every vertex whose alpha is not 0.

export interface PlantMesh {
  pos: Float32Array;
  nrm: Int8Array;
  col: Uint8Array;
  sway: Uint8Array;
  index: Uint16Array;
}

type V3 = [number, number, number];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** sRGB hex or 0..1 sRGB triple to linear */
const lin = (c: string | V3): V3 => {
  const s: V3 = typeof c === 'string' ? [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255] : c;
  return s.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)) as V3;
};

class Builder {
  p: number[] = []; c: number[] = []; s: number[] = []; i: number[] = [];
  /** the plant's height (m), for the sway */
  constructor(readonly h: number) {}
  /** flower: false a leaf or stem, true a petal (the plant's colour), 'own' a flower's part in its own colour */
  v(at: V3, col: V3, flower: boolean | 'own' = false): number {
    this.p.push(at[0], at[1], at[2]);
    this.c.push(col[0], col[1], col[2], flower === 'own' ? 0.5 : flower ? 1 : 0);
    // (the wind moves what stands higher more, and the foot not at all)
    this.s.push(Math.min(1, Math.max(0, at[1] / Math.max(this.h, 0.05))) ** 1.3);
    return this.p.length / 3 - 1;
  }
  tri(a: number, b: number, c: number): void { this.i.push(a, b, c); }
  mesh(): PlantMesh {
    const n = this.p.length / 3, acc = new Float32Array(n * 3);
    for (let t = 0; t < this.i.length; t += 3) {
      const [a, b, c] = [this.i[t], this.i[t + 1], this.i[t + 2]];
      const pa: V3 = [this.p[a * 3], this.p[a * 3 + 1], this.p[a * 3 + 2]], pb: V3 = [this.p[b * 3], this.p[b * 3 + 1], this.p[b * 3 + 2]], pc: V3 = [this.p[c * 3], this.p[c * 3 + 1], this.p[c * 3 + 2]];
      const f = cross([pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]]);
      for (const k of [a, b, c]) { acc[k * 3] += f[0]; acc[k * 3 + 1] += f[1]; acc[k * 3 + 2] += f[2]; }
    }
    const nrm = new Int8Array(n * 3), col = new Uint8Array(n * 4), sway = new Uint8Array(n);
    for (let k = 0; k < n; k++) {
      // (a leaf is lit from both sides: its normals lean up, so a plant is lit as a plant, not as a pile of cards)
      const u = norm([acc[k * 3], acc[k * 3 + 1], acc[k * 3 + 2]]);
      const up = norm([u[0], Math.abs(u[1]) + 0.6, u[2]]);
      nrm[k * 3] = Math.round(up[0] * 127); nrm[k * 3 + 1] = Math.round(up[1] * 127); nrm[k * 3 + 2] = Math.round(up[2] * 127);
      for (let j = 0; j < 3; j++) col[k * 4 + j] = Math.round(Math.min(1, Math.max(0, this.c[k * 4 + j])) * 255);
      col[k * 4 + 3] = Math.round(this.c[k * 4 + 3] * 255) === 128 ? 128 : this.c[k * 4 + 3] ? 255 : 0;
      sway[k] = Math.round(this.s[k] * 255);
    }
    if (n > 65535) throw new Error('grass plant: too many vertices');
    return { pos: new Float32Array(this.p), nrm, col, sway, index: new Uint16Array(this.i) };
  }
}

/** a seeded random number source */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

interface LeafOpts {
  /** its outline: width (0..1) at t (0 the foot .. 1 the tip) */
  shape: (t: number) => number;
  segs: number;
  /** how far the midrib stands above the edges (a share of the width) */
  fold?: number;
  /** how far the tip droops below the line it set out on (radians) */
  droop?: number;
  base: V3; tip: V3;
  /** the midrib's colour against the blade's */
  vein?: number;
  flower?: boolean;
}

/** a leaf (or a petal, a frond) from `o` along `dir`, its face across `side` */
function leaf(b: Builder, o: V3, dir: V3, side: V3, len: number, wid: number, L: LeafOpts): void {
  const d = norm(dir), sd = norm(side), segs = L.segs;
  // the axis bends down as it goes: the leaf droops
  const nrm0 = norm(cross(sd, d));
  const rows: [number, number, number][] = [];
  let at = o, dd = d;
  for (let k = 0; k <= segs; k++) {
    const t = k / segs;
    if (k > 0) {
      // (each step turns the axis down by the droop's share, about the side vector)
      const ang = (L.droop ?? 0) / segs, c = Math.cos(ang), s = Math.sin(ang), dn = norm(cross(dd, sd));
      dd = norm(add(mul(dd, c), mul(dn, -s)));
      at = add(at, mul(dd, len / segs));
    }
    const w = L.shape(t) * wid * 0.5, n = norm(cross(sd, dd));
    const col = lerp3(L.base, L.tip, t), edge = mul(col, 0.86), vein = mul(col, L.vein ?? 1.18);
    const lift = (L.fold ?? 0.25) * w;
    const l = b.v(add(add(at, mul(sd, -w)), mul(n, -lift)), edge, L.flower), m = b.v(at, vein, L.flower), r = b.v(add(add(at, mul(sd, w)), mul(n, -lift)), edge, L.flower);
    rows.push([l, m, r]);
  }
  void nrm0;
  for (let k = 0; k < segs; k++) {
    const [l0, m0, r0] = rows[k], [l1, m1, r1] = rows[k + 1];
    b.tri(l0, m0, l1); b.tri(l1, m0, m1); b.tri(m0, r0, m1); b.tri(m1, r0, r1);
  }
}

/** a thin stem through `pts`, from radius r0 to r1 */
function stem(b: Builder, pts: V3[], r0: number, r1: number, sides: number, c0: V3, c1: V3): void {
  let prev: number[] | null = null;
  for (let k = 0; k < pts.length; k++) {
    const t = k / (pts.length - 1), a = pts[Math.max(0, k - 1)], z = pts[Math.min(pts.length - 1, k + 1)];
    const ax = norm([z[0] - a[0], z[1] - a[1], z[2] - a[2]]);
    const u = norm(cross(ax, Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), w = cross(ax, u);
    const r = r0 + (r1 - r0) * t, ring: number[] = [];
    for (let s = 0; s < sides; s++) {
      const th = (s / sides) * Math.PI * 2;
      ring.push(b.v(add(pts[k], add(mul(u, Math.cos(th) * r), mul(w, Math.sin(th) * r))), lerp3(c0, c1, t)));
    }
    if (prev) for (let s = 0; s < sides; s++) { const s1 = (s + 1) % sides; b.tri(prev[s], ring[s], prev[s1]); b.tri(prev[s1], ring[s], ring[s1]); }
    prev = ring;
  }
}

/** a curve from `o` going `dir` and bending by `bend` (added to the direction each step): points for a stem */
function curve(o: V3, dir: V3, len: number, n: number, bend: V3): V3[] {
  const pts: V3[] = [o];
  let d = norm(dir), at = o;
  for (let k = 0; k < n; k++) { d = norm(add(d, bend)); at = add(at, mul(d, len / n)); pts.push(at); }
  return pts;
}

/** two vectors across `n` */
function frame(n: V3): [V3, V3] {
  const u = norm(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  return [u, cross(n, u)];
}

/** a flower: `n` petals round an eye at `c`, facing `nrm` (cupped by `cup`) */
function flower(b: Builder, c: V3, nrm: V3, r: number, n: number, petal: (t: number) => number, eye: V3 | null, cup = 0.3, segs = 2, phase = 0): void {
  const [u, w] = frame(norm(nrm));
  for (let k = 0; k < n; k++) {
    const th = ((k + phase) / n) * Math.PI * 2, out = add(mul(u, Math.cos(th)), mul(w, Math.sin(th)));
    const dir = norm(add(out, mul(norm(nrm), cup))), side = norm(cross(norm(nrm), out));
    leaf(b, add(c, mul(out, r * 0.12)), dir, side, r, r * 0.9, { shape: petal, segs, fold: 0.1, droop: -cup * 0.4, base: [0.85, 0, 0], tip: [1, 0, 0], vein: 1, flower: true });
  }
  if (eye) disc(b, add(c, mul(norm(nrm), r * 0.08)), nrm, r * 0.28, 6, eye);
}

/** a little domed disc (a flower's eye) */
function disc(b: Builder, c: V3, nrm: V3, r: number, sides: number, col: V3): void {
  const [u, w] = frame(norm(nrm));
  const mid = b.v(add(c, mul(norm(nrm), r * 0.35)), col, 'own'), ring: number[] = [];
  for (let s = 0; s < sides; s++) { const th = (s / sides) * Math.PI * 2; ring.push(b.v(add(c, add(mul(u, Math.cos(th) * r), mul(w, Math.sin(th) * r))), mul(col, 0.8), 'own')); }
  for (let s = 0; s < sides; s++) b.tri(mid, ring[s], ring[(s + 1) % sides]);
}

/** a puff of stamens (a powder-puff flower, a fluffy head): thin spikes out of `c` */
function puff(b: Builder, c: V3, r: number, spikes: number, rnd: () => number, flowerOn = true, col: V3 = [1, 0, 0]): void {
  for (let k = 0; k < spikes; k++) {
    const z = rnd() * 2 - 1, th = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    const d = norm([s * Math.cos(th), Math.abs(z) * 0.8 + 0.2, s * Math.sin(th)]), [u] = frame(d);
    const w = r * 0.16;
    const a = b.v(add(c, mul(u, -w)), mul(col, 0.8), flowerOn), q = b.v(add(c, mul(u, w)), mul(col, 0.8), flowerOn), t = b.v(add(c, mul(d, r)), col, flowerOn);
    b.tri(a, q, t);
  }
}

/** a trumpet (a morning glory): a cone from its throat at `c` opening along `dir` */
function trumpet(b: Builder, c: V3, dir: V3, len: number, r: number, sides: number, throat: V3): void {
  const d = norm(dir), [u, w] = frame(d), mouth = add(c, mul(d, len));
  const inner: number[] = [], outer: number[] = [];
  for (let s = 0; s < sides; s++) {
    const th = (s / sides) * Math.PI * 2, o = add(mul(u, Math.cos(th)), mul(w, Math.sin(th)));
    inner.push(b.v(add(c, mul(o, r * 0.18)), throat, 'own'));
    // (the rim flares out and back a little)
    outer.push(b.v(add(add(mouth, mul(o, r)), mul(d, -r * 0.15)), [1, 0, 0], true));
  }
  for (let s = 0; s < sides; s++) { const s1 = (s + 1) % sides; b.tri(inner[s], outer[s], inner[s1]); b.tri(inner[s1], outer[s], outer[s1]); }
}

// leaf outlines
const ovate = (t: number) => Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.04)) ** 0.8 * (1 - 0.25 * t);
const lance = (t: number) => Math.sin(Math.PI * Math.min(1, t * 0.97 + 0.02)) ** 1.2;
const toothed = (k: number) => (t: number) => ovate(t) * (1 - 0.16 * Math.abs(Math.sin(t * Math.PI * k)));
const heart = (t: number) => (t < 0.25 ? 0.75 + t : 1) * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)) ** 0.7;
const tri = (t: number) => Math.min(1, (1 - t) * 1.6) * Math.min(1, 0.35 + t * 2.4);
const pinnate = (k: number) => (t: number) => (0.55 + 0.45 * Math.abs(Math.sin(t * Math.PI * k))) * Math.min(1, (1 - t) * 3) * Math.min(1, 0.3 + t * 4);
const ray = (t: number) => Math.min(1, t * 3 + 0.25) * (1 - 0.35 * Math.abs(Math.sin(t * Math.PI * 3))) * (t > 0.85 ? (1 - t) / 0.15 * 0.6 + 0.4 : 1);
const roundPetal = (t: number) => Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) ** 0.6;

/** a leaf's or stem's colour: the hex as painted, brought to the grass blades' brightness (their greens are about 0.1-0.2
 *  linear: a painted dark green is half that) */
const G = (h: string) => mul(lin(h), 2.1);
/** a flower part's own colour (an eye, a throat) as painted */
const F = (h: string) => lin(h);

/** one kind's model (PLANT_KINDS' order), near (lod 0) or far (lod 1), a plant of height h (m) */
export function makePlant(kind: number, lod: number, h: number, seed: number): PlantMesh {
  const b = new Builder(h), rnd = rng(seed * 7919 + kind * 104729 + lod), far = lod > 0;
  const R = (a: number, z: number) => a + (z - a) * rnd();
  const segs = far ? 1 : 3;
  // keeps every third leaf far away, larger
  const leafN = (n: number) => (far ? Math.max(2, Math.round(n / 3)) : n), leafK = far ? 1.45 : 1;
  switch (kind) {
    case 0: { // coat buttons: a rosette of toothed leaves, long stalks, cream daisies round a yellow eye
      const n = leafN(6);
      for (let k = 0; k < n; k++) {
        const th = (k / n) * Math.PI * 2 + R(-0.3, 0.3), out: V3 = [Math.cos(th), 0, Math.sin(th)];
        leaf(b, [0, 0.005, 0], add(out, [0, R(0.3, 0.6), 0]), [-out[2], 0, out[0]], R(0.05, 0.07) * leafK, 0.03 * leafK,
          { shape: toothed(5), segs, droop: 0.5, base: G('#2c4416'), tip: G('#4a6324') });
      }
      const st = far ? 2 : 3;
      for (let k = 0; k < st; k++) {
        const th = R(0, Math.PI * 2), lean: V3 = [Math.cos(th) * 0.35, 1, Math.sin(th) * 0.35];
        const pts = curve([0, 0.005, 0], lean, h * R(0.75, 1), far ? 2 : 4, [0, 0.05, 0]);
        if (!far) stem(b, pts, 0.0016, 0.0012, 3, G('#46592a'), G('#5b6a32'));
        else stem(b, [pts[0], pts[pts.length - 1]], 0.002, 0.0016, 3, G('#46592a'), G('#5b6a32'));
        const top = pts[pts.length - 1];
        flower(b, top, [lean[0] * 0.8, 1, lean[2] * 0.8], 0.013, far ? 4 : 5, ray, F('#e2b422'), 0.15, far ? 1 : 2);
      }
      break;
    }
    case 1: { // sensitive plant: sprawling red stems, feathery leaves, pink puffs
      const n = far ? 3 : 4;
      for (let k = 0; k < n; k++) {
        const th = (k / n) * Math.PI * 2 + R(-0.4, 0.4), out: V3 = [Math.cos(th), 0.25, Math.sin(th)];
        const pts = curve([0, 0.01, 0], out, R(0.22, 0.35), far ? 2 : 4, [0, 0.06, 0]);
        stem(b, pts, 0.002, 0.0014, 3, G('#5a2418'), G('#6e3020'));
        const leaves = far ? 1 : 3;
        for (let j = 1; j <= leaves; j++) {
          const at = pts[Math.min(pts.length - 1, Math.round((j / (leaves + 0.5)) * (pts.length - 1)))];
          const pinnae = far ? 2 : 3;
          for (let q = 0; q < pinnae; q++) {
            const a = th + (q - (pinnae - 1) / 2) * 0.45, d: V3 = [Math.cos(a), R(0.5, 0.9), Math.sin(a)];
            leaf(b, add(at, [0, 0.03, 0]), d, [-Math.sin(a), 0, Math.cos(a)], R(0.045, 0.06) * leafK, 0.016 * leafK,
              { shape: pinnate(far ? 3 : 7), segs: far ? 1 : 4, droop: 0.35, fold: 0.05, base: G('#2e4a1c'), tip: G('#476628') });
          }
        }
        if (k % 2 === 0) puff(b, add(pts[pts.length - 1], [0, 0.045, 0]), 0.014, far ? 8 : 20, rnd);
      }
      break;
    }
    case 2: { // lantana: a rough-leaved mound with flat heads of florets on its top
      const rad = h * R(0.55, 0.7), stems = far ? 3 : 5;
      for (let k = 0; k < stems; k++) {
        const th = (k / stems) * Math.PI * 2, d: V3 = [Math.cos(th) * 0.6, 1, Math.sin(th) * 0.6];
        stem(b, curve([0, 0, 0], d, h * 0.75, far ? 1 : 3, [0, -0.04, 0]), 0.008, 0.004, 3, G('#4d3b26'), G('#5a5030'));
      }
      const n = leafN(28);
      for (let k = 0; k < n; k++) {
        // on a dome, by the golden angle
        const f = (k + 0.5) / n, el = Math.asin(1 - f * 0.9), az = k * 2.39996;
        const out: V3 = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
        const at: V3 = [out[0] * rad, h * 0.25 + out[1] * (h * 0.7), out[2] * rad];
        leaf(b, at, add(out, [R(-0.3, 0.3), 0.2, R(-0.3, 0.3)]), [-out[2], 0, out[0]], R(0.045, 0.065) * leafK, 0.035 * leafK,
          { shape: toothed(6), segs: far ? 1 : 2, droop: 0.4, fold: 0.3, base: G('#24401a'), tip: G('#3a5a26') });
      }
      const heads = far ? 6 : 10;
      for (let k = 0; k < heads; k++) {
        const az = R(0, Math.PI * 2), el = R(0.6, 1.4), out: V3 = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
        const c: V3 = [out[0] * rad * 1.02, h * 0.28 + out[1] * h * 0.72, out[2] * rad * 1.02];
        // a flat head: a ring of florets round a yellow middle
        const [u, w] = frame(norm(add(out, [0, 1, 0])));
        const ring = far ? 4 : 6;
        for (let j = 0; j < ring; j++) {
          const th = (j / ring) * Math.PI * 2, o = add(mul(u, Math.cos(th) * 0.013), mul(w, Math.sin(th) * 0.013));
          flower(b, add(c, o), add(out, [0, 1.2, 0]), 0.0066, 4, roundPetal, null, 0.2, 1, j * 0.5);
        }
        disc(b, add(c, [0, 0.004, 0]), add(out, [0, 1.5, 0]), 0.009, far ? 5 : 7, F('#f0c42c'));
      }
      break;
    }
    case 3: { // siam weed: upright stems, opposite triangular leaves, pale fluffy heads
      const stems = far ? 2 : 4;
      for (let k = 0; k < stems; k++) {
        const th = R(0, Math.PI * 2), d: V3 = [Math.cos(th) * 0.18, 1, Math.sin(th) * 0.18];
        const pts = curve([Math.cos(th) * 0.03, 0, Math.sin(th) * 0.03], d, h * R(0.75, 1), far ? 3 : 6, [0, 0, 0]);
        stem(b, pts, 0.005, 0.0022, 3, G('#4a5a2a'), G('#5b6a34'));
        const pairs = far ? 2 : 5;
        for (let j = 1; j <= pairs; j++) {
          const at = pts[Math.min(pts.length - 1, Math.round((j / (pairs + 1)) * (pts.length - 1)))];
          for (const sgn of [1, -1]) {
            const a = th + j * 1.57 + (sgn > 0 ? 0 : Math.PI), o: V3 = [Math.cos(a), R(0.1, 0.35), Math.sin(a)];
            leaf(b, at, o, [-Math.sin(a), 0, Math.cos(a)], R(0.07, 0.1) * leafK, 0.055 * leafK, { shape: tri, segs: far ? 1 : 3, droop: 0.7, fold: 0.25, base: G('#2a4a1c'), tip: G('#3d6026') });
          }
        }
        const top = pts[pts.length - 1], heads = far ? 3 : 6;
        for (let j = 0; j < heads; j++) puff(b, add(top, [R(-0.03, 0.03), R(0, 0.025), R(-0.03, 0.03)]), 0.008, far ? 5 : 9, rnd);
      }
      break;
    }
    case 4: { // blue snakeweed: serrated leaves low, long dark spikes ringed with violet flowers
      const stems = far ? 2 : 3;
      for (let k = 0; k < stems; k++) {
        const th = R(0, Math.PI * 2), d: V3 = [Math.cos(th) * 0.3, 1, Math.sin(th) * 0.3];
        const pts = curve([0, 0, 0], d, h * R(0.5, 0.65), far ? 2 : 4, [0, 0.02, 0]);
        stem(b, pts, 0.004, 0.0025, 3, G('#3e5228'), G('#4a5c2e'));
        const pairs = far ? 1 : 3;
        for (let j = 0; j < pairs; j++) {
          const at = pts[Math.min(pts.length - 1, j + 1)];
          for (const sgn of [1, -1]) {
            const a = th + j * 1.2 + (sgn > 0 ? 0 : Math.PI), o: V3 = [Math.cos(a), R(0.1, 0.4), Math.sin(a)];
            leaf(b, at, o, [-Math.sin(a), 0, Math.cos(a)], R(0.06, 0.08) * leafK, 0.032 * leafK, { shape: toothed(9), segs: far ? 1 : 3, droop: 0.5, base: G('#26421a'), tip: G('#3a5c24') });
          }
        }
        // the spike: on up from the stem's top, the flowers part way up it
        const sp = curve(pts[pts.length - 1], [d[0] * 0.5, 1, d[2] * 0.5], h * R(0.35, 0.45), far ? 2 : 4, [0.02, 0, 0]);
        stem(b, sp, 0.0028, 0.0012, 3, G('#24361a'), G('#2c3a1e'));
        const at = sp[Math.round(sp.length * 0.55)] ?? sp[sp.length - 1];
        const fl = far ? 2 : 4;
        for (let j = 0; j < fl; j++) {
          const a = (j / fl) * Math.PI * 2, o: V3 = [Math.cos(a), 0.6, Math.sin(a)];
          flower(b, add(at, mul(o, 0.006)), o, 0.0085, 5, roundPetal, null, 0.1, 1);
        }
      }
      break;
    }
    case 5: { // wireweed: a wiry little bush, narrow leaves, pale yellow flowers
      const stems = far ? 3 : 5;
      for (let k = 0; k < stems; k++) {
        const th = (k / stems) * Math.PI * 2 + R(-0.3, 0.3), d: V3 = [Math.cos(th) * 0.45, 1, Math.sin(th) * 0.45];
        const pts = curve([0, 0, 0], d, h * R(0.8, 1.05), far ? 2 : 4, [0, 0.03, 0]);
        stem(b, pts, 0.003, 0.0015, 3, G('#4f4a2a'), G('#5d6232'));
        const n = leafN(10);
        for (let j = 0; j < n; j++) {
          const at = pts[Math.min(pts.length - 1, 1 + Math.floor((j / n) * (pts.length - 1)))];
          const a = th + j * 2.4, o: V3 = [Math.cos(a), R(0.2, 0.6), Math.sin(a)];
          leaf(b, at, o, [-Math.sin(a), 0, Math.cos(a)], R(0.05, 0.07) * leafK, 0.018 * leafK, { shape: lance, segs: far ? 1 : 2, droop: 0.3, base: G('#2e4a1e'), tip: G('#44622a') });
          if (j % 3 === 1) flower(b, add(at, mul(o, 0.012)), add(o, [0, 1, 0]), 0.012, 5, roundPetal, F('#e0b030'), 0.25, far ? 1 : 2);
        }
      }
      break;
    }
    case 6: { // morning glory: vines across the grass, heart-shaped leaves, trumpets
      const vines = far ? 2 : 4;
      for (let k = 0; k < vines; k++) {
        const th = (k / vines) * Math.PI * 2 + R(-0.4, 0.4), d: V3 = [Math.cos(th), 0.02, Math.sin(th)];
        const pts = curve([0, 0.015, 0], d, R(0.35, 0.6), far ? 3 : 6, [R(-0.15, 0.15), 0, R(-0.15, 0.15)]);
        stem(b, pts, 0.0022, 0.0015, 3, G('#4d5a2a'), G('#5a6a30'));
        for (let j = 1; j < pts.length; j += far ? 2 : 1) {
          const a = th + (j % 2 ? 1.2 : -1.2), o: V3 = [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5];
          leaf(b, add(pts[j], [0, 0.03 + h * 0.3, 0]), add(o, [Math.cos(a) * 0.8, -0.2, Math.sin(a) * 0.8]), [-Math.sin(a), 0, Math.cos(a)], R(0.045, 0.06) * leafK, 0.05 * leafK,
            { shape: heart, segs: far ? 1 : 3, droop: 0.6, fold: 0.15, base: G('#2a4a1c'), tip: G('#3e6428') });
        }
        if (k % 2 === 0) trumpet(b, add(pts[pts.length - 1], [0, 0.03, 0]), [d[0] * 0.5, 1, d[2] * 0.5], 0.04, 0.026, far ? 5 : 8, F('#f4eef8'));
      }
      break;
    }
    default: { // a young palm: stiff arching fronds from the ground
      const n = far ? 3 : 6;
      for (let k = 0; k < n; k++) {
        const th = (k / n) * Math.PI * 2 + R(-0.3, 0.3), el = R(0.9, 1.3), d: V3 = [Math.cos(th) * Math.cos(el), Math.sin(el), Math.sin(th) * Math.cos(el)];
        leaf(b, [0, 0.02, 0], d, [-Math.sin(th), 0, Math.cos(th)], h * R(0.85, 1.15), h * 0.32, { shape: pinnate(far ? 5 : 11), segs: far ? 2 : 6, droop: 1.3, fold: 0.35, base: G('#3a4e1e'), tip: G('#4e6a2a'), vein: 1.3 });
      }
      break;
    }
  }
  return b.mesh();
}
