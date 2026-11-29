import { Random } from '../math/random';
import { stripsWith } from './atlas';
import type { CardBuilder, CardRow } from './cards';
import { guideSwing, type Guide } from './guides';
import { lightRope } from './generate';
import type { LocParams, Vec3 } from './style';
import { alongStrand, NO_SWING, ropeHold, swingAt } from './swing';

/** Sides around each loc, per LOD. */
const SIDES = [7, 5, 4, 3];
/**
 * Cards fade in over the first part of their length (they may cut through a strip's
 * strands at the root). A rope is whole from the scalp, so its root-to-tip value starts past that.
 */
const ROOT = 0.16;
/** Target length of one texture tile along a loc, metres. */
const TILE = 0.028;
/** Points of the bend that brings a rope up out of the scalp, put in front of its guide's own. */
const ROOT_STEPS = 5;

const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => norm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);

/** The guide with a bend at its root: up out of the scalp along the normal, then over into the guide's direction. */
function bendFromRoot(guide: Guide, radius: number): { points: Float32Array; normals: Float32Array; cum: Float32Array; length: number } {
  const gp = guide.points, gn = guide.normals, n0 = gp.length / 3;
  const p0: Vec3 = [gp[0], gp[1], gp[2]];
  const nrm = norm([gn[0], gn[1], gn[2]]);
  let t0 = norm([gp[3] - gp[0], gp[4] - gp[1], gp[5] - gp[2]]);
  // The guide's direction along the scalp.
  const d = t0[0] * nrm[0] + t0[1] * nrm[1] + t0[2] * nrm[2];
  t0 = norm([t0[0] - nrm[0] * d, t0[1] - nrm[1] * d, t0[2] - nrm[2] * d]);
  const R = Math.max(0.004, radius * 2);
  const steps = ROOT_STEPS;
  const count = n0 + steps;
  const points = new Float32Array(count * 3), normals = new Float32Array(count * 3);
  for (let k = 0; k < steps; k++) {
    const th = (k / steps) * Math.PI * 0.5, c = Math.cos(th), s = Math.sin(th);
    for (let a = 0; a < 3; a++) {
      points[k * 3 + a] = p0[a] - nrm[a] * R * (1 - s) - t0[a] * R * c;
      normals[k * 3 + a] = nrm[a] * s - t0[a] * c;
    }
  }
  points.set(gp, steps * 3);
  normals.set(gn, steps * 3);
  const cum = new Float32Array(count);
  for (let i = 1; i < count; i++) cum[i] = cum[i - 1] + Math.hypot(points[i * 3] - points[i * 3 - 3], points[i * 3 + 1] - points[i * 3 - 2], points[i * 3 + 2] - points[i * 3 - 1]);
  return { points, normals, cum, length: cum[count - 1] };
}

/**
 * A loc is a tapered tube along its guide with a rounded tip. Each side of the tube
 * is a strip of card rows, so it shares the card shader, sorting and LOD path; the
 * coil texture's gaps let the far wall show through, which reads as a fuzzy rope.
 * Texture tiles repeat along the loc (one atlas strip per ~3 cm). `hold`: how firmly the
 * style's hair keeps its shape against gravity, as a multiple of a rope's own hold.
 */
export function buildLoc(builder: CardBuilder, guide: Guide, params: LocParams, lod: number, hold = 1) {
  const rng = new Random(Math.floor(guide.random * 4294967295));
  const pool = stripsWith(...params.strips);
  const strip = pool[rng.int(pool.length)];
  // Many thin or very long ropes (twists, braids, coils) get a lighter tube each; the
  // coarse LODs keep fewer of them and draw those thicker.
  const light = lightRope(params, guide.length);
  // A twist or a braid carries its weave in its texture, wrapped once round the rope.
  const wrapped = strip.tags.includes('twist') || strip.tags.includes('plait');
  // Matted hair also wraps round its loc, at its true scale: the strip is 14 mm of the way
  // round, so it goes round a thick loc twice.
  const matted = strip.tags.includes('loc');
  const girth = params.radius * rng.range(0.8, 1.2) * (guide.widthScale ?? 1);
  const radius = girth * (light ? [1, 1, 1.45, 2.1][lod] : 1);
  // A rope hangs from where it leaves the scalp: how each point of it gives way to gravity (the same at every LOD).
  const swing = guide.fixed ? null : guideSwing(guide, ropeHold(girth, hold));
  const reps = matted && lod <= 2 && 2 * Math.PI * radius > 0.021 ? 2 : 1;
  let sides = light ? [wrapped ? 6 : 5, 4, 3, 3][lod] : matted ? [8, 6, 4, 3][lod] : SIDES[lod];
  if (sides % reps) sides++;
  const sign = rng.next() < 0.5 ? -1 : 1;
  // Other ropes turn lazily along their length (radians over the length, or a set amount per 10 cm).
  const twist = wrapped
    ? rng.range(-0.6, 0.6)
    : params.twist !== undefined
      ? Math.min(params.twist, 6) * (guide.length / 0.1) * sign
      : matted
        ? rng.range(0.25, 0.6) * (guide.length / 0.01) * sign
        : rng.range(4, 9) * sign;
  // A loc comes up out of the scalp and bends over into the way it lies: a quarter turn
  // from the scalp's normal to the guide's first direction, put in front of the guide.
  const rooted = bendFromRoot(guide, radius);
  const gp = rooted.points, gn = rooted.normals, length = rooted.length;
  const count = gp.length / 3;
  // The coarsest LOD stretches one texture tile over the whole loc.
  // A matted tile is as long as its strip is tall, for the share of the way round that its width covers.
  const mattedTile = ((2 * Math.PI * radius) / reps) * ((strip.v1 - strip.v0) / (strip.u1 - strip.u0));
  const tileLen = matted ? mattedTile : wrapped ? TILE * 1.15 * [1, 1.5, 2, 1][lod] : TILE * (length > 0.14 ? [1.6, 1.7, 1.7, 1] : [0.9, 1.3, 1.7, 1])[lod] * (light && lod === 2 ? 2 : 1);
  const tiles = lod === 3 ? 1 : Math.max(1, Math.round(length / tileLen));
  // Rows close enough together to carry a loc's lumps.
  const rowGap = [0.0042, 0.009, 0.018, 1][lod] * (length > 0.14 ? 3 : light ? 1.4 : 1);
  const rowsPerTile = matted && lod < 3 ? Math.max(1, Math.round(length / tiles / rowGap)) : wrapped ? [2, 2, 1, length > 0.14 ? 4 : 2][lod] : light ? [3, 2, 2, length > 0.14 ? 4 : 2][lod] : [5, 3, 2, 3][lod];
  const tip = params.taper ?? 0.78;
  const random = rng.next();

  // Frame along the guide.
  const cum = rooted.cum;
  let seg = 0;
  const frameAt = (s: number) => {
    const target = s * length;
    if (cum[seg] > target) seg = 0;
    while (seg < count - 2 && cum[seg + 1] < target) seg++;
    const i = seg;
    const u = Math.min(1, Math.max(0, (target - cum[i]) / (cum[i + 1] - cum[i] || 1)));
    const p: Vec3 = [0, 0, 0], n: Vec3 = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      p[a] = gp[i * 3 + a] + (gp[(i + 1) * 3 + a] - gp[i * 3 + a]) * u;
      n[a] = gn[i * 3 + a] + (gn[(i + 1) * 3 + a] - gn[i * 3 + a]) * u;
    }
    const t = norm([gp[(i + 1) * 3] - gp[i * 3], gp[(i + 1) * 3 + 1] - gp[i * 3 + 1], gp[(i + 1) * 3 + 2] - gp[i * 3 + 2]]);
    const b = cross(n, t);
    const nn = cross(t, b);
    // (The bend at the root is the scalp's: the guide's own points start after it.)
    const at = i + u - ROOT_STEPS;
    return { p, t, b, n: nn, sw: swing && at > 0 ? swingAt(swing.free, at) : NO_SWING, held: swing && at > 0 ? swingAt(swing.held, at) : NO_SWING, rest: at > 0 ? alongStrand(swing?.rest, at) : 0 };
  };
  // Radius profile: slight flare at the root, gentle taper, rounded tip.
  // A knot at the root, where the section's hair is gathered in; then a gentle taper and a rounded tip.
  const knot = guide.knot ? 0.4 : 0;
  // A loc is never an even tube: it swells and narrows a little along its length.
  const ph1 = rng.range(0, 6.28), ph2 = rng.range(0, 6.28);
  const lumps = (s: number) => (wrapped ? 1 : 1 + 0.08 * Math.sin((s * length) / 0.017 * 6.283 + ph1) + 0.055 * Math.sin((s * length) / 0.0083 * 6.283 + ph2));
  // A matted loc ends blunt: a round cap about as long as the loc is thick there.
  const bendLength = Math.max(0.004, radius * 2) * Math.PI * 0.5;
  const cap = wrapped ? 0.03 : matted ? Math.min(0.2, (radius * tip * 1.1) / length) : 0.12;
  const radiusAt = (s: number) => {
    const c = Math.max(0, Math.min(1, (1 - s) / cap));
    // Thinner where it comes out of the scalp, so its end never shows as a cut tube.
    const r0 = Math.min(1, (s * length) / bendLength), root = 0.4 + 0.6 * r0 * r0 * (3 - 2 * r0);
    return lumps(s) * radius * root * (1.08 - (1.08 - tip) * s) * (1 + knot * Math.exp(-(s * length) / 0.0035)) * (matted ? Math.sqrt(c * (2 - c)) : Math.sqrt(c));
  };

  // Opaque core: a slimmer tube with a dense strip so the rope reads solid through the fuzz.
  const coreStrip = stripsWith('base', 'short')[0];
  // A wrapped weave is solid already (its strip has no gaps to see through).
  const coreSides = wrapped || matted || lod === 3 || (light && lod === 2) ? 0 : Math.max(3, sides - 2);
  for (let side = 0; side < coreSides; side++) {
    const rows: CardRow[] = [];
    const segs = Math.max(2, tiles * rowsPerTile);
    for (let r = 0; r <= segs; r++) {
      const s = Math.min(0.999, r / segs);
      const f = frameAt(s);
      const rad = radiusAt(s) * 0.72;
      const a = ((side + 0.5) / coreSides) * Math.PI * 2 + twist * s;
      const out: Vec3 = [
        f.b[0] * Math.cos(a) + f.n[0] * Math.sin(a),
        f.b[1] * Math.cos(a) + f.n[1] * Math.sin(a),
        f.b[2] * Math.cos(a) + f.n[2] * Math.sin(a),
      ];
      rows.push({
        p: [f.p[0] + out[0] * rad, f.p[1] + out[1] * rad, f.p[2] + out[2] * rad],
        t: f.t, w: cross(out, f.t), n: out, vn: out,
        width: 2 * rad * Math.sin(Math.PI / coreSides) * 1.25,
        // Stay inside the dense middle band of the strip.
        v: coreStrip.v0 + (coreStrip.v1 - coreStrip.v0) * (0.3 + 0.4 * ((r % 2) === 0 ? 0 : 1)),
        s: ROOT + (1 - ROOT) * s,
        round: (2 * Math.PI) / coreSides,
        swing: f.sw,
        held: f.held,
        spine: f.p,
        rest: f.rest,
      });
    }
    builder.addCard(rows, 2, 0, coreStrip, random, 253);
  }

  for (let side = 0; side < sides; side++) {
    for (let tile = 0; tile < tiles; tile++) {
      const rows: CardRow[] = [];
      // Where along the tile each row is; the round cap at the tip gets rows of its own.
      const at: number[] = [];
      for (let r = 0; r <= rowsPerTile; r++) at.push(r / rowsPerTile);
      if (matted && tile === tiles - 1 && lod <= 1) {
        const from = (1 - cap) * tiles - tile;
        while (at.length > 1 && at[at.length - 1] > from - 1e-4) at.pop();
        for (const th of lod === 0 ? [0, 0.35, 0.65, 0.87, 1] : [0, 0.6, 1]) at.push(Math.max(0, from) + (1 - Math.max(0, from)) * th);
      }
      for (const u of at) {
        const r = u * rowsPerTile;
        const s = Math.min(0.9995, (tile + u) / tiles);
        const f = frameAt(s);
        const rad = radiusAt(s);
        const a = ((side + 0.5) / sides) * Math.PI * 2 + twist * s;
        const out: Vec3 = [
          f.b[0] * Math.cos(a) + f.n[0] * Math.sin(a),
          f.b[1] * Math.cos(a) + f.n[1] * Math.sin(a),
          f.b[2] * Math.cos(a) + f.n[2] * Math.sin(a),
        ];
        // Width direction of this side: tangent to the tube's circumference.
        const w = cross(out, f.t);
        rows.push({
          p: [f.p[0] + out[0] * rad, f.p[1] + out[1] * rad, f.p[2] + out[2] * rad],
          t: f.t,
          w,
          n: out,
          vn: out,
          width: matted ? 2 * rad * Math.tan(Math.PI / sides) * 1.01 : 2 * rad * Math.sin(Math.PI / sides) * 1.06,
          v: wrapped || matted ? strip.v0 + (strip.v1 - strip.v0) * (r / rowsPerTile) : strip.v0 + (strip.v1 - strip.v0) * (0.03 + 0.94 * (r / rowsPerTile)),
          s: ROOT + (1 - ROOT) * s,
          // Shade the tube round, not as flat sides.
          round: (2 * Math.PI) / sides,
          swing: f.sw,
          held: f.held,
          spine: f.p,
          rest: f.rest,
        });
      }
      // A wrapped pattern runs on round the rope: each side shows its own share of the strip.
      const per = sides / reps, col = side % per;
      const face = wrapped || matted ? { ...strip, u0: strip.u0 + ((strip.u1 - strip.u0) * col) / per, u1: strip.u0 + ((strip.u1 - strip.u0) * (col + 1)) / per } : strip;
      builder.addCard(rows, matted ? 2 : lod <= 1 && !light ? 3 : 2, wrapped ? 0.16 : 0.12, face, random, 253);
    }
  }
  // Loose hairs standing off the loc: short fins along it, their inner edge in its surface, each
  // at its own place round the rope, so from any side some of them stand out past its outline.
  const halo = matted && lod === 0 ? stripsWith('halo')[0] : undefined;
  if (halo) {
    const fins = light ? 3 : 4;
    const reach = 0.003, piece = length > 0.14 ? 0.018 : 0.012;
    const pieces = Math.max(1, Math.round(length / piece));
    for (let fin = 0; fin < fins; fin++) {
      for (let k = 0; k < pieces; k++) {
        const s = Math.min(0.999, (k + rng.range(0.2, 0.8)) / pieces);
        const f = frameAt(s);
        const rad = radiusAt(s);
        // Nothing stands off the rounded tip, or out of the scalp.
        if (rad < radius * 0.5 || s * length < 0.004) continue;
        const a = ((fin + rng.next()) / fins) * Math.PI * 2;
        const out: Vec3 = [
          f.b[0] * Math.cos(a) + f.n[0] * Math.sin(a),
          f.b[1] * Math.cos(a) + f.n[1] * Math.sin(a),
          f.b[2] * Math.cos(a) + f.n[2] * Math.sin(a),
        ];
        // A fin leans well over to one side: seen from in front its hairs lie over the loc, and
        // it is never seen edge on as a line.
        const side = cross(out, f.t);
        const tilt = rng.range(0.85, 1.2) * (rng.next() < 0.5 ? -1 : 1), ct = Math.cos(tilt), st = Math.sin(tilt);
        const lean: Vec3 = [out[0] * ct + side[0] * st, out[1] * ct + side[1] * st, out[2] * ct + side[2] * st];
        // The strip lies on its side: across it is along the loc, down it is out from the loc.
        const row = (d: number, v: number): CardRow => ({
          p: [f.p[0] + out[0] * rad * 0.98 + lean[0] * d, f.p[1] + out[1] * rad * 0.98 + lean[1] * d, f.p[2] + out[2] * rad * 0.98 + lean[2] * d],
          t: lean, w: f.t, n: out, vn: out,
          width: length / pieces,
          v,
          s: ROOT + (1 - ROOT) * s,
          swing: f.sw,
          held: f.held,
          spine: f.p,
          rest: f.rest,
        });
        builder.addCard([row(0, halo.v0), row(reach, halo.v1)], 2, 0, halo, random, 253);
      }
    }
  }
}
