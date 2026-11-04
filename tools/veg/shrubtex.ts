// The shrubs' leaf atlas, painted (4 Nov 2026, Kobina: "remake the shrubs ... high quality and beautiful"): every leaf,
// frond, spray of small leaves and flower the thirty shrub kinds wear (tools/veg/shrubs.mjs), painted in 2D in this page
// and handed to tools/veg/shrubtex.mjs, which writes them as two strips of square layers for the vegetation's worker:
//   public/veg/shrub_col.webp  256 px layers: colour (sRGB), alpha the outline
//   public/veg/shrub_nrm.webp  128 px layers: normal x, y (from a painted height: veins, midribs, a leaf's dome), gloss,
//                              and alpha 255 or 128: 128 where the shader tints by the plant's tone (petals, bracts)
// All original: shapes, veins, colours and patterns are drawn here from botanical descriptions, nothing traced or
// sampled. A tile is in "tile space": x across 0..1, y from the base (0) to the tip (1); a single leaf fills its tile
// (the model's strip stretches it to the leaf's length and width), a spray or a flower is drawn at its true shape.

type Ctx = CanvasRenderingContext2D;
const S = 256;
export const TILE = S;

// ------------------------------------------------------------------------------------------------ colour and chance
type RGB = [number, number, number];
const hex = (h: string): RGB => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a: RGB, k: number): RGB => [Math.min(255, a[0] * k), Math.min(255, a[1] * k), Math.min(255, a[2] * k)];
const grey = (v: number) => `rgb(${v | 0},${v | 0},${v | 0})`;
function rng(seed: number) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { f, r: (a: number, b: number) => a + (b - a) * f(), i: (n: number) => Math.floor(f() * n), pick: <T>(a: readonly T[]) => a[Math.floor(f() * a.length)] };
}
type R = ReturnType<typeof rng>;

// ------------------------------------------------------------------------------------------------ the tile
/** a tile's four planes, drawn with the same paths: colour, height, gloss, tint */
class Tile {
  readonly cv = [0, 1, 2, 3].map(() => { const c = document.createElement('canvas'); c.width = c.height = S; return c; });
  readonly c: Ctx[] = this.cv.map((c) => c.getContext('2d', { willReadFrequently: true })!);
  get col() { return this.c[0]; }
  get h() { return this.c[1]; }
  get g() { return this.c[2]; }
  get t() { return this.c[3]; }
  /** tile space (x 0..1 across, y 0..1 from the base up) to pixels, then `m` (local to tile space) */
  set(m: DOMMatrix) {
    const base = new DOMMatrix([S, 0, 0, -S, 0, S]).multiply(m);
    for (const c of this.c) c.setTransform(base);
  }
}

/** a path's fill on each plane: colour (a style), height, gloss, tint (greys 0..255; undefined leaves the plane alone) */
interface Fill { col?: string | CanvasGradient | ((c: Ctx) => string | CanvasGradient); h?: number; g?: number; t?: number; blur?: number; op?: GlobalCompositeOperation }
function fill(T: Tile, p: Path2D, f: Fill, stroke = 0) {
  const st: (string | CanvasGradient | ((c: Ctx) => string | CanvasGradient) | undefined)[] = [f.col, f.h === undefined ? undefined : grey(f.h), f.g === undefined ? undefined : grey(f.g), f.t === undefined ? undefined : grey(f.t)];
  T.c.forEach((c, i) => {
    const s = st[i];
    if (s === undefined) return;
    const v = typeof s === 'function' ? s(c) : s;
    c.save();
    if (f.blur && i === 1) c.filter = `blur(${f.blur}px)`;
    if (f.op) c.globalCompositeOperation = f.op;
    if (stroke > 0) { c.lineWidth = stroke; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = v; c.stroke(p); } else { c.fillStyle = v; c.fill(p); }
    c.restore();
  });
}
/** draw inside `clip` on every plane */
function within(T: Tile, clip: Path2D, f: () => void) {
  for (const c of T.c) { c.save(); c.clip(clip); }
  f();
  for (const c of T.c) c.restore();
}

// ------------------------------------------------------------------------------------------------ a leaf
/** half-width profiles along a leaf, t 0 (base) .. 1 (tip), as a share of the widest */
export const SHAPE = {
  lance: (t: number) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.85),
  ovate: (t: number) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.9),
  obovate: (t: number) => Math.pow(Math.sin(Math.PI * Math.pow(t, 1.45)), 0.75),
  elliptic: (t: number) => Math.pow(Math.sin(Math.PI * t), 0.7),
  strap: (t: number) => Math.min(1, t * 9) * (t < 0.62 ? 1 : Math.pow(Math.cos((t - 0.62) / 0.38 * Math.PI / 2), 0.7)),
  sword: (t: number) => Math.min(1, 0.55 + t * 3) * Math.pow(1 - t, 0.55),
  blade: (t: number) => Math.min(1, 0.6 + t * 4) * Math.pow(1 - t, 0.7),
  paddle: (t: number) => Math.min(1, t * 6) * Math.pow(Math.sin(Math.PI * (0.08 + 0.92 * t)), 0.25) * (t > 0.9 ? Math.sqrt((1 - t) / 0.1) : 1),
  round: (t: number) => Math.sqrt(Math.max(0, 1 - Math.pow(2 * t - 1, 2))),
} as const;

interface Leaf {
  /** length over the widest half-width: the painted outline's own proportions (a spray's leaves are drawn true) */
  shape: (t: number) => number;
  base: string; tip?: string; edge?: string;
  /** a band of colour along the margin: its colour and width (share of the half-width), how sharp */
  margin?: { c: string; w: number; soft?: number };
  mid?: { c: string; w: number; h?: number; to?: number };
  /** lateral veins: pairs, angle from the midrib (degrees), how far out (share), colour and strength, their relief */
  veins?: { n: number; ang: number; c: string; a: number; w?: number; h?: number; reach?: number; from?: number; to?: number };
  /** fine veins square to the midrib (bananas, heliconias, cannas) */
  parallel?: { n: number; c: string; a: number };
  /** lengthwise stripes (dracaenas) */
  stripes?: { n: number; c: string; w: number; a: number; from?: number };
  /** cross bands (the snake plant), zigzag */
  bands?: { n: number; c: string; a: number };
  spots?: { n: number; c: string; r: number; a: number };
  mottle?: { n: number; c: string[]; r: number; a: number };
  /** colour from the base: share of the length and its colour */
  heel?: { to: number; c: string };
  dry?: { from: number; c: string };
  /** browned, torn edge */
  scorch?: { c: string; w: number };
  teeth?: { n: number; d: number };
  wave?: { n: number; d: number };
  /** torn to the midrib (plantains): how many */
  tears?: number;
  gloss: number;
  /** how much the model stretches this tile lengthwise (a single leaf's true length over its width, over the tile's):
   *  veins are drawn at the angle that comes out true, spots round */
  stretch?: number;
  /** the height's dome across the leaf (0 flat .. 1) */
  dome?: number;
  tint?: number;
}

/** the outline of a leaf from base (0, 0) to tip (0, 1), half-width w * shape(t) */
function outline(L: Leaf, w: number, r: R, n = 56): Path2D {
  const p = new Path2D();
  const side = (sgn: number) => {
    const ph = r.r(0, 6.28), pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      let x = L.shape(t) * w;
      if (L.teeth) { const k = t * L.teeth.n; x *= 1 - L.teeth.d * Math.pow(k - Math.floor(k), 1.6) * Math.min(1, t * 6) * Math.min(1, (1 - t) * 5); }
      if (L.wave) x *= 1 + L.wave.d * Math.sin(t * L.wave.n * 6.283 + ph);
      pts.push([sgn * x, t]);
    }
    return pts;
  };
  const a = side(1), b = side(-1).reverse();
  p.moveTo(0, 0);
  for (const [x, y] of a) p.lineTo(x, y);
  for (const [x, y] of b) p.lineTo(x, y);
  p.closePath();
  return p;
}

/**
 * A leaf, drawn into the tile's current transform (base at the origin, tip at (0, 1), widest half-width `w`), every
 * plane. `shade` darkens it (a leaf behind others in a spray), `tint` paints it as a petal the shader colours.
 */
function leaf(T: Tile, L: Leaf, w: number, r: R, shade = 1) {
  const k = L.stretch ?? 1;
  const sh = (c: string) => css(mul(hex(c), shade));
  const out = outline(L, w, r);
  // the height: low at the margin, a dome towards the midrib, then the veins and midrib in it
  fill(T, out, { h: 120, g: L.gloss * 255, t: (L.tint ?? 0) * 255 });
  if ((L.dome ?? 0.6) > 0) {
    const inner = new Path2D();
    inner.addPath(out, new DOMMatrix().scale(0.45, 1));
    fill(T, inner, { h: 120 + 70 * (L.dome ?? 0.6), blur: 5 });
  }
  within(T, out, () => {
    const g = T.col.createLinearGradient(0, 0, 0, 1);
    g.addColorStop(0, sh(L.base)); g.addColorStop(1, sh(L.tip ?? L.base));
    fill(T, out, { col: g });
    if (L.heel) {
      const hg = T.col.createLinearGradient(0, 0, 0, L.heel.to);
      hg.addColorStop(0, sh(L.heel.c)); hg.addColorStop(1, css(mul(hex(L.heel.c), shade), 0));
      fill(T, out, { col: hg });
    }
    if (L.mottle) for (let i = 0; i < L.mottle.n; i++) {
      const e = new Path2D(), rr = L.mottle.r * r.r(0.4, 1.4);
      e.ellipse(r.r(-w, w), r.r(0, 1), rr * k, rr, 0, 0, 6.283);
      fill(T, e, { col: css(mul(hex(r.pick(L.mottle.c)), shade), L.mottle.a * r.r(0.4, 1)) });
    }
    if (L.stripes) for (let i = 0; i < L.stripes.n; i++) {
      const x = r.r(-0.95, 0.95), sw = L.stripes.w * r.r(0.3, 1.4), s = new Path2D();
      const y0 = (L.stripes.from ?? 0.02) + r.r(0, 0.15), y1 = r.r(0.75, 1);
      s.moveTo(x * w * L.shape(y0 + 0.2), y0);
      for (let k = 1; k <= 12; k++) { const t = y0 + (y1 - y0) * k / 12; s.lineTo(x * w * L.shape(t) + r.r(-0.004, 0.004), t); }
      fill(T, s, { col: css(mul(hex(L.stripes.c), shade), L.stripes.a * r.r(0.5, 1)) }, sw * w * 2);
    }
    if (L.bands) for (let i = 0; i < L.bands.n; i++) {
      const y = (i + r.r(0.2, 0.8)) / L.bands.n, s = new Path2D();
      s.moveTo(-w * 1.1, y);
      for (let k = 1; k <= 14; k++) s.lineTo(-w * 1.1 + k * w * 2.2 / 14, y + (k % 2 ? 1 : -1) * r.r(0.006, 0.02));
      fill(T, s, { col: css(mul(hex(L.bands.c), shade), L.bands.a * r.r(0.5, 1)) }, r.r(0.008, 0.022));
    }
    if (L.spots) for (let i = 0; i < L.spots.n; i++) {
      const e = new Path2D(), t = r.r(0.05, 0.95), x = r.r(-1, 1) * w * L.shape(t), rr = L.spots.r * r.r(0.3, 1.2);
      e.ellipse(x, t, rr * k, rr, 0, 0, 6.283);
      fill(T, e, { col: css(mul(hex(L.spots.c), shade), L.spots.a) });
    }
    if (L.parallel) for (let i = 0; i < L.parallel.n; i++) {
      const t = (i + r.r(0, 1)) / L.parallel.n, s = new Path2D();
      s.moveTo(0, t); s.quadraticCurveTo(w * 0.5, t + 0.012, w * 1.1, t + 0.03);
      s.moveTo(0, t); s.quadraticCurveTo(-w * 0.5, t + 0.012, -w * 1.1, t + 0.03);
      fill(T, s, { col: css(mul(hex(L.parallel.c), shade), L.parallel.a * r.r(0.4, 1)), h: 104 }, 0.0025);
    }
    if (L.veins) {
      const V = L.veins, a = Math.atan(Math.tan((V.ang * Math.PI) / 180) * k);
      for (let i = 0; i < V.n; i++) {
        const t0 = (V.from ?? 0.06) + ((V.to ?? 0.88) - (V.from ?? 0.06)) * (i + r.r(0.1, 0.9)) / V.n;
        for (const sgn of [1, -1]) {
          const reach = (V.reach ?? 0.85) * w * L.shape(Math.min(1, t0 + 0.08)), s = new Path2D();
          const dy = reach / Math.tan(a);
          s.moveTo(0, t0);
          s.quadraticCurveTo(sgn * reach * 0.55, t0 + dy * 0.35, sgn * reach, t0 + dy);
          fill(T, s, { col: css(mul(hex(V.c), shade), V.a), h: 120 + (V.h ?? -14) }, (V.w ?? 0.006));
        }
      }
    }
    if (L.margin) {
      fill(T, out, { col: css(mul(hex(L.margin.c), shade), 0.9) }, L.margin.w * w * 2);
      if (L.margin.soft) fill(T, out, { col: css(mul(hex(L.margin.c), shade), 0.35) }, L.margin.w * w * 2 * (1 + L.margin.soft));
    }
    if (L.edge) fill(T, out, { col: css(mul(hex(L.edge), shade), 0.8) }, 0.006);
    if (L.mid) {
      const m = new Path2D();
      m.moveTo(0, -0.01);
      m.quadraticCurveTo(r.r(-0.004, 0.004), 0.5, 0, L.mid.to ?? 0.97);
      fill(T, m, { col: css(mul(hex(L.mid.c), shade), 0.9), h: 120 + (L.mid.h ?? 30), g: L.gloss * 180 }, L.mid.w * w * 2);
      fill(T, m, { col: css(mul(hex(L.mid.c), shade), 0.5) }, L.mid.w * w * 0.9);
    }
    if (L.dry) {
      const dg = T.col.createLinearGradient(0, L.dry.from, 0, 1);
      dg.addColorStop(0, css(mul(hex(L.dry.c), shade), 0)); dg.addColorStop(0.35, css(mul(hex(L.dry.c), shade), 0.9)); dg.addColorStop(1, css(mul(hex(L.dry.c), shade), 1));
      fill(T, out, { col: dg, g: 40 });
    }
    if (L.scorch) {
      fill(T, out, { col: css(mul(hex(L.scorch.c), shade), 0.55) }, L.scorch.w * w * 4);
      fill(T, out, { col: css(mul(hex(L.scorch.c), shade), 0.9) }, L.scorch.w * w * 1.6);
    }
  });
  // tears: wedges cut from the margin towards the midrib
  if (L.tears) for (let i = 0; i < L.tears; i++) {
    const t = r.r(0.12, 0.9), sgn = r.f() < 0.5 ? -1 : 1, x0 = sgn * w * L.shape(t) * 1.1, cut = new Path2D();
    cut.moveTo(x0, t - 0.004); cut.lineTo(sgn * w * r.r(0.05, 0.4), t + r.r(0.005, 0.02)); cut.lineTo(x0, t + r.r(0.004, 0.012)); cut.closePath();
    fill(T, cut, { col: '#000', h: 0, g: 0, t: 0, op: 'destination-out' });
  }
}

// ------------------------------------------------------------------------------------------------ twigs, sprays
/** a tapering twig along a quadratic curve, every plane */
function twig(T: Tile, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w0: number, w1: number, c: string, shade = 1) {
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 1) / n, p = new Path2D();
    const q = (t: number): [number, number] => [(1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * cx + t * t * x1, (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * cy + t * t * y1];
    const [ax, ay] = q(a), [bx, by] = q(b);
    p.moveTo(ax, ay); p.lineTo(bx, by);
    fill(T, p, { col: css(mul(hex(c), shade * (0.85 + 0.15 * a))), h: 150, g: 30, t: 0 }, w0 + (w1 - w0) * a);
  }
}
const qpt = (t: number, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number): [number, number, number] => {
  const x = (1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * cx + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * cy + t * t * y1;
  const dx = 2 * (1 - t) * (cx - x0) + 2 * t * (x1 - cx), dy = 2 * (1 - t) * (cy - y0) + 2 * t * (y1 - cy);
  return [x, y, Math.atan2(dx, dy)];
};

interface Spray {
  leaf: Leaf; aspect: number; twig: string;
  /** leaves: how many, their length (tile units) at the base and tip of the twig, angle off the twig (degrees) */
  n: number; len: [number, number]; ang: number;
  /** opposite pairs or alternate; whorls of three (oleander) */
  opp?: boolean; whorl?: number;
  /** extra twigs off the main one */
  side?: number;
  /** a flower head at the twig's end and at the side twigs' */
  head?: (T: Tile, r: R, x: number, y: number, a: number, s: number) => void; headSize?: number;
  /** flowers along the twig instead (bracts) */
  along?: (T: Tile, r: R, x: number, y: number, a: number, s: number) => void; alongN?: number;
}
/** a spray of small leaves on a twig rising from the tile's foot, drawn back to front: the leaves turned away first and
 *  darker, the ones facing out last */
function spray(T: Tile, S2: Spray, r: R) {
  const tw: [number, number, number, number, number, number, number][] = [];
  const x1 = r.r(0.38, 0.62), y1 = r.r(0.78, 0.9);
  tw.push([0.5, 0.0, r.r(0.42, 0.58), 0.45, x1, y1, 0.016]);
  for (let s = 0; s < (S2.side ?? 0); s++) {
    const t = r.r(0.25, 0.6), [bx, by] = qpt(t, ...tw[0].slice(0, 6) as [number, number, number, number, number, number]), sgn = s % 2 ? 1 : -1;
    tw.push([bx, by, bx + sgn * r.r(0.08, 0.16), by + r.r(0.1, 0.18), bx + sgn * r.r(0.14, 0.3), by + r.r(0.18, 0.36), 0.01]);
  }
  type Item = { z: number; draw: () => void };
  const items: Item[] = [];
  for (const [ti, t0] of tw.entries()) {
    const [ax, ay, cx, cy, bx, by, w0] = t0;
    items.push({ z: -1, draw: () => twig(T, ax, ay, cx, cy, bx, by, w0, w0 * 0.35, S2.twig) });
    const n = ti === 0 ? S2.n : Math.max(2, Math.round(S2.n * 0.45));
    for (let i = 0; i < n; i++) {
      const t = (S2.whorl || S2.opp ? Math.floor(i / (S2.whorl ?? 2)) / Math.ceil(n / (S2.whorl ?? 2)) : i / n) * 0.9 + 0.1 + r.r(-0.02, 0.02);
      const [x, y, a] = qpt(Math.min(0.98, t), ax, ay, cx, cy, bx, by);
      const k = S2.whorl ?? (S2.opp ? 2 : 1), j = i % k;
      const sgn = k === 1 ? (i % 2 ? 1 : -1) : k === 2 ? (j ? 1 : -1) : [-1, 1, 0.15][j];
      const len = (S2.len[0] + (S2.len[1] - S2.len[0]) * t) * r.r(0.85, 1.15) * (ti ? 0.85 : 1);
      const turn = r.r(0.35, 1), z = r.r(0, 1);
      const ang = a + sgn * (S2.ang * Math.PI / 180) * r.r(0.75, 1.2) + r.r(-0.15, 0.15);
      items.push({ z, draw: () => { T.set(new DOMMatrix().translate(x, y).rotate(0, 0, -ang * 180 / Math.PI).scale(len * turn / S2.aspect, len)); leaf(T, S2.leaf, 1, r, 0.62 + 0.38 * z); T.set(new DOMMatrix()); } });
    }
    if (S2.head) { const s = (S2.headSize ?? 0.12) * (ti ? 0.8 : 1), [hx, hy, ha] = qpt(1, ax, ay, cx, cy, bx, by); items.push({ z: 1.5, draw: () => S2.head!(T, r, hx, hy, ha, s) }); }
    if (S2.along && ti === 0) for (let i = 0; i < (S2.alongN ?? 3); i++) {
      const [hx, hy, ha] = qpt(r.r(0.35, 0.95), ax, ay, cx, cy, bx, by);
      items.push({ z: r.r(0.6, 1.4), draw: () => S2.along!(T, r, hx + r.r(-0.06, 0.06), hy, ha + r.r(-0.6, 0.6), r.r(0.08, 0.13)) });
    }
  }
  items.sort((a, b) => a.z - b.z);
  T.set(new DOMMatrix());
  for (const it of items) it.draw();
}

// ------------------------------------------------------------------------------------------------ flowers
/** petals round a centre (in tile space): count, length, width, cup; drawn as tinted petals */
function corolla(T: Tile, r: R, x: number, y: number, s: number, o: { n: number; len: number; wid: number; base: string; eye?: string; vein?: string; ruffle?: number; tint?: number; rot?: number; squash?: number; shape?: (t: number) => number }) {
  const rot = o.rot ?? r.r(0, 6.28), sq = o.squash ?? 1;
  for (let i = 0; i < o.n; i++) {
    const a = rot + (i / o.n) * 6.283;
    T.set(new DOMMatrix().translate(x, y).scale(1, sq).rotate(0, 0, -a * 180 / Math.PI).scale(s * o.wid, s * o.len));
    leaf(T, { shape: o.shape ?? SHAPE.obovate, base: o.eye ?? o.base, tip: o.base, gloss: 0.35, dome: 0.4, tint: o.tint ?? 1, wave: o.ruffle ? { n: 3, d: o.ruffle } : undefined,
      veins: o.vein ? { n: 5, ang: 12, c: o.vein, a: 0.35, w: 0.012, h: -6, reach: 0.9 } : undefined, heel: o.eye ? { to: 0.35, c: o.eye } : undefined }, 0.5, r, r.r(0.88, 1.02));
  }
  T.set(new DOMMatrix());
}
const dot = (T: Tile, x: number, y: number, rr: number, c: string, t = 0, h = 170) => { const p = new Path2D(); p.arc(x, y, rr, 0, 6.283); fill(T, p, { col: c, h, g: 60, t }); };

const hibiscusFlower = (T: Tile, r: R, x: number, y: number, s: number) => {
  corolla(T, r, x, y, s, { n: 5, len: 1, wid: 0.95, base: '#f2f0ee', eye: '#7a7070', vein: '#a8a0a0', ruffle: 0.06, squash: r.r(0.7, 1) });
  // the staminal column: out of the throat, pollen at its end
  const p = new Path2D(), a = r.r(-0.6, 0.6);
  p.moveTo(x, y); p.lineTo(x + Math.sin(a) * s * 0.9, y + Math.cos(a) * s * 0.9);
  fill(T, p, { col: '#d8d0cc', h: 200, t: 255 }, s * 0.05);
  for (let i = 0; i < 9; i++) dot(T, x + Math.sin(a) * s * r.r(0.65, 0.95) + r.r(-1, 1) * s * 0.06, y + Math.cos(a) * s * r.r(0.65, 0.95) + r.r(-1, 1) * s * 0.06, s * 0.03, '#e8c020', 0, 210);
};
const bractTrio = (T: Tile, r: R, x: number, y: number, a: number, s: number) => {
  for (let i = 0; i < 3; i++) {
    const b = a + (i - 1) * 0.9 + r.r(-0.2, 0.2);
    T.set(new DOMMatrix().translate(x, y).rotate(0, 0, -b * 180 / Math.PI).scale(s * 0.85, s));
    leaf(T, { shape: SHAPE.ovate, base: '#e8e4e6', tip: '#f4f2f2', gloss: 0.15, dome: 0.3, tint: 1, veins: { n: 5, ang: 35, c: '#b0a8ae', a: 0.5, w: 0.01, h: -8 }, mid: { c: '#c8c0c4', w: 0.03, h: 10 } }, 0.55, r, r.r(0.8, 1));
  }
  T.set(new DOMMatrix());
  for (let i = 0; i < 3; i++) dot(T, x + r.r(-0.3, 0.3) * s, y + r.r(0.1, 0.5) * s, s * 0.06, '#f4f0d8');
};
/** a domed head of small four- or five-petal florets (ixora, lantana): `ring` colours the inner florets */
const floretHead = (petals: number, ring?: string) => (T: Tile, r: R, x: number, y: number, _a: number, s: number) => {
  const n = 26;
  for (let i = 0; i < n; i++) {
    const rr = Math.sqrt(r.f()) * s, a = r.r(0, 6.28), fx = x + Math.cos(a) * rr, fy = y + s * 0.15 + Math.sin(a) * rr * 0.7;
    const inner = rr < s * 0.45;
    corolla(T, r, fx, fy, s * 0.24, { n: petals, len: 1, wid: 0.75, base: inner && ring ? ring : '#ece8e8', eye: inner && ring ? ring : '#c8c0c0', tint: inner && ring ? 0 : 1, squash: r.r(0.7, 1), shape: SHAPE.round });
    dot(T, fx, fy, s * 0.025, inner && ring ? '#a06010' : '#b0a0a0', inner && ring ? 0 : 255);
  }
};
const trumpet = (T: Tile, r: R, x: number, y: number, _a: number, s: number) => {
  corolla(T, r, x, y, s, { n: 5, len: 1, wid: 1.15, base: '#f2f0ec', eye: '#c8c0b0', vein: '#d0c8b8', ruffle: 0.03, squash: r.r(0.75, 1) });
  dot(T, x, y, s * 0.16, 'rgba(120,96,60,0.8)', 255, 90);
};
const pinwheel = (T: Tile, r: R, x: number, y: number, _a: number, s: number) => {
  for (let i = 0; i < 5; i++) {
    const fx = x + r.r(-1, 1) * s * 0.9, fy = y + r.r(-0.4, 1) * s * 0.9;
    corolla(T, r, fx, fy, s * 0.55, { n: 5, len: 1, wid: 0.9, base: '#f4eef0', eye: '#e8dce0', squash: r.r(0.7, 1), shape: SHAPE.obovate });
    dot(T, fx, fy, s * 0.06, '#f0e4e8', 255);
  }
};
const barbados = (T: Tile, r: R, x: number, y: number, a: number, s: number) => {
  for (let i = 0; i < 6; i++) {
    const t = i / 6, fx = x + Math.sin(a) * s * t * 1.6 + r.r(-0.3, 0.3) * s, fy = y + Math.cos(a) * s * t * 1.6 + r.r(-0.2, 0.2) * s;
    corolla(T, r, fx, fy, s * 0.45, { n: 5, len: 1, wid: 0.9, base: '#f0f0ec', eye: '#e0d8d0', ruffle: 0.12, squash: r.r(0.7, 1) });
    // the long stamens: red threads curving out
    for (let k = 0; k < 6; k++) {
      const p = new Path2D(), b = a + r.r(-0.9, 0.9), l = s * r.r(0.9, 1.4);
      p.moveTo(fx, fy); p.quadraticCurveTo(fx + Math.sin(b) * l * 0.6, fy + Math.cos(b) * l * 0.4, fx + Math.sin(b) * l, fy + Math.cos(b) * l * 0.9);
      fill(T, p, { col: '#e8e0dc', h: 160, t: 255 }, s * 0.02);
    }
  }
};
const heliconiaBracts = (T: Tile, r: R) => {
  // a hanging or upright zigzag of boat-shaped bracts on a red rachis: tinted bracts, yellow-green lips
  const n = 7;
  const p = new Path2D(); p.moveTo(0.5, 0.02); p.lineTo(0.5, 0.95);
  fill(T, p, { col: '#d8d0cc', h: 160, t: 255 }, 0.02);
  for (let i = 0; i < n; i++) {
    const y = 0.08 + (i / n) * 0.82, sgn = i % 2 ? 1 : -1, sz = 0.26 * (1 - i / n * 0.55);
    T.set(new DOMMatrix().translate(0.5, y).rotate(0, 0, sgn * -62).scale(sz * 0.42, sz * 1.15));
    leaf(T, { shape: SHAPE.lance, base: '#f0ece8', tip: '#f4f0ec', edge: '#e4e09a', margin: { c: '#c8d878', w: 0.18 }, gloss: 0.6, dome: 0.9, tint: 1, mid: { c: '#ffffff', w: 0.05, h: 20 } }, 0.5, r, 1);
  }
  T.set(new DOMMatrix());
};
const cannaFlower = (T: Tile, r: R) => {
  const p = new Path2D(); p.moveTo(0.5, 0); p.lineTo(0.5, 0.45);
  fill(T, p, { col: '#4a6a2a', h: 150, t: 0 }, 0.03);
  for (let i = 0; i < 4; i++) {
    const y = 0.45 + i * 0.12, x = 0.5 + r.r(-0.12, 0.12);
    for (let k = 0; k < 4; k++) {
      const a = r.r(-1.3, 1.3);
      T.set(new DOMMatrix().translate(x, y).rotate(0, 0, -a * 57.3).scale(0.11, r.r(0.2, 0.32)));
      leaf(T, { shape: SHAPE.obovate, base: '#f0e8e4', tip: '#f4eeec', gloss: 0.3, dome: 0.3, tint: 1, wave: { n: 2, d: 0.12 }, spots: r.f() < 0.4 ? { n: 6, c: '#a09090', r: 0.02, a: 0.5 } : undefined }, 0.6, r, r.r(0.8, 1));
    }
  }
  T.set(new DOMMatrix());
};
const crownFlowers = (T: Tile, r: R, x: number, y: number, _a: number, s: number) => {
  // calotropis: umbels of waxy five-lobed flowers, white with purple tips, a crown in the middle
  for (let i = 0; i < 7; i++) {
    const fx = x + r.r(-1, 1) * s, fy = y + r.r(-0.5, 1) * s * 0.8;
    corolla(T, r, fx, fy, s * 0.42, { n: 5, len: 1, wid: 0.95, base: '#9a6ab4', eye: '#f2eef4', tint: 0, squash: r.r(0.7, 1), shape: SHAPE.ovate });
    dot(T, fx, fy, s * 0.12, '#f0e8f0', 0, 210);
  }
};
const plume = (T: Tile, r: R, fluffy: boolean) => {
  // a grass's seed head: a stalk, branches of spikelets (guinea grass), or a dense fluffy spike (elephant grass)
  const p = new Path2D(); p.moveTo(0.5, 0); p.quadraticCurveTo(0.52, 0.5, 0.5 + r.r(-0.04, 0.04), 0.98);
  fill(T, p, { col: '#9a8a52', h: 150, t: 0 }, 0.012);
  if (fluffy) {
    for (let i = 0; i < 520; i++) {
      const t = r.r(0.45, 0.98), x = 0.5 + r.r(-1, 1) * 0.05 * Math.sin(Math.PI * (t - 0.45) / 0.55 * 0.9 + 0.1), q = new Path2D();
      const a = r.r(-0.5, 0.5);
      q.moveTo(x, t); q.lineTo(x + Math.sin(a) * 0.03, t + 0.03);
      fill(T, q, { col: css(mix(hex('#b8a06a'), hex('#8a6a4a'), r.f()), 0.8), h: 170, g: 20, t: 0 }, 0.004);
    }
  } else {
    for (let i = 0; i < 16; i++) {
      const t = 0.3 + i * 0.042, sgn = i % 2 ? 1 : -1, l = r.r(0.12, 0.28) * (1 - i / 22), b = new Path2D();
      b.moveTo(0.5, t); b.quadraticCurveTo(0.5 + sgn * l * 0.5, t + l * 0.5, 0.5 + sgn * l, t + l * 0.4);
      fill(T, b, { col: '#a48e58', h: 150, t: 0 }, 0.005);
      for (let k = 0; k < 9; k++) { const u = k / 9; dot(T, 0.5 + sgn * l * u, t + l * 0.45 * u + r.r(-0.006, 0.006), 0.007, css(mix(hex('#c0aa70'), hex('#8a5e4a'), r.f())), 0, 160); }
    }
  }
};

// ------------------------------------------------------------------------------------------------ fronds
/** a frond along the tile's middle: a rachis and pairs of leaflets out to both sides, shrinking to the tip */
function frond(T: Tile, r: R, o: { pairs: number; leaflet: Leaf; len: number; wid: number; ang: number; rachis: string; rw: number; start?: number; stiff?: number }) {
  const p = new Path2D(); p.moveTo(0.5, 0); p.lineTo(0.5, 0.995);
  for (let i = 0; i < o.pairs; i++) {
    const t = (o.start ?? 0.04) + (1 - (o.start ?? 0.04)) * (i + 0.5) / o.pairs;
    const size = Math.pow(Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.85)), 0.6) * (t > 0.92 ? (1 - t) / 0.08 : 1);
    for (const sgn of [1, -1]) {
      const l = o.len * size * r.r(0.9, 1.08), ang = (o.ang + r.r(-4, 4)) * sgn;
      T.set(new DOMMatrix().translate(0.5, t).rotate(0, 0, -ang).scale(o.wid * size, l));
      leaf(T, o.leaflet, 0.5, r, r.r(0.82, 1));
    }
  }
  T.set(new DOMMatrix());
  fill(T, p, { col: o.rachis, h: 175, g: 80, t: 0 }, o.rw);
}

// ------------------------------------------------------------------------------------------------ the tiles
interface TileDef { name: string; paint: (T: Tile, r: R) => void }
/** a single leaf filling its tile: `w` the widest half-width in tile space (0.5 fills it) */
const one = (name: string, aspect: number, L: Leaf, w = 0.48): TileDef => ({ name, paint: (T, r) => { T.set(new DOMMatrix().translate(0.5, 0.004).scale(1, 0.992)); leaf(T, { ...L, stretch: aspect * 2 * w }, w, r); } });

const G = { dark: '#1f3d17', mid: '#2f5a1f', fresh: '#4f8a2a', lime: '#9fb52a', olive: '#5d6e27' };
export const TILES: TileDef[] = [
  // ti plants (Cordyline fruticosa): maroon straps, a green-bronze heel, pink-red margins and streaks
  one('ti-red', 8, { shape: SHAPE.strap, base: '#5c1a33', tip: '#6e1f3c', heel: { to: 0.3, c: '#4a5426' }, margin: { c: '#b8325a', w: 0.1, soft: 1 }, mid: { c: '#3a0c1e', w: 0.03, h: -20 }, stripes: { n: 6, c: '#8e2a4a', w: 0.03, a: 0.5 }, veins: { n: 22, ang: 8, c: '#3a0c1e', a: 0.18, w: 0.004 }, gloss: 0.65, dome: 0.3 }),
  one('ti-red2', 7, { shape: SHAPE.strap, base: '#6a2c22', tip: '#5a1830', heel: { to: 0.45, c: '#3c5a22' }, margin: { c: '#d04060', w: 0.07 }, mid: { c: '#401018', w: 0.03, h: -20 }, mottle: { n: 30, c: ['#3c5a22', '#7a2a2a'], r: 0.03, a: 0.35 }, gloss: 0.6, dome: 0.3 }),
  one('ti-pink', 9, { shape: SHAPE.strap, base: '#4e1430', tip: '#5a1838', margin: { c: '#f04888', w: 0.22, soft: 0.8 }, stripes: { n: 9, c: '#f06898', w: 0.025, a: 0.75 }, mid: { c: '#2e0818', w: 0.03, h: -20 }, gloss: 0.65, dome: 0.3 }),
  // song of India (Dracaena reflexa 'Variegata'): narrow green blades with broad cream-yellow margins
  one('dracaena', 10, { shape: SHAPE.lance, base: '#3c6a1e', tip: '#356318', margin: { c: '#d6c443', w: 0.3, soft: 0.25 }, stripes: { n: 5, c: '#9cb43a', w: 0.03, a: 0.5 }, mid: { c: '#2c5016', w: 0.03, h: -18 }, gloss: 0.6, dome: 0.4 }),
  // corn plant (Dracaena fragrans 'Massangeana'): broad arching green leaves, a yellow-green band down the middle
  one('cornplant', 7, { shape: SHAPE.strap, base: '#2f5d1c', tip: '#2a5418', stripes: { n: 4, c: '#b8c04a', w: 0.12, a: 0.7, from: 0.05 }, mid: { c: '#c8cc5a', w: 0.05, h: -14 }, veins: { n: 24, ang: 6, c: '#24481a', a: 0.25, w: 0.003 }, gloss: 0.55, dome: 0.35 }),
  // croton (Codiaeum variegatum): thick glossy leaves, yellow veins and spots on green, red or yellow
  one('croton-green', 3.2, { shape: SHAPE.elliptic, base: '#24501a', tip: '#2a5a1c', mid: { c: '#e2c22a', w: 0.05, h: 10 }, veins: { n: 9, ang: 50, c: '#d8b828', a: 0.85, w: 0.012, h: 6 }, spots: { n: 26, c: '#e0c02a', r: 0.01, a: 0.85 }, edge: '#c8a828', gloss: 0.9, dome: 0.7, wave: { n: 2, d: 0.05 } }),
  one('croton-red', 3.2, { shape: SHAPE.elliptic, base: '#7a1612', tip: '#5a2416', heel: { to: 0.4, c: '#c8481a' }, mid: { c: '#e8a020', w: 0.05, h: 10 }, veins: { n: 9, ang: 50, c: '#e07a20', a: 0.8, w: 0.012, h: 6 }, mottle: { n: 22, c: ['#3a3a14', '#a02a14'], r: 0.05, a: 0.45 }, gloss: 0.9, dome: 0.7, wave: { n: 2, d: 0.05 } }),
  one('croton-yellow', 5, { shape: SHAPE.lance, base: '#c8a820', tip: '#5a6a1c', mid: { c: '#e8d040', w: 0.05, h: 10 }, veins: { n: 10, ang: 45, c: '#f0d848', a: 0.6, w: 0.01, h: 6 }, mottle: { n: 28, c: ['#3a5a1a', '#d07020'], r: 0.04, a: 0.5 }, gloss: 0.9, dome: 0.7, wave: { n: 3, d: 0.06 } }),
  // sword fern (Nephrolepis): a frond of oblong leaflets
  { name: 'fern', paint: (T, r) => frond(T, r, { pairs: 34, len: 0.42, wid: 0.09, ang: 72, rachis: '#4a5a22', rw: 0.012, leaflet: { shape: SHAPE.elliptic, base: '#4f8a28', tip: '#5d982e', mid: { c: '#3c6e1e', w: 0.06, h: -10 }, gloss: 0.4, dome: 0.4, teeth: { n: 5, d: 0.12 } } }) },
  // hibiscus: a spray of dark glossy toothed leaves, and its big flower on a tile of its own
  { name: 'hibiscus-spray', paint: (T, r) => spray(T, { leaf: { shape: SHAPE.ovate, base: '#2e5a1e', tip: '#386a24', mid: { c: '#4f7e32', w: 0.03, h: -12 }, veins: { n: 6, ang: 45, c: '#4a7a2e', a: 0.5, w: 0.008 }, teeth: { n: 9, d: 0.08 }, gloss: 0.85, dome: 0.7 }, aspect: 1.6, twig: '#4c3e2e', n: 9, len: [0.3, 0.2], ang: 52, side: 2 }, r) },
  { name: 'hibiscus-flower', paint: (T, r) => hibiscusFlower(T, r, 0.5, 0.5, 0.42) },
  // bougainvillea: dark leaves, and papery bracts in threes all along the shoot (the bracts tinted by tone)
  { name: 'bougain-spray', paint: (T, r) => spray(T, { leaf: { shape: SHAPE.ovate, base: '#2a4e1a', tip: '#325a1e', mid: { c: '#3a6224', w: 0.03, h: -10 }, gloss: 0.5, dome: 0.6 }, aspect: 1.5, twig: '#5a4a2e', n: 10, len: [0.18, 0.12], ang: 55, side: 2, along: bractTrio, alongN: 4, head: bractTrio, headSize: 0.13 }, r) },
  { name: 'bougain-bracts', paint: (T, r) => { for (let i = 0; i < 9; i++) bractTrio(T, r, r.r(0.2, 0.8), r.r(0.15, 0.8), r.r(-1, 1), r.r(0.13, 0.19)); } },
  // ixora: small leathery leaves in pairs, round heads of four-petal florets (tinted)
  { name: 'ixora-spray', paint: (T, r) => spray(T, { leaf: { shape: SHAPE.obovate, base: '#1e3e18', tip: '#264a1a', mid: { c: '#3a5e24', w: 0.035, h: -12 }, veins: { n: 6, ang: 55, c: '#2e5420', a: 0.4, w: 0.007 }, gloss: 0.8, dome: 0.6 }, aspect: 2.4, twig: '#4a3a2a', n: 10, len: [0.24, 0.18], ang: 50, opp: true, side: 1, head: floretHead(4), headSize: 0.17 }, r) },
  // the round-leaf shrub (Kobina's picture 4; pittosporum / clusia): obovate glossy leaves in rosettes, a few yellowing
  { name: 'roundleaf-spray', paint: (T, r) => spray(T, { leaf: { shape: SHAPE.obovate, base: '#33661e', tip: '#3c7224', mid: { c: '#7a9a3a', w: 0.03, h: 8 }, veins: { n: 5, ang: 50, c: '#4a7a2a', a: 0.3, w: 0.007 }, gloss: 0.85, dome: 0.75, mottle: { n: 3, c: ['#c4ac2c'], r: 0.2, a: 0.25 } }, aspect: 1.35, twig: '#7a7468', n: 12, len: [0.24, 0.3], ang: 48, side: 2 }, r) },
  // golden duranta: dense small lime-gold leaves, a few teeth at the tip
  { name: 'duranta-spray', paint: (T, r) => spray(T, { leaf: { shape: SHAPE.obovate, base: '#8aa024', tip: '#b8c030', mid: { c: '#9cb02c', w: 0.03, h: -8 }, teeth: { n: 4, d: 0.1 }, gloss: 0.55, dome: 0.6 }, aspect: 1.9, twig: '#6a5a3a', n: 16, len: [0.14, 0.1], ang: 50, opp: true, side: 3 }, r) },
  // copperleaf (Acalypha wilkesiana): broad toothed leaves, bronze-red mottled with copper and pink edges
  { name: 'copperleaf-spray', paint: (T, r) => spray(T, { leaf: { shape: SHAPE.ovate, base: '#6e2014', tip: '#7c2a18', mottle: { n: 30, c: ['#a83a20', '#4a3a16', '#c05a2a'], r: 0.06, a: 0.5 }, edge: '#d05a78', mid: { c: '#4a1610', w: 0.03, h: -12 }, veins: { n: 6, ang: 45, c: '#4a1610', a: 0.45, w: 0.008 }, teeth: { n: 12, d: 0.07 }, gloss: 0.5, dome: 0.7 }, aspect: 1.5, twig: '#6a3a26', n: 7, len: [0.4, 0.3], ang: 55, side: 1 }, r) },
  // plantain: a paddle with a pale midrib and fine square veins, torn here and there, browning edges; and a dead leaf
  one('plantain', 2.6, { shape: SHAPE.paddle, base: '#3f7f22', tip: '#4c8c2a', mid: { c: '#b4c46a', w: 0.035, h: 30 }, parallel: { n: 70, c: '#2f6a1a', a: 0.35 }, mottle: { n: 14, c: ['#58962f', '#3a7420'], r: 0.06, a: 0.3 }, scorch: { c: '#7a5a2a', w: 0.02 }, tears: 7, gloss: 0.45, dome: 0.25 }),
  one('plantain-dry', 2.6, { shape: SHAPE.paddle, base: '#7a5f34', tip: '#8c6e3e', mid: { c: '#a88a52', w: 0.035, h: 30 }, parallel: { n: 60, c: '#5a4426', a: 0.5 }, mottle: { n: 30, c: ['#5a4426', '#9a7a48'], r: 0.05, a: 0.5 }, tears: 22, gloss: 0.1, dome: 0.15 }),
  // cassava: a palmate leaf of five to seven narrow lobes, pale midribs, a red stalk end
  { name: 'cassava', paint: (T, r) => {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * 25 + r.r(-4, 4), l = 0.62 * (1 - Math.abs(i - (n - 1) / 2) * 0.12);
      T.set(new DOMMatrix().translate(0.5, 0.04).rotate(0, 0, -a).scale(0.09, l));
      leaf(T, { shape: SHAPE.lance, base: '#2a5a1c', tip: '#336422', mid: { c: '#a8b878', w: 0.06, h: 20 }, veins: { n: 10, ang: 60, c: '#24501a', a: 0.4, w: 0.012 }, gloss: 0.45, dome: 0.5 }, 0.5, r, r.r(0.88, 1));
    }
    T.set(new DOMMatrix()); dot(T, 0.5, 0.06, 0.025, '#9a2a2a');
  } },
  // cocoyam (Xanthosoma): an arrow-heart leaf, its veins from where the stalk meets it
  { name: 'cocoyam', paint: (T, r) => heart(T, r, { base: '#3a6a22', tip: '#447a28', vein: '#9ab456', lobes: 0.42, gloss: 0.5 }) },
  // caladium: a thin heart leaf, a pink (tinted) heart, white veins, green margins
  { name: 'caladium', paint: (T, r) => heart(T, r, { base: '#3a7a2a', tip: '#4a8a32', vein: '#f0ecec', lobes: 0.3, gloss: 0.3, centre: true }) },
  // snake plant (Sansevieria trifasciata 'Laurentii'): stiff swords banded grey-green on dark, yellow edges
  one('snake', 8, { shape: SHAPE.sword, base: '#21401b', tip: '#26461e', bands: { n: 18, c: '#7a9a62', a: 0.55 }, margin: { c: '#d0bc40', w: 0.13 }, gloss: 0.55, dome: 0.5 }),
  // agave (Agave americana 'Marginata'): thick grey-blue leaves, gold margins, small teeth, a dark spine
  one('agave', 6, { shape: SHAPE.sword, base: '#5e7e74', tip: '#6a887c', margin: { c: '#d8c050', w: 0.16, soft: 0.3 }, teeth: { n: 14, d: 0.06 }, mottle: { n: 12, c: ['#7a9a8c'], r: 0.06, a: 0.25 }, dry: { from: 0.94, c: '#3a2a1a' }, gloss: 0.3, dome: 0.85 }),
  // grass blades: guinea grass (olive, drying tips, a pale midrib), elephant grass (broad, a white midrib)
  one('guinea-blade', 40, { shape: SHAPE.blade, base: '#5f7428', tip: '#768a36', mid: { c: '#a4b064', w: 0.08, h: 10 }, stripes: { n: 4, c: '#4c6020', w: 0.06, a: 0.4 }, dry: { from: 0.72, c: '#a68c58' }, gloss: 0.3, dome: 0.2 }),
  one('elephant-blade', 25, { shape: SHAPE.blade, base: '#4a7224', tip: '#5a822c', mid: { c: '#dcdcb8', w: 0.09, h: 14 }, stripes: { n: 6, c: '#3c6020', w: 0.05, a: 0.35 }, dry: { from: 0.86, c: '#9a8250' }, scorch: { c: '#8a7a4a', w: 0.02 }, gloss: 0.35, dome: 0.25 }),
  { name: 'guinea-plume', paint: (T, r) => plume(T, r, false) },
  { name: 'elephant-plume', paint: (T, r) => plume(T, r, true) },
  // allamanda: whorls of glossy leaves, golden trumpets (tinted)
  { name: 'allamanda-spray', paint: (T, r) => spray(T, { leaf: { shape: SHAPE.lance, base: '#24501a', tip: '#2e5c20', mid: { c: '#6a8a3a', w: 0.03, h: -10 }, veins: { n: 9, ang: 55, c: '#3a6a26', a: 0.35, w: 0.007 }, gloss: 0.85, dome: 0.6 }, aspect: 3, twig: '#5a5a32', n: 12, len: [0.34, 0.26], ang: 55, whorl: 3, side: 1, head: trumpet, headSize: 0.15 }, r) },
  // oleander: narrow dark leaves in threes, pinwheel flowers in clusters (tinted)
  { name: 'oleander-spray', paint: (T, r) => spray(T, { leaf: { shape: SHAPE.lance, base: '#2c4a26', tip: '#33522c', mid: { c: '#c8ccaa', w: 0.05, h: 14 }, veins: { n: 22, ang: 80, c: '#3c5a32', a: 0.3, w: 0.004 }, gloss: 0.6, dome: 0.5 }, aspect: 7, twig: '#5a5a3a', n: 15, len: [0.46, 0.36], ang: 30, whorl: 3, head: pinwheel, headSize: 0.15 }, r) },
  // pride of Barbados (Caesalpinia pulcherrima): feathery twice-divided leaves, and its flame flowers on a tile of their own
  { name: 'barbados-leaf', paint: (T, r) => {
    const p = new Path2D(); p.moveTo(0.5, 0); p.lineTo(0.5, 0.97);
    for (let i = 0; i < 6; i++) {
      const t = 0.1 + i * 0.15;
      for (const sgn of [1, -1]) {
        T.set(new DOMMatrix().translate(0.5, t).rotate(0, 0, -sgn * 58));
        frondAt(T, r, { pairs: 10, len: 0.07, wid: 0.022, ang: 66, rachis: '#4a6a2a', scale: 0.38 });
      }
    }
    T.set(new DOMMatrix()); fill(T, p, { col: '#4a6a2a', h: 160, t: 0 }, 0.01);
  } },
  { name: 'barbados-flowers', paint: (T, r) => barbados(T, r, 0.45, 0.25, 0.1, 0.22) },
  // lantana: rough small leaves in pairs, flat heads of florets, yellow in the middle, tinted outside
  { name: 'lantana-spray', paint: (T, r) => spray(T, { leaf: { shape: SHAPE.ovate, base: '#2e5420', tip: '#36602a', mid: { c: '#2a4a1c', w: 0.03, h: -12 }, veins: { n: 6, ang: 50, c: '#24421a', a: 0.6, w: 0.01, h: -16 }, teeth: { n: 10, d: 0.1 }, gloss: 0.15, dome: 0.8 }, aspect: 1.6, twig: '#5a4a32', n: 10, len: [0.22, 0.16], ang: 50, opp: true, side: 2, head: floretHead(4, '#f0b818'), headSize: 0.12 }, r) },
  // heliconia: a banana-like paddle leaf, and the bracts (tinted)
  one('heliconia', 3, { shape: SHAPE.paddle, base: '#2e6a22', tip: '#3a7a28', mid: { c: '#c8b860', w: 0.04, h: 24 }, parallel: { n: 45, c: '#24581a', a: 0.35 }, scorch: { c: '#7a5a2a', w: 0.012 }, tears: 2, gloss: 0.6, dome: 0.3 }),
  { name: 'heliconia-bracts', paint: (T, r) => heliconiaBracts(T, r) },
  // canna: broad leaves with fine pinnate-parallel veins, green or bronze; flowers tinted
  one('canna', 2.4, { shape: SHAPE.elliptic, base: '#3a6e2a', tip: '#447a2e', mid: { c: '#7a9a4a', w: 0.03, h: 20 }, veins: { n: 30, ang: 30, c: '#2c5a20', a: 0.35, w: 0.004, reach: 1 }, edge: '#6a3a3a', gloss: 0.4, dome: 0.4 }),
  one('canna-bronze', 2.4, { shape: SHAPE.elliptic, base: '#4a2a26', tip: '#563228', mid: { c: '#8a4a3a', w: 0.03, h: 20 }, veins: { n: 30, ang: 30, c: '#3a1a18', a: 0.4, w: 0.004, reach: 1 }, stripes: { n: 8, c: '#6a4a2a', w: 0.02, a: 0.4 }, gloss: 0.45, dome: 0.4 }),
  { name: 'canna-flower', paint: (T, r) => cannaFlower(T, r) },
  // areca palm (Dypsis lutescens): a frond of many soft narrow leaflets on a yellow rachis
  { name: 'areca', paint: (T, r) => frond(T, r, { pairs: 40, len: 0.5, wid: 0.035, ang: 42, rachis: '#b8a840', rw: 0.012, start: 0.1, leaflet: { shape: SHAPE.lance, base: '#4e8a2c', tip: '#5a9632', mid: { c: '#8aa848', w: 0.06, h: 14 }, gloss: 0.55, dome: 0.3 } }) },
  // sago palm (Cycas revoluta): stiff, narrow, dark glossy leaflets, close together
  { name: 'sago', paint: (T, r) => frond(T, r, { pairs: 52, len: 0.44, wid: 0.022, ang: 58, rachis: '#4a5a2a', rw: 0.016, start: 0.12, leaflet: { shape: SHAPE.lance, base: '#3a6a28', tip: '#44762c', mid: { c: '#6a8a3a', w: 0.1, h: 20 }, gloss: 0.95, dome: 0.6 } }) },
  // Siam weed (Chromolaena odorata): soft triangular toothed leaves in pairs, three veins from the base
  { name: 'siam-spray', paint: (T, r) => spray(T, { leaf: { shape: SHAPE.ovate, base: '#3d6e24', tip: '#477a2a', mid: { c: '#5a8a34', w: 0.03, h: -10 }, veins: { n: 2, ang: 28, c: '#5a8a34', a: 0.5, w: 0.012, from: 0.02, to: 0.12, reach: 0.95 }, teeth: { n: 7, d: 0.12 }, gloss: 0.2, dome: 0.6 }, aspect: 1.5, twig: '#6a6a3a', n: 10, len: [0.3, 0.2], ang: 60, opp: true, side: 2 }, r) },
  // calotropis (Sodom apple): broad grey-green waxy leaves in pairs, pale veins; white-purple flower umbels
  { name: 'calotropis-spray', paint: (T, r) => spray(T, { leaf: { shape: SHAPE.obovate, base: '#7a9078', tip: '#86a084', mid: { c: '#d8e0d0', w: 0.04, h: 14 }, veins: { n: 7, ang: 60, c: '#c8d4c0', a: 0.55, w: 0.01, h: 6 }, gloss: 0.25, dome: 0.8 }, aspect: 1.5, twig: '#a0a690', n: 6, len: [0.4, 0.34], ang: 60, opp: true, head: crownFlowers, headSize: 0.13 }, r) },
  // monstera (Monstera deliciosa): a big glossy heart leaf, split from the margin towards the midrib, holes along it
  { name: 'monstera', paint: (T, r) => monstera(T, r) },
  // a banana's bunch, hanging from the crown: hands of green fingers curving up, the bare stalk, the purple bud
  { name: 'banana-bunch', paint: (T, r) => bananaBunch(T, r) },
  // stems: woody bark, a cane with leaf-scar rings (ti, dracaena), a plantain's green blotched sheaths, a green stalk
  { name: 'bark', paint: (T, r) => stemTile(T, r, '#5a4a38', '#3a2e22', 'furrows') },
  { name: 'cane', paint: (T, r) => stemTile(T, r, '#8a7a5a', '#5a4a36', 'rings') },
  { name: 'sheath', paint: (T, r) => stemTile(T, r, '#5e7e30', '#3a4a1e', 'blotches') },
  { name: 'stalk', paint: (T, r) => stemTile(T, r, '#5a7a2c', '#44622a', 'streaks') },
];

/** a frond drawn at the current transform (for compound leaves), not filling the tile */
function frondAt(T: Tile, r: R, o: { pairs: number; len: number; wid: number; ang: number; rachis: string; scale: number }) {
  const m = T.col.getTransform(), base = new DOMMatrix([S, 0, 0, -S, 0, S]).inverse().multiply(m);
  for (let i = 0; i < o.pairs; i++) {
    const t = (i + 0.5) / o.pairs * o.scale;
    for (const sgn of [1, -1]) {
      T.set(base.translate(0, t).rotate(0, 0, -sgn * o.ang).scale(o.wid, o.len));
      leaf(T, { shape: SHAPE.elliptic, base: '#3a6e24', tip: '#447a2a', mid: { c: '#5a8a3a', w: 0.06, h: -8 }, gloss: 0.4, dome: 0.4 }, 0.5, r, r.r(0.82, 1));
    }
  }
  T.set(base);
  const p = new Path2D(); p.moveTo(0, 0); p.lineTo(0, o.scale);
  fill(T, p, { col: o.rachis, h: 160, t: 0 }, 0.006);
}

/** a heart or arrow leaf with its veins from the stalk's point (cocoyam, caladium); `centre`: a tinted heart */
function heart(T: Tile, r: R, o: { base: string; tip: string; vein: string; lobes: number; gloss: number; centre?: boolean }) {
  // the stalk meets the leaf at (0.5, py): the tip up, two lobes down either side
  const py = 0.3, p = new Path2D(), n = 64, pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI, s = Math.sin(a), c = Math.cos(a);
    // up: the tip (long); down: two rounded lobes with a notch between
    const up = Math.max(0, c), down = Math.max(0, -c);
    const rad = 0.68 * Math.pow(up, 1.6) + 0.27 * (1 - up) + o.lobes * Math.pow(down, 0.7) * Math.pow(Math.abs(s), 0.35) - 0.25 * Math.pow(down, 8);
    pts.push([0.5 + s * rad * 0.62, py + c * rad]);
  }
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  fill(T, p, { h: 120, g: o.gloss * 255, t: 0 });
  const inner = new Path2D(); inner.addPath(p, new DOMMatrix().translate(0.5, py).scale(0.55).translate(-0.5, -py));
  fill(T, inner, { h: 175, blur: 6 });
  within(T, p, () => {
    const g = T.col.createLinearGradient(0, 0, 0, 1);
    g.addColorStop(0, o.base); g.addColorStop(1, o.tip);
    fill(T, p, { col: g });
    for (let i = 0; i < 20; i++) { const e = new Path2D(); e.ellipse(r.r(0.1, 0.9), r.r(0, 1), r.r(0.02, 0.06), r.r(0.02, 0.06), 0, 0, 6.283); fill(T, e, { col: css(mix(hex(o.base), hex(o.tip), r.f()), 0.4) }); }
    if (o.centre) {
      const c = new Path2D(); c.addPath(p, new DOMMatrix().translate(0.5, py).scale(0.62).translate(-0.5, -py));
      fill(T, c, { col: '#ece6e6', t: 255, blur: 3 });
      for (let i = 0; i < 40; i++) { const e = new Path2D(); e.ellipse(0.5 + r.r(-0.3, 0.3), py + r.r(-0.2, 0.5), 0.012, 0.012, 0, 0, 6.283); fill(T, e, { col: 'rgba(240,236,236,0.9)', t: 255 }); }
    }
    // main veins: to the tip, to each lobe; laterals off the tip vein
    const vein = (x1: number, y1: number, cx: number, cy: number, w: number) => { const v = new Path2D(); v.moveTo(0.5, py); v.quadraticCurveTo(cx, cy, x1, y1); fill(T, v, { col: css(hex(o.vein), 0.85), h: 150, g: o.gloss * 150 }, w); };
    vein(0.5, 0.98, 0.5, 0.6, 0.014);
    vein(0.2, 0.02, 0.36, 0.2, 0.01); vein(0.8, 0.02, 0.64, 0.2, 0.01);
    for (let i = 0; i < 6; i++) {
      const t = py + 0.06 + i * 0.1;
      for (const sgn of [1, -1]) { const v = new Path2D(); v.moveTo(0.5, t); v.quadraticCurveTo(0.5 + sgn * 0.14, t + 0.04, 0.5 + sgn * 0.3 * (1 - i * 0.12), t + 0.14); fill(T, v, { col: css(hex(o.vein), 0.6), h: 140 }, 0.005); }
    }
    fill(T, p, { col: css(mul(hex(o.base), 0.7), 0.6) }, 0.008);
  });
}

/** monstera: the heart leaf, then its splits and holes cut out of every plane */
function monstera(T: Tile, r: R) {
  heart(T, r, { base: '#1f4c1a', tip: '#285a1e', vein: '#4e8030', lobes: 0.4, gloss: 0.85 });
  const py = 0.3, cut = (p: Path2D) => fill(T, p, { col: '#000', h: 0, g: 0, t: 0, op: 'destination-out' });
  for (const sgn of [1, -1]) for (let i = 0; i < 8; i++) {
    const y0 = py + 0.02 + i * 0.075, a = (r.r(52, 70) + i * 2) * Math.PI / 180, dx = sgn * Math.sin(a), dy = Math.cos(a);
    // a split from beyond the margin to a hand's width from the midrib, widening outwards
    const i0 = r.r(0.1, 0.15), w0 = 0.007, w1 = r.r(0.03, 0.045), p = new Path2D();
    const ax = 0.5 + dx * i0, ay = y0 + dy * i0, bx = 0.5 + dx * 0.75, by = y0 + dy * 0.75;
    p.moveTo(ax - dy * w0, ay + dx * w0); p.lineTo(bx - dy * w1, by + dx * w1); p.lineTo(bx + dy * w1, by - dx * w1); p.lineTo(ax + dy * w0, ay - dx * w0); p.closePath();
    if (r.f() < 0.85) cut(p);
    // a hole nearer the midrib, between the splits
    if (r.f() < 0.7) { const e = new Path2D(); e.ellipse(0.5 + dx * 0.075, y0 + 0.035 + dy * 0.075, 0.018, 0.009, Math.atan2(dy, dx), 0, 6.283); cut(e); }
  }
}

/** a banana bunch hanging from the tile's foot: hands of fingers round the stalk, curving back up, then the bare stalk
 *  and the purple bud with a bract lifting off it */
function bananaBunch(T: Tile, r: R) {
  const stalk = new Path2D(); stalk.moveTo(0.5, 0); stalk.quadraticCurveTo(0.52, 0.5, 0.5, 0.8);
  fill(T, stalk, { col: '#5a6a2a', h: 160, g: 60, t: 0 }, 0.035);
  for (let hnd = 7; hnd >= 0; hnd--) {
    const y = 0.08 + hnd * 0.055, n = 9 - Math.floor(hnd / 3), w = 0.3 - hnd * 0.018;
    for (let f = 0; f < n; f++) {
      const u = (f / (n - 1)) * 2 - 1, x = 0.5 + u * w, p = new Path2D();
      // a finger: from the stalk out and back up (towards the crown, the tile's foot), fatter in the middle
      const tipx = x + u * 0.04, tipy = y - r.r(0.07, 0.1), cx = x + u * 0.07, cy = y + 0.03;
      p.moveTo(0.5 + u * 0.03, y + 0.02); p.quadraticCurveTo(cx, cy, tipx, tipy);
      const shade = 0.75 + 0.25 * (1 - Math.abs(u)) * (r.r(0.85, 1));
      fill(T, p, { col: css(mul(hex(r.f() < 0.15 ? '#a8b03a' : '#6e922a'), shade)), h: 175, g: 120, t: 0 }, 0.034);
      dot(T, tipx, tipy, 0.007, '#3a2a1a', 0, 120);
    }
  }
  // the bud: a long purple-maroon teardrop of overlapping bracts
  T.set(new DOMMatrix().translate(0.5, 0.78));
  leaf(T, { shape: SHAPE.ovate, base: '#5a1830', tip: '#3e1226', veins: { n: 6, ang: 70, c: '#8a3a5a', a: 0.6, w: 0.012, h: 10 }, gloss: 0.6, dome: 0.9 }, 0.09, r);
  T.set(new DOMMatrix().translate(0.53, 0.8).rotate(0, 0, -35).scale(0.5, 0.12));
  leaf(T, { shape: SHAPE.ovate, base: '#6a2440', tip: '#7a3050', gloss: 0.5, dome: 0.4 }, 0.5, r);
  T.set(new DOMMatrix());
}

/** a stem's skin, wrapped round a tube: u round it, v up it */
function stemTile(T: Tile, r: R, c: string, d: string, kind: 'furrows' | 'rings' | 'blotches' | 'streaks') {
  T.set(new DOMMatrix());
  const all = new Path2D(); all.rect(-0.1, -0.1, 1.2, 1.2);
  fill(T, all, { col: c, h: 128, g: kind === 'blotches' ? 120 : 50, t: 0 });
  for (let i = 0; i < 400; i++) { const e = new Path2D(); e.ellipse(r.f(), r.f(), r.r(0.005, 0.02), r.r(0.01, 0.05), 0, 0, 6.283); fill(T, e, { col: css(mix(hex(c), hex(d), r.f()), 0.25) }); }
  if (kind === 'furrows') for (let i = 0; i < 26; i++) { const x = r.f(), p = new Path2D(); p.moveTo(x, 0); for (let k = 1; k <= 10; k++) p.lineTo(x + r.r(-0.02, 0.02), k / 10); fill(T, p, { col: css(hex(d), 0.7), h: 80 }, r.r(0.006, 0.016)); }
  if (kind === 'rings') for (let i = 0; i < 9; i++) { const y = (i + r.r(0.3, 0.7)) / 9, p = new Path2D(); p.moveTo(-0.1, y); p.lineTo(1.1, y + r.r(-0.02, 0.02)); fill(T, p, { col: css(hex(d), 0.8), h: 90 }, r.r(0.01, 0.02)); fill(T, p, { col: 'rgba(200,190,160,0.4)', h: 170 }, 0.006); }
  if (kind === 'blotches') for (let i = 0; i < 30; i++) { const e = new Path2D(); e.ellipse(r.f(), r.f(), r.r(0.03, 0.09), r.r(0.04, 0.12), 0, 0, 6.283); fill(T, e, { col: css(hex('#3a3220'), 0.5) }); }
  if (kind === 'streaks') for (let i = 0; i < 40; i++) { const x = r.f(), p = new Path2D(); p.moveTo(x, 0); p.lineTo(x, 1); fill(T, p, { col: css(hex(d), 0.4), h: 140 }, 0.004); }
}

// ------------------------------------------------------------------------------------------------ out
/** the transparent pixels take their neighbours' colour, so the mipmaps do not darken the outlines */
function bleed(img: ImageData) {
  const { data: d, width: w, height: h } = img;
  let front = [] as number[];
  for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 8) front.push(i);
  const done = new Uint8Array(w * h);
  for (const i of front) done[i] = 1;
  for (let pass = 0; pass < 24 && front.length; pass++) {
    const next: number[] = [];
    for (const i of front) {
      const x = i % w, y = (i / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X;
        if (done[j]) continue;
        done[j] = 1;
        d[j * 4] = d[i * 4]; d[j * 4 + 1] = d[i * 4 + 1]; d[j * 4 + 2] = d[i * 4 + 2];
        next.push(j);
      }
    }
    front = next;
  }
}

/** paint every tile; returns the two strips' canvases and the layer names */
export function paintAll(seed = 7): { col: HTMLCanvasElement; nrm: HTMLCanvasElement; names: string[] } {
  const n = TILES.length, N = S / 2;
  const col = document.createElement('canvas'); col.width = S; col.height = S * n;
  const nrm = document.createElement('canvas'); nrm.width = N; nrm.height = N * n;
  const cc = col.getContext('2d')!, nc = nrm.getContext('2d')!;
  TILES.forEach((def, li) => {
    const T = new Tile(), r = rng(seed * 7919 + li * 104729);
    T.set(new DOMMatrix());
    def.paint(T, r);
    // fine grain in the colour: a leaf is never one flat colour at the pixel
    const ci = T.col.getImageData(0, 0, S, S), hi = T.h.getImageData(0, 0, S, S), gi = T.g.getImageData(0, 0, S, S), ti = T.t.getImageData(0, 0, S, S);
    for (let i = 0; i < S * S; i++) {
      if (ci.data[i * 4 + 3] < 8) continue;
      const k = 1 + (r.f() - 0.5) * 0.08;
      for (let c = 0; c < 3; c++) ci.data[i * 4 + c] = Math.min(255, ci.data[i * 4 + c] * k);
    }
    bleed(ci);
    cc.putImageData(ci, 0, li * S);
    // normals from the height (Sobel), gloss, the tint flag; flat where there is no leaf
    const nm = new ImageData(S, S), H = (x: number, y: number) => hi.data[(Math.min(S - 1, Math.max(0, y)) * S + Math.min(S - 1, Math.max(0, x))) * 4] / 255;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, a = ci.data[i * 4 + 3] > 8;
      const dx = a ? (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1)) : 0;
      const dy = a ? (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1)) : 0;
      // (tile y runs down the image, up the leaf: the image's dy is the leaf's -dy)
      const k = 2.2, nx = -dx * k, ny = dy * k, l = Math.hypot(nx, ny, 1);
      nm.data[i * 4] = Math.round((nx / l * 0.5 + 0.5) * 255);
      nm.data[i * 4 + 1] = Math.round((ny / l * 0.5 + 0.5) * 255);
      nm.data[i * 4 + 2] = gi.data[i * 4];
      nm.data[i * 4 + 3] = ti.data[i * 4] > 127 ? 128 : 255;
    }
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = S;
    tmp.getContext('2d')!.putImageData(nm, 0, 0);
    nc.imageSmoothingQuality = 'high';
    nc.drawImage(tmp, 0, 0, S, S, 0, li * N, N, N);
  });
  return { col, nrm, names: TILES.map((t) => t.name) };
}

// the page: paint, show a contact sheet, and hand the strips to tools/veg/shrubtex.mjs
const out = paintAll();
const sheet = document.getElementById('sheet');
if (sheet) {
  const cols = 10, cs = 128;
  const cv = document.createElement('canvas'); cv.width = cols * cs; cv.height = Math.ceil(out.names.length / cols) * (cs + 14);
  const c = cv.getContext('2d')!;
  c.fillStyle = '#8a9a8a'; c.fillRect(0, 0, cv.width, cv.height);
  out.names.forEach((nm, i) => {
    const x = (i % cols) * cs, y = Math.floor(i / cols) * (cs + 14);
    c.drawImage(out.col, 0, i * S, S, S, x, y, cs, cs);
    c.fillStyle = '#102010'; c.font = '10px system-ui'; c.fillText(`${i} ${nm}`, x + 3, y + cs + 11);
  });
  sheet.appendChild(cv);
  (window as unknown as { __sheet: string }).__sheet = cv.toDataURL('image/png');
}
(window as unknown as { __tex: unknown }).__tex = { col: out.col.toDataURL('image/webp', 0.9), nrm: out.nrm.toDataURL('image/webp', 0.92), names: out.names, size: S };
