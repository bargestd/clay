// Bespoke's copies (Kobina, 29 Nov 2026: "check the session that made the blender for reference shots and rebuild
// it"): a garment's editor and close levels made from its Blender model's pieces as they were made, not from a block.
// The Ghana police uniform was modelled in Blender (the session "Ghana police attire 3D model", /Volumes/Arx
// 1T/police-shadas): its shirts and trousers with their pockets, flaps, zips, epaulettes, turn-ups, tabs, belt and
// buttons. A garment's pieces are carried from the model's mannequin onto its line's reference (a registration of the
// two bodies), thinned to the editor's and the close level's budgets, their UVs in metres, a piece an island
// (tools/human/bespoke/copy/export_copy.py writes tools/human/bespoke/copies/<file>.json.gz). Here each level is made of
// them as a garment's parts are (parts.ts withParts): its cloth the model's own surface and openings, each soft piece a
// slab as deep as the model's solidify made it, its buttons round domes set on the pieces the model's sat on, its buckle the police buckle
// (a crest medallion with its lettered ring, its wings and two slotted frames, Kobina's photo), and its flag an
// embroidered patch with a merrowed edge, red at the top. The street's far levels are still the block's (make.ts).
import { add, cross, dot, len, mul, sub, unit, type V3 } from './body';
import type { Built } from './mesh';
import { lookPartsOf, type Recipe } from './recipe';
import { barFrame, crestRelief, lathe, merged, PART_MATERIALS, partLooks, slabOfTris, tube, withParts, type Piece, type Pieces } from './parts';

/** a piece as exported: its role (part: the garment's own cloth; zip: a zip's tape; teeth: its teeth; hardware: its
 *  slider and pull; belt: the webbing; flag: the patch; sock: the field trousers' ribbed cuff, drawn plain), its thickness (the model's solidify, laid in under its face),
 *  its points (Adam's frame), triangles and UVs (two a corner, metres) */
export interface CopyPiece { name: string; role: string; thick: number; pos: number[]; tri: number[]; uv: number[] }
export interface CopyButton { name: string; c: V3; n: V3; r: number; h: number; metal: boolean }
export interface CopyFrame { name: string; c: V3; ax: V3; ay: V3; az: V3; w: number; h: number; t: number }
export interface CopyLevel {
  main: { pos: number[]; tri: number[]; uv: number[]; openings: Record<string, number[]> };
  parts: CopyPiece[]; buttons: CopyButton[];
  /** the belt's buckle: its medallion (middle, out, radius, depth) and its frames */
  buckle?: { c: V3; n: V3; r: number; h: number; frames: CopyFrame[] };
}
/** a line of stitching sewn on the garment by hand (the part editor's Stitches tab, Kobina, 3 Dec 2026: "stitches
 *  editing"): its name, its rows' code (look.ts STITCH_ROWS), its lines (each its points, the copy's frame, three a
 *  point, and whether its last joins its first). The look lays each on the surface nearest it */
export interface CopyStitch { name: string; code: number; lines: { pts: number[]; closed: boolean }[] }
/** a garment's copy: its view layer in the model, its kind, its levels (the editor's, the close one), its flag's size;
 *  with the hand edits laid over it (hand.ts withHand), the stitching sewn by hand, and each piece's outline stitched as
 *  the hand chose (its rows' code; 0: none) */
export interface Copy { id: string; layer: string; kind: 'shirt' | 'trousers'; levels: CopyLevel[]; flag?: [number, number]; sewn?: CopyStitch[]; outline?: Record<string, number> }

/** a look of a piece of its own (the part editor's Fabric tab: hand.ts withHandLooks), by its kind in the recipe's
 *  looks: `piece:<its name>` (the cloth's 'piece:cloth') */
export const pieceKind = (name: string) => `piece:${name}`;
/** UVs (two a corner, metres) turned `deg` degrees round their island's middle and moved `off` (m): a piece's fabric
 *  laid another way (its grain on the bias, a stripe across) */
export function turnedUv(uv: readonly number[], deg: number, off?: readonly [number, number]): number[] {
  if (!deg && !off?.[0] && !off?.[1]) return uv.slice();
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (let i = 0; i < uv.length; i += 2) { u0 = Math.min(u0, uv[i]); u1 = Math.max(u1, uv[i]); v0 = Math.min(v0, uv[i + 1]); v1 = Math.max(v1, uv[i + 1]); }
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), out: number[] = [];
  for (let i = 0; i < uv.length; i += 2) {
    const x = uv[i] - cu, y = uv[i + 1] - cv;
    out.push(cu + c * x - s * y + (off?.[0] ?? 0), cv + s * x + c * y + (off?.[1] ?? 0));
  }
  return out;
}

/** the island the copy's own pieces (a flag's merrowed edge) are drawn on, past the export's */
const OWN_ISLAND = 60;
/** a merrowed edge's cord: its radius (a patch's overlocked border, about 3 mm across) */
const MERROW_R = 0.0014;

const v3 = (a: ArrayLike<number>, i: number): V3 => [a[3 * i], a[3 * i + 1], a[3 * i + 2]];

/** a surface as it is, one-sided (the editor draws a garment's two sides): a piece the model closed itself (a collar
 *  made two-ply), or a zip's teeth */
function sheet(P: V3[], tri: number[], uv: number[]): Built {
  let area = 0;
  for (let t = 0; t < tri.length; t += 3) area += len(cross(sub(P[tri[t + 1]], P[tri[t]]), sub(P[tri[t + 2]], P[tri[t]]))) / 2;
  return { pos: new Float32Array(P.flat()), tri: Uint32Array.from(tri), uv: Float32Array.from(uv), openings: [], outer: { triangles: tri.length / 3, area }, pushed: { max: 0, p90: 0 } };
}

/** a shirt's or a trouser's button as the model's: a low dome of `r` and `h` deep, its back flat on the cloth, round
 *  (Kobina, 29 Nov: "can't draw smooth circles": ten sides were) */
export function dome(b: CopyButton, M: number): Built {
  const n = unit(b.n), h = Math.max(0.0018, Math.min(0.004, b.h)), base = sub(b.c, mul(n, h / 2)), r = b.r;
  return lathe(base, n, [[0, h], [0.7 * r, 0.82 * h], [r, 0.3 * h], [0.95 * r, 0], [0, 0]], M);
}

/** the police buckle (Kobina's photo, 29 Nov; the police photos' ref2): a round medallion, the crest in relief on its
 *  field inside a raised ring that carries the lettering (satin, the letters' texture), its rim polished; behind it,
 *  either side, a triangular wing (satin) out to a rectangular frame with a slot the webbing runs through. The model's
 *  medallion and frames give the places; `belt` the webbing's way round (its points) */
export function buckle(B: NonNullable<CopyLevel["buckle"]>, M: number, belt: V3[], beltThick: number): Piece[] {
  const n = unit(B.n), R = B.r, out: Piece[] = [];
  // (the medallion's way up: the frames' up, square to n)
  const up0 = B.frames.length ? B.frames[0].ay : [0, 1, 0] as V3, up = unit(sub(up0, mul(n, dot(up0, n)))), across = cross(up, n);
  const base = sub(B.c, mul(n, 0.0022));
  // (its outline out from the middle: the field, a groove, the lettered ring's flat top, a groove, the rim, its edge
  // and back)
  const prof: [number, number][] = [[0, 0.0042], [0.4 * R, 0.0041], [0.62 * R, 0.0038], [0.66 * R, 0.0034], [0.69 * R, 0.0047], [0.87 * R, 0.0047], [0.9 * R, 0.0036], [0.93 * R, 0.0036], [0.96 * R, 0.005], [R, 0.0046], [R, 0.0008], [0.96 * R, 0], [0, 0]];
  const med = lathe(base, n, prof, M);
  const mm: number[] = [];
  for (let t = 0; t < med.tri.length; t += 3) {
    const c = mul(add(add(v3(med.pos, med.tri[t]), v3(med.pos, med.tri[t + 1])), v3(med.pos, med.tri[t + 2])), 1 / 3);
    const d = sub(c, base), r = len(sub(d, mul(n, dot(d, n))));
    mm.push(r > 0.68 * R && r < 0.88 * R && dot(d, n) > 0.004 ? 4 : 2);
  }
  // (the crest on the field, as the earlier buckle's: its outline's relief, sized to the medallion: crest.ts is
  // drawn for one of 2.8 cm)
  const crest = crestRelief(base, n, up, across, 0.0036, 0.0049, R / 0.028, 0.001);
  out.push({ built: merged(med, crest), rigid: 'buckle.medallion', mat: 2, mats: [...mm, ...Array<number>(crest.tri.length / 3).fill(4)] });
  for (const f of B.frames) {
    // (each frame where the model's was; its slot the webbing's height and a third of its width; its bars 3 mm)
    const az0 = unit(f.az), ay = unit(sub(f.ay, mul(az0, dot(f.ay, az0)))), ax0 = cross(ay, az0);
    const H = Math.max(0.05, f.h), W = Math.max(0.02, Math.min(0.026, f.w)), T = 0.0028, side = dot(sub(f.c, B.c), across) > 0 ? 1 : -1;
    // (threaded as the model's and the service's own: the webbing comes out of the slot under the inner bar, beside the
    // medallion, and goes back over the outer one, so the inner bar stands in front of the webbing and the outer one
    // behind it, the frame turned about its upright to put each 0.5 mm off the webbing's face or back. Laid flat in
    // the webbing, both bars over it, the inner one hid under the wing and the outer one showed: brackets facing the
    // medallion)
    let face = f.c, best = Infinity;
    for (const p of belt) { const q = len(sub(p, f.c)); if (q < best) { best = q; face = p; } }
    const inward = dot(sub(B.c, f.c), ax0) > 0 ? 1 : -1, bar = (W - (W - 0.008)) / 2;
    const front = T / 2 + 0.0005, back = -(beltThick + T / 2 + 0.0005);
    const tilt = Math.asin(Math.min(0.7, (front - back) / (W - bar)));
    const ax = add(mul(ax0, Math.cos(tilt)), mul(az0, inward * Math.sin(tilt))), az = cross(ax, ay);
    const c = add(f.c, mul(az0, dot(sub(face, f.c), az0) + (front + back) / 2));
    out.push({ built: barFrame(c, ax, ay, az, W, H, W - 0.008, H - 0.008, T, 0.0005), rigid: `buckle.frame.${side > 0 ? 'L' : 'R'}`, mat: 2 });
    // (the wing: a flat triangle from under the medallion's edge out to the frame's inner bar, its foot along the bar
    // two thirds of its height, behind the medallion's face; satin)
    const inner = add(c, mul(ax, inward * (W / 2 - bar))), tip = add(base, mul(across, side * 0.55 * R));
    const z0 = 0.0004, z1 = 0.0019, hh = 0.33 * H;
    const P: V3[] = [];
    for (const z of [z1, z0]) {
      const lift = (p: V3) => add(sub(p, mul(n, dot(sub(p, base), n))), mul(n, z));
      P.push(lift(tip), lift(add(inner, mul(up, hh))), lift(add(inner, mul(up, -hh))));
    }
    const tri = [0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0];
    // (wound out: its face toward n)
    const fn = cross(sub(P[1], P[0]), sub(P[2], P[0]));
    if (dot(fn, n) < 0) for (let t = 0; t < tri.length; t += 3) [tri[t + 1], tri[t + 2]] = [tri[t + 2], tri[t + 1]];
    out.push({ built: { pos: new Float32Array(P.flat()), tri: Uint32Array.from(tri), uv: new Float32Array(2 * tri.length).fill(0.001), openings: [], outer: { triangles: tri.length / 3, area: 0 }, pushed: { max: 0, p90: 0 } }, rigid: `buckle.wing.${side > 0 ? 'L' : 'R'}`, mat: 4 });
  }
  return out;
}

/** a level of the garment from its copy: its cloth, its pieces on it (withParts: the soft ones' outlines stitched by
 *  the look, the rigid ones moved as made) */
export function copyLevel(r: Recipe, copy: Copy, li: number): Built {
  const L = copy.levels[li];
  if (!L) throw new Error(`copy ${copy.id}: no level ${li}`);
  const P = (a: number[]): V3[] => Array.from({ length: a.length / 3 }, (_, i) => v3(a, i));
  const m = sheet(P(L.main.pos), L.main.tri, L.main.uv);
  m.openings = Object.entries(L.main.openings).map(([name, loop]) => ({ name, loop }));
  const all = lookPartsOf(r), looks = partLooks(all), lookMat = (kind: string) => {
    const j = looks.findIndex((l) => l.part.kind === kind);
    return j < 0 ? 0 : PART_MATERIALS.length + j;
  };
  // (a piece's look of its own, the hand's: its material, and its fabric turned and moved)
  const own = (name: string) => all.find((l) => l.kind === pieceKind(name));
  const uvOf = (name: string, uv: number[]) => { const l = own(name); return l && (l.rotate || l.offset) ? turnedUv(uv, Number(l.rotate) || 0, l.offset as [number, number] | undefined) : uv; };
  m.uv = Float32Array.from(uvOf('cloth', L.main.uv));
  const pieces: Pieces = [];
  for (const p of L.parts) {
    const pts = P(p.pos);
    switch (p.role) {
      case 'hardware':
        pieces.push({ built: sheet(pts, p.tri, p.uv), rigid: `zip.${p.name}`, mat: 2 });
        break;
      case 'teeth':
        pieces.push({ built: sheet(pts, p.tri, p.uv), mat: 3, plain: true });
        break;
      default: {
        const uv = uvOf(p.name, p.uv), built = p.thick > 0 ? slabOfTris(pts, p.tri, uv, p.thick) : sheet(pts, p.tri, uv);
        const mine = own(p.name), mat = mine && (mine.tint || mine.fabric) ? lookMat(pieceKind(p.name)) : p.role === 'part' ? 0 : lookMat(p.role);
        const stitch = copy.outline?.[p.name];
        pieces.push({ built, mat, name: p.name, ...(p.role === 'zip' || p.role === 'sock' ? { plain: true } : {}), ...(stitch !== undefined ? { stitch } : {}) });
        if (p.role === 'flag') pieces.push(...merrow(pts, p.tri, p.thick, lookMat('merrow')));
      }
    }
  }
  // (the close level's buttons rounder by fewer sides and plain: they are most of its triangles)
  // (20 sides, 120 triangles: a level is held to its category's budget when it is read back, and the crest in relief,
  // 114 triangles more a button, took the Office shirts 3,000 over it)
  for (const b of L.buttons) pieces.push({ built: dome(b, li ? 12 : 20), rigid: `button.${b.name}`, mat: b.metal ? 2 : 1 });
  const webbing = L.parts.filter((p) => p.role === 'belt');
  if (L.buckle) pieces.push(...buckle(L.buckle, li ? 24 : 36, webbing.flatMap((p) => P(p.pos)), webbing[0]?.thick ?? 0.003));
  const out = withParts(m, pieces);
  // (the stitching sewn by hand, and the cloth's own outline as the hand chose: look.ts draws them)
  if (copy.sewn?.length) out.sewn = copy.sewn.flatMap((x) => x.lines.filter((l) => l.pts.length >= 6).map((l) => ({ pts: P(l.pts), closed: l.closed, code: x.code })));
  if (copy.outline?.cloth !== undefined && out.surfaces?.[0]) out.surfaces[0] = { ...out.surfaces[0], stitch: copy.outline.cloth };
  return out;
}

/** a patch's merrowed edge: a cord round its outline, over the edge of its thickness */
function merrow(P: V3[], tri: number[], thick: number, mat: number): Piece[] {
  const n = P.length, count = new Map<number, number>(), key = (a: number, b: number) => (a < b ? a * n + b : b * n + a);
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = tri[t + k], b = tri[t + (k + 1) % 3], q = key(a, b); count.set(q, (count.get(q) ?? 0) + 1); }
  const next = new Map<number, number>(), N: V3[] = P.map(() => [0, 0, 0]);
  for (let t = 0; t < tri.length; t += 3) {
    const cr = cross(sub(P[tri[t + 1]], P[tri[t]]), sub(P[tri[t + 2]], P[tri[t]]));
    for (let k = 0; k < 3; k++) {
      N[tri[t + k]] = add(N[tri[t + k]], cr);
      const a = tri[t + k], b = tri[t + (k + 1) % 3];
      if (count.get(key(a, b)) === 1) next.set(a, b);
    }
  }
  // (the longest outline: the patch's edge)
  let best: number[] = [];
  const seen = new Set<number>();
  for (const v0 of next.keys()) {
    if (seen.has(v0)) continue;
    const loop: number[] = [];
    for (let v: number | undefined = v0; v !== undefined && !seen.has(v); v = next.get(v)) { seen.add(v); loop.push(v); }
    if (loop.length > best.length) best = loop;
  }
  if (best.length < 4) return [];
  const path = [...best, best[0]].map((v) => sub(P[v], mul(unit(N[v]), thick / 2)));
  return [{ built: tube(path, () => MERROW_R, OWN_ISLAND, 6), mat, plain: true }];
}
