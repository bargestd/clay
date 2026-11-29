/**
 * Bakes the strand atlas: rasterizes every strip of src/hair/atlas.ts as a lock
 * of individual anti-aliased strands and writes
 *   public/textures/hair_mask.png   R alpha, G root-to-tip, B strand ID
 *   public/textures/hair_flow.png   RG strand direction, B ambient occlusion
 *   docs/atlas-preview.png          a coloured preview for the README
 *
 *   npx tsx scripts/bake-atlas.ts [size=2048]
 */
import { mkdirSync } from 'node:fs';
import { atlasStrips, ATLAS_REFERENCE_SIZE, type StripRect } from '../src/hair/atlas';
import { Random } from '../src/math/random';
import { noise3 } from '../src/math/noise';
import { writePng } from './lib/png';

const SIZE = Number(process.argv[2] ?? 2048);
const K = SIZE / ATLAS_REFERENCE_SIZE;
const N = SIZE * SIZE;

const alpha = new Float32Array(N);
const zbuf = new Float32Array(N).fill(Infinity);
const root = new Float32Array(N);
const sid = new Float32Array(N);
const flowX = new Float32Array(N);
const flowY = new Float32Array(N);
const density = new Float32Array(N);
const owner = new Int32Array(N).fill(-1); // strip that wrote a pixel, for dilation
// Per-strand coverage bookkeeping so a strand's own overlapping segments don't double up.
// Extra shade per pixel (the hollows of a matted loc).
const shadeScale = new Float32Array(N).fill(1);
const lastStrand = new Int32Array(N).fill(-1);
const alphaBefore = new Float32Array(N);
const strandCov = new Float32Array(N);

let strandCounter = 0;

interface Pt { x: number; y: number; w: number; s: number; z: number }

function rasterizeStrand(pts: Pt[], opacity: number, id01: number, strip: number, clip: [number, number, number, number], unsigned = false) {
  const strand = strandCounter++;
  const [cx0, cy0, cx1, cy1] = clip;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const r = Math.max(a.w, b.w) * 0.5 + 1.5;
    const x0 = Math.max(cx0, Math.floor(Math.min(a.x, b.x) - r));
    const x1 = Math.min(cx1, Math.ceil(Math.max(a.x, b.x) + r));
    const y0 = Math.max(cy0, Math.floor(Math.min(a.y, b.y) - r));
    const y1 = Math.min(cy1, Math.ceil(Math.max(a.y, b.y) + r));
    const bx = b.x - a.x, by = b.y - a.y;
    const len2 = bx * bx + by * by || 1e-6;
    const len = Math.sqrt(len2);
    // A hair has no front or back: where asked, its direction is stored pointing down the strip.
    const flip = unsigned && by < 0 ? -1 : 1;
    const dirX = (bx / len) * flip, dirY = (by / len) * flip;
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const qx = px + 0.5 - a.x, qy = py + 0.5 - a.y;
        let t = (qx * bx + qy * by) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = qx - bx * t, dy = qy - by * t;
        const d = Math.sqrt(dx * dx + dy * dy);
        const w = a.w + (b.w - a.w) * t;
        // Box-filtered coverage of a line of width w; thin lines fade instead of breaking up.
        const cov = w >= 1 ? Math.min(1, Math.max(0, w * 0.5 + 0.5 - d)) : Math.min(1, Math.max(0, 1 - d)) * w;
        if (cov <= 0) continue;
        const p = py * SIZE + px;
        if (lastStrand[p] !== strand) {
          lastStrand[p] = strand;
          alphaBefore[p] = alpha[p];
          strandCov[p] = 0;
        }
        const c = cov * opacity;
        if (c > strandCov[p]) {
          density[p] += c - strandCov[p];
          strandCov[p] = c;
          alpha[p] = 1 - (1 - alphaBefore[p]) * (1 - c);
        }
        const z = a.z + (b.z - a.z) * t;
        if (c > 0.3 && z < zbuf[p]) {
          zbuf[p] = z;
          root[p] = a.s + (b.s - a.s) * t;
          sid[p] = id01;
          flowX[p] = dirX;
          flowY[p] = dirY;
          owner[p] = strip;
        }
      }
    }
  }
}

function bakeStrip(strip: StripRect) {
  const rng = new Random(strip.seed);
  const X0 = strip.u0 * SIZE, Y0 = strip.v0 * SIZE;
  const W = (strip.u1 - strip.u0) * SIZE, H = (strip.v1 - strip.v0) * SIZE;
  const clip: [number, number, number, number] = [Math.floor(X0), Math.floor(Y0), Math.ceil(X0 + W), Math.ceil(Y0 + H)];
  const margin = Math.min(6 * K, W * 0.06);
  const lockWavePhase = rng.range(0, Math.PI * 2);
  // Curly strands coil together in small groups that share a phase, which reads as ringlets.
  // A ringlet is five or six strands winding together; ringlets stand side by side across the lock.
  const groupCount = Math.max(1, Math.round(strip.strands / (strip.curl > 0 ? 7 : 9)));
  const groups = Array.from({ length: groupCount }, (_, g) => ({
    // Ringlets keep clear of the strip's sides by their own radius, so no card shows a cut edge.
    x: strip.curl > 0 ? strip.curl * 1.5 + 0.03 + ((0.94 - strip.curl * 3) * (g + 0.5 + rng.range(-0.3, 0.3))) / groupCount : rng.range(0.15, 0.85),
    phase: rng.range(0, Math.PI * 2),
    hand: rng.next() < 0.5 ? -1 : 1,
    start: rng.range(0, 0.18),
    end: rng.range(0.82, 1),
    lean: rng.range(-0.06, 0.06),
  }));
  const total = strip.strands + strip.flyaways;

  // Back-to-front draw order does not matter for alpha (it is order independent here),
  // but depth decides which strand's attributes a pixel keeps.
  for (let i = 0; i < total; i++) {
    const fly = i >= strip.strands;
    const r = rng.fork(i);
    const fuzz = strip.tags.includes('fuzz');
    // Roots concentrate towards the centre of the lock (sum of two uniforms).
    const u = 0.5 + ((r.next() + r.next()) / 2 - 0.5) * strip.spread * 1.15;
    const group = groups[i % groupCount];
    const curly = strip.curl > 0 && !fly;
    const uu = curly ? group.x + r.gauss() * 0.012 : u;
    const rootX = Math.min(W - margin, Math.max(margin, uu * W));
    let sStart = r.next() * strip.rootJitter;
    let sEnd = 1 - r.next() * strip.tipJitter;
    let driftEnd = (r.next() - 0.5) * W * 0.08;
    if (fuzz) {
      // Short scattered strands over the whole strip.
      sStart = r.range(0, 0.9);
      sEnd = Math.min(1, sStart + r.range(0.04, 0.12));
      driftEnd = (r.next() - 0.5) * W * 0.25;
    }
    if (fly) {
      sStart = r.range(0, 0.4);
      sEnd = r.range(0.75, 1);
      driftEnd = (r.next() < 0.5 ? -1 : 1) * r.range(0.25, 0.5) * W;
    }
    if (curly) {
      // The strands of a ringlet begin and end together, and the ringlet leans a little.
      sStart = group.start + r.range(0, 0.05);
      sEnd = group.end - r.range(0, 0.05);
      driftEnd = group.lean * W;
    }
    const clumpX = curly ? rootX : W * 0.5 + (r.next() - 0.5) * W * 0.16;
    const zBase = fly ? r.range(0, 0.2) : r.next();
    const phase = curly ? group.phase + r.gauss() * 0.55 : r.range(0, Math.PI * 2);
    const wavePhase = lockWavePhase + r.gauss() * 0.25;
    const curlR = strip.curl * W * (curly ? r.range(0.7, 1.15) : r.range(0.7, 1.2));
    const curlF = strip.curlFreq * (curly ? group.hand * r.range(0.97, 1.03) : r.range(0.85, 1.15));
    const width = strip.strandWidth * K * r.range(0.75, 1.2) * (fly ? 0.8 : 1);
    const opacity = strip.opacity * r.range(0.75, 1) * (fly ? 0.85 : 1);
    const id01 = r.next();
    const seed = r.int(1 << 20);

    const lengthPx = (sEnd - sStart) * H;
    // A coil's path is several times its strip's length: sample it finely.
    const steps = Math.max(4, Math.ceil(lengthPx / (curlR > 0 ? 0.3 * K : 3 * K)));
    const pts: Pt[] = [];
    for (let k = 0; k <= steps; k++) {
      const s = sStart + ((sEnd - sStart) * k) / steps;
      const local = (s - sStart) / Math.max(1e-6, sEnd - sStart);
      const conv = Math.pow(local, 1.6) * strip.clump;
      let x = rootX + (clumpX - rootX) * conv + driftEnd * local * local;
      x += strip.wave * W * Math.sin(Math.PI * 2 * strip.waveFreq * s + wavePhase);
      const ang = Math.PI * 2 * curlF * s + phase;
      // Seen from the side a coil is a row of loops: the strand swings across and, tilted
      // towards the eye, back up on itself. Its near half is in front, its far half behind.
      const open = curly ? Math.min(1, local * 8) * Math.min(1, (1 - local) * 8 + 0.3) : 1;
      x += curlR * open * Math.sin(ang);
      x += strip.frizz * K * noise3(s * 14, i * 1.7, 0, seed) * (0.4 + local) * 2;
      const loop = curly ? curlR * 0.62 * open * Math.cos(ang) : 0;
      const z = curlR > 0 ? 0.5 - 0.5 * Math.cos(ang) + zBase * 0.15 : zBase;
      const taperStart = 1 - strip.taper;
      const tw = local > taperStart ? 1 - (local - taperStart) / Math.max(1e-4, strip.taper) : 1;
      pts.push({ x: X0 + x, y: Y0 + s * H + loop, w: width * Math.max(0.12, tw), s: local, z });
    }
    rasterizeStrand(pts, opacity, id01, strip.id, clip);
  }
}

/**
 * Rope patterns: the surface of a twist or a braid, unrolled. The strip wraps once
 * round the rope and repeats along it, so both patterns tile in both directions.
 * Every hair is drawn along the strand it belongs to (so highlights follow the weave),
 * deeper towards the edges of its strand (so the gaps between strands are in shade).
 */
function bakeRope(strip: StripRect) {
  const rng = new Random(strip.seed);
  const X0 = strip.u0 * SIZE, Y0 = strip.v0 * SIZE;
  const W = (strip.u1 - strip.u0) * SIZE, H = (strip.v1 - strip.v0) * SIZE;
  const clip: [number, number, number, number] = [Math.floor(X0), Math.floor(Y0), Math.ceil(X0 + W), Math.ceil(Y0 + H)];
  const width = strip.strandWidth * K;
  const line = (ax: number, ay: number, bx: number, by: number, depth: (t: number) => number, w = width) => {
    const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / (2 * K)));
    // Drawn three times across, so hairs that leave one side come back in on the other.
    for (const shift of [-W, 0, W]) {
      const pts: Pt[] = [];
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        pts.push({ x: X0 + ax + (bx - ax) * t + shift, y: Y0 + ay + (by - ay) * t, w, s: (ay + (by - ay) * t) / H, z: depth(t) });
      }
      rasterizeStrand(pts, strip.opacity * rng.range(0.85, 1), rng.next(), strip.id, clip);
    }
  };
  // Underneath: hair seen between the strands, deep in shade.
  for (let x = 0; x < W; x += 1.1 * K) line(x, -4, x + rng.range(-3, 3) * K, H + 4, () => 1, width * 1.2);
  if (strip.tags.includes('twist')) {
    // Two strands, each a band running diagonally: four turns down the strip.
    const bands = 2, turns = 4, across = W / bands;
    for (let b = 0; b < bands; b++) {
      for (let k = 0; k < 30; k++) {
        const o = ((k + rng.range(0.2, 0.8)) / 30 - 0.5) * 0.94;
        const edge = Math.pow(Math.abs(o) * 2, 2.2);
        for (let turn = -1; turn < turns; turn++) {
          // One pass of the band across the strip.
          const y0 = (turn / turns) * H, y1 = ((turn + 1) / turns) * H;
          const x0 = (b / bands + o / bands) * W - across * 0, x1 = x0 + W;
          line(x0, y0, x1, y1, () => 0.08 + 0.9 * edge);
        }
      }
    }
    return;
  }
  // Plait: four columns of lobes round the rope, leaning alternately, each half a step down from its neighbour.
  const cols = 4, steps = 6, cw = W / cols, ch = H / steps;
  for (let c = 0; c < cols; c++) {
    const lean = c % 2 === 0 ? 1 : -1;
    for (let r = -1; r <= steps; r++) {
      const cx = (c + 0.5) * cw, cy = (r + 0.5 + (c % 2) * 0.5) * ch;
      // The lobe's long axis and its half sizes.
      let ax = lean * cw * 0.95, ay = ch * 1.15;
      const al = Math.hypot(ax, ay);
      ax /= al;
      ay /= al;
      const long = al * 0.6, wide = Math.min(cw, ch) * 0.52;
      for (let k = 0; k < 16; k++) {
        const o = ((k + rng.range(0.2, 0.8)) / 16) * 2 - 1;
        const reach = long * Math.sqrt(Math.max(0, 1 - o * o * 0.85));
        const px = cx - ay * o * wide, py = cy + ax * o * wide;
        line(px - ax * reach, py - ay * reach, px + ax * reach, py + ay * reach, (t) => 0.06 + 0.9 * Math.max(o * o, Math.pow(Math.abs(t * 2 - 1), 3)));
      }
    }
  }
}

/**
 * A clump of coils, as it sits on the surface of an afro: tight springs lying every
 * which way in a ragged oval, the middle of the clump standing proud of its edges.
 * (A lock strip is a row of ringlets hanging side by side: laid over a mass of coily
 * hair that reads as ribbon, where this reads as hair.)
 */
function bakeTuft(strip: StripRect) {
  const rng = new Random(strip.seed);
  const X0 = strip.u0 * SIZE, Y0 = strip.v0 * SIZE;
  const W = (strip.u1 - strip.u0) * SIZE, H = (strip.v1 - strip.v0) * SIZE;
  const clip: [number, number, number, number] = [Math.floor(X0), Math.floor(Y0), Math.ceil(X0 + W), Math.ceil(Y0 + H)];
  // Drawn in the card's own proportions (a tuft card is about 0.72 wide and 1.05 long), so coils stay round on it.
  const CW = 0.72, CH = 1.05;
  const px = (u: number) => X0 + (u / CW) * W, py = (v: number) => Y0 + (v / CH) * H;
  const cx = CW / 2, cy = CH / 2, ax = 0.31, ay = 0.47;
  const width = strip.strandWidth * K;
  let placed = 0;
  for (let tries = 0; placed < strip.strands && tries < strip.strands * 60; tries++) {
    const u = rng.range(0.02, CW - 0.02), v = rng.range(0.02, CH - 0.02);
    const dx = (u - cx) / ax, dy = (v - cy) / ay;
    const bearing = Math.atan2(dy, dx);
    // A ragged outline, fuller in the middle.
    const d = Math.hypot(dx, dy) / (1 + 0.2 * noise3(Math.cos(bearing) * 1.4, Math.sin(bearing) * 1.4, 0.5, strip.seed));
    if (d > 1 || rng.next() < 0.5 * d * d) continue;
    const dir = rng.range(0, Math.PI);
    const tx = Math.cos(dir), ty = Math.sin(dir);
    const r = rng.range(0.032, 0.056) * (1 - 0.25 * d);
    const len = rng.range(0.15, 0.33) * (1 - 0.3 * d);
    const ex = Math.abs(tx) * len * 0.5 + r * 1.15, ey = Math.abs(ty) * len * 0.5 + r * 1.15;
    if (u - ex < 0.012 || u + ex > CW - 0.012 || v - ey < 0.012 || v + ey > CH - 0.012) continue;
    placed++;
    const turns = len / (r * rng.range(1.5, 2.3));
    const hand = rng.next() < 0.5 ? -1 : 1;
    const phase = rng.range(0, Math.PI * 2);
    // How far the spring is tipped towards the eye: its loops open up.
    const open = rng.range(0.5, 0.9);
    const depth = Math.min(0.9, Math.max(0, 0.06 + 0.72 * Math.pow(d, 1.4) + rng.range(-0.08, 0.08)));
    // A coil is two or three hairs winding together.
    const hairs = 2 + rng.int(2);
    for (let h = 0; h < hairs; h++) {
      const ph = phase + rng.gauss() * 0.45, rr = r * rng.range(0.85, 1.12), off = rng.gauss() * 0.006;
      const w = width * rng.range(0.8, 1.15), opacity = strip.opacity * rng.range(0.8, 1), id01 = rng.next();
      const steps = Math.max(12, Math.ceil(turns * 28));
      const pts: Pt[] = [];
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const a = Math.PI * 2 * turns * t * hand + ph;
        const grow = Math.min(1, t * 6 + 0.2, (1 - t) * 6 + 0.2);
        const along = (t - 0.5) * len + rr * open * Math.cos(a) * grow;
        const across = rr * Math.sin(a) * grow + off;
        const taper = Math.min(1, t * 8 + 0.3, (1 - t) * 8 + 0.3);
        pts.push({ x: px(u + tx * along - ty * across), y: py(v + ty * along + tx * across), w: w * taper, s: 1 - 0.65 * d, z: depth + 0.1 * (0.5 - 0.5 * Math.cos(a)) });
      }
      rasterizeStrand(pts, opacity, id01, strip.id, clip);
    }
  }
}

/**
 * The surface of a loc, unrolled: matted hair. The strip wraps round the loc (14 mm of
 * it across) and repeats along it, at the same scale both ways, so it tiles in both
 * directions. Tight coils lie tangled every which way over a bed in deep shade; they
 * bunch into small knots that stand proud of the hollows between them, and a few
 * longer kinked hairs wander over the top.
 */
function bakeLoc(strip: StripRect) {
  const rng = new Random(strip.seed + 77);
  const X0 = strip.u0 * SIZE, Y0 = strip.v0 * SIZE;
  const W = (strip.u1 - strip.u0) * SIZE, H = (strip.v1 - strip.v0) * SIZE;
  // The pattern runs on a few texels past the strip's edges, so filtering at the seams round and along the loc finds more of it.
  const PAD = 5 * K;
  const clip: [number, number, number, number] = [Math.floor(X0 - PAD), Math.floor(Y0 - PAD), Math.ceil(X0 + W + PAD), Math.ceil(Y0 + H + PAD)];
  const mm = W / 14;
  // Noise that repeats over the strip, both ways.
  const pn = (u: number, v: number, cell: number, z: number, seed: number) => {
    const fu = u / W, fv = v / H;
    const n = (a: number, b: number) => noise3(a / cell, b / cell, z, seed);
    const top = n(u, v) * (1 - fu) + n(u - W, v) * fu, bot = n(u, v - H) * (1 - fu) + n(u - W, v - H) * fu;
    return top * (1 - fv) + bot * fv;
  };
  const wrap = (x: number, m: number) => ((x % m) + m) % m;
  /** How far the matted surface stands out here, 0 (hollow) .. 1 (knot). */
  const height = (u: number, v: number) => {
    u = wrap(u, W);
    v = wrap(v, H);
    return Math.min(1, Math.max(0, 0.5 + 0.7 * pn(u, v, 2.2 * mm, 3.1, strip.seed) + 0.3 * pn(u, v, 1.0 * mm, 9.7, strip.seed + 5)));
  };
  /** Draw a hair, and again wherever it crosses an edge of the strip. */
  const draw = (pts: Pt[], opacity: number, id01: number) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const q of pts) {
      x0 = Math.min(x0, q.x);
      x1 = Math.max(x1, q.x);
      y0 = Math.min(y0, q.y);
      y1 = Math.max(y1, q.y);
    }
    for (const sx of [0, -W, W]) {
      for (const sy of [0, -H, H]) {
        if (x1 + sx < -PAD - 3 || x0 + sx > W + PAD + 3 || y1 + sy < -PAD - 3 || y0 + sy > H + PAD + 3) continue;
        rasterizeStrand(pts.map((q) => ({ ...q, x: X0 + q.x + sx, y: Y0 + q.y + sy })), opacity, id01, strip.id, clip, true);
      }
    }
  };
  // The bed: hair deep inside the loc, so no light shows through it.
  for (let x = -PAD; x < W + PAD; x += 1.1 * K) {
    const pts: Pt[] = [];
    for (let k = 0; k <= 8; k++) pts.push({ x: X0 + x + rng.range(-2, 2) * K, y: Y0 - PAD - 4 + ((H + 2 * PAD + 8) * k) / 8, w: strip.strandWidth * 1.3 * K, s: 0.5, z: 1 });
    rasterizeStrand(pts, 1, rng.next(), strip.id, clip, true);
  }
  // Tangled coils.
  // Two sizes: a fine woolly ground, and over it coils big enough to be seen one by one.
  const coils = Math.round(((W * H) / (mm * mm)) * 5.5);
  for (let i = 0; i < coils; i++) {
    const r = rng.fork(i);
    const big = i % 5 < 2;
    const cx = r.next() * W, cy = r.next() * H;
    const h = height(cx, cy);
    // Fewer hairs lie in the hollows.
    if (r.next() > 0.3 + 0.7 * h) continue;
    const ang = r.gauss() * 0.95 + (r.next() < 0.5 ? 0 : Math.PI);
    const dx = Math.sin(ang), dy = Math.cos(ang);
    const len = (big ? r.range(2.5, 6) : r.range(1.4, 3.8)) * mm, rad = (big ? r.range(0.42, 0.85) : r.range(0.2, 0.42)) * mm, pitch = rad * r.range(1.7, 3.2);
    const phase = r.range(0, 6.283), flat = r.range(0.45, 0.9);
    const width = strip.strandWidth * K * (big ? r.range(0.95, 1.25) : r.range(0.6, 0.85));
    const z = (big ? 0.3 : 0.55) * (1 - h) + (big ? 0.12 * r.next() : 0.4 + 0.2 * r.next());
    const steps = Math.max(8, Math.ceil((len / pitch) * 14));
    const pts: Pt[] = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, a = (t - 0.5) * len, ph = (a / pitch) * 6.283 + phase;
      const across = rad * Math.cos(ph), along = a + rad * flat * Math.sin(ph);
      // The near half of every turn lies over the far half.
      pts.push({ x: cx + dx * along + dy * across, y: cy + dy * along - dx * across, w: width * Math.min(1, t * 8 + 0.4, (1 - t) * 8 + 0.4), s: 0.5, z: z - 0.06 * Math.sin(ph) });
    }
    draw(pts, strip.opacity * r.range(0.85, 1), r.next());
  }
  // Longer hairs over the top: kinked, wandering more or less along the loc.
  const loose = Math.round(((W * H) / (mm * mm)) * 0.3);
  for (let i = 0; i < loose; i++) {
    const r = rng.fork(100000 + i);
    let x = r.next() * W, y = r.next() * H, ang = r.gauss() * 0.6 + (r.next() < 0.5 ? 0 : Math.PI);
    const len = r.range(4, 11) * mm, amp = r.range(0.12, 0.26) * mm, period = r.range(0.55, 0.95) * mm, phase = r.range(0, 6.283);
    const width = strip.strandWidth * K * r.range(0.55, 0.8);
    const step = 0.12 * mm, steps = Math.ceil(len / step);
    const pts: Pt[] = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      ang += r.gauss() * 0.07;
      x += Math.sin(ang) * step;
      y += Math.cos(ang) * step;
      const side = amp * Math.sin(((k * step) / period) * 6.283 + phase);
      pts.push({ x: x + Math.cos(ang) * side, y: y - Math.sin(ang) * side, w: width * Math.min(1, t * 10 + 0.3, (1 - t) * 10 + 0.3), s: 0.5, z: -0.15 });
    }
    draw(pts, strip.opacity * r.range(0.7, 0.95), r.next());
  }
  // Knots catch the light and the hollows between them are in shade.
  for (let y = clip[1]; y < clip[3]; y++) {
    for (let x = clip[0]; x < clip[2]; x++) {
      const h = height(x + 0.5 - X0, y + 0.5 - Y0);
      shadeScale[y * SIZE + x] = 0.62 + 0.38 * h * h * (3 - 2 * h);
    }
  }
}

/**
 * Loose hairs standing off a loc: the strip is a fin along the loc, lying on its side.
 * Its top edge is in the loc's surface and it reaches 3 mm out; across, it is 12 mm of
 * the loc's length and repeats. Kinked hairs leave the surface and loop back into it,
 * or end in the air.
 */
function bakeHalo(strip: StripRect) {
  const rng = new Random(strip.seed);
  const X0 = strip.u0 * SIZE, Y0 = strip.v0 * SIZE;
  const W = (strip.u1 - strip.u0) * SIZE, H = (strip.v1 - strip.v0) * SIZE;
  const clip: [number, number, number, number] = [Math.floor(X0), Math.floor(Y0), Math.ceil(X0 + W), Math.ceil(Y0 + H)];
  const LONG = 12, OUT = 3;
  const mx = W / LONG, my = H / OUT;
  for (let i = 0; i < strip.strands; i++) {
    const r = rng.fork(i);
    const a0 = r.next() * LONG, o0 = r.range(0, 0.5);
    const loop = r.next() < 0.6;
    const reach = Math.min(2.7, 0.5 - 0.8 * Math.log(1 - r.next() * 0.97)) * (loop ? 0.75 : 1);
    const span = r.range(1.2, 5.5) * (r.next() < 0.5 ? -1 : 1) * (loop ? 1 : 0.6);
    const amp = r.range(0.07, 0.16), period = r.range(0.5, 0.9), phase = r.range(0, 6.283);
    const path = Math.hypot(reach * (loop ? 2 : 1), span);
    const steps = Math.max(10, Math.ceil(path / 0.1));
    const width = strip.strandWidth * K * r.range(0.75, 1.1);
    const pts: { a: number; o: number; w: number }[] = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const kink = amp * Math.sin(((t * path) / period) * 6.283 + phase);
      pts.push({
        a: a0 + span * t + kink,
        o: o0 + reach * (loop ? Math.pow(Math.sin(Math.PI * t), 0.8) : Math.pow(t, 0.7)) + kink * 0.3,
        w: width * (loop ? 1 : Math.min(1, (1 - t) * 3 + 0.25)),
      });
    }
    for (const shift of [0, -LONG, LONG]) {
      if (Math.max(a0, a0 + span) + shift < -0.5 || Math.min(a0, a0 + span) + shift > LONG + 0.5) continue;
      rasterizeStrand(pts.map((q) => ({ x: X0 + (q.a + shift) * mx, y: Y0 + q.o * my, w: q.w, s: 0.6, z: 0 })), strip.opacity * r.range(0.7, 1), r.next(), strip.id, clip, true);
    }
  }
}

const strips = atlasStrips();
const t0 = performance.now();
for (const s of strips) {
  if (s.tags.includes('tuft')) bakeTuft(s);
  else if (s.tags.includes('twist') || s.tags.includes('plait')) bakeRope(s);
  else if (s.tags.includes('loc')) bakeLoc(s);
  else if (s.tags.includes('halo')) bakeHalo(s);
  else bakeStrip(s);
}
console.log(`rasterized ${strandCounter} strands in ${(performance.now() - t0).toFixed(0)} ms`);

// Dilate per-strand attributes into empty texels (within the same strip) so that
// bilinear filtering and mip-mapping never pull in undefined values at strand edges.
{
  let frontier = owner.slice();
  for (let pass = 0; pass < 12; pass++) {
    const next = frontier.slice();
    for (let y = 1; y < SIZE - 1; y++) {
      for (let x = 1; x < SIZE - 1; x++) {
        const p = y * SIZE + x;
        if (frontier[p] >= 0) continue;
        for (const q of [p - 1, p + 1, p - SIZE, p + SIZE]) {
          if (frontier[q] >= 0) {
            next[p] = frontier[q];
            root[p] = root[q];
            sid[p] = sid[q];
            flowX[p] = flowX[q];
            flowY[p] = flowY[q];
            zbuf[p] = zbuf[q];
            break;
          }
        }
      }
    }
    frontier = next;
  }
}

// Ambient occlusion: blurred strand density (thick parts of a lock) plus depth of the front strand.
function boxBlur(src: Float32Array, radius: number): Float32Array {
  const tmp = new Float32Array(N), out = new Float32Array(N);
  for (let y = 0; y < SIZE; y++) {
    let acc = 0;
    for (let x = -radius; x <= radius; x++) acc += src[y * SIZE + Math.min(SIZE - 1, Math.max(0, x))];
    for (let x = 0; x < SIZE; x++) {
      tmp[y * SIZE + x] = acc / (2 * radius + 1);
      acc += src[y * SIZE + Math.min(SIZE - 1, x + radius + 1)] - src[y * SIZE + Math.max(0, x - radius)];
    }
  }
  for (let x = 0; x < SIZE; x++) {
    let acc = 0;
    for (let y = -radius; y <= radius; y++) acc += tmp[Math.min(SIZE - 1, Math.max(0, y)) * SIZE + x];
    for (let y = 0; y < SIZE; y++) {
      out[y * SIZE + x] = acc / (2 * radius + 1);
      acc += tmp[Math.min(SIZE - 1, y + radius + 1) * SIZE + x] - tmp[Math.max(0, y - radius) * SIZE + x];
    }
  }
  return out;
}
const blurred = boxBlur(density, Math.round(4 * K));

const mask = new Uint8Array(N * 3);
const flow = new Uint8Array(N * 3);
const preview = new Uint8Array(N * 3);
const to8 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
for (let p = 0; p < N; p++) {
  const z = Number.isFinite(zbuf[p]) ? Math.min(1, Math.max(0, zbuf[p])) : 1;
  const ao = Math.min(1, Math.max(0.18, 1 - 0.09 * Math.min(4, Math.max(0, blurred[p] - 0.8)) - 0.42 * z)) * shadeScale[p];
  mask[p * 3] = to8(alpha[p]);
  mask[p * 3 + 1] = to8(root[p]);
  mask[p * 3 + 2] = to8(sid[p]);
  // Flow stores the deflection from straight down (+v): x = sideways, y = along the strip.
  flow[p * 3] = to8(flowX[p] * 0.5 + 0.5);
  flow[p * 3 + 1] = to8((owner[p] >= 0 || flowY[p] !== 0 ? flowY[p] : 1) * 0.5 + 0.5);
  flow[p * 3 + 2] = to8(ao);
  // Preview: strands shaded root (dark) to tip (light), tinted by ID, on a slate background.
  const a = alpha[p];
  const shade = (0.35 + 0.45 * root[p]) * (0.8 + 0.4 * sid[p]) * ao;
  preview[p * 3] = to8(0.16 * (1 - a) + a * shade * 0.95);
  preview[p * 3 + 1] = to8(0.18 * (1 - a) + a * shade * 0.72);
  preview[p * 3 + 2] = to8(0.22 * (1 - a) + a * shade * 0.45);
}

mkdirSync(new URL('../public/textures', import.meta.url), { recursive: true });
mkdirSync(new URL('../docs', import.meta.url), { recursive: true });
writePng(new URL('../public/textures/hair_mask.png', import.meta.url).pathname, SIZE, SIZE, mask, 3);
writePng(new URL('../public/textures/hair_flow.png', import.meta.url).pathname, SIZE, SIZE, flow, 3);
// The README preview is half resolution (box filtered) to keep the repository light.
const H2 = SIZE >> 1;
const small = new Uint8Array(H2 * H2 * 3);
for (let y = 0; y < H2; y++) {
  for (let x = 0; x < H2; x++) {
    for (let c = 0; c < 3; c++) {
      const at = (yy: number, xx: number) => preview[(yy * SIZE + xx) * 3 + c];
      small[(y * H2 + x) * 3 + c] = (at(2 * y, 2 * x) + at(2 * y, 2 * x + 1) + at(2 * y + 1, 2 * x) + at(2 * y + 1, 2 * x + 1)) >> 2;
    }
  }
}
writePng(new URL('../docs/atlas-preview.png', import.meta.url).pathname, H2, H2, small, 3);
console.log(`wrote ${SIZE}x${SIZE} atlas with ${strips.length} strips in ${(performance.now() - t0).toFixed(0)} ms`);
