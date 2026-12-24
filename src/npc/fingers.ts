// Hand shapes (Kobina, 12 Nov 2026: fingers posed; "some should use a grip, like the phone holding and things carrying
// people"). The Sketchfab people's near and close levels have finger bones (src/npc/pose.ts FINGER_NAMES, after the
// rig's 18); the clips have none. A finger bone is drawn as its hand's matrix times its joint's place in a hand shape:
// the finger bones' skinning matrices with the hand still (pose.ts fingerSkins), made here once at load for each
// skeleton and shape, in a texture of 90 texels a row (30 bones x 3), a row a skeleton and shape. A hand holds the
// grip while its clip holds something (people.json fingers.grips: the phone's, the head load's right hand on its rim),
// else it is as modelled. The drivers have a row a car of their own (src/npc/driver.ts).
//
// Who drinks at a beach bar holds a glass or a bottle (22 Dec 2026): each body's own hand closed on it, worked out on Adam's
// hands (tools/human/wardrobe/street_holds.mjs, people.json `holds`), its wrist turned a little so that the rim comes to that
// body's lips. A row a hold after the shapes: the fingers with that turn in them, the turn itself for the hand's own
// vertices, and where the thing is in the hand, which src/render/heldDrinks.ts draws it by.
//
// Cost (perf-gate): the texture, skeletons x shapes rows of 98 texels (13 x 9 x 98 x 16 bytes = 183 kB); per vertex of a
// finger bone at the near and close levels, three texel fetches and a matrix product more (and of the hand that holds a
// drink); nothing for any other vertex or level. Made once at load (a few thousand operations).
import * as THREE from 'three';
import { N_FINGER, add, app, applyControls, axisTurn, cross, fingerSkins, len, mul, noTurns, sc, sub, type V3 } from './pose';

/** the hand shapes, by the pose's finger controls (degrees from the hand as modelled) */
export const FINGER_SHAPES: readonly { name: string; values: Readonly<Record<string, number>> }[] = [
  { name: 'relaxed', values: {} },
  { name: 'grip', values: { fingersCurl: 55, thumbCurl: 35 } },
  { name: 'fist', values: { fingersCurl: 95, thumbCurl: 60 } },
  { name: 'open', values: { fingersCurl: -12, thumbCurl: -15, fingersSpread: 12 } },
  { name: 'point', values: { fingersCurl: 95, indexCurl: -95, thumbCurl: 50 } },
];
export const SHAPE = { relaxed: 0, grip: 1, fist: 2, open: 3, point: 4 } as const;
/** what is held, by the motion it is drunk with (people.json fingers.holds' names, in this order after the shapes) */
export const HOLDS = ['glass:drink', 'glass:drinkF', 'bottle:drink', 'bottle:drinkF'] as const;
export const HOLD0 = FINGER_SHAPES.length;
export const N_SHAPE = HOLD0 + HOLDS.length;
/** texels a row: a 3 x 4 matrix a finger bone, one a hand (its own turn about the wrist), then where a held thing's lip is in
 *  the resting hand and how it is turned there (a quaternion: +Y its way up, -Z its front, away from the palm, as src/render/tradeBottles.ts has a drink's) */
export const FINGER_W = N_FINGER * 3 + 6 + 2;
export const HOLD_AT = N_FINGER * 3 + 6;

/** people.json `fingers`: the finger bones' parents, each skeleton's rest finger joints (null: none), which hands each
 *  clip holds something in (a bit a hand: 1 the left, 2 the right) */
export interface FingerMeta { parents: number[]; rest: (number[] | null)[]; grips: Record<string, number>; holds?: { name: string; by: (Hold | null)[] }[] }
/** a body's right hand round a thing: its fifteen finger joints' turns (an axis times an angle each), the hand's about its
 *  wrist, the thing's lip, way up and front, in the body's rest */
export interface Hold { fingers: number[]; turn: number[]; wrist: number[]; lip: number[]; up: number[]; front: number[] }

/** the finger skinning matrices of hand shape `values` on rest finger joints `rest` (30 x 3) */
export function shapeSkins(rest: ArrayLike<number>, values: Readonly<Record<string, number>>): Float32Array {
  return fingerSkins(rest, applyControls(values, noTurns()).fingers);
}

const turnOf = (v: ArrayLike<number>, o = 0): ReturnType<typeof axisTurn> => { const a: V3 = [v[o], v[o + 1], v[o + 2]], l = len(a); return axisTurn(l < 1e-7 ? [1, 0, 0] : sc(a, 1 / l), l); };

/** a hold's row: the right hand's fingers and the hand itself, all turned about the wrist, and the thing's place */
function holdRow(rest: ArrayLike<number>, h: Hold, out: Float32Array, o: number): void {
  const at = (k: number): V3 => [rest[k * 3], rest[k * 3 + 1], rest[k * 3 + 2]], w = h.wrist as V3, H = turnOf(h.turn), W: ReturnType<typeof axisTurn>[] = [], T: V3[] = [];
  const put = (texel: number, m: ReturnType<typeof axisTurn>, t: V3) => { for (let r = 0; r < 3; r++) out.set([m[r * 3], m[r * 3 + 1], m[r * 3 + 2], t[r]], o + (texel + r) * 4); };
  const about = (p: V3): V3 => add(w, app(H, sub(p, w)));
  for (let k = 0; k < 15; k++) {
    const L = turnOf(h.fingers, k * 3), j = at(15 + k), q = k % 3 === 0 ? -1 : k - 1;
    W[k] = q < 0 ? L : mul(W[q], L);
    T[k] = sub(q < 0 ? j : add(app(W[q], j), T[q]), app(W[k], j));
    // (the hand's turn over them: H (W p + T - w) + w)
    put((15 + k) * 3, mul(H, W[k]), about(T[k]));
  }
  put(N_FINGER * 3 + 3, H, sub(w, app(H, w)));
  const up = app(H, h.up as V3), front = sc(app(H, h.front as V3), -1), side = cross(up, front);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...side), new THREE.Vector3(...up), new THREE.Vector3(...front)));
  out.set([...about(h.lip as V3), 1, q.x, q.y, q.z, q.w], o + HOLD_AT * 4);
}

/** the shapes' texture: a row per skeleton and shape (skeleton s, shape k: row s * N_SHAPE + k); a skeleton without
 *  fingers has the hand still (identity) */
export function fingerTexture(meta: FingerMeta | undefined, skeletons: number): THREE.DataTexture {
  const rows = Math.max(1, skeletons) * N_SHAPE, data = new Float32Array(FINGER_W * rows * 4);
  for (let s = 0; s < Math.max(1, skeletons); s++) {
    const rest = meta?.rest[s] ?? null;
    for (let k = 0; k < N_SHAPE; k++) {
      const m = rest && k < HOLD0 ? shapeSkins(rest, FINGER_SHAPES[k].values) : null, h = rest && k >= HOLD0 ? meta?.holds?.find((x) => x.name === HOLDS[k - HOLD0])?.by[s] ?? null : null;
      for (let b = 0; b < N_FINGER + 2; b++) for (let r = 0; r < 3; r++) {
        const o = ((s * N_SHAPE + k) * FINGER_W + b * 3 + r) * 4;
        if (m && b < N_FINGER) data.set(m.subarray(b * 12 + r * 4, b * 12 + r * 4 + 4), o);
        else data[o + r] = 1;
      }
      if (h) holdRow(rest!, h, data, (s * N_SHAPE + k) * FINGER_W * 4);
    }
  }
  const t = new THREE.DataTexture(data, FINGER_W, rows, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** the clips whose hands grip, as [first row, hands] (rows of the rig's skeleton; a record's row less its skeleton's
 *  offset) */
export function gripRows(meta: FingerMeta | undefined, clips: readonly { name: string; row: number }[]): [number, number][] {
  if (!meta) return [];
  return clips.filter((c) => meta.grips[c.name]).map((c) => [c.row, meta.grips[c.name]] as [number, number]);
}

/** GLSL: what a person who drinks has in their hand, theirs for good (`look`: the record's look number): one of sixteen, the
 *  first GLASSES of them glasses and cups, the rest bottles (src/render/heldDrinks.ts HELD); and the hold's row after the
 *  shapes, by that and the clip's hands (`g`: 4 a drink, 8 in the second motion) */
export const GLASSES = 9;
export const HELD_GLSL = /* glsl */ `
        int heldPick(float look) { uint x = uint(look + 0.5); x ^= x >> 9u; return int((x * 2654435769u) >> 28u); }
        int heldShape(float look, int g) { return ${HOLD0} + (heldPick(look) < ${GLASSES} ? 0 : 2) + ((g >> 3) & 1); }`;

/** GLSL: a finger bone's matrix (bone 18 on) as its hand's (`hand(side)`) times its place in shape `shape` of skeleton
 *  `sk`, from `tex`; `grips`: the gripping clips' first rows and hands, `frames` a skeleton's rows */
export function fingerGlsl(grips: readonly [number, number][], frames: number): string {
  const n = Math.max(1, grips.length);
  const rows = grips.length ? grips : [[-1e6, 0] as [number, number]];
  return /* glsl */ `
        uniform highp sampler2D uFingers;
        const vec2 F_GRIPS[${n}] = vec2[${n}](${rows.map(([r, h]) => `vec2(${r.toFixed(1)}, ${h.toFixed(1)})`).join(', ')});
        // which hands a clip that starts at \`row\` grips with (a bit a hand: 1 the left, 2 the right)
        int fingerGrips(float row) {
          float r = row - floor((row + 0.5) / ${frames.toFixed(1)}) * ${frames.toFixed(1)};
          for (int i = 0; i < ${n}; i++) if (abs(F_GRIPS[i].x - r) < 0.5) return int(F_GRIPS[i].y + 0.5);
          return 0;
        }
        ${HELD_GLSL}
        // finger bone f (0 .. 29; 30 and 31 the hands' own turns) of skeleton sk in shape k: its matrix with the hand still
        mat4 fingerShape(int sk, int k, int f) {
          // (a skeleton the table has: the game's live rows are laid out by skeleton as the clips are)
          sk = clamp(sk, 0, textureSize(uFingers, 0).y / ${N_SHAPE} - 1);
          ivec2 c = ivec2(f * 3, sk * ${N_SHAPE} + k);
          vec4 r0 = texelFetch(uFingers, c, 0), r1 = texelFetch(uFingers, c + ivec2(1, 0), 0), r2 = texelFetch(uFingers, c + ivec2(2, 0), 0);
          return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
        }`;
}
