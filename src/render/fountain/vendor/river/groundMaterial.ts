// The river world's ground: its colour from the build (rock, grass, gravel beds, moss in a fall's spray; wetness in
// alpha), a rock texture from three planes by the slope (no stretching down a cliff) with its relief from the same
// height, wet ground darker and glossier. A river's bed is what its build says it is made of (model.ts BED_KINDS: a
// weight a kind a vertex, so one kind fades into the next): gravel, sand rippled across the flow, rounded pebbles,
// cobbles, bedrock cracked into slabs, mud, clay, stones grown over with weed, each drawn here close to (its stones
// cells of a jittered grid, domed, their colours from the kind's own stones; sand's ripples; the rock's cracks), and
// fading to the kind's own colour, which the build gives the ground, where they would be smaller than a pixel. Where a
// river covers it: the light its water lets down (by that river's colour and clarity), and caustics: the web the
// rippled surface focuses the sun into (caustics.ts: made a frame at a time), carried along with the flow. Along the
// water's edge, which laps (shore.ts), a band of ground wet from it. From below (the camera under the ground) it is the
// earth's dark underside, so no water is seen through it. Cost: the ground's own pixels; 6 fetches, a few cells and
// fetches more for each bed kind a pixel of bed is (one, two where they change), 2 more under water.
import * as THREE from 'three';
import { SHORE_GLSL } from './shore';
import { CAUSTIC_GLSL } from './caustics';
import { BEDS, BED_KINDS } from './model';

export interface GroundUniforms { uTime: THREE.IUniform; uSunDir: THREE.IUniform; uNoise: THREE.IUniform; uCaust: THREE.IUniform; uCaustK: THREE.IUniform }

const v3 = (c: [number, number, number]) => `vec3(${c.map((x) => x.toFixed(3)).join(', ')})`;

/** the bed's kinds, drawn: each one's albedo and its height (m) at a point: where it is along its river and across
 *  (m, in the kind's own scale: x along the flow), the pixel's footprint there; \`under\` 1 under the water, 0 above */
const BED_GLSL = /* glsl */ `
  const vec3 BED_COL[8] = vec3[8](${BED_KINDS.map((k) => v3(BEDS[k].colour)).join(', ')});
  vec2 gDx, gDy;
  // (an integer hash of a cell: sin() of a cell's number a few thousand cells from the origin had lost its
  // precision, and neighbouring cells drew lines across the bed)
  uvec2 pcg2(uvec2 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * 1664525u; v.y += v.x * 1664525u;
    v ^= v >> 16u;
    v.x += v.y * 1664525u; v.y += v.x * 1664525u;
    v ^= v >> 16u;
    return v;
  }
  vec2 bh22(vec2 p) { return vec2(pcg2(uvec2(ivec2(p)))) * (1.0 / 4294967296.0); }
  float bh12(vec2 p) { return float(pcg2(uvec2(ivec2(p)) + uvec2(7919u, 104729u)).x) * (1.0 / 4294967296.0); }
  // a jittered grid's cells: the distance to the nearest point and the next (their difference is 0 on a border), the
  // nearest's own number
  vec3 cells(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float d1 = 9.0, d2 = 9.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)), r = g + 0.1 + 0.8 * bh22(i + g) - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; id = bh12(i + g); } else if (d < d2) d2 = d;
    }
    return vec3(sqrt(d1), sqrt(d2), id);
  }
  // (the noise texture at s cycles a metre, with the pixel's own gradients: these are read in branches)
  vec2 nz(vec2 p, float s) { return textureGrad(uNoise, p * s, gDx * s, gDy * s).rg; }
  // (and stretched: a along the flow, b across it)
  vec2 nzA(vec2 p, float a, float b) { vec2 s = vec2(a, b); return textureGrad(uNoise, p * s, gDx * s, gDy * s).rg; }
  // a stone's colour (x the kind's own colour): pal 0 gravel, 1 pebbles, 2 cobbles
  vec3 stoneCol(float id, int pal) {
    float j = fract(id * 7.31);
    if (pal == 1) {
      vec3 c = id < 0.18 ? vec3(1.5, 1.6, 1.75) : id < 0.4 ? vec3(1.2, 1.04, 0.84) : id < 0.64 ? vec3(0.84, 0.98, 1.2) : id < 0.8 ? vec3(1.12, 0.84, 0.74) : vec3(0.5, 0.54, 0.64);
      return c * (0.85 + 0.3 * j);
    }
    if (pal == 2) {
      vec3 c = id < 0.45 ? vec3(1.05, 1.08, 1.15) : id < 0.8 ? vec3(1.18, 1.05, 0.92) : vec3(0.6, 0.6, 0.65);
      return c * (0.8 + 0.4 * j);
    }
    vec3 c = id < 0.35 ? vec3(0.98, 1.02, 1.12) : id < 0.65 ? vec3(1.1, 1.0, 0.86) : id < 0.8 ? vec3(0.62, 0.64, 0.7) : id < 0.88 ? vec3(1.45, 1.48, 1.5) : vec3(1.2, 1.05, 0.8);
    return c * (0.8 + 0.4 * j);
  }
  // stones lying packed, of about \`cell\` metres, a little longer along the flow: each a low dome round its cell's
  // point, of its own size, kept off its neighbours; between them darker grit. Returns the colour (x the kind's) and
  // the height (m)
  vec4 stoneBed(vec2 p, float cell, int pal, float tall, float gapK) {
    vec3 c = cells(vec2(p.x * 0.78, p.y) / cell);
    float r = 0.5 + 0.22 * fract(c.z * 3.17) - gapK;
    float u = c.x / r, dome = max(0.0, 1.0 - u * u);
    float apart = smoothstep(0.0, 0.22, c.y - c.x);
    float stone = smoothstep(0.0, 0.12, dome) * apart;
    vec2 g = nz(p, 2.0 / cell);
    vec3 col = stoneCol(c.z, pal) * (0.8 + 0.25 * dome) * (0.92 + 0.16 * g.g);
    // (the grit: small stones and sand, speckled light and dark)
    vec3 grit = vec3(0.62, 0.58, 0.52) * (0.65 + 0.7 * smoothstep(0.35, 0.65, g.r));
    col = mix(grit, col, stone);
    return vec4(col, dome * apart * tall * r * cell);
  }
  vec4 bedKind(int k, vec2 p, float fw, float under) {
    vec3 mean = BED_COL[k];
    // (far off, every kind is its own colour: a pixel a third of a metre or more)
    if (fw > 0.35) return vec4(mean, 0.0);
    vec4 o = vec4(1.0, 1.0, 1.0, 0.0);
    float lod = 1.0;
    if (k == 0) {
      // gravel: stones of 2 to 4 cm, grit between them
      lod = smoothstep(0.006, 0.022, fw);
      if (lod < 1.0) o = stoneBed(p, 0.033, 0, 0.35, 0.03);
    } else if (k == 1) {
      // sand: ripples across the flow under the water, their steep side downstream; dark grains in it
      lod = smoothstep(0.01, 0.04, fw);
      if (lod < 1.0) {
        vec2 n = nz(p, 1.1);
        float ph = p.x / 0.12 + 1.6 * n.r + 0.5 * sin(p.y * 2.3 + 3.0 * n.g), r = fract(ph);
        float hR = (r < 0.72 ? r / 0.72 : (1.0 - r) / 0.28) * under;
        vec2 g = nz(p, 9.0);
        float speck = smoothstep(0.62, 0.7, g.g) * 0.3;
        o = vec4(vec3(0.9 + 0.2 * hR + 0.18 * (g.r - 0.5)) * (1.0 - speck) * vec3(1.0, 0.99, 0.97), 0.011 * hR + 0.002 * g.r);
      }
    } else if (k == 2) {
      // pebbles: rounded, 5 to 9 cm, of many stones' colours
      lod = smoothstep(0.012, 0.045, fw);
      if (lod < 1.0) o = stoneBed(p, 0.075, 1, 0.42, 0.0);
    } else if (k == 3 || k == 7) {
      // cobbles: 15 to 25 cm, gravel between them; weed: cobbles grown over, streaming with the flow
      lod = smoothstep(0.03, 0.12, fw);
      if (lod < 1.0) {
        o = stoneBed(p, 0.19, 2, 0.45, 0.06);
        if (k == 7) {
          float cover = smoothstep(0.35, 0.65, nz(p, 0.6).r + 0.6 * smoothstep(0.0, 0.06, o.a) - 0.15);
          vec2 f = nzA(p, 1.4, 11.0);
          vec3 alg = mix(vec3(0.75, 0.92, 0.55), vec3(0.62, 0.75, 0.3), f.r) * (0.7 + 0.6 * f.g);
          // (the stones' own colour is grey; the kind's colour is the weed's)
          o.rgb = mix(o.rgb * vec3(1.55, 1.36, 2.2), alg, cover);
          o.a += 0.008 * cover * f.g;
        }
      }
    } else if (k == 4) {
      // bedrock: worn smooth by the water, in slabs whose joints wander and are open only here and there; a film of
      // brown algae on it under the water
      vec2 r = vec2(textureGrad(uRock, p * 0.35, gDx * 0.35, gDy * 0.35).g, textureGrad(uRock, p * 0.08 + 0.3, gDx * 0.08, gDy * 0.08).g);
      vec2 n = nz(p, 0.45);
      vec3 c = cells((p + 0.9 * (n - 0.5)) / 1.9);
      float open = smoothstep(0.45, 0.6, nz(p + 17.0, 0.3).r);
      float crack = (1.0 - smoothstep(0.0, 0.012 + 1.5 * fw, c.y - c.x)) * open * (1.0 - smoothstep(0.02, 0.1, fw));
      float film = smoothstep(0.4, 0.7, n.g) * under;
      vec3 col = vec3(0.72 + 0.56 * r.x) * (0.92 + 0.16 * c.z) * (1.0 - 0.6 * crack);
      o = vec4(mix(col, col * vec3(0.95, 0.88, 0.62), film * 0.6), 0.03 * r.x + 0.06 * r.y - 0.03 * crack);
    } else if (k == 5) {
      // mud: soft, mottled, pocked with small holes
      lod = smoothstep(0.01, 0.04, fw);
      vec2 n = nz(p, 0.5);
      o = vec4(vec3(0.8 + 0.4 * n.r), 0.004 * n.g);
      if (lod < 1.0) {
        vec3 c = cells(p / 0.06);
        float hole = (1.0 - smoothstep(0.0, 0.12, c.x)) * step(0.82, c.z);
        float f = nz(p, 6.0).g;
        o.rgb *= (0.92 + 0.16 * f) * (1.0 - 0.5 * hole);
        o.a += 0.002 * f - 0.004 * hole;
      }
      lod *= 0.0;
    } else if (k == 6) {
      // clay: smooth, pale, streaked along the flow where the water has worn it
      lod = 0.0;
      vec2 s = nzA(p, 0.35, 2.4);
      o = vec4(vec3(0.85 + 0.3 * s.r) * (0.95 + 0.1 * nz(p, 3.0).g), 0.006 * s.r);
    }
    o.rgb = mix(o.rgb, vec3(1.0), lod);
    o.a *= 1.0 - lod;
    return vec4(mean * o.rgb, o.a);
  }
`;

/** how the water over a point takes the light down to it, and the web of light there (the ground's and the rocks'):
 *  the sun's light through the depth over it (on its bent way down), the sky's (all ways), and the caustics */
const UNDER_LIGHT = /* glsl */ `
  {
    float depth = waterLevel - vTriPos.y;
    if (depth > 0.0) {
      vec3 ab = vWaterK.rgb * 10.0;
      vec3 sr = sunInWater();
      float down = max(-sr.y, 0.25);
      float caust = 1.0;
      #if CAUSTICS > 0
        if (hidden < 0.5) caust = 1.0 + (causticAt(vTriPos, depth, CAUST_FLOW, vWaterK.w, wDx, wDy) - 1.0) * CAUST_K;
      #endif
      reflectedLight.directDiffuse *= max(caust, 0.0) * exp(-ab * depth / down);
      // (no sheen: stone and water bend light alike, and what would be mirrored is the water's own dark, not the sky)
      reflectedLight.directSpecular *= 0.0;
      reflectedLight.indirectSpecular *= 0.0;
      reflectedLight.indirectDiffuse *= exp(-ab * depth * 1.4);
    }
  }
`;

/** both: its back faces drawn too (the camera under the ground: its underside is the dark of the earth); else its
 *  front alone (drawn both ways all the time, the hills' far sides cost a fifth of a millisecond a frame) */
export function groundMaterial(rock: THREE.Texture, u: GroundUniforms, caustics: number, both = false): THREE.MeshStandardMaterial {
  // (its shadow as before, from the back faces)
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: both ? THREE.DoubleSide : THREE.FrontSide });
  mat.shadowSide = THREE.BackSide;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uRock: { value: rock } });
    sh.defines = { ...(sh.defines ?? {}), CAUSTICS: String(caustics), CAUST_FLOW: 'vWater.yz', CAUST_K: 'vWater.w' };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aWater; attribute vec4 aWaterK; attribute vec4 aBed0; attribute vec4 aBed1; attribute vec2 aBedS; attribute vec2 aBedUV;
        varying vec4 vWater; varying vec4 vWaterK; varying vec4 vBed0; varying vec4 vBed1; varying vec2 vBedS; varying vec2 vBedUV;
        varying vec3 vTriPos; varying vec3 vTriN; varying float vWet;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vTriPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vTriN = normalize(mat3(modelMatrix) * objectNormal);
        vWater = aWater; vWaterK = aWaterK; vBed0 = aBed0; vBed1 = aBed1; vBedS = aBedS; vBedUV = aBedUV; vWet = color.a;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uRock; uniform sampler2D uNoise; uniform float uTime; uniform vec3 uSunDir;
        varying vec4 vWater; varying vec4 vWaterK; varying vec4 vBed0; varying vec4 vBed1; varying vec2 vBedS; varying vec2 vBedUV;
        varying vec3 vTriPos; varying vec3 vTriN; varying float vWet;
        vec2 wDx, wDy;
        ${SHORE_GLSL}
        ${BED_GLSL}
        ${CAUSTIC_GLSL}
        float wetBand;
        float waterLevel;
        float hidden;
        float bedMix;
        float bedH;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float triH;
        float rockiness = smoothstep(0.85, 0.55, abs(normalize(vTriN).y));
        // (the pixel's footprint on the bed, along and across its river: its stones fade to their colour where they
        // would be too small; and on the ground, for the caustics)
        wDx = dFdx(vTriPos.xz); wDy = dFdy(vTriPos.xz);
        gDx = dFdx(vBedUV); gDy = dFdy(vBedUV);
        float fw = max(length(gDx), length(gDy));
        // (the water's edge here, as it laps now; the ground just above it wet from it, drying upward)
        waterLevel = vWater.x - lapDepth(vTriPos.xz, uTime);
        wetBand = smoothstep(waterLevel + 0.13 + 0.05 * sin(vTriPos.x * 8.0 + vTriPos.z * 6.0), waterLevel + 0.01, vTriPos.y);
        float under = step(vTriPos.y, waterLevel);
        bedMix = 0.0; bedH = 0.0;
        // (seen from above, through its water: deep in cloudy water there is nothing of the bed to see, so none of its
        // stones or caustics are drawn; the camera under the water, all of them: uCaustK.z)
        {
          float dep = waterLevel - vTriPos.y, amin = min(vWaterK.r, min(vWaterK.g, vWaterK.b)) * 10.0;
          hidden = (uCaustK.z < 0.5 && dep > 0.0 && exp(-amin * dep * 2.0) < 0.004) ? 1.0 : 0.0;
        }
        {
          vec3 w = pow(abs(normalize(vTriN)), vec3(4.0)); w /= w.x + w.y + w.z;
          // (only the planes that count: most of the ground is near flat, the top one alone; read with the pixel's own
          // gradients, as these are in branches)
          w *= step(0.02, w); w /= w.x + w.y + w.z;
          vec4 a = vec4(0.0), b = vec4(0.0);
          vec3 tdx = dFdx(vTriPos), tdy = dFdy(vTriPos);
          if (w.x > 0.0) { a += textureGrad(uRock, vTriPos.zy * 0.22, tdx.zy * 0.22, tdy.zy * 0.22) * w.x; b += textureGrad(uRock, vTriPos.zy * 0.05 + 0.3, tdx.zy * 0.05, tdy.zy * 0.05) * w.x; }
          if (w.y > 0.0) { a += textureGrad(uRock, vTriPos.xz * 0.22, tdx.xz * 0.22, tdy.xz * 0.22) * w.y; b += textureGrad(uRock, vTriPos.xz * 0.05 + 0.3, tdx.xz * 0.05, tdy.xz * 0.05) * w.y; }
          if (w.z > 0.0) { a += textureGrad(uRock, vTriPos.xy * 0.22, tdx.xy * 0.22, tdy.xy * 0.22) * w.z; b += textureGrad(uRock, vTriPos.xy * 0.05 + 0.3, tdx.xy * 0.05, tdy.xy * 0.05) * w.z; }
          triH = a.r * 0.6 + b.r * 0.9;
          diffuseColor.rgb *= mix(0.85 + 0.3 * b.g, 0.45 + 0.9 * (a.g * 0.55 + b.g * 0.45), rockiness);
          // the bed: what it is made of, kind by kind (one, or two where one gives way to the next)
          float bedAmt = dot(vBed0, vec4(1.0)) + dot(vBed1, vec4(1.0));
          if (bedAmt > 0.004 && rockiness < 0.98 && hidden < 0.5) {
            float sc = max(vBedS.x * 4.0, 0.1), rel = vBedS.y * 4.0;
            vec2 p = vBedUV / sc;
            gDx /= sc; gDy /= sc;
            vec3 alb = vec3(0.0);
            float hh = 0.0, ws = 0.0;
            float bw[8] = float[8](vBed0.x, vBed0.y, vBed0.z, vBed0.w, vBed1.x, vBed1.y, vBed1.z, vBed1.w);
            for (int k = 0; k < 8; k++) {
              float wk = bw[k];
              if (wk < 0.03) continue;
              vec4 o = bedKind(k, p, fw / sc, under);
              alb += wk * o.rgb; hh += wk * o.a; ws += wk;
            }
            gDx *= sc; gDy *= sc;
            if (ws > 0.0) {
              bedMix = clamp(bedAmt, 0.0, 1.0) * (1.0 - rockiness);
              diffuseColor.rgb = mix(diffuseColor.rgb, alb / ws * (0.9 + 0.2 * b.g), bedMix);
              bedH = hh / ws * sc * rel;
            }
          }
          // (a river's bed with no kind of its own: pebbles, the rock texture's grain at a finer scale)
          float grain = under * (1.0 - rockiness) * (1.0 - bedMix);
          if (grain > 0.0) diffuseColor.rgb *= mix(1.0, 0.7 + 0.6 * textureGrad(uRock, vTriPos.xz * 0.9, tdx.xz * 0.9, tdy.xz * 0.9).g, grain);
          diffuseColor.rgb *= (1.0 - 0.35 * vWet) * (1.0 - 0.42 * wetBand * smoothstep(waterLevel - 0.03, waterLevel, vTriPos.y));
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(roughnessFactor, 0.3, vWet), 0.12, wetBand);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // (the rock's relief from its texture; the bed's from its stones and ripples, in metres)
          float hgt = triH * mix(0.08, 0.6, rockiness) * (1.0 - bedMix) + bedH * bedMix;
          vec2 dH = vec2(dFdx(hgt), dFdy(hgt));
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dH.x * r1 + dH.y * r2));
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${UNDER_LIGHT}`)
      .replace('#include <opaque_fragment>', `
        // (from under the ground: the earth, dark, a little uneven)
        if (!gl_FrontFacing) outgoingLight = vec3(0.045, 0.036, 0.028) * (0.7 + 0.6 * texture2D(uNoise, vTriPos.xz * 0.2).r);
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `river-ground-${caustics}-bed-${both ? 2 : 1}`;
  return mat;
}

/** a material's faces under a river's water lit as the bed is: the light the water lets down to them and the web of
 *  caustics (an instance's \`aWaterK\`: how its water takes the light). Chained after wetLine (vWaterY) and the
 *  triplanar patch (vTriPos) */
export function underwaterLight(mat: THREE.MeshStandardMaterial, u: GroundUniforms, caustics: number): THREE.MeshStandardMaterial {
  const before = mat.onBeforeCompile.bind(mat), key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    before(sh, r);
    Object.assign(sh.uniforms, { uCaust: u.uCaust, uCaustK: u.uCaustK, uSunDir: u.uSunDir, uTime: u.uTime });
    sh.defines = { ...(sh.defines ?? {}), CAUSTICS: String(caustics), CAUST_FLOW: 'vec2(0.0)', CAUST_K: '1.0' };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aWaterK; varying vec4 vWaterK;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n        vWaterK = aWaterK;');
    // (its functions after every patch's declarations: the clock is wetLine's)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vWaterK; uniform vec3 uSunDir;')
      .replace('void main() {', `${CAUSTIC_GLSL}
        vec2 wDx, wDy; float waterLevel; const float hidden = 0.0;
        void main() {`)
      .replace('#include <lights_fragment_begin>', `
        wDx = dFdx(vTriPos.xz); wDy = dFdy(vTriPos.xz); waterLevel = vWaterY;
        #include <lights_fragment_begin>`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${UNDER_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `${key()}-underlight-${caustics}`;
  return mat;
}
