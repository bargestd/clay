// Stacked ledgestone: thin stones laid dry in courses, each standing out by its own amount, as on Accra Mall's pillars,
// planters and walls (Kobina, 30 Dec 2026, with a video of the food court: "the wall cladding and pillar protruding stone
// cladding (We can use POM for this) which in fact is also on the outside but was not done"). One piece of GLSL for both:
// the finish 95 (`ledge`) of the hand-built models (src/render/heroMaterial.ts) and the mall's inside (src/mall/material.ts).
//
// Its scan is the third layer of the thatch's arrays (pipeline/accra_pipeline/ledge.py: 32 courses of stones, colour and
// height, slopes, hollows, roughness): the outside's program has no sampler to spare. Every course of a wall takes one of
// the 32 at a place and a hand of its own and is cut every 0.6 to 1.1 m at a stone's end, so no part of the layer stands
// beside itself again and no grid of it can form (CLAUDE.md "No texture is ever seen repeating").
//
// Cost: only where a face is stone. Near (FADE.ledge) one read of each array; on High and Ultra the march through its
// depth (Quality.thatchRelief steps of the height alone, within Quality.thatchFar, FADE.thatchRelief: the straw's own
// knobs). Beyond, no read: the stones' mean with the courses' shades and the wall's patches.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { loadKtx2 } from '../render/ktx2';

/** the arrays the straw and the stone share; `want` fetches them once, the first time anything asks */
export interface Scans { a: { value: THREE.Texture }; n: { value: THREE.Texture }; on: { value: number }; want: () => void }
export function noScans(): Scans {
  const blank = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2); blank.needsUpdate = true;
  return { a: { value: blank }, n: { value: blank }, on: { value: 0 }, want: () => {} };
}
/** `size`: Quality.thatch, 1024 the colour with its height and the slopes, 512 the colour and height alone. Sent to the GPU a file a frame */
export function loadScans(s: Scans, renderer: THREE.WebGLRenderer, size: number): void {
  s.want = () => {};
  const at = `${import.meta.env.BASE_URL}textures/`, full = size > 512;
  loadKtx2(renderer, full ? [`${at}thatch_albedo.ktx2`, `${at}thatch_normal.ktx2`] : [`${at}thatch_albedo_half.ktx2`],
    { repeat: true, color: [true, false], aniso: full ? 8 : 4 }).then(async (r) => {
    const [a, n] = r.textures;
    if (!a) return;
    for (const t of r.textures) {
      await new Promise((ok) => setTimeout(ok, 34));
      renderer.initTexture(t);
    }
    s.a.value = a;
    if (n) s.n.value = n;
    s.on.value = 1;
    memory.add('thatch', r.gpuBytes);
  }).catch((e) => console.warn('thatch:', e));
}

/** the layer's mean colour (public/textures/thatch.json mean_linear) */
export const LEDGE_MEAN: [number, number, number] = [0.1663, 0.1157, 0.1057];
/** how far a stone stands out of the deepest joint (m): ledge.py DEEP */
export const LEDGE_DEEP = 0.034;

/** GLSL: ledgeAt. Needs uThA and, with LEDGE_FULL, uThN; LG_H(vec2) a hash and LG_N(vec2) a noise, 0 to 1. LEDGE: the march's
 *  steps (0: no depth); LEDGE_FULL: the slopes are there */
export const LEDGE_GLSL = /* glsl */ `
  #ifndef LEDGE
  #define LEDGE 0
  #endif
  struct LgOut { vec3 col; float ruf; vec3 tn; };
  // the course a place on the wall is in: its spot on the layer (xy), its hand (z), its height (m, w); its own number
  vec4 lgCourse(vec2 p, out vec2 id) {
    float v = p.y + 0.0035 * sin(p.x * 6.1 + 2.0 * sin(p.x * 2.3)) + 0.0025 * sin(p.x * 17.0 + p.y * 3.1);
    float b = floor(v / 0.15), f = v / 0.15 - b;
    vec3 e = vec3(0.25, 0.5, 0.75) + 0.2 * vec3(LG_H(vec2(b, 3.7)), LG_H(vec2(b, 11.3)), LG_H(vec2(b, 23.9))) - 0.1;
    vec3 s = step(e, vec3(f)); float k = s.x + s.y + s.z;
    float lo = k < 0.5 ? 0.0 : k < 1.5 ? e.x : k < 2.5 ? e.y : e.z, hi = k < 0.5 ? e.x : k < 1.5 ? e.y : k < 2.5 ? e.z : 1.0;
    float n = b * 4.0 + k, L = 0.6 + 0.5 * LG_H(vec2(n, 41.0)), u = p.x + 7.0 * LG_H(vec2(n, 57.0)), c = floor(u / L), r = u - c * L;
    id = vec2(n, c); float h1 = LG_H(id + 1.7), h2 = LG_H(id + 71.0), hand = h2 < 0.5 ? -1.0 : 1.0;
    float t = clamp((f - lo) / (hi - lo), 0.015, 0.985);
    // (a cut between two runs is a joint: the last few millimetres of each go back into it)
    id.y = min(r, L - r);
    return vec4(hand * r / 1.2 + h1 * 9.0, (floor(fract(h2 * 7.31) * 32.0) + 1.0 - t) / 32.0, hand, (hi - lo) * 0.15);
  }
  // p: metres along the face and up it; gx, gy: its screen derivatives; V: to the eye, along, up and out of the face
  LgOut ledgeAt(vec2 p, vec2 gx, vec2 gy, vec3 V, float near, float rel) {
    float px = max(max(length(gx), length(gy)), 1e-5);
    LgOut o; vec2 id; vec4 c = lgCourse(p, id);
    float seen = 1.0 - smoothstep(0.012, 0.05, px), broad = LG_N(p * vec2(0.9, 0.6)), fine = LG_N(p * vec2(3.1, 2.3) + 9.0);
    vec3 mean = vec3(${LEDGE_MEAN.map((v) => v.toFixed(4)).join(', ')}) * 0.80;
    // (far off: the courses' own shades, and the lines between them while a pixel can hold one)
    o.col = mean * (1.0 + (0.5 * LG_H(vec2(floor(id.x), floor(p.x / 0.4))) - 0.25) * seen); o.ruf = 0.88; o.tn = vec3(0.0, 0.0, 1.0);
    #if defined(LEDGE_TEX)
    if (near > 0.0) {
      vec2 q = p;
      #if LEDGE > 0
      if (rel > 0.0) {
        // down the line of sight until a stone is over it, then the crossing
        vec2 run = V.xy * (-${LEDGE_DEEP.toFixed(3)} * rel / max(V.z, 0.24)), was = vec2(0.0), jd;
        float st = 1.0 / float(LEDGE), hit = 1.0, dw = 0.0, lod = log2(max(px * 853.0, 1.0));
        for (int i = 0; i <= LEDGE; i++) {
          float t = float(i) * st; vec4 w = lgCourse(p + run * t, jd);
          float h = textureLod(uThA, vec3(w.xy, 2.0), lod).a * smoothstep(0.0, 0.005, jd.y), d = h - (1.0 - t);
          if (d >= 0.0) { hit = i == 0 ? 0.0 : t - st * d / max(d - dw, 1e-4); break; }
          dw = d;
        }
        q = p + run * hit; c = lgCourse(q, id);
      }
      #endif
      vec2 k = vec2(c.z / 1.2, -1.0 / (32.0 * c.w)), dx = gx * k, dy = gy * k;
      vec4 a = textureGrad(uThA, vec3(c.xy, 2.0), dx, dy);
      float cut = smoothstep(0.0, 0.005 + px, id.y), h = a.a * cut;
      // (its hollows take their light: the slopes' array has them worked out, else its height says)
      #ifdef LEDGE_FULL
      vec4 n = textureGrad(uThN, vec3(c.xy, 2.0), dx, dy); vec2 s = n.xy * 2.0 - 1.0;
      float z = sqrt(max(1.0 - dot(s, s), 0.05)), ao = n.z * mix(0.3, 1.0, cut);
      vec3 tn = normalize(vec3(s.x * c.z, s.y * min(0.0375 / c.w, 1.5), z)); float ruf = n.w;
      #else
      float ao = smoothstep(0.02, 0.5, h) * 0.8 + 0.2 * h; vec3 tn = vec3(0.0, 0.0, 1.0); float ruf = 0.86;
      #endif
      o.col = mix(o.col, a.rgb * mix(0.22, 1.0, ao), near); o.tn = normalize(mix(o.tn, tn, near)); o.ruf = mix(o.ruf, ruf, near);
    }
    #endif
    // the wall's own patches: dust where the sun dries it, damp low down and here and there
    o.col *= (0.86 + 0.28 * broad) * (0.93 + 0.14 * fine);
    return o;
  }
`;

/** GLSL for the hand-built models' normal step: the face's frame from how hFu (metres) runs over the screen */
export const ledgeBody = (fin: number): string => /* glsl */ `
  {
    vec3 gP0 = dFdx(-vViewPosition), gP1 = dFdy(-vViewPosition);
    if (hFin > ${fin - 0.5} && hFin < ${fin + 0.5}) {
      vec3 c1 = cross(gP1, normal), c0 = cross(normal, gP0);
      vec3 gT = c1 * hFuX.x + c0 * hFuY.x, gB = c1 * hFuX.y + c0 * hFuY.y;
      gT *= inversesqrt(max(dot(gT, gT), 1e-24));
      gB *= inversesqrt(max(dot(gB, gB), 1e-24));
      vec3 gV = normalize(vViewPosition);
      float gD = length(vViewPosition), gM = vn(vHazeW.xz * 0.09);
      LgOut lg = ledgeAt(hFu, hFuX, hFuY, vec3(dot(gV, gT), dot(gV, gB), dot(gV, normal)), fadeK(uFade[FADE_LEDGE], gD, gM) * uThOn, fadeK(uFade[FADE_THATCH_RELIEF], gD, gM));
      // (its colour is a tint: mid grey, 808080, leaves the stones as they are)
      diffuseColor.rgb = lg.col * srgb2lin(vCol.rgb) / 0.2159;
      roughnessFactor = lg.ruf;
      metalnessFactor = 0.0;
      normal = normalize(gT * lg.tn.x + gB * lg.tn.y + normal * lg.tn.z);
    }
  }`;
