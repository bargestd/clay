// How the stuff looks (docs/research/physics-properties): one material for everything the engine makes, its colour and what it is
// said by each vertex (wasm/accra-phys/src/matter/mesh.rs), so any number of things are one draw. Every surface is worked from one small
// picture of noise with no edge, read at sizes that never line up, through the game's one anti-tiling sampler
// (src/render/antiTile.ts), so nothing is seen repeating; it is fixed to the part, not to the
// world, and a dent moves it. What a break shows is rougher and paler; a crack is a line. Four to six places read a pixel, one to three reads each, no loop.
import * as THREE from 'three';
import { ANTI_TILE_GLSL } from '../render/antiTile';

export const matterUniforms = { uGrain: { value: null as THREE.Texture | null }, uRain: { value: 0 }, /** what chips fall to (m): the ground there */ uFloor: { value: 0 } };
export function setGrain(px: Uint8Array): void {
  const t = new THREE.DataTexture(px, 256, 256, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
  t.needsUpdate = true;
  matterUniforms.uGrain.value = t;
}

const VERT_HEAD = /* glsl */ `
attribute vec3 loc; attribute vec4 mcol; attribute vec4 mtag;
varying vec3 vLoc; varying vec3 vMc; flat varying vec4 vTag; flat varying float vMat;`;
const VERT = /* glsl */ `
vLoc = loc; vMc = pow(mcol.rgb, vec3(2.2)); vMat = floor(mcol.a * 255.0 + 0.5); vTag = mtag;`;
const FRAG_HEAD = /* glsl */ `
uniform sampler2D uGrain; uniform float uRain;
varying vec3 vLoc; varying vec3 vMc; flat varying vec4 vTag; flat varying float vMat;
float mRough, mMetal, mH, mAlpha;
${ANTI_TILE_GLSL}
// the noise at p (tiles): every hexagonal cell of the surface reads it shifted, and turned where it has no direction of its own
vec4 mh(vec2 p, vec2 x, vec2 y, bool turn) {
  AtS a = atAt(atHex(p / 0.6), p, vec2(0.0), turn);
  vec3 w = a.w * step(vec3(AT_MIN), a.w); w /= max(w.x + w.y + w.z, 1e-6);
  vec4 m = textureLod(uGrain, vec2(0.5), 16.0), o = vec4(0.0);
  if (w.x > 0.0) o += w.x * (textureGrad(uGrain, a.q1, atRot(a.r1, x), atRot(a.r1, y)) - m);
  if (w.y > 0.0) o += w.y * (textureGrad(uGrain, a.q2, atRot(a.r2, x), atRot(a.r2, y)) - m);
  if (w.z > 0.0) o += w.z * (textureGrad(uGrain, a.q3, atRot(a.r3, x), atRot(a.r3, y)) - m);
  return clamp(m + o * inversesqrt(max(dot(w, w), 0.3)), 0.0, 1.0);
}
vec4 mg(vec2 p, vec2 x, vec2 y, float s) { return mh(p * s, x * s, y * s, true); }
vec4 ml(vec2 p, vec2 x, vec2 y, float s) { return mh(p * s, x * s, y * s, false); }
vec3 mBump(vec3 n, vec3 v, float h, float face) {
  vec3 sx = dFdx(v), sy = dFdy(v), r1 = cross(sy, n), r2 = cross(n, sx);
  float d = dot(sx, r1) * face;
  return normalize(abs(d) * n - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2));
}`;
/** a pixel's colour, roughness, metal and height (m) by what it is made of (table.rs L_*) */
const SURFACE = /* glsl */ `
{
  int kind = int(vTag.x + 0.5), look = int(vTag.y + 0.5), ribs = int(vTag.w + 0.5);
  vec3 lx = dFdx(vLoc), ly = dFdy(vLoc), ln = normalize(cross(lx, ly)), an = abs(ln);
  bool byY = an.y > an.x && an.y > an.z, byX = !byY && an.x > an.z;
  vec2 u = byY ? vLoc.xz : byX ? vLoc.zy : vLoc.xy, ux = byY ? lx.xz : byX ? lx.zy : lx.xy, uy = byY ? ly.xz : byX ? ly.zy : ly.xy;
  float px = max(length(ux), length(uy)), near = 1.0 - smoothstep(0.0015, 0.008, px), mid = 1.0 - smoothstep(0.01, 0.05, px);
  vec2 off = vec2(vTag.z * 0.0137, vTag.z * 0.0291);
  const mat2 R1 = mat2(0.84, 0.54, -0.54, 0.84), R2 = mat2(0.36, 0.93, -0.93, 0.36);
  vec4 g1 = mg(R1 * u + off, R1 * ux, R1 * uy, 1.9), g2 = mg(R2 * u - off, R2 * ux, R2 * uy, 0.47), g3 = mg(u + off.yx, ux, uy, 7.3), g4 = mg(R2 * u + 0.37, R2 * ux, R2 * uy, 0.061);
  float fine = g1.r * 0.6 + g3.r * 0.4, broad = g2.g * 0.6 + g4.g * 0.4, dust = g3.b;
  vec3 c = vMc; mRough = 0.9; mMetal = 0.0; mH = 0.0; mAlpha = 1.0;
  if (look == 0) { // block, concrete, render
    float pit = (1.0 - smoothstep(0.45, 1.0, g1.a)) * smoothstep(0.5, 0.75, g2.r), sand = g3.b - 0.5;
    c *= 0.78 + 0.3 * broad + 0.2 * (fine - 0.5) + 0.3 * sand * near; c *= 1.0 - 0.26 * pit * mid;
    mH = (0.0016 * fine + 0.0007 * dust * near - 0.0022 * pit) * mid;
  } else if (look == 1) { // stone, asphalt, gravel
    float chip = smoothstep(0.35, 0.8, g3.r), dark = smoothstep(0.5, 0.9, g1.g);
    c *= 0.68 + 0.34 * broad + 0.4 * (chip - 0.4) * mid + 0.25 * (dust - 0.5) * near; c = mix(c, c * vec3(0.72, 0.7, 0.72), dark * 0.6);
    mH = (0.004 * chip * chip + 0.001 * dust * near) * mid; mRough = 0.86;
  } else if (look == 2 || look == 3 || look == 16) { // bare metal, painted metal, aluminium (which never rusts)
    float rust = smoothstep(0.70, 0.86, g2.g * 0.55 + g1.r * 0.45 + (look == 3 ? 0.04 : 0.0)) * (look == 16 ? 0.0 : 1.0), scr = ml(vec2(u.x * 9.0, u.y * 0.4) + off, vec2(ux.x * 9.0, ux.y * 0.4), vec2(uy.x * 9.0, uy.y * 0.4), 1.7).b;
    if (look != 3) { mMetal = 0.86; mRough = 0.34 + 0.22 * broad + 0.16 * (scr - 0.5) * near; c *= 0.9 + 0.2 * (g2.g - 0.5); }
    else { mMetal = 0.0; mRough = 0.42 + 0.2 * broad; c *= 0.82 + 0.28 * broad + 0.05 * (scr - 0.5) * near; }
    vec3 ru = mix(vec3(0.17, 0.062, 0.025), vec3(0.30, 0.13, 0.05), g3.r);
    c = mix(c, ru, rust * 0.85); mMetal *= 1.0 - rust; mRough = mix(mRough, 0.92, rust); mH = 0.0006 * rust * fine * mid;
  } else if (look == 4) { // timber: its grain along the longest way of the part
    float a = ribs == 5 ? vLoc.y : ribs == 6 ? vLoc.z : vLoc.x, b = ribs == 5 ? (byX ? vLoc.z : vLoc.x) : byY ? (ribs == 6 ? vLoc.x : vLoc.z) : vLoc.y;
    float ax = ribs == 5 ? lx.y : ribs == 6 ? lx.z : lx.x, ay = ribs == 5 ? ly.y : ribs == 6 ? ly.z : ly.x, bx = ribs == 5 ? (byX ? lx.z : lx.x) : byY ? (ribs == 6 ? lx.x : lx.z) : lx.y, by = ribs == 5 ? (byX ? ly.z : ly.x) : byY ? (ribs == 6 ? ly.x : ly.z) : ly.y;
    float wav = (g2.r - 0.5) * 0.02;
    vec4 f = ml(vec2(a * 0.35, b * 7.0 + wav * 7.0) + off, vec2(ax * 0.35, bx * 7.0), vec2(ay * 0.35, by * 7.0), 1.0), f2 = ml(vec2(a * 0.9, b * 31.0) + off.yx, vec2(ax * 0.9, bx * 31.0), vec2(ay * 0.9, by * 31.0), 1.0);
    bool end = ribs == 5 ? byY : ribs == 6 ? !byX && !byY : byX;
    float line = end ? fine : f.g * 0.6 + f2.r * 0.4 * mid;
    c *= 0.62 + 0.62 * line; c = mix(c, c * vec3(0.6, 0.5, 0.45), smoothstep(0.62, 0.8, f.r) * 0.55); if (end) c *= 0.75;
    mRough = 0.78; mH = 0.0011 * line * mid;
  } else if (look == 5) { // glass
    mRough = 0.04; float lum = dot(c, vec3(0.3, 0.6, 0.1)); mAlpha = mix(0.72, 0.13, smoothstep(0.1, 0.55, lum));
  } else if (look == 6) { c *= 0.95 + 0.1 * (broad - 0.5); mRough = 0.36 + 0.18 * broad; mH = 0.00025 * dust * near; } // moulded plastic
  else if (look == 7) { // rubber, and a tyre's tread
    c *= 0.8 + 0.4 * broad; mRough = 0.88; mH = 0.0004 * dust * near;
    float r = length(vLoc.xy), ang = atan(vLoc.y, vLoc.x) * 9.5493, tr = smoothstep(0.7, 0.85, abs(dot(ln.xy, vLoc.xy / max(r, 1e-3))));
    if (r > 0.27 && tr > 0.0) { float z = vLoc.z * 28.0, t = smoothstep(0.30, 0.36, abs(fract(ang + abs(z) * 0.4) - 0.5)) + smoothstep(0.38, 0.42, abs(fract(z * 0.5 + 0.5) - 0.5)); mH -= 0.006 * min(t, 1.0) * tr * mid; c *= 1.0 - 0.6 * min(t, 1.0) * tr; }
  } else if (look == 8) { // woven cloth
    vec2 w = u * 900.0; float wv = sin(w.x) * sin(w.y), wn = 1.0 - smoothstep(0.0008, 0.0025, px);
    c *= 0.82 + 0.3 * broad + 0.16 * wv * wn; mRough = 0.95; mH = 0.0002 * wv * wn;
  } else if (look == 9) { c *= 0.9 + 0.16 * broad + 0.1 * (fine - 0.5); mRough = vMc.r > vMc.b * 2.2 ? 0.78 : 0.16 + 0.1 * broad; mH = 0.0002 * fine; } // tile, fired clay
  else if (look == 10) { // earth, sand, mud
    float st = 1.0 - smoothstep(0.5, 0.95, g1.a);
    c *= 0.68 + 0.42 * broad + 0.24 * (fine - 0.5) + 0.3 * (dust - 0.5) * near; c = mix(c, c * 1.25 + 0.02, st * 0.35 * mid);
    mH = (0.012 * g2.r + 0.005 * fine + 0.0012 * dust * near + 0.003 * st) * mid; mRough = 0.96;
  } else if (look == 11) { c *= 0.88 + 0.2 * broad + 0.12 * (dust - 0.5) * near; mRough = 0.92; mH = 0.0003 * sin(u.x * 900.0) * (1.0 - smoothstep(0.0008, 0.0025, px)); } // card
  else if (look == 12) { c *= 0.76 + 0.44 * broad + 0.2 * (fine - 0.5); mRough = 0.5 + 0.3 * fine; mH = 0.0012 * fine * mid; } // fruit
  else if (look == 13) { mRough = 0.05; mAlpha = 0.6; }
  else if (look == 14) { // grass: tufts, seen from standing height
    float t = g3.r * 0.55 + g1.r * 0.45, dry = smoothstep(0.55, 0.8, g2.g);
    c *= 0.45 + 0.95 * t * (0.7 + 0.5 * broad); c = mix(c, c * vec3(1.6, 1.25, 0.8), dry * 0.6); c = mix(c, vec3(0.2, 0.09, 0.045), smoothstep(0.78, 0.9, g1.g) * 0.7);
    mH = 0.03 * t * mid; mRough = 0.95;
  } else { // thatch
    float s = ml(vec2(u.x * 18.0, u.y * 0.9) + off, vec2(ux.x * 18.0, ux.y * 0.9), vec2(uy.x * 18.0, uy.y * 0.9), 1.0).r; c *= 0.5 + 0.9 * s; mH = 0.006 * s * mid; mRough = 0.97;
  }
  if (ribs >= 1 && ribs <= 3 && kind == 0) { // pressed into ribs: a roofing sheet's, a container wall's
    float q = ribs == 3 ? vLoc.z : vLoc.x, pitch = ribs == 1 ? 0.13 : 0.28, rf = 1.0 - smoothstep(pitch * 0.12, pitch * 0.4, px);
    bool face = ribs == 1 ? true : ribs == 2 ? !byX : byX || byY;
    float t = abs(fract(q / pitch) - 0.5) * 2.0, rb = ribs == 1 ? 0.5 + 0.5 * cos(q / pitch * 6.2832) : smoothstep(0.3, 0.62, t);
    if (face) { mH += (ribs == 1 ? 0.012 : 0.03) * rb * rf; c *= 1.0 - 0.22 * (1.0 - rb) * rf; }
  }
  if (kind == 1) { // where it broke
    if (look == 5) { c = vec3(0.42, 0.72, 0.62); mAlpha = 0.62; }
    else if (look == 12) c = mix(c, vMat == 47.0 ? vec3(0.85, 0.83, 0.76) : vMat == 45.0 ? vec3(0.8, 0.7, 0.5) : c * 1.3, 0.85);
    else if (look == 4) { c = mix(c, vec3(0.62, 0.44, 0.25), 0.55); mH += 0.004 * fine; }
    else { c = mix(c, vec3(dot(c, vec3(0.333))) * 1.25 + 0.02, 0.35) * (0.8 + 0.5 * (g3.r - 0.3) * mid); mRough = 0.97; mMetal = 0.0; mH += 0.006 * (g1.r + 0.5 * g3.r) * mid; }
  }
  if (kind == 2) { mH = 0.0; if (look == 5) { c = vec3(0.86, 0.95, 0.93); mAlpha = 0.62; mRough = 0.5; } else { c *= 0.13; mRough = 1.0; } }
  if (uRain > 0.0 && look != 5 && look != 13) { // wet: what soaks goes darker, what does not shines; on the ground water stands in the low places
    float soak = look == 0 || look == 1 || look == 4 || look == 8 || look == 9 || look == 10 || look == 11 || look == 14 || look == 15 ? 1.0 : 0.25;
    c *= 1.0 - 0.45 * uRain * soak; mRough = mix(mRough, mRough * 0.45 + 0.05, uRain * 0.8);
    if (kind == 3) { float pool = smoothstep(0.62 - 0.08 * uRain, 0.84 - 0.08 * uRain, g4.g * 0.75 + g2.g * 0.25) * uRain; mRough = mix(mRough, 0.04, pool); mH *= 1.0 - pool; c *= 1.0 - 0.22 * pool; }
  }
  diffuseColor.rgb = c;
}`;

/** `clear`: the glass, drawn after the rest and through */
export function matterMaterial(clear = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ transparent: clear, side: clear ? THREE.DoubleSide : THREE.FrontSide, depthWrite: !clear });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, matterUniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
      .replace('#include <color_fragment>', SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = mBump(normal, -vViewPosition, mH, faceDirection);')
      .replace('#include <opaque_fragment>', clear ? /* glsl */ `{ float fr = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 5.0); diffuseColor.a = clamp(mAlpha + 0.75 * fr + 0.6 * dot(totalSpecular, vec3(0.333)), 0.0, 1.0); }\n#include <opaque_fragment>` : '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `matter-${clear ? 'clear' : 'solid'}`;
  return m;
}

/** a box of a material that nothing moves (the ground, the tank's walls), its skin fixed to the world */
export function fixedBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: number, hue: number, look: number, ground = true): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), n = g.attributes.position.count, col = new Uint8Array(n * 4), tag = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { col.set([hue >> 16, (hue >> 8) & 255, hue & 255, mat], i * 4); tag.set([ground ? 3 : 0, look, 0, 0], i * 4); }
  g.setAttribute('loc', g.attributes.position.clone()); g.setAttribute('mcol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('mtag', new THREE.BufferAttribute(tag, 4));
  g.deleteAttribute('uv');
  return g;
}
