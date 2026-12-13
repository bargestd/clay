// A worn garment's colours past its materials' own, and a print on it (Kobina, 21 Nov: "for ones that can be colored,
// let's add a way to choose a number of colors"; "if we can slap art on them, add settings for those too").
//
// The colour zones are read off the garment as fitted, so any garment has them, an artist's as much as a fixture's:
//   0 the main, the tint slot's colour;
//   1 the trims: the cloth within TRIM of an opening along the cloth (a collar, cuffs, a hem, a waistband, the legs'
//     hems, a hat's rim, a shoe's collar);
//   2 the limbs: a top's sleeves (out past its hem's sides, nearer a sleeve's opening than the neck or the hem), a
//     bottom's legs (nearer a leg's opening than the waist), a hat's brim (out past its rim), a shoe's sole (its
//     lowest SOLE share);
//   3 a band: across a top's chest or a bottom's thighs, a hat's band over its rim, a shoe's toe cap.
// Each zone past the main takes the outfit item's colour (OutfitItem.colours); a zone a garment doesn't have (a vest's
// sleeves) is left the main's.
//
// The prints (Kobina, 27 Nov: "add support for back and sleeves"): one on each placement, the garment's front, its back
// and each sleeve, projected onto it as fitted from the fitted rest's positions and normals (an attribute of their own,
// so it moves with the cloth as it is posed and never slides). The front's and back's are along the body's front; a
// sleeve's along its arm, up toward the shoulder and out from the body. Cloth facing away from a print's placement takes
// none, nor cloth deeper under it than its sleeve (the torso's side under the arm). The Wardrobe's prints are drawn here in one colour (`tint` recolours
// them); an image the user gives is kept as a small data URL in the outfit (ART_MAX px).
import * as THREE from 'three';
import type { ArtSide, GarmentArt } from '../../contract';
import type { Category } from '../format/types';
import type { FittedGarment } from '../runtime/fitter';
import type { RingPlace } from '../runtime/cloth';

/** a trim's width along the cloth from its opening (m) */
export const TRIM = 0.025;
/** a band's height (m) */
export const BAND = 0.07;
/** a shoe's sole: its lowest share of its height */
const SOLE = 0.18;
/** an image the user gives: its longer side at most this (px) */
export const ART_MAX = 256;
/** prints a garment: one a placement (its front, its back, each sleeve) */
export const ART_PRINTS = 4;
/** a sleeve's print's middle on up the arm from the armpit's height (m): the upper arm's outer side, under the
 *  shoulder */
const ART_SLEEVE = 0.02;
/** a sleeve walked up a slab this long at a time (m) */
const SLEEVE_STEP = 0.025;
/** a sleeve's walk turning flatter than its steepest by this (radians): the armpit */
const SLEEVE_FLAT = (20 * Math.PI) / 180;
/** a shoulder's line through the sleeve's outer face this far under the shoulder's tip (m): a patch's height, and
 *  the upper arm's under the armpit */
const SHOULDER_AT = [0.06, 0.13] as const;
/** the sleeve's outer face: its cloth this near its outermost (m; on an arm 5 cm round, 8 cm of it front to back) */
const SHOULDER_FACE = 0.02;

export type ZoneKey = 'trim' | 'limbs' | 'band';
export const ZONE_KEYS: ZoneKey[] = ['trim', 'limbs', 'band'];

/** the zones' names for a category (the main's first), and how many it can have */
export function zoneNames(category: Category): string[] {
  if (category.startsWith('top.')) return ['Main', 'Trims', category === 'top.sleeveless' ? 'Armholes' : 'Sleeves', 'Chest band'];
  if (category.startsWith('bottom.')) return ['Main', 'Waistband & hems', 'Legs', 'Thigh band'];
  if (category === 'headwear.hat') return ['Main', 'Rim', 'Brim', 'Hat band'];
  if (category === 'footwear') return ['Main', 'Collar', 'Sole', 'Toe cap'];
  return ['Main'];
}
export const zonesFor = (category: Category) => zoneNames(category).length;
/** a print can go on it: a top, a bottom, a dress, a hat (not glasses, not shoes) */
export const artFor = (category: Category) => category.startsWith('top.') || category.startsWith('bottom.') || category === 'dress' || category === 'onepiece' || category === 'headwear.hat';
/** where a garment's prints can go: its front and back, and a sleeve's and a shoulder's when it has sleeves (a top's,
 *  a dress's: a ring place `sleeve.L` or `cuff.L`, from `places`, the fitted garment's ring places' names) */
export function artSides(category: Category, places: string[]): ArtSide[] {
  const sleeves = (category.startsWith('top.') || category === 'dress' || category === 'onepiece') && category !== 'top.sleeveless';
  const has = (s: 'L' | 'R') => sleeves && (places.includes(`sleeve.${s}`) || places.includes(`cuff.${s}`));
  return ['front', 'back', ...(has('L') ? ['sleeveL' as const] : []), ...(has('R') ? ['sleeveR' as const] : []),
    ...(has('L') ? ['shoulderL' as const] : []), ...(has('R') ? ['shoulderR' as const] : [])];
}

const LIMB = /^(cuff|sleeve|armhole|leg|ankle)\./;

/** each render vertex's zone (0 main, 1 trim, 2 limbs, 3 band), from the fitted rest */
export function zonesOf(g: FittedGarment): Uint8Array {
  const P = g.positions, n = P.length / 3, cat = g.manifest.category, out = new Uint8Array(n);
  // the render vertices welded by position (a seam's copies are one), and the cloth's edges among them
  const key = new Map<string, number>(), id = new Int32Array(n);
  for (let v = 0; v < n; v++) {
    const k = `${Math.round(P[3 * v] * 1e4)},${Math.round(P[3 * v + 1] * 1e4)},${Math.round(P[3 * v + 2] * 1e4)}`;
    let i = key.get(k);
    if (i === undefined) { i = key.size; key.set(k, i); }
    id[v] = i;
  }
  const m = key.size, adj: number[][] = Array.from({ length: m }, () => []);
  const at = new Float64Array(3 * m);
  for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) at[3 * id[v] + c] = P[3 * v + c];
  for (let t = 0; t < g.index.length; t += 3) for (let e = 0; e < 3; e++) { const a = id[g.index[t + e]], b = id[g.index[t + ((e + 1) % 3)]]; if (a !== b) { adj[a].push(b); adj[b].push(a); } }
  const len = (a: number, b: number) => Math.hypot(at[3 * a] - at[3 * b], at[3 * a + 1] - at[3 * b + 1], at[3 * a + 2] - at[3 * b + 2]);
  const ops = g.openings.map((o) => ({ name: o.name, d: dijkstra(m, adj, len, o.loopVertexIds.filter((r) => r < n).map((r) => id[r])) }));
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[3 * v + c]); hi[c] = Math.max(hi[c], P[3 * v + c]); }
  const mid = (lo[0] + hi[0]) / 2;
  const place = (name: string) => g.places.find((p) => p.name === name);
  // a band's middle height, by category
  let bandAt = (lo[1] + hi[1]) / 2;
  if (cat.startsWith('top.')) { const neck = place('neck'), hem = place('hem'); if (neck && hem) bandAt = hem.centre[1] + 0.62 * (neck.centre[1] - hem.centre[1]); }
  if (cat.startsWith('bottom.')) { const w = place('waist'), legs = g.places.filter((p) => LIMB.test(p.name)); if (w && legs.length) bandAt = w.centre[1] - 0.3 * (w.centre[1] - legs.reduce((s, p) => s + p.centre[1], 0) / legs.length); }
  const rim = place('rim');
  if (cat === 'headwear.hat' && rim) bandAt = rim.centre[1] + 0.025;
  const hem = place('hem'), hemHalf = hem ? hem.radii[0] : (hi[0] - lo[0]) / 4;
  for (let v = 0; v < n; v++) {
    const w = id[v], x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2];
    let near = -1, dn = Infinity;
    ops.forEach((o, i) => { if (o.d[w] < dn) { dn = o.d[w]; near = i; } });
    if (cat === 'footwear') {
      // (a pair: each shoe's own lowest and front)
      const h = hi[1] - lo[1];
      if (dn < TRIM) out[v] = 1;
      else if (y < lo[1] + SOLE * h) out[v] = 2;
      else if (z > hi[2] - 0.22 * (hi[2] - lo[2]) && y < lo[1] + 0.6 * h) out[v] = 3;
      continue;
    }
    if (dn < TRIM) { out[v] = 1; continue; }
    if (cat === 'headwear.hat') {
      if (rim && Math.hypot(x - rim.centre[0], z - rim.centre[2]) > Math.max(rim.radii[0], rim.radii[1]) + 0.01 && y < rim.centre[1] + 0.03) out[v] = 2;
      else if (Math.abs(y - bandAt) < BAND / 4) out[v] = 3;
      continue;
    }
    const limb = near >= 0 && LIMB.test(ops[near].name);
    if (cat.startsWith('top.') && limb && Math.abs(x - mid) > hemHalf) out[v] = 2;
    else if (cat.startsWith('bottom.') && limb) out[v] = 2;
    else if (Math.abs(y - bandAt) < BAND / 2) out[v] = 3;
  }
  return out;
}

function dijkstra(n: number, adj: number[][], len: (a: number, b: number) => number, from: number[]): Float64Array {
  const d = new Float64Array(n).fill(Infinity);
  const h: [number, number][] = [];
  const push = (x: [number, number]) => { h.push(x); let i = h.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } };
  const pop = (): [number, number] => {
    const top = h[0], last = h.pop()!;
    if (h.length) { h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let k = i; if (l < h.length && h[l][0] < h[k][0]) k = l; if (r < h.length && h[r][0] < h[k][0]) k = r; if (k === i) break; [h[k], h[i]] = [h[i], h[k]]; i = k; } }
    return top;
  };
  for (const v of from) { d[v] = 0; push([0, v]); }
  while (h.length) {
    const [dv, v] = pop();
    if (dv > d[v]) continue;
    for (const u of adj[v]) { const nd = dv + len(v, u); if (nd < d[u]) { d[u] = nd; push([nd, u]); } }
  }
  return d;
}

// ---- the prints

export interface Print { id: string; name: string; draw: (c: CanvasRenderingContext2D, s: number) => void }

/** the Wardrobe's own prints, drawn white on clear (a print's tint colours it) */
export const PRINTS: Print[] = [
  { id: 'print:stripes', name: 'Stripes', draw: (c, s) => { for (let i = 0; i < 3; i++) c.fillRect(0.08 * s, (0.22 + 0.22 * i) * s, 0.84 * s, 0.12 * s); } },
  { id: 'print:ring', name: 'Ring', draw: (c, s) => { c.lineWidth = 0.12 * s; c.beginPath(); c.arc(s / 2, s / 2, 0.34 * s, 0, 2 * Math.PI); c.stroke(); } },
  { id: 'print:star', name: 'Star', draw: (c, s) => {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const r = (i % 2 ? 0.19 : 0.45) * s, a = -Math.PI / 2 + (i * Math.PI) / 5; c.lineTo(s / 2 + r * Math.cos(a), s / 2 + r * Math.sin(a)); }
    c.closePath(); c.fill();
  } },
  { id: 'print:wave', name: 'Wave', draw: (c, s) => {
    c.lineWidth = 0.08 * s;
    for (let k = 0; k < 3; k++) { c.beginPath(); for (let i = 0; i <= 40; i++) { const x = (0.06 + 0.88 * (i / 40)) * s; c.lineTo(x, (0.3 + 0.2 * k) * s + 0.06 * s * Math.sin((i / 40) * 4 * Math.PI)); } c.stroke(); }
  } },
  { id: 'print:check', name: 'Check', draw: (c, s) => { const k = s / 6; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2 === 0) c.fillRect(i * k, j * k, k, k); } },
  { id: 'print:diamond', name: 'Diamond', draw: (c, s) => { c.beginPath(); c.moveTo(s / 2, 0.06 * s); c.lineTo(0.88 * s, s / 2); c.lineTo(s / 2, 0.94 * s); c.lineTo(0.12 * s, s / 2); c.closePath(); c.fill(); } },
];

/** a print's (or an image's) texture, made once a source */
export function artTexture(image: string, redraw: () => void, cache: Map<string, THREE.Texture>): THREE.Texture {
  let t = cache.get(image);
  if (t) return t;
  const p = PRINTS.find((x) => x.id === image);
  if (p) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const c = cv.getContext('2d')!;
    c.fillStyle = c.strokeStyle = '#ffffff';
    p.draw(c, 256);
    t = new THREE.CanvasTexture(cv);
  } else {
    t = new THREE.TextureLoader().load(image, () => redraw());
  }
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(image, t);
  return t;
}

/** an image file made small (ART_MAX on its longer side) as a PNG data URL, for the outfit to keep */
export async function smallImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(`${file.name}: not an image this browser reads`)); i.src = url; });
    const k = Math.min(1, ART_MAX / Math.max(img.width, img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
    cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}

/** where a print's placement is on a fitted garment: its middle (the art's x and y are from it), across and up, the
 *  way it faces, and how deep under it the print still takes (a sleeve's: its radius, so the torso's side under the
 *  arm takes none); null where the garment has no such place (a sleeve on a vest) */
export interface ArtFrame { origin: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3; facing: THREE.Vector3; depth: number }
const frames = new WeakMap<FittedGarment, Map<ArtSide, ArtFrame | null>>();
export function artFrame(g: FittedGarment, side: ArtSide): ArtFrame | null {
  let m = frames.get(g);
  if (!m) frames.set(g, (m = new Map()));
  if (!m.has(side)) {
    m.set(side, side === 'sleeveL' || side === 'sleeveR' ? sleeveFrame(g, side === 'sleeveL' ? 1 : -1)
      : side === 'shoulderL' || side === 'shoulderR' ? shoulderFrame(g, side === 'shoulderL' ? 1 : -1) : sideFrame(g, side));
  }
  return m.get(side)!;
}

/** a shoulder's (`sign` 1 the wearer's left, +x): a patch's place, under the shoulder's seam (Kobina, 28 Nov, the
 *  police uniform's "flag on shoulder": its model's flag 3.2 cm under the sleeve's cap; on the sleeve's place, from
 *  the armpit, it sat 12 to 17 cm under the seam, on the turn-up). Its up is the upper arm's, from the elbow to halfway
 *  between the shoulder's tip and the armpit (the joint; a sleeve's walk turns near the armpit, 20 degrees off on the
 *  women's body), then turned front to back onto the sleeve's outer face: the line through its middles (front to
 *  back, the cloth within SHOULDER_FACE of its outermost) at SHOULDER_AT under the tip (the joint's line passes 2 cm
 *  nearer the front there, turned 8 degrees). Its middle on that line at the tip's height (the seam's), on the
 *  cloth; it faces out from the body square to the arm, as a sleeve's. Null without the body's landmarks or a sleeve
 *  on that side */
function shoulderFrame(g: FittedGarment, sign: 1 | -1): ArtFrame | null {
  const sd = sign > 0 ? 'L' : 'R', lm = g.landmarks;
  const tip = lm?.[`shoulderTip.${sd}`], pit = lm?.[`armpit.${sd}`], el = lm?.[`elbow.${sd}`];
  if (!tip || !pit || !el || !g.places.some((p) => p.name === `sleeve.${sd}` || p.name === `cuff.${sd}`)) return null;
  const T = new THREE.Vector3(...tip), A = new THREE.Vector3(...pit), E = new THREE.Vector3(...el);
  const up = T.clone().add(A).multiplyScalar(0.5).sub(E).normalize();
  const facingOf = (u: THREE.Vector3) => new THREE.Vector3(sign, 0, 0).addScaledVector(u, -u.x * sign).setZ(0).normalize();
  let facing = facingOf(up), right = new THREE.Vector3().crossVectors(up, facing).normalize();
  // (the arm's middle at the tip's height; its radius the armpit's way off the arm's line)
  const mid = E.clone().addScaledVector(up, T.clone().sub(E).dot(up));
  const offA = A.clone().sub(E), r = Math.max(0.03, offA.addScaledVector(up, -offA.dot(up)).length());
  const P = g.positions, p = new THREE.Vector3();
  /** the sleeve's outer face `k` under the tip: how far out it is from the arm's line, and its middle across (the
   *  cloth cut square to the arm there, each triangle's crossing a segment: exact on a coarse level, where a slab of
   *  its vertices holds two or three) */
  const face = (k: number): { out: number; across: number } | null => {
    const at = mid.clone().addScaledVector(up, -k), I = g.index;
    const h = (v: number) => (P[3 * v] - at.x) * up.x + (P[3 * v + 1] - at.y) * up.y + (P[3 * v + 2] - at.z) * up.z;
    const seg: number[] = [];
    for (let t = 0; t < I.length; t += 3) {
      let n = 0;
      for (let e = 0; e < 3; e++) {
        const v = I[t + e], w = I[t + (e + 1) % 3], hv = h(v), hw = h(w);
        if ((hv > 0) === (hw > 0)) continue;
        const u = hv / (hv - hw);
        p.set(P[3 * v] + u * (P[3 * w] - P[3 * v]) - at.x, P[3 * v + 1] + u * (P[3 * w + 1] - P[3 * v + 1]) - at.y, P[3 * v + 2] + u * (P[3 * w + 2] - P[3 * v + 2]) - at.z);
        seg.push(p.dot(right), p.dot(facing)); n++;
      }
      if (n === 1) seg.length -= 2;
    }
    let out = -Infinity;
    for (let i = 0; i < seg.length; i += 2) if (Math.abs(seg[i]) < 1.5 * r && seg[i + 1] < 2.5 * r) out = Math.max(out, seg[i + 1]);
    if (!Number.isFinite(out)) return null;
    // (each segment's part within SHOULDER_FACE of the outermost, its ends where it crosses that line)
    const f0 = out - SHOULDER_FACE;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < seg.length; i += 4) {
      const [a, f, b, q] = [seg[i], seg[i + 1], seg[i + 2], seg[i + 3]];
      if (Math.abs(a) > 1.5 * r || Math.abs(b) > 1.5 * r || f > 2.5 * r || q > 2.5 * r || (f < f0 && q < f0)) continue;
      const cut = (f - f0) / (f - q), ends = [f >= f0 ? a : a + cut * (b - a), q >= f0 ? b : a + cut * (b - a)];
      lo = Math.min(lo, ...ends); hi = Math.max(hi, ...ends);
    }
    return Number.isFinite(lo) ? { out, across: (lo + hi) / 2 } : null;
  };
  const [k1, k2] = SHOULDER_AT, f1 = face(k1), f2 = face(k2);
  let across = 0, out = r;
  if (f1 && f2) {
    // (turned by the middles' way front to back up the arm; the line's at the tip's height)
    const lean = (f1.across - f2.across) / (k2 - k1);
    across = f1.across + lean * k1; out = f1.out;
    up.addScaledVector(right, lean).normalize();
    facing = facingOf(up); right = new THREE.Vector3().crossVectors(up, facing).normalize();
  }
  return { origin: mid.addScaledVector(right, across).addScaledVector(facing, out), right, up, facing, depth: 1.1 * r };
}

function boxOf(P: Float32Array): { lo: number[]; hi: number[] } {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < P.length / 3; v++) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[3 * v + c]); hi[c] = Math.max(hi[c], P[3 * v + c]); }
  return { lo, hi };
}

function sideFrame(g: FittedGarment, side: 'front' | 'back'): ArtFrame {
  const cat = g.manifest.category, { lo, hi } = boxOf(g.positions);
  const place = (name: string) => g.places.find((p) => p.name === name);
  let y = (lo[1] + hi[1]) / 2;
  if (cat.startsWith('top.') || cat === 'dress' || cat === 'onepiece') { const neck = place('neck'), hem = place('hem'); if (neck && hem) y = hem.centre[1] + 0.62 * (neck.centre[1] - hem.centre[1]); }
  if (cat.startsWith('bottom.')) { const w = place('waist'); if (w) y = w.centre[1] - 0.22; }
  if (cat === 'headwear.hat') { const rim = place('rim'); if (rim) y = (rim.centre[1] + hi[1]) / 2; }
  const f = side === 'front' ? 1 : -1;
  return { origin: new THREE.Vector3((lo[0] + hi[0]) / 2, y, f > 0 ? hi[2] : lo[2]), right: new THREE.Vector3(f, 0, 0), up: new THREE.Vector3(0, 1, 0), facing: new THREE.Vector3(0, 0, f), depth: 1e3 };
}

/** a sleeve's (`sign` 1 the wearer's left, +x): the sleeve walked up from its opening a slab of its cloth at a time
 *  (each slab's middle the next point, the way bent toward it: round the elbow) until the torso joins (the armpit: the
 *  slab takes the torso's cloth, widens at once, or its middle goes across into the body); the print's middle
 *  ART_SLEEVE on up the arm from there (the upper arm), up toward the shoulder, facing out from the body square to the
 *  arm, on the arm's outer side line (Kobina, 27 Nov: "the sleeve ones have to be on the side not back") */
function sleeveFrame(g: FittedGarment, sign: 1 | -1): ArtFrame | null {
  const end = g.places.find((p) => p.name === `sleeve.${sign > 0 ? 'L' : 'R'}`) ?? g.places.find((p) => p.name === `cuff.${sign > 0 ? 'L' : 'R'}`);
  if (!end || !g.manifest.category.startsWith('top.') && g.manifest.category !== 'dress' && g.manifest.category !== 'onepiece') return null;
  const P = g.positions, n = P.length / 3;
  const c = new THREE.Vector3(...end.centre);
  // (the opening's frame's n is out through it: down the arm; up the sleeve is the other way)
  const dir = new THREE.Vector3(end.frame[3], end.frame[4], end.frame[5]).normalize();
  if (dir.x * sign > 0) dir.negate();
  const p = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), next = new THREE.Vector3();
  /** the cloth in the slab square to `d` through `at`, within `R` of it: its middle (the extents' across it), half its
   *  widest extent, and its share inside the torso's width (`torso` either side of `mx`) */
  const slab = (at: THREE.Vector3, d: THREE.Vector3, R: number, half: number, torso: number, mx: number): { mid: THREE.Vector3; r: number; inside: number } | null => {
    u.set(0, 0, 1).addScaledVector(d, -d.z);
    if (u.lengthSq() < 1e-6) u.set(1, 0, 0).addScaledVector(d, -d.x);
    u.normalize(); w.crossVectors(d, u);
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    let count = 0, inside = 0;
    for (let v = 0; v < n; v++) {
      p.set(P[3 * v] - at.x, P[3 * v + 1] - at.y, P[3 * v + 2] - at.z);
      const t = p.dot(d);
      if (Math.abs(t) > half) continue;
      const a = p.dot(u), b = p.dot(w);
      if (a * a + b * b > R * R) continue;
      lo[0] = Math.min(lo[0], a); hi[0] = Math.max(hi[0], a); lo[1] = Math.min(lo[1], b); hi[1] = Math.max(hi[1], b);
      count++;
      if (Math.abs(P[3 * v] - mx) < torso) inside++;
    }
    if (count < 6) return null;
    const mid = at.clone().addScaledVector(u, (lo[0] + hi[0]) / 2).addScaledVector(w, (lo[1] + hi[1]) / 2);
    return { mid, r: Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 2, inside: inside / count };
  };
  // the torso's half width (its narrowest ring's, a top's hem, a dress's waist): the walk ends where its slab takes
  // cloth inside it (the armpit), never on how the sleeve widens (a gathered sleeve over a narrow cuff by half again)
  const mid = boxOf(P), mx = (mid.lo[0] + mid.hi[0]) / 2;
  const rings = g.places.filter((q) => q.name === 'hem' || q.name === 'waist');
  const torso = 0.95 * (rings.length ? Math.min(...rings.map((q) => q.radii[0])) : 0.15);
  const path: THREE.Vector3[] = [c.clone()], ways: THREE.Vector3[] = [dir.clone()], radii: number[] = [];
  let r0 = Math.max(end.radii[0], end.radii[1]);
  /** a way's climb (radians up from level) */
  const climb = (d: THREE.Vector3) => Math.atan2(d.y, Math.hypot(d.x, d.z));
  let steepest = climb(dir);
  // (a cuff's band first: a gathered sleeve widens at once over it, and its walk turns there)
  const band = end.name.startsWith('cuff') ? 0.1 : 0.04;
  for (let k = 0; k < 48; k++) {
    next.copy(path[path.length - 1]).addScaledVector(dir, SLEEVE_STEP);
    const s = slab(next, dir, Math.min(0.12, 1.5 * r0), SLEEVE_STEP * 0.6, torso, mx);
    if (!s || s.inside > 0.1) break;
    // (or the slab widening at once: the torso's side, a chest wider than its hem. Past the cuff's band only: a
    // gathered sleeve widens at once over its cuff)
    const walked = (path.length - 1) * SLEEVE_STEP;
    if (walked > band && radii.length && s.r > 1.3 * radii[radii.length - 1]) break;
    const step = s.mid.clone().sub(path[path.length - 1]).normalize();
    if (step.dot(dir) <= 0) break;
    // (or the walk turning flat: up the arm it climbs toward the shoulder, round the elbow more steeply; at the armpit
    // the slab takes the torso's side and its middle goes across into the body, its climb SLEEVE_FLAT under the
    // steepest yet)
    if (walked > Math.min(band, 0.05) && climb(step) < steepest - SLEEVE_FLAT) break;
    dir.lerp(step, 0.6).normalize();
    steepest = Math.max(steepest, climb(dir));
    path.push(s.mid); ways.push(dir.clone()); radii.push(s.r);
    r0 = Math.max(0.85 * r0, s.r);
  }
  if (path.length < 2) return null;
  // the print's middle: the upper arm, ART_SLEEVE on up the arm from the armpit (Kobina, 27 Nov: "the sleeve prints
  // should be at the upper arm not elbow side or middle arm"), on its outer side below the shoulder
  const i = path.length - 1;
  const a = path[i].clone().addScaledVector(ways[i], ART_SLEEVE);
  const up = ways[i].clone();
  // (square to the arm in the body's side plane, no turn toward the front or the back: the arm's outer side)
  const facing = new THREE.Vector3(sign, 0, 0).addScaledVector(up, -up.x * sign).setZ(0).normalize();
  const right = new THREE.Vector3().crossVectors(up, facing).normalize();
  // its middle: on the arm's side line through the walk's middle there (the sleeve's own cloth, near that line: the
  // torso's never pulls it to the front or the back), out to the cloth
  const rAt = radii[Math.max(0, i - 1)] ?? r0;
  let out = 0;
  for (let v = 0; v < n; v++) {
    p.set(P[3 * v] - a.x, P[3 * v + 1] - a.y, P[3 * v + 2] - a.z);
    if (Math.abs(p.dot(up)) > 0.015 || Math.abs(p.dot(right)) > 0.5 * rAt) continue;
    const f = p.dot(facing);
    if (f < 2 * rAt) out = Math.max(out, f);
  }
  if (out <= 0) out = rAt;
  return { origin: a.clone().addScaledVector(facing, out), right, up, facing, depth: 1.1 * out };
}

/** a print's places to start from on its placement (Kobina, 27 Nov: "the front prints can be on the top right or top
 *  left, not centre all the time"): the front's middle and each side of the chest (a logo's, the wearer's left or
 *  right), the back's middle and its top under the collar; x and y from the placement's middle (m) and a size, from the
 *  garment's neck and hem rings (`places`: the fitted garment's ring places) so a child's chest has a child's */
export interface ArtSpot { id: string; name: string; x: number; y: number; size: number }
export function artSpots(category: Category, side: ArtSide, places: RingPlace[]): ArtSpot[] {
  const top = category.startsWith('top.') || category === 'dress' || category === 'onepiece';
  const neck = places.find((p) => p.name === 'neck'), hem = places.find((p) => p.name === 'hem');
  if (!top || !neck || !hem || side.startsWith('sleeve') || side.startsWith('shoulder')) return [];
  // (the placement's middle is 0.62 of the way from the hem up to the neck: sideFrame)
  const above = 0.38 * (neck.centre[1] - hem.centre[1]), half = hem.radii[0];
  const r = (x: number) => Math.round(x * 1000) / 1000;
  const chest = { y: r(0.42 * above), size: r(Math.min(0.1, 0.42 * half)) };
  // (the front's across is toward the wearer's left: its frame's right, +x)
  if (side === 'front') return [
    { id: 'centre', name: 'Centre', x: 0, y: 0, size: 0.16 },
    { id: 'chestL', name: 'Left chest', x: r(0.5 * half), ...chest },
    { id: 'chestR', name: 'Right chest', x: r(-0.5 * half), ...chest },
  ];
  return [
    { id: 'centre', name: 'Centre', x: 0, y: 0, size: 0.2 },
    { id: 'upper', name: 'Upper back', x: 0, y: r(0.62 * above), size: r(Math.min(0.12, 0.5 * half)) },
  ];
}

/** the prints' uniforms (one set a garment, shared by its materials): ART_PRINTS of each, a print's maps apart */
export interface ArtUniforms {
  artOn: { value: number[] }; artOrigin: { value: THREE.Vector3[] }; artRight: { value: THREE.Vector3[] }; artUp: { value: THREE.Vector3[] };
  artFacing: { value: THREE.Vector3[] }; artSize: { value: THREE.Vector2[] }; artOpacity: { value: number[] }; artTint: { value: THREE.Color[] };
  artTinted: { value: number[] }; artTurn: { value: number[] }; artDepth: { value: number[] };
  [map: `artMap${number}`]: { value: THREE.Texture | null };
}
const each = <T>(f: () => T) => Array.from({ length: ART_PRINTS }, f);
export function artUniforms(): ArtUniforms {
  const u: ArtUniforms = {
    artOn: { value: each(() => 0) }, artOrigin: { value: each(() => new THREE.Vector3()) }, artRight: { value: each(() => new THREE.Vector3(1, 0, 0)) },
    artUp: { value: each(() => new THREE.Vector3(0, 1, 0)) }, artFacing: { value: each(() => new THREE.Vector3(0, 0, 1)) }, artSize: { value: each(() => new THREE.Vector2(0.2, 0.2)) },
    artOpacity: { value: each(() => 1) }, artTint: { value: each(() => new THREE.Color(1, 1, 1)) }, artTinted: { value: each(() => 0) }, artTurn: { value: each(() => 0) },
    artDepth: { value: each(() => 1e3) },
  };
  for (let i = 0; i < ART_PRINTS; i++) u[`artMap${i}`] = { value: null };
  return u;
}

/** a garment's prints set into its uniforms (none, or a placement it hasn't: that print off); `tex` a print's texture */
export function setArt(u: ArtUniforms, g: FittedGarment, arts: GarmentArt[] | null | undefined, tex: (image: string) => THREE.Texture): void {
  const list = (arts ?? []).slice(0, ART_PRINTS);
  for (let i = 0; i < ART_PRINTS; i++) {
    const art = list[i], f = art ? artFrame(g, art.side) : null;
    u.artOn.value[i] = 0;
    if (!art || !f) { u[`artMap${i}`].value = null; continue; }
    const t = tex(art.image);
    u.artOn.value[i] = 1;
    u[`artMap${i}`].value = t;
    u.artOrigin.value[i].copy(f.origin).addScaledVector(f.right, art.x).addScaledVector(f.up, art.y);
    u.artRight.value[i].copy(f.right); u.artUp.value[i].copy(f.up); u.artFacing.value[i].copy(f.facing);
    u.artDepth.value[i] = f.depth;
    // (the image's own shape: its longer side `size`)
    const img = t.image as { width?: number; height?: number } | undefined, w = img?.width ?? 1, h = img?.height ?? 1;
    u.artSize.value[i].set(w >= h ? art.size : (art.size * w) / h, h >= w ? art.size : (art.size * h) / w);
    u.artOpacity.value[i] = Math.max(0, Math.min(1, art.opacity));
    u.artTurn.value[i] = (art.turn * Math.PI) / 180;
    u.artTinted.value[i] = art.tint ? 1 : 0;
    if (art.tint) u.artTint.value[i].setRGB(art.tint[0], art.tint[1], art.tint[2], THREE.SRGBColorSpace);
  }
}

/** one print over the colour: the fitted rest's place on it (its frame's across and up, turned), where the rest faces
 *  its way (fading in from 0.15 to 0.35) and lies no deeper under it than its depth */
const paintOne = (i: number) => `
if (artOn[${i}] > 0.5) {
  vec3 d = vArtPos - artOrigin[${i}];
  float face = dot(nArt, artFacing[${i}]);
  vec2 q = vec2(dot(d, artRight[${i}]), dot(d, artUp[${i}]));
  float c = cos(artTurn[${i}]), s = sin(artTurn[${i}]);
  vec2 uv = vec2(c * q.x + s * q.y, -s * q.x + c * q.y) / artSize[${i}] + 0.5;
  // (sampled outside any branch on the place, so its mip level is the cloth's and not the branch's edge: a faint
  // frame round the print otherwise; the place is a factor)
  vec4 a = texture2D(artMap${i}, uv);
  float on = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0) * step(-artDepth[${i}], dot(d, artFacing[${i}]));
  float k = on * a.a * artOpacity[${i}] * smoothstep(0.15, 0.35, face);
  diffuseColor.rgb = mix(diffuseColor.rgb, artTinted[${i}] > 0.5 ? artTint[${i}] * a.rgb : a.rgb, k);
}`;

/** a garment material taught the prints: the fitted rest's position and normal (`artPos`, `artNrm`) give its place on
 *  each, over the material's own colour */
export function patchArt(mat: THREE.MeshStandardMaterial, u: ArtUniforms): void {
  const N = ART_PRINTS;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 artPos;
attribute vec3 artNrm;
varying vec3 vArtPos;
varying vec3 vArtNrm;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vArtPos = artPos;
vArtNrm = artNrm;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float artOn[${N}]; uniform vec3 artOrigin[${N}]; uniform vec3 artRight[${N}]; uniform vec3 artUp[${N}]; uniform vec3 artFacing[${N}];
uniform vec2 artSize[${N}]; uniform float artTurn[${N}]; uniform float artOpacity[${N}]; uniform vec3 artTint[${N}]; uniform float artTinted[${N}];
uniform float artDepth[${N}];
${Array.from({ length: N }, (_, i) => `uniform sampler2D artMap${i};`).join(' ')}
varying vec3 vArtPos;
varying vec3 vArtNrm;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 nArt = normalize(vArtNrm);
${Array.from({ length: N }, (_, i) => paintOne(i)).join('')}
}`);
  };
  mat.customProgramCacheKey = () => 'wardrobe-art';
}
