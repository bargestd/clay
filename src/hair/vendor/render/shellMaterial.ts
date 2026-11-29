import * as THREE from 'three';
import { commonPars, hairBsdf } from './glsl';
import { scalpMapGlsl } from './scalpMap';
import { swingGlsl } from './swing';

/**
 * Fur shells for the coat of a mass of hair (an afro, a puff): its surface is redrawn
 * several times, each copy pushed out along the normal, and a strand pattern decides per
 * fragment whether a strand passes through that shell. Short hair on the skin itself is
 * not drawn here: every hair of it is a strand of its own (strandMaterial).
 */

const vertex = /* glsl */ `
${swingGlsl}
uniform mat4 uShadowMatrix;
uniform float uShellMax;   // height of the outermost shell (m)
uniform float uShellLean;  // 0 = strands stand upright, 1 = they lie along the combing direction
attribute float aShell;    // instance: 0..1 height of this shell
attribute vec3 aComb;
attribute vec3 aRoot;      // the scalp point under this vertex: where the scalp map is read
attribute float aLen;      // strand length (m) for hair that is not on the scalp (a puff); < 0 reads the map
attribute float aAO;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vRoot;
varying vec3 vMapPos;
varying vec3 vComb;
varying float vHeight;
varying float vLen;
varying float vAO;
varying float vBody;       // how far above the scalp these strands start (m): the body of a mass of hair
varying vec4 vShadowCoord;
void main() {
  // Strands are straight and all lean the same way, so a point at height H above the
  // vertex belongs to the follicle at the vertex: the hair's length is read per pixel.
  float H = aShell * uShellMax;
  vec3 comb = normalize(aComb - normal * dot(aComb, normal) + 1e-5);
  // Gravity: the coat rides on the body of the hair, which leans about the scalp under it.
  vec3 base = position, nrm = normal;
  // (On the neck it goes where the skin goes when the head turns on the shoulders.)
  float share = massSwing(distance(position, aRoot));
  if (swings(share)) {
    float turn = uSwing.w * share, yaw;
    base = swingPoint(position, position - aRoot, turn, share, neckShare(aRoot), yaw);
    nrm = swingTurn(neckTurnDir(normal, yaw), turn);
    comb = swingTurn(neckTurnDir(comb, yaw), turn);
  }
  vec3 p = base + (nrm * mix(1.0, 0.55, uShellLean) + comb * (0.9 * uShellLean)) * H;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * nrm);
  vRoot = position;
  vMapPos = aRoot;
  vLen = aLen;
  // On a puff or pom the strands are the ends of long hair too.
  vBody = aLen >= 0.0 ? 1.0 : distance(position, aRoot);
  vAO = aAO;
  vComb = comb;
  vHeight = H;
  vShadowCoord = uShadowMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const fragment = /* glsl */ `
${commonPars}
${hairBsdf}
${scalpMapGlsl}
uniform vec3 uHairBase;
uniform float uHairRoughness;
uniform float uShadowDensity;
uniform float uAmbient;
uniform float uGrey;
uniform float uShellMax;
uniform float uShellCell;
uniform float uShellCurl;
uniform float uShellWaves;
uniform float uShellLean;
uniform float uClumpSize;   // size of a clump of coils (m)
uniform float uShellClump;  // how strongly the coat gathers into clumps, 0..1
uniform float uFacial;      // 1 on the face: a beard is dense and even, whatever the hair on the head does
uniform vec3 uCrown;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vRoot;
varying vec3 vMapPos;
varying vec3 vComb;
varying float vHeight;
varying float vLen;
varying float vAO;
varying float vBody;
varying vec4 vShadowCoord;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Coverage of the follicle grid on one cube face. cell: the spacing of the follicles (m);
// len: hair length here (m); dens: share of follicles with a strand; coiled: how far
// this height is past the point where a strand starts to coil (0 straight .. 1 coiling).
// rnd returns the strand's random value, s how far up the strand this shell cuts it.
float strandCoverage(vec2 uv, float face, float cell, float len, float dens, float coiled, out float rnd, out float s) {
  vec2 q = uv / cell;
  vec2 c = floor(q);
  vec2 f = fract(q);
  rnd = hash12(c + face * 97.0);
  float rnd2 = hash12(c + 41.3 + face * 13.0);
  float strandLen = len * mix(0.6, 1.0, rnd);
  s = vHeight / max(strandLen, 1e-5);
  // Wide jitter so the follicle grid never reads as a regular net.
  vec2 centre = mix(0.22, 0.32, uShellCurl) + mix(0.56, 0.36, uShellCurl) * vec2(hash12(c + 13.7 + face), hash12(c + 71.3 + face));
  // A strand leaves the skin straight, with at most a slight wave; past its coil start it
  // winds round its own line, two or three turns to its tip.
  float turn = rnd2 * 6.2832 + s * (7.0 + 11.0 * rnd) * (rnd2 > 0.5 ? 1.0 : -1.0);
  centre += uShellCurl * 0.36 * coiled * min(1.0, s * 4.0) * vec2(cos(turn), sin(turn));
  centre += uShellCurl * 0.1 * (1.0 - coiled) * vec2(sin(s * 5.0 + rnd2 * 6.2832), cos(s * 4.0 + rnd * 6.2832));
  // Derivatives first, outside any data-dependent control flow.
  float d = length(f - centre);
  float w = fwidth(d) + 1e-4;
  float px = length(fwidth(q));
  float radius = mix(0.22, 0.24, uShellCurl) * (1.0 - 0.7 * min(1.0, s));
  float cov = smoothstep(radius + w, radius - w, d);
  // Once strands shrink below a pixel, converge to their mean coverage (strand area
  // per cell): blended shells then read as a soft fuzz instead of sparkling.
  cov = mix(cov, 0.4 * 3.14159 * radius * radius, smoothstep(0.9, 2.2, px));
  float present = 1.0 - step(dens, hash12(c + 7.7 + face * 31.0));
  return s > 1.0 ? 0.0 : cov * present;
}

float hash13(vec3 c) { return fract(sin(dot(c, vec3(127.1, 311.7, 74.7))) * 43758.5453); }

// Coily hair, strand by strand (the strands of the accra project's hair shells): thick
// coils that wind round their roots as they rise and taper to their tips, of uneven
// length, each with a shade of its own. p: the place on the hair's surface under this
// pixel; n: the way out there; t: 0 at the root, 1 at the tip; cell: the spacing of the
// strands (m); px: the size of a pixel in cells (for a soft edge); ease: 0 where the coil
// is only just leaving its straight root (slim, hardly winding yet), 1 once it is in full coil.
float coilStrand(vec3 p, vec3 n, float t, float cell, float dens, float curl, float px, float ease, out float shade, out float rnd) {
  vec3 tx = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
  vec3 ty = cross(n, tx);
  // A coil: the strand winds round its root as it rises, neighbours in step with each other.
  float ph = 6.2832 * hash13(floor(p / (cell * 2.0)));
  float a = t * (2.0 + 16.0 * curl) + ph;
  vec3 q = (p + (tx * sin(a) + ty * cos(a)) * (0.42 * curl * cell * ease)) / cell;
  vec3 c = floor(q), f = q - c;
  float h0 = hash13(c), h1 = hash13(c + 17.31), h2 = hash13(c + 41.7);
  vec3 o = f - (0.5 + 0.5 * (vec3(h0, h1, h2) - 0.5));
  o -= n * dot(o, n);
  float len = 0.55 + 0.45 * hash13(c + 5.13);
  float r = 0.46 * (1.0 - 0.65 * t / len) * mix(0.5, 1.0, ease);
  shade = (0.5 + 0.5 * t) * (0.82 + 0.36 * h1);
  rnd = h1;
  float edge = smoothstep(r + px, r - px, length(o));
  return (h2 < dens && t < len) ? edge : 0.0;
}

void main() {
  // Hair on the scalp reads its length and density from the scalp map, per pixel; a
  // puff or pom carries its own.
  vec4 m = scalpMap(vMapPos);
  float own = step(0.0, vLen);
  // The coat of a body that stands off the scalp covers all of it, its underside past the outline included.
  float stand = (1.0 - own) * smoothstep(0.003, 0.006, vBody);
  float edge = mix(scalpDensityEdge(vMapPos, m.x), 1.0, max(own, stand));
  // Hair is shorter and finer right at the outline (baby hairs), full a little way in.
  float len = mix(m.y * mix(0.4, 1.0, smoothstep(0.0, 1.4, m.x)), vLen, own);
  len = max(len, uShellMax * stand);
  float dens = mix(m.w, 1.0, max(own, stand)) * edge;
  // 360 waves: ripples run out from the crown, the hair a little longer on each crest.
  float ripple = sin(distance(vRoot, uCrown) * 520.0 + 2.0 * sin(vRoot.x * 61.0 + vRoot.z * 47.0));
  len *= 1.0 + uShellWaves * 0.5 * ripple;
  // Coils gather into clumps a centimetre or so across: longer at each clump's middle,
  // short and dark in the gaps between them, which is what gives an afro its texture.
  float clump = clamp(0.5 + 0.5 * scalpNoise(vRoot / uClumpSize) + 0.22 * scalpNoise(vRoot / (uClumpSize * 0.37)), 0.0, 1.2);
  float clumping = uShellClump * (1.0 - uFacial);
  len *= mix(1.0, 0.5 + 0.75 * clump, clumping);
  if (len < 0.00012 || dens < 0.004) discard;
  // Each clump is a little mound: light it as one.
  vec3 N = bumpNormal(normalize(vNormal), vRoot, clump * uClumpSize, 0.9 * clumping);
  // Cube projection of the follicle grid. Near the edge between two faces one grid
  // hands over to the other, so the switch never shows as a seam.
  vec3 an = abs(N);
  vec2 uvA, uvB; float faceA, faceB, wA;
  if (an.x >= an.y && an.x >= an.z) {
    uvA = vRoot.yz; faceA = N.x > 0.0 ? 1.0 : 2.0;
    if (an.y > an.z) { uvB = vRoot.xz; faceB = N.y > 0.0 ? 3.0 : 4.0; wA = an.x - an.y; }
    else { uvB = vRoot.xy; faceB = N.z > 0.0 ? 5.0 : 6.0; wA = an.x - an.z; }
  } else if (an.y >= an.z) {
    uvA = vRoot.xz; faceA = N.y > 0.0 ? 3.0 : 4.0;
    if (an.x > an.z) { uvB = vRoot.yz; faceB = N.x > 0.0 ? 1.0 : 2.0; wA = an.y - an.x; }
    else { uvB = vRoot.xy; faceB = N.z > 0.0 ? 5.0 : 6.0; wA = an.y - an.z; }
  } else {
    uvA = vRoot.xy; faceA = N.z > 0.0 ? 5.0 : 6.0;
    if (an.x > an.y) { uvB = vRoot.yz; faceB = N.x > 0.0 ? 1.0 : 2.0; wA = an.z - an.x; }
    else { uvB = vRoot.xz; faceB = N.y > 0.0 ? 3.0 : 4.0; wA = an.z - an.y; }
  }
  // Each grid carries its share of the follicles (half each on the edge itself), so the
  // hair is as dense in the blend as anywhere else: drawing both in full left a darker band.
  float share = 0.5 + 0.5 * smoothstep(0.0, 0.12, wA);
  vec3 rx = dFdx(vRoot), ry = dFdy(vRoot);
  float foot = length(abs(rx) + abs(ry));
  // Shells clothe the body of a mass of hair (an afro, a puff): its strands are the ends of
  // long hair. Short hair on the skin is drawn strand by strand (strandMaterial).
  const float coiled = 1.0;
  bool coils = uShellCurl > 0.7;
  // Follicles are closer together than coils are wide; a beard's closer still.
  float cellG = uFacial > 0.5 ? min(uShellCell, 0.0016) * 0.5 : coils ? min(uShellCell, 0.00065) : uShellCell;
  float rnd = 0.0, s = 0.0, shade = 1.0, cov;
  bool coil = false;
  if (coils) {
    // Coil by coil: no finer than a pixel and a half, so the coils do not shimmer. (The
    // follicle grids below are not asked at all: a coat of coils is these strands alone.)
    float cell = max(uShellCell, 1.6 * foot);
    float t = vHeight / max(len, 1e-5);
    float shadeC, rndC;
    cov = coilStrand(vRoot, normalize(vNormal), clamp(t, 0.0, 1.0), cell, dens, uShellCurl, 0.7 * foot / cell, 1.0, shadeC, rndC) * step(t, 1.0);
    coil = cov > 0.0;
    shade = shadeC;
    rnd = rndC;
    s = t;
  } else {
    float rndB, sB;
    cov = strandCoverage(uvA, faceA, cellG, len, dens * share, coiled, rnd, s);
    float covB = strandCoverage(uvB, faceB, cellG, len, dens * (1.0 - share), coiled, rndB, sB);
    if (covB > cov) { rnd = rndB; s = sB; }
    cov = cov + covB - cov * covB;
  }
  if (cov < 0.01) discard;

  float h = clamp(s, 0.0, 1.0);
  vec3 T = normalize(N * 0.8 + vComb * (0.3 + h) * mix(0.35, 1.0, uShellLean));
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 base = dyed(uHairBase, mix(0.55, 1.0, h) * step(0.0005, vBody) + h * (1.0 - step(0.0005, vBody)), vWorldPos.y) * mix(0.75, 1.2, rnd);
  base = mix(base, vec3(0.72, 0.7, 0.66), step(fract(rnd * 7.137 + 0.31), uGrey));
  // Tips catch the light; roots and the gaps between clumps sit in shade.
  float ao = mix(0.35, 1.0, h) * (1.0 + 0.25 * uShellWaves * ripple) * vAO * mix(1.0, 0.22 + 0.95 * clump * sqrt(clump), clumping);
  float shadow = shadowTransmittance(vShadowCoord, uShadowDensity, 0.0015, 2.5);
  vec3 color = vec3(0.0);
  // Soft, coily hair is lit as a surface: light scatters between its fibres and comes
  // back out much lighter than a single dark fibre would return it.
  vec3 soft = pow(base, vec3(0.45)) * 0.55 * uSoftness;
  // What makes the grain: every strand is darker at its root and lighter at its tip, and no two are alike.
  float strand = coil ? shade * 1.15 : mix(1.0, (0.3 + 0.8 * h) * (0.75 + 0.5 * rnd), uShellCurl);
  for (int i = 0; i < LIGHT_COUNT; i++) {
    float sh = i == 0 ? shadow : ao;
    float wrap = clamp((dot(N, uLightDir[i]) + 0.35) / 1.35, 0.0, 1.0);
    color += hairShading(uLightDir[i], V, T, N, base, uHairRoughness, 0.5, 0.75, sh, 0.05) * uLightColor[i] * sh
           * clamp(dot(N, uLightDir[i]) + 0.6, 0.0, 1.0) * strand;
    color += soft * wrap * uLightColor[i] * (i == 0 ? shadow : 1.0) * ao * strand / PI;
  }
  color += hemisphere(N) * (sqrt(base) * 0.35 + base * 0.5) * ao * uAmbient;
  // Soft hair glows at its outline: countless fine fibres scatter light towards the eye there.
  float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5) * uSoftness * h;
  color += rim * (uSkyColor + uLightColor[0] * 0.25) * sqrt(base) * 0.22 * uAmbient;
  gl_FragColor = vec4(color, cov);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** The shells' own uniforms, shared by the scalp's and the face's materials. */
export function shellUniforms(): Record<string, THREE.IUniform> {
  return {
    uShellCell: { value: 0.0006 },
    uShellMax: { value: 0.004 },
    uShellLean: { value: 0.9 },
    uShellCurl: { value: 0 },
    uShellWaves: { value: 0 },
    uCrown: { value: new THREE.Vector3() },
  };
}

export function createShellMaterial(shared: Record<string, THREE.IUniform>, facial = false): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    name: facial ? 'FaceShells' : 'HairShells',
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: { ...shared, uFacial: { value: facial ? 1 : 0 } },
  });
  // Instances draw innermost first, which is back to front from any outside view, so
  // plain alpha blending is correctly ordered without sorting.
  m.transparent = true;
  m.depthWrite = false;
  return m;
}
