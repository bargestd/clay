import * as THREE from 'three';
import { atlasStrips, stripsWith, type StripRect } from '../hair/atlas';
import { CardBuilder, type CardMeshData, type CardRow } from '../hair/cards';
import { tuftLayer } from '../hair/generate';
import type { HairStyle, Vec3 } from '../hair/style';
import { massTurn } from '../hair/swing';
import { neckShare } from '../head/neck';
import { eachStrand, type Strand } from './strandLines';

/**
 * Hair cards for the hair that is not made of cards: short hair on the scalp (fades, buzz
 * cuts, root hair), the face's hair (beard, moustache, eyebrows, sideburns, lashes) and
 * the coat of a mass of coily hair (an afro, a puff). They stand in for the strands and
 * the coat layers where those are more than is needed: at the coarse levels of detail, in
 * a game engine (the glTF export), and they are what the cards view shows.
 *
 * A card of short hair stands where one of the strands stands and follows that strand's
 * own line, so cards and strands agree about the outline, the fade, the length, the way
 * the hair lies and what the brushes did. One strand in twenty becomes a card at full
 * detail; each coarser level keeps a part of those (so a card never moves between levels)
 * and makes them wider. Coil cards are scattered over the body of the mass, each a clump
 * of coils lying on its surface, its ends tucked in.
 */

/** Share of the strands that become cards, per level of detail. */
export const STAND_IN_SHARE = [0.05, 0.025, 0.011, 0.005];
/** Eyelashes are few: a larger share of them. */
const LASH_SHARE = [0.14, 0.09, 0.05, 0.03];
/** Width of a card at full detail (m): short hair on the scalp, then each part (beard, moustache, brows, sideburns, lashes, lower lashes). */
const WIDTH = [0.0075, 0.0055, 0.0042, 0.0018, 0.006, 0.0028, 0.0024];
/** How far a card may be turned about its hair (radians, either way), per part: hair on the scalp crosses, brows lie flat. */
const TWIST = [0.9, 0.6, 0.5, 0.12, 0.7, 0.3, 0.3];
/** Hair shorter than this is left to the hair painted on the skin: a card of it would be a sliver. */
const MIN_LENGTH = 0.0012;
/** Coil cards per square metre of the body of a mass at full detail, and the share each level keeps. */
const COILS_PER_M2 = 26000;
const COIL_SHARE = [1, 0.55, 0.28, 0.12];
/** The middle of the head, near enough: a coil card bends round it as the surface does. */
const HEAD_CENTRE: Vec3 = [0, -0.005, -0.01];
/** Lashes are dark whatever the hair's colour. */
const LASH_COLOR: Vec3 = [0.012, 0.01, 0.008];

export interface StandInSource {
  /** The strand meshes' geometry (roots, directions, lengths: see strandMaterial). */
  scalp: THREE.InstancedBufferGeometry;
  face: THREE.InstancedBufferGeometry;
  faceUniforms: Record<string, THREE.IUniform>;
  /** The head's short hair's lean and bend (uShellLean, uStrandBend). */
  lean: number;
  bend: number;
  /** How many strands the first n of the 64 groups hold: scalp, face (the face's count starts with the lashes). */
  scalpCum: Uint32Array;
  faceCum: Uint32Array;
  /** The body of a mass of hair (position, normal, aLen, aAO, index); null where the style has none. */
  mass: THREE.BufferGeometry | null;
  /** Length of the coat's strands on the body (m). */
  shell: number;
  style: HairStyle;
  /** Each part's own colour (linear rgb; a: 1 if it has one). */
  partColors: THREE.Vector4[];
}

export interface StandIn {
  mesh: CardMeshData;
  /**
   * Per vertex: a colour of its own (rgb, as square roots of linear values), and in a what
   * the card is: 0 a coil card; 0.5 short hair in the hair's colour; 1 short hair in the
   * colour given.
   */
  tint: Uint8Array;
  /** How many of the cards are short hair or the face's (the rest are coil cards). */
  furCards: number;
}

let pools: { straight: StripRect[]; fine: StripRect[]; coily: StripRect[]; tufts: StripRect[]; fuzz: StripRect[] } | null = null;
function stripPools() {
  if (pools) return pools;
  const plain = atlasStrips().filter((s) => s.tags.includes('short') && !['wavy', 'flyaway', 'braid', 'fuzz', 'tuft', 'twist', 'plait', 'loc', 'halo'].some((t) => s.tags.includes(t as never)));
  pools = {
    // Even, dense locks for hair on the skin; finer, pointed ones for brows and lashes; coils; clumps of coils.
    straight: plain.filter((s) => !s.tags.includes('curly') && !s.tags.includes('spiky') && s.clump < 0.42),
    fine: plain.filter((s) => !s.tags.includes('curly') && s.tags.includes('top')),
    coily: plain.filter((s) => s.tags.includes('curly')),
    tufts: stripsWith('tuft'),
    // Short hairs scattered over the strip: stubble, a buzz cut, the low end of a fade.
    fuzz: stripsWith('fuzz'),
  };
  return pools;
}

/** Small seeded generator (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fract = (x: number) => x - Math.floor(x);
/** The number that decides which levels of detail draw a strand (see the strand shader). */
const keepKey = (r: ArrayLike<number>) => fract(r[2] * 7.31 + r[0] * 3.7);

/** Build the stand-in cards of one level of detail. */
export function buildStandIn(src: StandInSource, lod: number): StandIn {
  const b = new CardBuilder();
  const tint: number[] = [], shade: number[] = [];
  const strips = stripPools();
  const share = STAND_IN_SHARE[lod], wide = Math.sqrt(STAND_IN_SHARE[0] / share);
  const groups = Math.min(64, Math.ceil(share * 64));
  let fur = 0;
  const curls = src.faceUniforms.uPartCurl.value as THREE.Vector4[];
  const faceRnd = src.face.getAttribute('aRnd')?.array as Float32Array | undefined;
  const lashes = src.faceCum[0];
  const t: Vec3 = [0, 0, 0], w: Vec3 = [0, 0, 0];

  /** Mark the vertices just added: their colour, and the shade at their root (−1: from root to tip). */
  const mark = (from: number, r: number, g: number, bl: number, a: number, ao: number) => {
    for (let v = from; v < b.vertexCount; v++) {
      tint.push(Math.round(Math.sqrt(r) * 255), Math.round(Math.sqrt(g) * 255), Math.round(Math.sqrt(bl) * 255), a);
      shade.push(ao);
    }
  };

  const card = (s: Strand) => {
    const n = s.points.length / 3;
    // (Root hair under longer hair is hidden by that hair's own cards.)
    if (n < 2 || s.length < MIN_LENGTH || s.covered) return;
    const N = s.normal, part = s.part;
    // The head turns on the shoulders: a hair that grows from the neck goes where the skin at its root goes.
    const rest = neckShare(s.points);
    const r = rng(Math.floor(s.rnd[1] * 4294967295) ^ 0x51ab);
    // Coiled hair is drawn with a strip of coils, wide enough for the coil; straight hair with an even lock.
    const pc = part > 0 ? curls[part - 1] : null;
    const coiled = !!pc && pc.x > 0.2 && pc.w < 0.7;
    // Very short hair is a scatter of bristles; longer hair a lock of strands.
    const bristles = !coiled && part !== 3 && part < 5 && s.length < 0.0055;
    const pool = coiled ? strips.coily : bristles ? strips.fuzz : part === 3 || part >= 5 ? strips.fine : strips.straight;
    const whole = pool[Math.floor(r() * pool.length)];
    const width = (WIDTH[part] * wide + (coiled ? 2 * s.coil : 0)) * (0.85 + 0.3 * r()) * (part >= 5 ? Math.min(1, wide * 0.6 + 0.4) : 1);
    // A card shows as many of its strip's strands as hairs that fit across it (a hair every quarter
    // of a millimetre), not the whole lock squeezed small: the hairs stay hairs, at their own
    // thickness. (Coils and a scatter of bristles are taken a good part at a time.)
    const across = coiled || bristles ? 0.55 : Math.min(1, Math.max(0.07, width / 0.00025 / Math.max(1, whole.strands)));
    const left = whole.u0 + (whole.u1 - whole.u0) * (1 - across) * r();
    const strip: StripRect = across < 1 ? { ...whole, u0: left, u1: left + (whole.u1 - whole.u0) * across } : whole;
    const twist = (r() - 0.5) * TWIST[part], yaw = r() * Math.PI * 2;
    // The whole lock, root to tip, however short the card: its roots are dense, its tips ragged, as the hair's are.
    // (A card of bristles shows a part of the scatter, about as tall as it is wide.)
    const frac = bristles ? Math.min(1, Math.max(0.25, s.length / 0.012)) : 1;
    const vRoot = strip.v1 - (strip.v1 - strip.v0) * frac;
    const rows: CardRow[] = [];
    for (let k = 0; k < n; k++) {
      const i0 = Math.max(0, k - 1) * 3, i1 = Math.min(n - 1, k + 1) * 3;
      t[0] = s.points[i1] - s.points[i0];
      t[1] = s.points[i1 + 1] - s.points[i0 + 1];
      t[2] = s.points[i1 + 2] - s.points[i0 + 2];
      const tl = Math.hypot(t[0], t[1], t[2]) || 1;
      t[0] /= tl;
      t[1] /= tl;
      t[2] /= tl;
      // Across the card: along the skin, square to the hair. (A hair standing straight up has no such line: any will do.)
      w[0] = t[1] * N.z - t[2] * N.y;
      w[1] = t[2] * N.x - t[0] * N.z;
      w[2] = t[0] * N.y - t[1] * N.x;
      let wl = Math.hypot(w[0], w[1], w[2]);
      if (wl < 0.25) {
        const ax: Vec3 = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        const ux = t[1] * ax[2] - t[2] * ax[1], uy = t[2] * ax[0] - t[0] * ax[2], uz = t[0] * ax[1] - t[1] * ax[0];
        const ul = Math.hypot(ux, uy, uz) || 1;
        const vx = t[1] * uz - t[2] * uy, vy = t[2] * ux - t[0] * uz, vz = t[0] * uy - t[1] * ux;
        w[0] = (ux / ul) * Math.cos(yaw) + (vx / ul) * Math.sin(yaw);
        w[1] = (uy / ul) * Math.cos(yaw) + (vy / ul) * Math.sin(yaw);
        w[2] = (uz / ul) * Math.cos(yaw) + (vz / ul) * Math.sin(yaw);
        wl = Math.hypot(w[0], w[1], w[2]) || 1;
      }
      w[0] /= wl;
      w[1] /= wl;
      w[2] /= wl;
      // Turned a little about the hair, each card its own way, so they cross rather than stack.
      const cx = t[1] * w[2] - t[2] * w[1], cy = t[2] * w[0] - t[0] * w[2], cz = t[0] * w[1] - t[1] * w[0];
      const ct = Math.cos(twist), st = Math.sin(twist);
      const wx = w[0] * ct + cx * st, wy = w[1] * ct + cy * st, wz = w[2] * ct + cz * st;
      const sN = k / (n - 1);
      // Gravity: hair long enough to hang hangs towards wherever "down" is, as its strand does
      // (the strand's own hang, turned with gravity: an arm twice as long taking half the turn moves the same way).
      const hang = s.sag * sN * sN;
      rows.push({
        // (A hair's breadth off the skin, so the card does not cut into it.)
        p: [s.points[k * 3] + N.x * 0.0003, s.points[k * 3 + 1] + N.y * 0.0003, s.points[k * 3 + 2] + N.z * 0.0003],
        t: [t[0], t[1], t[2]],
        w: [wx, wy, wz],
        n: [t[1] * wz - t[2] * wy, t[2] * wx - t[0] * wz, t[0] * wy - t[1] * wx],
        vn: [N.x, N.y, N.z],
        width: width * (1 - 0.18 * sN),
        v: vRoot + (strip.v1 - vRoot) * sN,
        s: sN,
        swing: hang > 0.0003 ? { arm: [0, -2 * hang, 0], turn: 0.5, local: 0 } : undefined,
        rest,
      });
    }
    const from = b.vertexCount;
    b.addCard(rows, 2, 0, strip, r(), 0);
    fur++;
    const own = part >= 1 && part <= 4 ? src.partColors[part - 1] : null;
    if (part >= 5) mark(from, LASH_COLOR[0], LASH_COLOR[1], LASH_COLOR[2], 255, -1);
    else if (own && own.w > 0.5) mark(from, own.x, own.y, own.z, 255, -1);
    else mark(from, 0, 0, 0, 128, -1);
  };

  eachStrand(src.scalp, src.face, src.faceUniforms, src.lean, src.bend, card, {
    spine: true,
    scalp: (i, r) => i < src.scalpCum[groups] && keepKey(r) < share,
    face: (i, r) => {
      // The lashes come first in their buffer, in no order: a share of them by their own number.
      if (i < lashes) return fract(r[1] * 91.7 + r[2] * 13.1) < LASH_SHARE[lod];
      if (faceRnd && faceRnd[i * 4 + 3] >= 4.5) return false;
      return i < src.faceCum[groups] && keepKey(r) < share;
    },
  });
  const furCards = fur;

  if (src.mass) coilCards(b, src, lod, strips.tufts, mark);

  let v = 0;
  b.applyOcclusion((_x, _y, _z, s) => {
    const ao = shade[v++];
    // Short hair: roots sit in the shade of their neighbours, tips catch the light.
    // A clump of coils: its tucked-in ends are in the coat's shade, its middle stands in the light.
    // (Only a little: cards overlap like shingles, and a dark root against the next card's bright tip would show every one.)
    return ao < 0 ? 0.74 + 0.26 * s : ao * (0.4 + 0.6 * Math.sin(Math.PI * s));
  });
  return { mesh: b.finish(), tint: new Uint8Array(tint), furCards };
}

/** Coil cards over the body of a mass of hair: each a clump of coils lying on the surface, arched, turned its own way. */
function coilCards(b: CardBuilder, src: StandInSource, lod: number, tufts: StripRect[], mark: (from: number, r: number, g: number, bl: number, a: number, ao: number) => void) {
  const g = src.mass!;
  const index = g.getIndex();
  if (!index || !tufts.length) return;
  const P = g.getAttribute('position').array as Float32Array, Nn = g.getAttribute('normal').array as Float32Array;
  const len = g.getAttribute('aLen')?.array as Float32Array | undefined, aoAttr = g.getAttribute('aAO')?.array as Float32Array | undefined;
  // The scalp under each point of the body: the body leans about it when the head turns, and its coil cards with it.
  const roots = g.getAttribute('aRoot')?.array as Float32Array | undefined, hold = src.style.holdLength ?? 1;
  const idx = index.array;
  // A style with clumps of coils of its own (drawn as cards already) needs fewer.
  const clump = src.style.texture?.clump ?? 0.5, own = Math.min(1, Math.max(0, (clump - 0.5) / 0.22));
  const density = COILS_PER_M2 * (1 - 0.65 * own * own * (3 - 2 * own)) * Math.min(1.4, Math.max(0.5, src.style.shape?.density ?? 1));
  const size = tuftLayer(src.style).width / 0.72;
  const share = COIL_SHARE[lod], wide = Math.min(2.6, 1 / Math.sqrt(share));
  const steps = lod <= 1 ? 4 : 2, cross: 2 | 3 = lod <= 1 ? 3 : 2;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, bb = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = P[bb] - P[a], uy = P[bb + 1] - P[a + 1], uz = P[bb + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    const r = rng(i * 2246822519 + 3266489917 + (src.style.seed | 0));
    const want = area * density;
    const count = Math.floor(want) + (r() < want - Math.floor(want) ? 1 : 0);
    for (let k = 0; k < count; k++) {
      let s = r(), t = r();
      if (s + t > 1) {
        s = 1 - s;
        t = 1 - t;
      }
      const key = r(), ang = r() * Math.PI * 2, long = 0.8 + 0.5 * r(), proud = 0.35 + 0.4 * r(), twist = (r() - 0.5) * 1.6, pick = r(), random = r(), level = r() < 0.3 ? 0.75 + 0.2 * r() : 1;
      // Each coarser level keeps a part of the cards of the finer one.
      if (key >= share) continue;
      const wgt = 1 - s - t;
      const px = P[a] * wgt + P[bb] * s + P[c] * t, py = P[a + 1] * wgt + P[bb + 1] * s + P[c + 1] * t, pz = P[a + 2] * wgt + P[bb + 2] * s + P[c + 2] * t;
      let nx = Nn[a] * wgt + Nn[bb] * s + Nn[c] * t, ny = Nn[a + 1] * wgt + Nn[bb + 1] * s + Nn[c + 1] * t, nz = Nn[a + 2] * wgt + Nn[bb + 2] * s + Nn[c + 2] * t;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      const ia = idx[i], ib = idx[i + 1], ic = idx[i + 2];
      const shell = len && len[ia] >= 0 ? len[ia] : src.shell;
      const ao = aoAttr ? aoAttr[ia] * wgt + aoAttr[ib] * s + aoAttr[ic] * t : 1;
      const rx = roots ? roots[a] * wgt + roots[bb] * s + roots[c] * t : px, ry = roots ? roots[a + 1] * wgt + roots[bb + 1] * s + roots[c + 1] * t : py, rz = roots ? roots[a + 2] * wgt + roots[bb + 2] * s + roots[c + 2] * t : pz;
      const lean = massTurn(Math.hypot(px - rx, py - ry, pz - rz), hold);
      // A direction along the surface.
      const ax: Vec3 = Math.abs(ny) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      let e1x = ny * ax[2] - nz * ax[1], e1y = nz * ax[0] - nx * ax[2], e1z = nx * ax[1] - ny * ax[0];
      const el = Math.hypot(e1x, e1y, e1z) || 1;
      e1x /= el;
      e1y /= el;
      e1z /= el;
      const e2x = ny * e1z - nz * e1y, e2y = nz * e1x - nx * e1z, e2z = nx * e1y - ny * e1x;
      const tx = e1x * Math.cos(ang) + e2x * Math.sin(ang), ty = e1y * Math.cos(ang) + e2y * Math.sin(ang), tz = e1z * Math.cos(ang) + e2z * Math.sin(ang);
      // Across the card, along the surface too.
      const w0x = ty * nz - tz * ny, w0y = tz * nx - tx * nz, w0z = tx * ny - ty * nx;
      const length = size * long * Math.min(1.8, wide) * 1.1, width = size * 0.8 * wide;
      // The surface curves away under a straight card: its ends are let down to it.
      const R = Math.max(0.05, Math.hypot(px - HEAD_CENTRE[0], py - HEAD_CENTRE[1], pz - HEAD_CENTRE[2]));
      const strip = tufts[Math.floor(pick * tufts.length)];
      const rows: CardRow[] = [];
      for (let j = 0; j <= steps; j++) {
        const f = j / steps, d = (f - 0.5) * length;
        // Ends tucked into the coat, the middle standing proud of it.
        const lift = shell * level * (0.12 + proud * Math.sin(Math.PI * f)) - (d * d) / (2 * R);
        const tw = twist * (f - 0.5), ct = Math.cos(tw), st = Math.sin(tw);
        // The card's own direction dips at its ends as the surface does.
        const dx = tx - nx * (d / R), dy = ty - ny * (d / R), dz = tz - nz * (d / R);
        const dl = Math.hypot(dx, dy, dz) || 1;
        const vnx = nx + tx * (d / R), vny = ny + ty * (d / R), vnz = nz + tz * (d / R);
        const vl = Math.hypot(vnx, vny, vnz) || 1;
        const wx = w0x * ct + nx * st, wy = w0y * ct + ny * st, wz = w0z * ct + nz * st;
        const tt: Vec3 = [dx / dl, dy / dl, dz / dl];
        const p: Vec3 = [px + tx * d + nx * lift, py + ty * d + ny * lift, pz + tz * d + nz * lift];
        rows.push({
          p,
          swing: lean >= 0.004 ? { arm: [p[0] - rx, p[1] - ry, p[2] - rz], turn: lean, local: lean } : undefined,
          t: tt,
          w: [wx, wy, wz],
          n: [tt[1] * wz - tt[2] * wy, tt[2] * wx - tt[0] * wz, tt[0] * wy - tt[1] * wx],
          vn: [vnx / vl, vny / vl, vnz / vl],
          width,
          v: strip.v0 + (strip.v1 - strip.v0) * f,
          s: f,
        });
      }
      const from = b.vertexCount;
      b.addCard(rows, cross, 0.3, strip, random, 0);
      // (A clump is lit all over, darker only where the body is: in its hollows.)
      mark(from, 0, 0, 0, 0, Math.max(0.3, Math.min(1, 0.42 + 0.4 * ao)));
    }
  }
}
