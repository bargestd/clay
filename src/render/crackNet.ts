// The roads' crack networks (Quality.crackNet). Kobina, 10 Dec 2026, of the Voronoi cells the road shader drew for
// alligator cracking, an old lane's block cracking, a yard's concrete and dried mud: "it's not realistic and looks
// ugly". Of the three ways in the research (the private page "Road cracks without cells") he chose "grown then baked":
// the networks are grown once at load as real ones form, by successive division (wasm/accra-cracks), in a worker of
// their own (src/workers/cracks.worker.ts), and baked into one texture the shaders read with a single filtered fetch.
// So cracks meet in T-junctions, the first are long and the later ones shorter and narrower, and the widest is 13 mm
// at the editor's Width 1 ("widest crack at 13mm").
//
// Four tiles, each where it is drawn and only on the presets that draw it:
//   fatigue  a wheel path's band, 32.8 m along by 2 m across (16 mm a texel), not wrapping across: the long crack
//            fatigue begins as, down its middle, and the network grown off it (roadMaterial.ts WEAR_MAIN, High, Ultra)
//   block    16 m square, wrapping (25 mm a texel): an old lane's block cracking on Low and Medium, and fatigue on
//            High and Ultra where a road has no axis (junctions, aprons)
//   yard     16 m square (21 mm a texel: at 42 mm its 3 to 10 mm cracks came out beaded): a concrete yard's
//            cracks, some metres apart (High, Ultra)
//   mud      the whole of a dried mud crust, in its decal's own units (Medium up)
// A place (a cracked place of the road, a yard's, a decal) takes its tile at an offset of its own and turned or
// mirrored one of eight ways, so no two places show the same cracks, and a place is smaller than its tile, so none
// shows a repeat (CLAUDE.md "No texture is ever seen repeating"). The 16 m tiles divide the floating origin's 512 m
// steps, so they never jump when it moves.
//
// Until the bake is in (about half a second after the city is flyable) a texel that holds no crack is bound in its
// place: the cracked places show their other wear and no network.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import type { Quality } from '../core/quality';

/** a tile: its size (texels, fours), whether it wraps across, and how it is grown (wasm/accra-cracks Params) */
interface Kind {
  w: number; h: number; wrap: 0 | 1; seed: number;
  /** the smallest piece split again (texels²), the crack's wander a step (radians), how much more a piece splits
   *  across x than y, the first cracks and their wander (texels), crumbling and widening at junctions (texels),
   *  attraction to the crack ahead, most cracks, start spread */
  smin: number; wav: number; aniso: number; lines: number; lineAmp: number; spall: number; junc: number;
  attract: number; max: number; mid: number;
}
// (wasm/accra-cracks/examples/cnex.rs grows the same natively, for looking at)
const KINDS: Record<'fatigue' | 'block' | 'yard' | 'mud', Kind> = {
  fatigue: { w: 2048, h: 128, wrap: 0, seed: 11, smin: 260, wav: 0.07, aniso: 1.5, lines: 1, lineAmp: 7, spall: 0.12, junc: 0.25, attract: 0.3, max: 6000, mid: 0.15 },
  block: { w: 640, h: 640, wrap: 1, seed: 21, smin: 420, wav: 0.06, aniso: 1.2, lines: 1, lineAmp: 36, spall: 0.08, junc: 0.15, attract: 0.3, max: 6000, mid: 0.15 },
  yard: { w: 768, h: 768, wrap: 1, seed: 31, smin: 72000, wav: 0.03, aniso: 1, lines: 1, lineAmp: 12, spall: 0.02, junc: 0.08, attract: 0.3, max: 400, mid: 0.15 },
  mud: { w: 512, h: 512, wrap: 1, seed: 41, smin: 1000, wav: 0.08, aniso: 1, lines: 1, lineAmp: 18, spall: 0.2, junc: 0.3, attract: 0.3, max: 6000, mid: 0.15 },
};
type KindName = keyof typeof KINDS;

/** the tiles' sizes as the shaders read them: metres a tile (fatigue: along, across) and a texel */
export const CN = {
  fatigueLen: KINDS.fatigue.w * 0.016, fatigueWid: KINDS.fatigue.h * 0.016, fatigueTexel: 0.016,
  blockTile: 16, blockTexel: 16 / KINDS.block.w,
  yardTile: 16, yardTexel: 16 / KINDS.yard.w,
  mudTexel: 1 / KINDS.mud.w,
} as const;

/** each tile's place in the atlas: u, v of its inside's corner and its inside's size (0 0 0 0: not baked, reads the
 *  texel that holds no crack) */
export interface CrackNetUniforms {
  uCrackNet: { value: THREE.Texture | null };
  uCnF: { value: THREE.Vector4 }; uCnB: { value: THREE.Vector4 }; uCnY: { value: THREE.Vector4 }; uCnM: { value: THREE.Vector4 };
}

let none: THREE.DataTexture | null = null;
/** the texel that holds no crack (b 255), until the bake is in */
function noCrack(): THREE.DataTexture {
  if (!none) {
    none = new THREE.DataTexture(new Uint8Array([255, 128, 255, 0]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    none.needsUpdate = true;
  }
  return none;
}

/** `on`: Quality.crackNet; off, the texture stays null and the shaders compile without it (CRACK_NET 0) */
export function crackNetUniforms(on: number): CrackNetUniforms {
  return {
    uCrackNet: { value: on > 0 ? noCrack() : null },
    uCnF: { value: new THREE.Vector4() }, uCnB: { value: new THREE.Vector4() }, uCnY: { value: new THREE.Vector4() }, uCnM: { value: new THREE.Vector4() },
  };
}

/** the tiles a preset draws */
function kindsFor(q: Pick<Quality, 'roadWear' | 'groundDetail'>): KindName[] {
  const k: KindName[] = [];
  if (q.roadWear > 0) k.push('fatigue');
  k.push('block');
  if (q.groundDetail > 0) k.push('mud');
  if (q.groundDetail > 1) k.push('yard');
  return k;
}

/** shelves: the widest first, each tile with a texel of border all round */
function layout(kinds: KindName[]): { w: number; h: number; at: Record<string, [number, number]> } {
  const order = kinds.slice().sort((a, b) => KINDS[b].w - KINDS[a].w);
  const W = Math.max(...order.map((k) => KINDS[k].w + 2));
  const at: Record<string, [number, number]> = {};
  let x = 0, y = 0, row = 0;
  for (const k of order) {
    const tw = KINDS[k].w + 2, th = KINDS[k].h + 2;
    if (x + tw > W) { x = 0; y += row; row = 0; }
    at[k] = [x, y];
    x += tw; row = Math.max(row, th);
  }
  return { w: W, h: y + row, at };
}

export interface CrackNetAnswer { px: Uint8Array; ms: number; slice: number; cracks: number }

const UNIFORM: Record<KindName, 'uCnF' | 'uCnB' | 'uCnY' | 'uCnM'> = { fatigue: 'uCnF', block: 'uCnB', yard: 'uCnY', mud: 'uCnM' };

/** grow and bake the preset's tiles in their worker, then put the texture in the uniforms (once, after the city is
 *  flyable: main.ts). Resolves with what it cost. */
export function startCrackNet(renderer: THREE.WebGLRenderer, u: CrackNetUniforms, q: Pick<Quality, 'roadWear' | 'groundDetail'>): Promise<{ ms: number; slice: number; cracks: number; bytes: number }> {
  const kinds = kindsFor(q);
  const L = layout(kinds);
  const jobs = kinds.map((k) => {
    const d = KINDS[k];
    return { p: [d.w, d.h, d.wrap, d.seed, d.smin, d.wav, d.aniso, d.lines, d.lineAmp, d.spall, d.junc, d.attract, d.max, d.mid], x: L.at[k][0], y: L.at[k][1] };
  });
  const worker = new Worker(new URL('../workers/cracks.worker.ts', import.meta.url), { type: 'module', name: 'cracks' });
  return new Promise((resolve, reject) => {
    worker.onerror = (e) => { worker.terminate(); reject(e); };
    worker.onmessage = (e: MessageEvent<CrackNetAnswer>) => {
      worker.terminate();
      const a = e.data;
      const tex = new THREE.DataTexture(a.px, L.w, L.h, THREE.RGBAFormat, THREE.UnsignedByteType);
      tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      renderer.initTexture(tex);
      for (const k of kinds) {
        const [x, y] = L.at[k];
        u[UNIFORM[k]].value.set((x + 1) / L.w, (y + 1) / L.h, KINDS[k].w / L.w, KINDS[k].h / L.h);
      }
      u.uCrackNet.value = tex;
      const bytes = L.w * L.h * 4;
      memory.add('crackNet', bytes);
      resolve({ ms: a.ms, slice: a.slice, cracks: a.cracks, bytes });
    };
    worker.postMessage({ w: L.w, h: L.h, jobs });
  });
}

/**
 * The shaders' side: one filtered fetch a pixel where a network can show. `crackNet` gives x the distance to the
 * nearest crack (texels), y its generation (0 the first .. 1 the seventh; 2 no crack near), z the piece's number (0..1),
 * and `way` the way to that crack (texels, in the tile's own axes: for a groove's slope). q is in tiles: x always wraps,
 * y wraps where `wy`. `cnTurn` turns or mirrors a place's coordinates one of eight ways (k 0..7), `cnUnturn` turns a
 * way back. `cnLine`: the coverage of a crack w wide at d from its middle, seen at px a pixel (as the wear's lineCov).
 */
export const CRACK_NET_GLSL = /* glsl */ `
  uniform sampler2D uCrackNet;
  uniform vec4 uCnF, uCnB, uCnY, uCnM;
  vec3 crackNet(vec4 R, vec2 q, bool wy, out vec2 way){
    vec2 f = vec2(fract(q.x), wy ? fract(q.y) : clamp(q.y, 0.0, 1.0));
    vec4 c = textureLod(uCrackNet, R.xy + f * R.zw, 0.0);
    way = (c.xy * 2.0 - 1.0) * 2.0;
    return vec3(length(way), c.z < 0.949 ? c.z / 0.847 : 2.0, c.w);
  }
  vec2 cnTurn(vec2 p, int k){ if ((k & 1) != 0) p = p.yx; if ((k & 2) != 0) p.x = -p.x; if ((k & 4) != 0) p.y = -p.y; return p; }
  vec2 cnUnturn(vec2 v, int k){ if ((k & 2) != 0) v.x = -v.x; if ((k & 4) != 0) v.y = -v.y; if ((k & 1) != 0) v = v.yx; return v; }
  float cnLine(float d, float w, float px){
    return px < w ? clamp((0.5 * w - d) / max(px, 1e-5) + 0.5, 0.0, 1.0) : max(0.0, 1.0 - d / px) * (w / px); }`;
