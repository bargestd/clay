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
import * as THREE from 'three';
import { HAZE_FOG, HAZE_PARS } from './materials';
import { WIRE_STRIDE } from '../gen/wallStyles';

/** the wires of a panel's kind (WIRE): two families, each its direction across the wires in the panel's (along, up),
 *  spacing and diameter (m), and the finish (roughness, metalness) */
const KINDS = /* glsl */ `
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
  vWUv = aUv; vWKind = aWire.x;`;

/**
 * The material the wire panels are drawn with, and the depth material their shadows are cast with. `far`
 * (Quality.wireMesh, m): the panels fade out over its last 30%; `uHaze` the city's haze (src/render/materials.ts).
 */
export function createWireMeshMaterial(far: number, uHaze: { value: number }): { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const uFar = { value: far };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.25, side: THREE.DoubleSide, transparent: true, depthWrite: false });
  // (a flat panel: front and back need no order between them, so one draw, not three's two for a blended two-sided one)
  mat.forceSinglePass = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uFar, uHaze });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}\nvarying vec3 vWCol;\nvarying vec3 vHazeW;`)
      // (no normals in the panels: up for the shadow's normal bias; the fragment works its own out)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        ${VERT_MAIN}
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
        ${KINDS}`)
      .replace('#include <map_fragment>', /* glsl */ `
        // the panel's frame in view space: its face towards the camera, up, along it the way its u grows
        vec3 wP = -vViewPosition, wV = normalize(vViewPosition);
        vec3 wN = normalize(cross(dFdx(wP), dFdy(wP)));
        if (dot(wN, wV) < 0.0) wN = -wN;
        vec3 wB = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        vec3 wT = cross(wB, wN);
        wT = dot(wT, wT) > 1e-8 ? normalize(wT) : vec3(1.0, 0.0, 0.0);
        if (dot(wT, dFdx(wP)) * dFdx(vWUv.x) + dot(wT, dFdy(wP)) * dFdy(vWUv.x) < 0.0) wT = -wT;
        vec2 e1, e2; vec4 sd; vec2 wRM;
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
        vec3 wNrm = wN;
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
        diffuseColor.a *= wA;`)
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
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vWUv;\nvarying float vWKind;\n${KINDS}`)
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
  return { mat, depth };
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
