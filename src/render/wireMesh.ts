// Wire mesh: the welded square mesh on the jersey barriers (Kobina, 10 Dec 2026: it "don't show well unless in special
// camera angles"), and the mesh fences' chain-link and twin-wire welded panels (src/gen/wallStyles.ts WIRE).
//
// A stretch of mesh is one flat panel (two triangles) drawn blended, each pixel as covered as the wires cover the part
// of the panel under it. The coverage is worked out, not sampled: for each family of wires (along and up, or the two
// diagonals of a chain-link) the share of the pixel's footprint the wires take, box-filtered, so the mesh neither
// shimmers nor makes moiré as it goes off, and each wire as wide as it shows from where the camera is (a round wire
// seen along the panel covers more of it: towards a grazing angle the mesh closes up, as a real fence does). Close up
// the wires are round (each pixel's normal the wire's across it); far off the panel is a veil of the wire's colour as
// dense as its wires make it. The old way (a hard test for the wires within a few metres, an 11% screen dither past
// them, in the walls' own opaque program) lost the mesh beyond about 6 m and cast a solid shadow.
//
// Shadows: the depth material keeps a texel of the shadow map as often as the wires cover it there (a noise fixed to
// the panel, so it does not crawl), which the shadow filter turns into a faint, partly see-through shadow.
//
// Cost (perf-gate): one draw a walls chunk that has wire (with the walls' range, Quality.lod0Radius, under
// Quality.wireMesh's fade), two triangles a panel, the pixels the panels cover (a thin strip of the screen) at about 40
// ALU and no texture reads; in the shadow passes the same triangles in the near cascades only (a small caster). Off
// (Quality.wireMesh 0): the walls' worker makes no panels and nothing here is made.
//
// Barbed wire (Kobina, 19 Dec 2026: "flat barbed wire rows (as in shot ...)", on the fences' arms: wasm/accra-gen
// src/fence.rs) is in the same draw: a strand from post to post is one quad lying on its line, spread here across it
// towards the camera, half a pixel over the wire at least. Near, its two wires twisted round each other and a barb of
// four points every so often, each point where it stands round the wire, so they turn as one walks past; far, one wire as
// wide as they are, covering the pixel as much as it is wide. Two triangles a strand a bay; no shadow (4 mm of wire).
import * as THREE from 'three';
import { HAZE_FOG, HAZE_PARS } from './materials';
import { WIRE_STRIDE } from '../gen/wallStyles';

/** the wires of a panel's kind (WIRE): two families, each its direction across the wires in the panel's (along, up),
 *  spacing and diameter (m), and the finish (roughness, metalness) */
export const WIRE_KINDS = /* glsl */ `
  void wireKind(float k, out vec2 e1, out vec2 e2, out vec4 sd, out vec2 rm) {
    e1 = vec2(1.0, 0.0); e2 = vec2(0.0, 1.0);
    // welded square mesh, 100 mm, 5.6 mm wire, rusted
    sd = vec4(0.1, 0.0056, 0.1, 0.0056); rm = vec2(0.78, 0.25);
    if (k > 0.5 && k < 1.5) {
      // chain-link: 50 mm diamonds of 4 mm coated wire
      e1 = vec2(0.70710678, 0.70710678); e2 = vec2(0.70710678, -0.70710678);
      sd = vec4(0.05, 0.0042, 0.05, 0.0042); rm = vec2(0.55, 0.0);
    } else if (k > 1.5) {
      // twin-wire welded panel: 6 mm uprights every 50 mm, the pairs of 8 mm wires across every 200 mm (one over the
      // other from the front), powder coated
      sd = vec4(0.05, 0.006, 0.2, 0.009); rm = vec2(0.5, 0.0);
    }
  }
  /** the share of [x - w / 2, x + w / 2] under wires d wide centred on the multiples of s */
  float wireCover(float x, float s, float d, float w) {
    d = min(d, s); w = max(w, 1e-5);
    x -= s * floor(x / s);
    float t0 = x - 0.5 * w + 0.5 * d, t1 = x + 0.5 * w + 0.5 * d;
    float c0 = floor(t0 / s) * d + min(t0 - s * floor(t0 / s), d);
    float c1 = floor(t1 / s) * d + min(t1 - s * floor(t1 / s), d);
    return clamp((c1 - c0) / w, 0.0, 1.0);
  }`;

const VERT_PARS = /* glsl */ `
  attribute vec2 aUv;
  attribute vec2 aWire;
  varying vec2 vWUv;
  varying float vWKind;`;
const VERT_MAIN = /* glsl */ `
  vWUv = aUv; vWKind = min(aWire.x, 4.0);`;
/** a strand of barbed wire (its kind 4 and over: its direction and its barbs' spacing in it, fence.rs strand) spread across
 *  its line to the camera; `vRoll`: how the strip's way across stands round the wire, to up off it and level off it */
const VERT_STRAND = /* glsl */ `
  vRoll = vec2(0.0, 1.0);
  if (aWire.x > 3.5) {
    float k = floor(aWire.x + 0.5) - 4.0, ev = floor(k / 65536.0);
    k -= ev * 65536.0;
    float sl = floor(k / 1024.0), az = (k - sl * 1024.0 + 0.5) / 1024.0 * PI, el = ((sl + 0.5) / 64.0 - 0.5) * 0.5 * PI;
    vec3 rT = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el));
    vec3 rC = cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz;
    vec3 rS = cross(rT, rC);
    rS = dot(rS, rS) > 1e-10 ? normalize(rS) : vec3(0.0, 1.0, 0.0);
    vec3 rR = normalize(cross(rT, vec3(0.0, 1.0, 0.0)));
    float hw = max(0.02, 0.004 + uPx * length(rC));
    transformed += rS * aUv.y * hw;
    vWUv.y = aUv.y * hw;
    vWKind = 4.0 + ev * 0.005;
    vRoll = vec2(dot(rS, cross(rR, rT)), dot(rS, rR));
  }`;
/** a strand under the pixel: its coverage and its normal (S across the strip, N towards the camera, in view space) */
const FRAG_STRAND = /* glsl */ `
  /** how much of the pixel (fw across) a round wire of radius r takes, d off its middle */
  float strandOver(float d, float r, float fw) { return clamp(min(d + 0.5 * fw, r) - max(d - 0.5 * fw, -r), 0.0, fw) / fw; }
  float strandCover(vec2 uv, float every, vec2 roll, vec2 f, vec3 S, vec3 N, inout vec3 nrm) {
    float w = uv.y, fw = max(f.y, 1e-5);
    float near = 1.0 - smoothstep(0.0012, 0.0035, fw), hit = 0.0;
    // the two wires, 2.4 mm each, a turn every 45 mm (under its footprint along, as one)
    float ph = uv.x * (2.0 * PI / 0.045), tw = 1.0 - smoothstep(0.01, 0.03, f.x);
    float c1 = 0.0012 * sin(ph) * tw, d1 = w - c1, d2 = w + c1;
    float a = strandOver(w, 0.0021, fw);
    if (near > 0.0) {
      float s1 = strandOver(d1, 0.0012, fw), s2 = strandOver(d2, 0.0012, fw);
      a = mix(a, max(s1, s2), near);
      bool one = cos(ph) > 0.0 ? s1 > 0.3 : s2 <= 0.3;
      hit = clamp((one ? d1 : d2) / 0.0012, -1.0, 1.0);
      nrm = normalize(mix(N, S * hit + N * sqrt(max(0.0, 1.0 - hit * hit)), near));
    }
    // the barbs: four points off a short coil, each at its own roll round the wire and a little along it
    float b = (1.0 - smoothstep(0.004, 0.009, fw)) * (1.0 - smoothstep(0.012, 0.03, f.x));
    if (b > 0.0 && every > 0.004) {
      float bi = floor(uv.x / every + 0.5), h = fract(52.9829189 * fract(bi * 0.06711056)), du = uv.x - (bi + 0.2 * (h - 0.5)) * every;
      if (abs(du) < 0.022) {
        float best = 1.0, ba = 0.0;
        float coil = strandOver(w, 0.0034, fw) * clamp((0.0042 - abs(du)) / max(f.x, 1e-4) + 0.5, 0.0, 1.0);
        for (int i = 0; i < 4; i++) {
          float fi = float(i), side = i < 2 ? -1.0 : 1.0, q = 6.2831853 * (h + fi * 0.5 + (i < 2 ? 0.0 : 0.21) + 0.05 * sin(bi * 2.3 + fi * 4.1));
          vec2 p0 = vec2(side * 0.0032, 0.0), p1 = vec2(side * (0.0055 + 0.0035 * fract(h * 7.0 + fi * 0.37)), 0.0165 * dot(vec2(cos(q), sin(q)), roll));
          vec2 e = p1 - p0, g = vec2(du, w) - p0;
          float t = clamp(dot(g, e) / dot(e, e), 0.0, 1.0), d = length(g - e * t), r = 0.00095 * (1.0 - 0.35 * t);
          float o = strandOver(d, r, fw);
          if (o > ba) { ba = o; best = d / r; }
        }
        float all = max(coil, ba) * b;
        if (all > a) {
          float cw = clamp(coil >= ba ? w / 0.0034 : (w < 0.0 ? -best : best), -1.0, 1.0);
          vec3 cn = S * cw + N * sqrt(max(0.0, 1.0 - cw * cw));
          nrm = normalize(mix(N, cn, near));
          a = all;
        }
      }
    } else a *= 1.12;
    return min(a, 1.0);
  }`;

/**
 * The material the wire panels are drawn with, and the depth material their shadows are cast with. `far`
 * (Quality.wireMesh, m): the panels fade out over its last 30%; `uHaze` the city's haze (src/render/materials.ts).
 */
export function createWireMeshMaterial(far: number, uHaze: { value: number }): { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial; before: THREE.Object3D['onBeforeRender'] } {
  const uFar = { value: far }, uPx = { value: 0.001 }, buf = new THREE.Vector2();
  // (a pixel's size a metre away, for the strands' least width)
  const before: THREE.Object3D['onBeforeRender'] = (renderer, _s, cam) => {
    const c = cam as THREE.PerspectiveCamera;
    if (!c.isPerspectiveCamera) return;
    const h = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(buf).y;
    uPx.value = (2 * Math.tan((c.fov * Math.PI) / 360)) / Math.max(1, h);
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.25, side: THREE.DoubleSide, transparent: true, depthWrite: false });
  // (a flat panel: front and back need no order between them, so one draw, not three's two for a blended two-sided one)
  mat.forceSinglePass = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uFar, uHaze, uPx });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}\nuniform float uPx;\nvarying vec3 vWCol;\nvarying vec3 vHazeW;\nvarying vec2 vRoll;`)
      // (no normals in the panels: up for the shadow's normal bias; the fragment works its own out)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        ${VERT_MAIN}
        ${VERT_STRAND}
        { int c = int(aWire.y + 0.5); vWCol = vec3(float((c >> 16) & 255), float((c >> 8) & 255), float(c & 255)) / 255.0; }
        vHazeW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uFar;
        ${HAZE_PARS}
        varying vec2 vWUv;
        varying float vWKind;
        varying vec3 vWCol;
        varying vec3 vHazeW;
        varying vec2 vRoll;
        ${WIRE_KINDS}
        ${FRAG_STRAND}`)
      .replace('#include <map_fragment>', /* glsl */ `
        // the panel's frame in view space: its face towards the camera, up, along it the way its u grows
        vec3 wP = -vViewPosition, wV = normalize(vViewPosition);
        vec3 wN = normalize(cross(dFdx(wP), dFdy(wP)));
        if (dot(wN, wV) < 0.0) wN = -wN;
        vec3 wNrm = wN;
        vec2 wRM;
        if (vWKind > 3.5) {
          vec2 ux = dFdx(vWUv), uy = dFdy(vWUv);
          vec3 wS = (dFdy(wP) * ux.x - dFdx(wP) * uy.x) * (ux.x * uy.y - uy.x * ux.y >= 0.0 ? 1.0 : -1.0);
          wS = dot(wS, wS) > 1e-20 ? normalize(wS) : vec3(0.0, 1.0, 0.0);
          float sA = strandCover(vWUv, vWKind - 4.0, normalize(vRoll), 1.2 * vec2(length(vec2(ux.x, uy.x)), length(vec2(ux.y, uy.y))), wS, wN, wNrm)
            * (1.0 - smoothstep(0.7 * uFar, uFar, length(wP)));
          if (sA < 0.004) discard;
          // (galvanised, duller and rougher the more it has rusted)
          float ru = clamp((vWCol.r - vWCol.b) * 4.0, 0.0, 1.0);
          wRM = mix(vec2(0.42, 0.4), vec2(0.9, 0.1), ru);
          diffuseColor.rgb = pow(vWCol, vec3(2.2));
          diffuseColor.a *= sA;
        } else {
        vec3 wB = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        vec3 wT = cross(wB, wN);
        wT = dot(wT, wT) > 1e-8 ? normalize(wT) : vec3(1.0, 0.0, 0.0);
        if (dot(wT, dFdx(wP)) * dFdx(vWUv.x) + dot(wT, dFdy(wP)) * dFdy(vWUv.x) < 0.0) wT = -wT;
        vec2 e1, e2; vec4 sd;
        wireKind(vWKind, e1, e2, sd, wRM);
        // each family: where across its wires, the pixel's footprint across them, and how much wider than the wire
        // it shows from here (the cosine of the view's angle off the panel, across the wire)
        float x1 = dot(vWUv, e1), x2 = dot(vWUv, e2);
        float f1 = 1.2 * length(vec2(dFdx(x1), dFdy(x1))), f2 = 1.2 * length(vec2(dFdx(x2), dFdy(x2)));
        vec3 M1 = normalize(e1.x * wT + e1.y * wB), M2 = normalize(e2.x * wT + e2.y * wB);
        float nv = max(dot(wN, wV), 1e-3);
        float c1 = nv / length(vec2(dot(wV, M1), nv)), c2 = nv / length(vec2(dot(wV, M2), nv));
        float a1 = wireCover(x1, sd.x, sd.y / c1, f1), a2 = wireCover(x2, sd.z, sd.w / c2, f2);
        float wA = (1.0 - (1.0 - a1) * (1.0 - a2)) * (1.0 - smoothstep(0.7 * uFar, uFar, length(wP)));
        if (wA < 0.004) discard;
        // the wire under the pixel, where it is wider than about two pixels: round (its normal across it, on the side
        // that faces the camera), each length of wire a shade of its own
        {
          float o1 = x1 - sd.x * floor(x1 / sd.x + 0.5), o2 = x2 - sd.z * floor(x2 / sd.z + 0.5);
          float r1 = o1 * c1 / (0.5 * sd.y), r2 = o2 * c2 / (0.5 * sd.w);
          bool one = abs(r1) <= 1.0 && (abs(r2) > 1.0 || abs(r1) < abs(r2));
          float r = clamp(one ? r1 : r2, -1.0, 1.0), sharp = 1.0 - smoothstep(0.25, 0.6, one ? f1 / sd.y : f2 / sd.w);
          vec3 M = one ? M1 : M2;
          vec2 v2 = normalize(vec2(dot(wV, M), dot(wV, wN))), p2 = vec2(v2.y, -v2.x);
          float q = sqrt(max(0.0, 1.0 - r * r));
          vec3 nc = M * (v2.x * q + p2.x * r) + wN * (v2.y * q + p2.y * r);
          if (abs(r1) <= 1.0 || abs(r2) <= 1.0) wNrm = normalize(mix(wN, nc, sharp));
          vec2 cell = floor(vWUv / sd.xz);
          float h = fract(52.9829189 * fract(dot(cell, vec2(0.06711056, 0.00583715))));
          diffuseColor.rgb = pow(vWCol, vec3(2.2)) * mix(1.0, 0.84 + 0.32 * h, sharp);
        }
        diffuseColor.a *= wA;
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = wRM.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = wRM.y;')
      .replace('#include <normal_fragment_maps>', 'normal = wNrm;')
      .replace('#include <fog_fragment>', HAZE_FOG);
  };
  mat.customProgramCacheKey = () => 'wire-mesh';

  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}\nif (aWire.x > 3.5) transformed = vec3(0.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vWUv;\nvarying float vWKind;\n${WIRE_KINDS}`)
      .replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
        {
          vec2 e1, e2; vec4 sd; vec2 rm;
          wireKind(vWKind, e1, e2, sd, rm);
          float x1 = dot(vWUv, e1), x2 = dot(vWUv, e2);
          float a1 = wireCover(x1, sd.x, sd.y, 1.2 * length(vec2(dFdx(x1), dFdy(x1)))), a2 = wireCover(x2, sd.z, sd.w, 1.2 * length(vec2(dFdx(x2), dFdy(x2))));
          vec2 g = floor(vWUv * 400.0);
          if (fract(52.9829189 * fract(dot(g, vec2(0.06711056, 0.00583715)))) >= 1.0 - (1.0 - a1) * (1.0 - a2)) discard;
        }`);
  };
  depth.customProgramCacheKey = () => 'wire-mesh-depth';
  return { mat, depth, before };
}

/** a chunk's wire panels as a geometry (`verts` WIRE_STRIDE floats a vertex, src/gen/walls.ts), within `sphere` */
export function wireGeometry(verts: Float32Array, idx: Uint16Array | Uint32Array, sphere: THREE.Sphere | null, bufs: THREE.BufferAttribute[] | null): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const ib = new THREE.InterleavedBuffer(verts, WIRE_STRIDE);
  const pos = new THREE.InterleavedBufferAttribute(ib, 3, 0);
  g.setAttribute('position', pos);
  g.setAttribute('aUv', new THREE.InterleavedBufferAttribute(ib, 2, 3));
  g.setAttribute('aWire', new THREE.InterleavedBufferAttribute(ib, 2, 5));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  if (sphere) g.boundingSphere = sphere;
  // (the streamer stages the interleaved buffer through any attribute on it: three uploads an attribute's buffer; the
  // index goes up when the mesh is first drawn, as the other layers')
  bufs?.push(pos as unknown as THREE.BufferAttribute);
  return g;
}
