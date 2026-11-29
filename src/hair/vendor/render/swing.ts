import * as THREE from 'three';
import type { SdfGrid } from '../head/sdfGrid';
import { ARM_RANGE, RIDE_RANGE } from '../hair/swing';
import { NECK, NECK_ABOVE } from '../head/neck';

/**
 * Gravity response on the GPU (the model is in hair/swing.ts).
 *
 * The hair is grown with gravity pulling down the head's own −y. HairSystem works out,
 * every frame, where "down" is in the head's own space now (uHang), the turn that takes
 * the one to the other (uSwing: an axis and an angle), and how far the head's support of
 * the hair lying on it is gone (uSwingFree). Every vertex of the hair then turns the arm
 * it was given by its own share of that angle, in the vertex shader.
 *
 * Hair must not swing through the head: the head's distance field goes to the GPU as a
 * small 3D texture (the way out of the head and the distance from it). The line from a
 * swung point's pivot to where it swings to is walked outwards in short steps, and put
 * back outside wherever it comes closer to the skin than the hair was grown: the point
 * ends up where a strand lying over the head would carry it.
 *
 * The head also turns on the shoulders (head/neck.ts). In the head's own space that turns
 * the shoulders the other way (uTurn), and twists the skin of the neck between the two.
 * Every vertex of the hair says how far it stays with the shoulders (hair that rests on
 * them, and hair that grows from the neck: hair/swing.ts) and is turned round the neck by
 * that share, held back by whatever it would be drawn through. Loose hair is slow to
 * follow a turn: for a moment it stays where it was in the room and then swings round
 * (uTurn's second number is how far it still trails).
 */

/** Cells of the head's field are merged this many to a side for the texture: collisions need the head's shape, not its pores. */
const COARSER = 2;

export interface HeadFieldTexture {
  texture: THREE.Data3DTexture;
  /** The low corner of the texture's box, and one over its size (so a point maps to texture coordinates). */
  min: THREE.Vector3;
  inv: THREE.Vector3;
}

/**
 * The head's distance field as a 3D texture: rgb the way out of the head (unit, the
 * field's gradient), a the distance from its surface (m, negative inside). Half floats, so
 * it filters on every WebGL 2 device. Without a field: one texel, far from everything.
 */
export function headFieldTexture(grid: SdfGrid | null): HeadFieldTexture {
  if (!grid) {
    const far = new Uint16Array([0, THREE.DataUtils.toHalfFloat(1), 0, THREE.DataUtils.toHalfFloat(10)]);
    const texture = new THREE.Data3DTexture(far, 1, 1, 1);
    texture.format = THREE.RGBAFormat;
    texture.type = THREE.HalfFloatType;
    texture.needsUpdate = true;
    return { texture, min: new THREE.Vector3(-1, -1, -1), inv: new THREE.Vector3(0.5, 0.5, 0.5) };
  }
  const cell = grid.cell * COARSER;
  const nx = Math.ceil((grid.nx - 1) / COARSER) + 1, ny = Math.ceil((grid.ny - 1) / COARSER) + 1, nz = Math.ceil((grid.nz - 1) / COARSER) + 1;
  const data = new Uint16Array(nx * ny * nz * 4);
  const half = THREE.DataUtils.toHalfFloat;
  const h = grid.cell;
  let o = 0;
  for (let k = 0; k < nz; k++) {
    const z = grid.min[2] + k * cell;
    for (let j = 0; j < ny; j++) {
      const y = grid.min[1] + j * cell;
      for (let i = 0; i < nx; i++) {
        const x = grid.min[0] + i * cell;
        let gx = grid.sample(x + h, y, z) - grid.sample(x - h, y, z);
        let gy = grid.sample(x, y + h, z) - grid.sample(x, y - h, z);
        let gz = grid.sample(x, y, z + h) - grid.sample(x, y, z - h);
        const l = Math.hypot(gx, gy, gz) || 1;
        gx /= l;
        gy /= l;
        gz /= l;
        data[o++] = half(gx);
        data[o++] = half(gy);
        data[o++] = half(gz);
        data[o++] = half(grid.sample(x, y, z));
      }
    }
  }
  const texture = new THREE.Data3DTexture(data, nx, ny, nz);
  texture.format = THREE.RGBAFormat;
  texture.type = THREE.HalfFloatType;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  // A node sits at the middle of its texel.
  return {
    texture,
    min: new THREE.Vector3(grid.min[0] - 0.5 * cell, grid.min[1] - 0.5 * cell, grid.min[2] - 0.5 * cell),
    inv: new THREE.Vector3(1 / (nx * cell), 1 / (ny * cell), 1 / (nz * cell)),
  };
}

/** The uniforms every material that swings reads (the same objects, so one update moves all of the hair). */
export function swingUniforms(field: HeadFieldTexture): Record<string, THREE.IUniform> {
  return {
    uSwing: { value: new THREE.Vector4(1, 0, 0, 0) },
    uHang: { value: new THREE.Vector3(0, -1, 0) },
    uSwingHold: { value: 1 },
    uSwingFree: { value: 0 },
    uTurn: { value: new THREE.Vector2(0, 0) },
    uHeadField: { value: field.texture },
    uFieldMin: { value: field.min },
    uFieldInv: { value: field.inv },
  };
}

const f3 = (v: number) => v.toFixed(4);

/**
 * Vertex-shader functions for the head's turn on the shoulders (head/neck.ts), for the
 * skin and for anything that grows from it: neckShare(p) is how far a point belongs to
 * the shoulders; neckTurn(p, angle) turns a point about the neck's axis, neckTurnDir a
 * direction; neckSkin(p, yaw) is where a point of the skin is now (and by what angle it
 * got there).
 */
export const neckGlsl = /* glsl */ `
uniform vec2 uTurn;        // x: how far the head has turned on the shoulders, about the neck (radians, + to its left); y: how far loose hair still trails that turn (radians)
#define NECK_AXIS vec2(${f3(NECK.axis[0])}, ${f3(NECK.axis[1])})
#define NECK_TOP vec3(${f3(NECK.top.y)}, ${f3(NECK.top.slope)}, ${f3(NECK.top.cap)})
#define NECK_LOW vec2(${f3(NECK.low.y)}, ${f3(NECK.low.slope)})
#define NECK_SPAN vec2(${f3(NECK.span[0])}, ${f3(NECK.span[1])})
// Nothing above this height is on the neck.
#define NECK_ABOVE ${f3(NECK_ABOVE)}

float neckShare(vec3 p) {
  float z = clamp(p.z, NECK_SPAN.x, NECK_SPAN.y);
  return 1.0 - smoothstep(NECK_LOW.x + NECK_LOW.y * z, min(NECK_TOP.z, NECK_TOP.x + NECK_TOP.y * z), p.y);
}

vec3 neckTurn(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  vec2 d = p.xz - NECK_AXIS;
  return vec3(NECK_AXIS.x + d.x * c + d.y * s, p.y, NECK_AXIS.y - d.x * s + d.y * c);
}

vec3 neckTurnDir(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s);
}

// Skin: the head's own keeps its place, the shoulders' turns the other way, the neck's twists between them.
vec3 neckSkin(vec3 p, out float yaw) {
  yaw = uTurn.x == 0.0 || p.y > NECK_ABOVE ? 0.0 : -uTurn.x * neckShare(p);
  return yaw == 0.0 ? p : neckTurn(p, yaw);
}
`;

/**
 * Vertex-shader functions for the gravity response. swingCard() moves a vertex of a hair
 * card; swingPoint(p, arm, angle, loose, rest, yaw) is a point p after its arm has turned
 * by `angle` about uSwing's axis, kept out of the head; swingTurn(v, angle) turns a
 * direction the same way; massSwing(height) is the share of the turn the surface of a mass
 * of hair takes (hair/swing.ts: massTurn). Both points also answer to the head's turn on
 * the shoulders, and give back the angle (yaw) their directions are to be turned by for it
 * (neckTurnDir), which comes before gravity's turn (swingTurn).
 */
export const swingGlsl = /* glsl */ `
${neckGlsl}
uniform vec4 uSwing;       // xyz: the axis "down" has turned about, in the head's own space (unit); w: how far (radians). 0: the hair is as it was grown
uniform vec3 uHang;        // "down" in the head's own space (unit): (0, -1, 0) with the head upright
uniform float uSwingHold;  // hold length of the style's loose hair (m)
uniform float uSwingFree;  // how far the head's support of the hair lying on it is gone, 0..1 (hair/swing.ts: supportLost)
uniform highp sampler3D uHeadField;  // rgb: the way out of the head (unit); a: distance from its surface (m)
uniform vec3 uFieldMin;
uniform vec3 uFieldInv;
#define SWING_ARM ${ARM_RANGE.toFixed(1)}
#define SWING_RIDE ${RIDE_RANGE.toFixed(3)}
#define SWING_STEP 0.012
#define SWING_MOST 40.0
#define SWING_NEAR 0.03
// Steps a point is taken round the neck in.
#define NECK_STEPS 10.0

vec3 swingTurn(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  vec3 k = uSwing.xyz;
  return v * c + cross(k, v) * s + k * (dot(k, v) * (1.0 - c));
}

vec4 headField(vec3 p) {
  vec3 c = (p - uFieldMin) * uFieldInv;
  vec4 f = texture(uHeadField, c);
  // Outside the field's box there is no head: the distance grows with the distance from the box.
  f.a += length(max(max(-c, c - 1.0), 0.0) / uFieldInv);
  return f;
}

// The clearance from the skin hair keeps as it swings, given the clearance h it was grown
// with: all of it close to the skin (layers stay stacked), a share of it further out (hair
// that stood well off the head may come in, but not on top of the hair that lay under it).
float swingKeep(float h) {
  return min(min(h, 0.004) + 0.3 * max(h - 0.004, 0.0), SWING_NEAR);
}

float swingClearance(vec3 p) {
  return swingKeep(headField(p).a);
}

// The head's field at a point when the head has turned on the shoulders by turn: the field
// is the head and the shoulders as the hair was grown on them, so it is read where the
// point was before the shoulders turned and the neck twisted (found in two steps: the
// twist depends on where that is). The way out is turned to where things are now.
vec4 turnedField(vec3 p, float turn) {
  if (turn == 0.0 || p.y > NECK_ABOVE) return headField(p);
  float w = neckShare(p);
  w = neckShare(neckTurn(p, turn * w));
  w = neckShare(neckTurn(p, turn * w));
  vec4 f = headField(neckTurn(p, turn * w));
  return vec4(neckTurnDir(f.xyz, -turn * w), f.a);
}

// A point of the hair that swings to goal about pivot, kept out of the head. arm: from the
// pivot to the point as the hair was grown; at: where the point is before the swing. The
// line from the pivot to the goal is walked outwards in short steps, and wherever it comes
// closer to the head than the line from the pivot to the point as grown did at the same
// place, it is put back out and carries on from there. So hair that would hang through
// the head lies over it and hangs from where it leaves it, and every point of one strand
// goes the same way round (they walk the same line, each a little further).
vec3 swingWalk(vec3 pivot, vec3 arm, vec3 at, vec3 goal) {
  // (Nothing to keep out of anything where the point barely moves.)
  if (distance(goal, at) < 0.0004) return goal;
  vec3 turned = goal - pivot, off = vec3(0.0);
  float reach = max(length(arm), length(turned));
  float steps = clamp(ceil(reach / SWING_STEP), 1.0, SWING_MOST);
  float stride = reach / steps, clear = 0.0, i = 0.0;
  for (int n = 0; n < int(SWING_MOST); n++) {
    // Well clear of the head, several steps are taken at once: nothing can be hit within the clearance there is.
    i = min(steps, i + max(1.0, floor(clear / stride)));
    float t = i / steps;
    vec4 f = turnedField(pivot + turned * t + off, uTurn.x);
    clear = f.a - SWING_NEAR;
    if (clear < 0.0) off += f.xyz * max(0.0, swingClearance(pivot + arm * t) - f.a);
    if (i >= steps) break;
  }
  return goal + off;
}

// How far a point of the hair goes round the neck when the head turns on the shoulders
// (radians; seen from the head it is the shoulders that turn, the other way). loose: how
// freely it hangs, 0..1 (the share of gravity's turn it takes). rest: how far it stays
// with the shoulders, 0..1 (hair/swing.ts: shoulderShare; for hair that grows from the
// skin, neckShare of its root). Loose hair that still trails the head's turn is that much
// further round.
float neckYaw(float loose, float rest) {
  return -uTurn.x * rest - uTurn.y * loose * (1.0 - rest);
}

// A point of the hair, grown at p, after the head has turned on the shoulders: taken
// round the neck by yaw while the shoulders turn, in short steps, and kept out of what
// it meets on the way. Hair drawn across the jaw or an ear goes round it, and hair that
// goes with the head is lifted over a shoulder that turns in under it. rooted: it grows
// from the skin of the neck and goes where that goes, whatever is in the way.
vec3 neckPlace(vec3 p, float yaw, bool rooted) {
  if (uTurn == vec2(0.0) || (yaw == 0.0 && p.y > NECK_ABOVE)) return p;
  if (rooted) return neckTurn(p, yaw);
  // It keeps the clearance from the skin any swing keeps: what it was grown with, close to; a share of it, further out.
  float keep = swingClearance(p);
  vec3 off = vec3(0.0);
  for (int i = 1; i <= int(NECK_STEPS); i++) {
    float t = float(i) / NECK_STEPS;
    vec4 f = turnedField(neckTurn(p, yaw * t) + off, uTurn.x * t);
    // Where it comes too close it is put back out, and carries on from there; past the obstacle it comes back in.
    off = f.a < keep ? off + f.xyz * (keep - f.a) : off * 0.5;
  }
  return neckTurn(p, yaw) + off;
}

// The point p after its arm (from its pivot to p) has turned by angle with gravity, and
// the head has turned on the shoulders. loose, rest: see neckYaw. yaw: the angle about
// the neck its own directions are to be turned by (neckTurnDir), before gravity's turn.
//
// The turn about the neck comes first: gravity then swings the point about the same pivot
// (where its strand leaves the head, which goes with the head) from where that put it.
vec3 swingPoint(vec3 p, vec3 arm, float angle, float loose, float rest, out float yaw) {
  yaw = neckYaw(loose, rest);
  vec3 pivot = p - arm, at = neckPlace(p, yaw, loose == 0.0 && rest > 0.0);
  return angle == 0.0 ? at : swingWalk(pivot, arm, at, pivot + swingTurn(at - pivot, angle));
}

// A vertex of a hair card. The line of its strand swings on an arm: sw with nothing
// holding the hair up, held while the head does (each: the arm over SWING_ARM, and the
// share of gravity's turn it takes); uSwingFree says how far the head's support is gone.
// The vertex rides on that line (ride: where it sits from it over SWING_RIDE, and half
// of how much of the arm's turn the strand's own direction takes). rest: how far it stays
// with the shoulders when the head turns on them. yaw: the turn of its own directions
// about the neck (neckTurnDir); own: gravity's turn of them, after that (swingTurn).
vec3 swingCard(vec3 p, vec4 sw, vec4 held, vec4 ride, float rest, out float own, out float yaw) {
  vec3 off = ride.xyz * SWING_RIDE, line = p - off;
  vec3 armF = sw.xyz * SWING_ARM, armH = held.xyz * SWING_ARM;
  float turnF = uSwing.w * sw.w, turnH = uSwing.w * held.w, loose = mix(held.w, sw.w, uSwingFree);
  yaw = neckYaw(loose, rest);
  own = mix(turnH, turnF, uSwingFree) * ride.w * 2.0;
  vec3 at = neckPlace(line, yaw, loose == 0.0 && rest > 0.0);
  if (uSwing.w * loose != 0.0) {
    // (Each arm from its own pivot to where the turn about the neck has put the point.)
    vec3 toF = at - line + armF, toH = at - line + armH;
    vec3 goal = at + mix(swingTurn(toH, turnH) - toH, swingTurn(toF, turnF) - toF, uSwingFree);
    vec3 arm = mix(armH, armF, uSwingFree);
    at = swingWalk(line - arm, arm, at, goal);
  }
  return at + swingTurn(neckTurnDir(off, yaw), own);
}

// Whether a vertex has anything to answer to: gravity's turn (share: how much of it the vertex takes), or the head's on the shoulders.
bool swings(float share) {
  return uSwing.w * share != 0.0 || uTurn != vec2(0.0);
}

float massSwing(float height) {
  float c = height * height * height / (6.0 * uSwingHold * uSwingHold * uSwingHold);
  return 0.75 * c / (1.0 + c);
}
`;
