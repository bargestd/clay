// Hand shapes (Kobina, 12 Nov 2026: fingers posed; "some should use a grip, like the phone holding and things carrying
// people"). The Sketchfab people's near and close levels have finger bones (src/npc/pose.ts FINGER_NAMES, after the
// rig's 18); the clips have none. A finger bone is drawn as its hand's matrix times its joint's place in a hand shape:
// the finger bones' skinning matrices with the hand still (pose.ts fingerSkins), made here once at load for each
// skeleton and shape, in a texture of 90 texels a row (30 bones x 3), a row a skeleton and shape. A hand holds the
// grip while its clip holds something (people.json fingers.grips: the phone's, the head load's right hand on its rim),
// else it is as modelled. The drivers have a row a car of their own (src/npc/driver.ts).
//
// Cost (perf-gate): the texture, skeletons x shapes rows of 90 texels (3 x 5 x 90 x 16 bytes = 22 kB); per vertex of a
// finger bone at the near and close levels, three texel fetches and a matrix product more; nothing for any other vertex
// or level. Made once at load (a few thousand operations).
import * as THREE from 'three';
import { N_FINGER, applyControls, fingerSkins, noTurns } from './pose';

/** the hand shapes, by the pose's finger controls (degrees from the hand as modelled) */
export const FINGER_SHAPES: readonly { name: string; values: Readonly<Record<string, number>> }[] = [
  { name: 'relaxed', values: {} },
  { name: 'grip', values: { fingersCurl: 55, thumbCurl: 35 } },
  { name: 'fist', values: { fingersCurl: 95, thumbCurl: 60 } },
  { name: 'open', values: { fingersCurl: -12, thumbCurl: -15, fingersSpread: 12 } },
  { name: 'point', values: { fingersCurl: 95, indexCurl: -95, thumbCurl: 50 } },
];
export const SHAPE = { relaxed: 0, grip: 1, fist: 2, open: 3, point: 4 } as const;
export const N_SHAPE = FINGER_SHAPES.length;
/** texels a row: a 3 x 4 matrix a finger bone */
export const FINGER_W = N_FINGER * 3;

/** people.json `fingers`: the finger bones' parents, each skeleton's rest finger joints (null: none), which hands each
 *  clip holds something in (a bit a hand: 1 the left, 2 the right) */
export interface FingerMeta { parents: number[]; rest: (number[] | null)[]; grips: Record<string, number> }

/** the finger skinning matrices of hand shape `values` on rest finger joints `rest` (30 x 3) */
export function shapeSkins(rest: ArrayLike<number>, values: Readonly<Record<string, number>>): Float32Array {
  return fingerSkins(rest, applyControls(values, noTurns()).fingers);
}

/** the shapes' texture: a row per skeleton and shape (skeleton s, shape k: row s * N_SHAPE + k); a skeleton without
 *  fingers has the hand still (identity) */
export function fingerTexture(meta: FingerMeta | undefined, skeletons: number): THREE.DataTexture {
  const rows = Math.max(1, skeletons) * N_SHAPE, data = new Float32Array(FINGER_W * rows * 4);
  for (let s = 0; s < Math.max(1, skeletons); s++) {
    const rest = meta?.rest[s] ?? null;
    for (let k = 0; k < N_SHAPE; k++) {
      const m = rest ? shapeSkins(rest, FINGER_SHAPES[k].values) : null;
      for (let b = 0; b < N_FINGER; b++) for (let r = 0; r < 3; r++) {
        const o = ((s * N_SHAPE + k) * FINGER_W + b * 3 + r) * 4;
        if (m) data.set(m.subarray(b * 12 + r * 4, b * 12 + r * 4 + 4), o);
        else data[o + r] = 1;
      }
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
        // finger bone f (0 .. 29) of skeleton sk in shape k: its matrix with the hand still
        mat4 fingerShape(int sk, int k, int f) {
          // (a skeleton the table has: the game's live rows are laid out by skeleton as the clips are)
          sk = clamp(sk, 0, textureSize(uFingers, 0).y / ${N_SHAPE} - 1);
          ivec2 c = ivec2(f * 3, sk * ${N_SHAPE} + k);
          vec4 r0 = texelFetch(uFingers, c, 0), r1 = texelFetch(uFingers, c + ivec2(1, 0), 0), r2 = texelFetch(uFingers, c + ivec2(2, 0), 0);
          return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
        }`;
}
