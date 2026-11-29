import * as THREE from 'three';
import { emptyFaceSample, faceHair, type FaceConfig } from '../head/face';
import { hairCollisionSdf } from '../head/headSdf';
import { activeScalp, scalpPoint, scalpRevision, sideburnsOwnHair } from '../head/scalp';
import type { GatherSample, HairStyle, Vec3 } from '../hair/style';

/**
 * Everything the skin and the fur shells need to know about hair at a point of the
 * head, per pixel: a cube map looked up by direction from the middle of the head.
 *
 *   R  the outline as a soft edge (hair is full from 0.8, gone at −0.2), stored as
 *      a distance rather than a mask, so hairlines, lineups and razor lines stay
 *      smooth and crisp at any zoom
 *   G  length of the hair the shells draw (0 where cards carry it)
 *   B  painted coverage (hair seen on the skin between and under the strands)
 *   A  share of follicles that carry a shell strand (a skin fade thins to dots)
 *
 * Styles are sampled in JavaScript, by the same functions that grow the cards, so
 * the painted fade, the shells and the cards always agree.
 */

/** Shell length that maps to 1.0 in the G channel (m). */
export const MAP_LENGTH = 0.0128;
const EDGE_LO = -1, EDGE_RANGE = 2.5;

/** One sample of the hair field at a surface point. */
export interface FieldSample {
  edge: number;
  shell: number;
  cover: number;
  density: number;
  /** Combing direction (not normalised) and how far painted strands stretch along it. */
  dx: number;
  dy: number;
  dz: number;
  stretch: number;
  /** Height of the body of a hair mass above the scalp here (m); 0 for hair that is not a mass. */
  mass: number;
  /** Length of hair lying on the scalp here, drawn in to a rope or a braid (m); 0 where there is none. */
  gather: number;
  /** Which hair this is: 0 the head's (or none), 1 beard, 2 moustache, 3 eyebrow, 4 a sideburn with hair of its own. */
  part: number;
  /** Whether hair here is drawn in to a rope or a braid, or is root hair under longer hair (strands with a length and direction of their own). */
  gathered: boolean;
}

/** Which of the head's own hair goes into the field: all of it, none (the face's hair shown alone), the sideburns alone, or the hair without the sideburns. */
export type ScalpShown = boolean | 'sideburns' | 'hair';

const face = emptyFaceSample();
const dir: Vec3 = [0, 0, 0];
const gather: GatherSample = { dx: 0, dy: 0, dz: 0, length: 0, part: 1 };

/**
 * The hair field of a style and a face at a point on the head. `scalpOn` false leaves the
 * head's own hair out (the face's hair shown alone); 'sideburns' keeps the sideburns only, 'hair' all but them.
 * `withMass` false skips the height of a mass of hair (costly to work out, and the scalp
 * map does not hold it): `out.mass` is then 0.
 */
export function hairField(style: HairStyle, faceConfig: FaceConfig | null, x: number, y: number, z: number, out: FieldSample, withDirection = false, scalpOn: ScalpShown = true, withMass = true): FieldSample {
  scalpField(style, x, y, z, out, withDirection, scalpOn, withMass);
  return faceConfig ? addFace(faceConfig, x, y, z, out) : out;
}

/** The outline of the head's own hair at a scalp point, for what is shown of it. */
function shownEdge(edge: number, sideburn: number, scalpOn: ScalpShown): number {
  // (A sideburn fades into the scalp's own outline above it: alone, it ends where that takes over.)
  return scalpOn === true ? edge : scalpOn === 'sideburns' ? Math.min(edge, sideburn * 3 - 0.8) : scalpOn === 'hair' ? Math.min(edge, (1 - sideburn) * 3 - 0.8) : -1;
}

/** The field where the head's own hair is nowhere near (`edge`: its outline there), before the face's hair is added. */
function noScalpHair(edge: number, out: FieldSample): FieldSample {
  out.edge = edge;
  out.part = 0;
  out.stretch = 0.45;
  out.mass = 0;
  out.shell = 0;
  out.cover = 0;
  out.density = 0;
  out.gather = 0;
  out.gathered = false;
  return out;
}

/** The head's own hair at a point: the haircut, the sideburns, hair drawn in to ropes and braids. */
function scalpField(style: HairStyle, x: number, y: number, z: number, out: FieldSample, withDirection: boolean, scalpOn: ScalpShown, withMass: boolean): FieldSample {
  const sp = scalpPoint(x, y, z);
  let edge = shownEdge(sp.edge, sp.sideburn, scalpOn);
  if (style.cutEdge && edge > -0.2) edge = Math.min(edge, style.cutEdge(x, y, z));
  out.edge = edge;
  out.part = 0;
  out.stretch = 0.45;
  out.mass = withMass && edge > -0.2 && style.massHeight ? style.massHeight(sp) : 0;
  if (edge > -0.9) {
    out.shell = Math.max(0, style.scalp.shellLength(sp));
    out.cover = Math.max(0, Math.min(1, style.scalp.coverage(sp))) * sp.fullness;
    out.density = (style.scalp.shellDensity ? Math.max(0, Math.min(1, style.scalp.shellDensity(sp))) : 1) * sp.fullness;
  } else {
    // Well outside the hair: nothing a filter tap could reach.
    out.shell = 0;
    out.cover = 0;
    out.density = 0;
  }
  if (withDirection) {
    style.direction(sp, dir);
    out.dx = dir[0];
    out.dy = dir[1];
    out.dz = dir[2];
  }
  // A sideburn with hair of its own: its length is its own, whatever the haircut does there.
  if (sp.sideburn > 0.5 && edge > -0.9) {
    const sb = activeScalp().sideburns;
    if (sideburnsOwnHair(sb)) {
      out.part = 4;
      if (sb.hairLength > 0) {
        const len = sb.hairLength * sp.trim;
        out.shell = len;
        out.density = sp.fullness;
        out.cover = sp.fullness * (0.35 + 0.65 * Math.min(1, len / 0.004));
      }
    }
  }
  out.gather = 0;
  out.gathered = false;
  if (out.part !== 4 && style.gatherAt && edge > -0.9 && style.gatherAt(x, y, z, gather)) {
    out.gathered = true;
    // Hair drawn in to a rope or a braid lies on the scalp, strand by strand; along the part lines the scalp is bare.
    out.cover *= gather.part;
    out.density = gather.part * sp.fullness;
    // (Its length goes with each strand; the map only marks that strands grow here.)
    out.shell = Math.max(out.shell, 0.0003);
    out.gather = gather.length;
    if (withDirection) {
      out.dx = gather.dx;
      out.dy = gather.dy;
      out.dz = gather.dz;
      out.stretch = 0.75;
    }
  }
  return out;
}

/** Add the face's hair (beard, moustache, eyebrows) to the head's own at a point. */
function addFace(faceConfig: FaceConfig, x: number, y: number, z: number, out: FieldSample): FieldSample {
  const edge = out.edge;
  faceHair(faceConfig, x, y, z, face);
  if (face.edge <= -1) return out;
  // Where the beard meets the sideburn both are present: weigh each by how far inside it the point is.
  const ws = Math.max(0, Math.min(1, (edge + 0.2) / 1.0)), wf = Math.max(0, Math.min(1, (face.edge + 0.2) / 1.0));
  if (wf <= 0 && ws > 0) return out;
  const k = ws + wf > 1e-4 ? wf / (ws + wf) : face.edge > edge ? 1 : 0;
  out.edge = Math.max(edge, face.edge);
  out.shell += (face.length - out.shell) * k;
  out.cover += (face.cover - out.cover) * k;
  out.density += (face.density - out.density) * k;
  if (k > 0.5) {
    out.stretch = face.stretch;
    out.dx = face.dx;
    out.dy = face.dy;
    out.dz = face.dz;
    out.part = face.part;
  }
  return out;
}

export function emptyFieldSample(): FieldSample {
  return { edge: -1, shell: 0, cover: 0, density: 0, dx: 0, dy: -1, dz: 0, stretch: 0.45, mass: 0, gather: 0, part: 0, gathered: false };
}

/** Direction of texel (i, j) on a cube face, in the order +x −x +y −y +z −z (WebGL's layout). */
function texelDirection(faceIndex: number, u: number, v: number, out: Vec3) {
  switch (faceIndex) {
    case 0: out[0] = 1; out[1] = -v; out[2] = -u; break;
    case 1: out[0] = -1; out[1] = -v; out[2] = u; break;
    case 2: out[0] = u; out[1] = 1; out[2] = v; break;
    case 3: out[0] = u; out[1] = -1; out[2] = -v; break;
    case 4: out[0] = u; out[1] = -v; out[2] = 1; break;
    default: out[0] = -u; out[1] = -v; out[2] = -1;
  }
  const l = Math.hypot(out[0], out[1], out[2]);
  out[0] /= l;
  out[1] /= l;
  out[2] /= l;
}

export class ScalpMap {
  readonly texture: THREE.CubeTexture;
  /** Point the map is looked up from (inside the head). */
  readonly centre = new THREE.Vector3(0, -0.01, 0);
  /** Longest shell length in the last bake (m). */
  maxShell = 0;
  private readonly faces: THREE.DataTexture[];
  /** Surface point per texel (xyz), NaN where the head has no surface in that direction. */
  private points: Float32Array | null = null;
  /**
   * Per texel, the outline of the head's own hair there (and how far inside a sideburn it
   * is): kept while the scalp's configuration stays the same, so a bake does not ask the
   * scalp again about the many texels its hair is nowhere near (the face, the neck).
   */
  private outline: { edge: Float32Array; sideburn: Float32Array; stamp: Uint32Array; now: number; revision: number } | null = null;

  constructor(readonly size = 256) {
    this.faces = Array.from({ length: 6 }, () => {
      const t = new THREE.DataTexture(new Uint8Array(size * size * 4), size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.needsUpdate = true;
      return t;
    });
    const cube = new THREE.CubeTexture(this.faces as unknown as HTMLImageElement[]);
    cube.format = THREE.RGBAFormat;
    cube.type = THREE.UnsignedByteType;
    cube.minFilter = THREE.LinearFilter;
    cube.magFilter = THREE.LinearFilter;
    cube.generateMipmaps = false;
    cube.colorSpace = THREE.NoColorSpace;
    cube.needsUpdate = true;
    this.texture = cube;
  }

  /** Where each texel's direction leaves the head, found once by walking the distance field outwards. */
  private surface(): Float32Array {
    if (this.points) return this.points;
    const n = this.size, c = this.centre;
    const pts = new Float32Array(6 * n * n * 3);
    const d: Vec3 = [0, 0, 0];
    for (let f = 0; f < 6; f++) {
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          texelDirection(f, ((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1, d);
          let t = 0.03, hit = false;
          for (let s = 0; s < 80 && t < 0.3; s++) {
            const dist = hairCollisionSdf(c.x + d[0] * t, c.y + d[1] * t, c.z + d[2] * t);
            if (dist > -1.5e-4) {
              hit = true;
              break;
            }
            t += Math.max(-dist * 0.9, 3e-4);
          }
          const o = ((f * n + j) * n + i) * 3;
          if (hit) {
            pts[o] = c.x + d[0] * t;
            pts[o + 1] = c.y + d[1] * t;
            pts[o + 2] = c.z + d[2] * t;
          } else pts[o] = NaN;
        }
      }
    }
    this.points = pts;
    return pts;
  }

  /**
   * The map at a point of the head, as the shaders read it (smoothed between texels):
   * out = [edge, shell length (m), coverage, density].
   */
  sample(x: number, y: number, z: number, out: number[]): number[] {
    const dx = x - this.centre.x, dy = y - this.centre.y, dz = z - this.centre.z;
    const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz);
    let f: number, u: number, v: number;
    if (ax >= ay && ax >= az) {
      f = dx > 0 ? 0 : 1;
      u = (dx > 0 ? -dz : dz) / ax;
      v = -dy / ax;
    } else if (ay >= az) {
      f = dy > 0 ? 2 : 3;
      u = dx / ay;
      v = (dy > 0 ? dz : -dz) / ay;
    } else {
      f = dz > 0 ? 4 : 5;
      u = (dz > 0 ? dx : -dx) / az;
      v = -dy / az;
    }
    const n = this.size, data = this.faces[f].image.data as Uint8Array;
    const fx = Math.min(n - 1, Math.max(0, (u * 0.5 + 0.5) * n - 0.5)), fy = Math.min(n - 1, Math.max(0, (v * 0.5 + 0.5) * n - 0.5));
    const i0 = Math.floor(fx), j0 = Math.floor(fy), i1 = Math.min(n - 1, i0 + 1), j1 = Math.min(n - 1, j0 + 1);
    const tx = fx - i0, ty = fy - j0;
    const a = (j0 * n + i0) * 4, b = (j0 * n + i1) * 4, c = (j1 * n + i0) * 4, d = (j1 * n + i1) * 4;
    const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
    const k = 1 / 255;
    out[0] = (data[a] * w00 + data[b] * w10 + data[c] * w01 + data[d] * w11) * k * EDGE_RANGE + EDGE_LO;
    out[1] = (data[a + 1] * w00 + data[b + 1] * w10 + data[c + 1] * w01 + data[d + 1] * w11) * k * MAP_LENGTH;
    out[2] = (data[a + 2] * w00 + data[b + 2] * w10 + data[c + 2] * w01 + data[d + 2] * w11) * k;
    out[3] = (data[a + 3] * w00 + data[b + 3] * w10 + data[c + 3] * w01 + data[d + 3] * w11) * k;
    return out;
  }

  /**
   * Sample the field into the map. `step` > 1 bakes a coarse preview (every step-th
   * texel, repeated), for interactive dragging; follow it with a full bake. `scalpOn`
   * false leaves the head's own hair out.
   */
  bake(style: HairStyle, faceConfig: FaceConfig | null, step = 1, scalpOn: ScalpShown = true) {
    const n = this.size, pts = this.surface();
    const s = emptyFieldSample();
    const oc = (this.outline ??= { edge: new Float32Array(6 * n * n), sideburn: new Float32Array(6 * n * n), stamp: new Uint32Array(6 * n * n), now: 0, revision: -1 });
    if (oc.revision !== scalpRevision()) {
      oc.revision = scalpRevision();
      oc.now++;
    }
    let maxShell = 0;
    for (let f = 0; f < 6; f++) {
      const data = this.faces[f].image.data as Uint8Array;
      for (let j = 0; j < n; j += step) {
        for (let i = 0; i < n; i += step) {
          // Sample the middle texel of each block.
          const ci = Math.min(n - 1, i + (step >> 1)), cj = Math.min(n - 1, j + (step >> 1));
          const o = ((f * n + cj) * n + ci) * 3;
          let r = 0, g = 0, b = 0, a = 0;
          if (pts[o] === pts[o] && pts[o + 1] > -0.2) {
            const t = o / 3, px = pts[o], py = pts[o + 1], pz = pts[o + 2];
            if (oc.stamp[t] !== oc.now) {
              const sp = scalpPoint(px, py, pz);
              oc.edge[t] = sp.edge;
              oc.sideburn[t] = sp.sideburn;
              oc.stamp[t] = oc.now;
            }
            const far = shownEdge(oc.edge[t], oc.sideburn[t], scalpOn);
            // Well outside the head's own hair there is only the face's to ask about.
            if (far <= -0.9) {
              noScalpHair(far, s);
              if (faceConfig) addFace(faceConfig, px, py, pz, s);
            } else hairField(style, faceConfig, px, py, pz, s, false, scalpOn, false);
            r = Math.round(Math.max(0, Math.min(1, (s.edge - EDGE_LO) / EDGE_RANGE)) * 255);
            g = Math.round(Math.min(1, s.shell / MAP_LENGTH) * 255);
            b = Math.round(s.cover * 255);
            a = Math.round(s.density * 255);
            if (s.edge > -0.2 && s.shell > maxShell) maxShell = s.shell;
          }
          for (let jj = j; jj < Math.min(n, j + step); jj++) {
            for (let ii = i; ii < Math.min(n, i + step); ii++) {
              const q = (jj * n + ii) * 4;
              data[q] = r;
              data[q + 1] = g;
              data[q + 2] = b;
              data[q + 3] = a;
            }
          }
        }
      }
      this.faces[f].needsUpdate = true;
    }
    this.maxShell = Math.min(MAP_LENGTH, maxShell);
    this.texture.needsUpdate = true;
  }
}

/** GLSL: read the map at an object-space position. Returns (edge, shell length m, coverage, density). */
/** The lookups alone: usable in a vertex shader too. */
export const scalpMapLookupGlsl = /* glsl */ `
uniform samplerCube uScalpMap;
uniform vec3 uScalpCentre;
vec4 scalpMap(vec3 p) {
  vec4 m = textureCube(uScalpMap, p - uScalpCentre);
  return vec4(m.r * ${EDGE_RANGE.toFixed(1)} + ${EDGE_LO.toFixed(1)}, m.g * ${MAP_LENGTH}, m.b, m.a);
}
float scalpEdge(float e) { return smoothstep(-0.2, 0.8, e); }
// The outline is stored smooth. A natural edge is uneven in how thickly hair grows along
// it, so the unevenness is added here, to the density only (never to the editor's outline).
uniform float uEdgeNoise;
float scalpHash3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float scalpNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(scalpHash3(i), scalpHash3(i + vec3(1, 0, 0)), f.x), mix(scalpHash3(i + vec3(0, 1, 0)), scalpHash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(scalpHash3(i + vec3(0, 0, 1)), scalpHash3(i + vec3(1, 0, 1)), f.x), mix(scalpHash3(i + vec3(0, 1, 1)), scalpHash3(i + vec3(1, 1, 1)), f.x), f.y), f.z) * 2.0 - 1.0;
}
float scalpDensityEdge(vec3 p, float e) { return smoothstep(-0.2, 0.8, e + uEdgeNoise * scalpNoise(p * 330.0)); }
`;

export const scalpMapGlsl = /* glsl */ `
${scalpMapLookupGlsl}
// Bend a normal by the slope of a height h that varies over the surface at p (bump mapping from derivatives).
vec3 bumpNormal(vec3 N, vec3 p, float h, float strength) {
  vec3 dpdx = dFdx(p), dpdy = dFdy(p);
  vec3 r1 = cross(dpdy, N), r2 = cross(N, dpdx);
  float det = dot(dpdx, r1);
  vec3 grad = (r1 * dFdx(h) + r2 * dFdy(h)) / (abs(det) < 1e-12 ? 1e-12 : det);
  return normalize(N - grad * strength);
}
`;
