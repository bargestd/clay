import * as THREE from 'three';
import { commonPars, hairBsdf } from './glsl';
import { scalpMapLookupGlsl } from './scalpMap';
import { swingGlsl } from './swing';

/**
 * Short hair, strand by strand: buzzed and faded hair, stubble, beards and moustaches.
 * Every hair is its own thin ribbon from its root on the skin to its tip, facing the
 * camera. Density and the outline come from the scalp map at the root (read when the
 * strands are built, and sent with each strand), so a fade is a true gradient and outlines
 * follow the editor exactly. Strands are stored in the order the levels of detail drop
 * them, so a coarser level simply draws fewer of them.
 *
 * Two versions of one shader. Hair on the head is straight (or very slightly bent) and
 * reads its length from the map too. Hair that is a part of its own (FACIAL: beard,
 * moustache, eyebrows, sideburns, eyelashes) carries its own length, knows which part it
 * is, and takes that part's settings: how much body it has, how much it curls, how
 * frizzy it is, and how far it has been relaxed (straightened).
 */

/** The parts drawn by the FACIAL version, in the order of their settings in the uniforms (a strand's part number is its index + 1). */
export const STRAND_PARTS = ['beard', 'moustache', 'brows', 'sideburns', 'lashes', 'lowerLashes'] as const;
export type StrandPart = (typeof STRAND_PARTS)[number];

/**
 * Segments along one strand of the head's short hair, drawn at full detail. A hair is a
 * line with a slight bow and a taper, both smooth: three segments follow it to within half
 * a pixel in the closest view. Hair drawn in to a braid may wave, and takes more.
 */
export const STRAND_SEGMENTS = 3;
export const WAVY_STRAND_SEGMENTS = 5;
/**
 * Segments along a facial strand at full detail: short straight hair; hair long enough to
 * hang, or that clumps; hair longer still; hair that coils (a coil is a segment every 20°
 * of a turn or so).
 */
export const FACE_SEGMENTS = [3, 6, 10, 18] as const;

const vertex = /* glsl */ `
#define textureCube texture
${scalpMapLookupGlsl}
${swingGlsl}
uniform mat4 uShadowMatrix;
uniform float uShellLean;    // 0 = strands stand upright, 1 = they lie along the combing direction
uniform float uShellWaves;   // 360 waves: ripples from the crown
uniform float uStrandBend;   // how far from dead straight a strand is, 0..1
uniform float uStrandWidth;  // width of a hair (m)
uniform float uStrandKeep;   // share of the strands drawn (coarser levels of detail draw fewer, wider ones)
uniform float uViewHeight;   // height of the picture (px)
uniform vec3 uCrown;
attribute vec3 aRoot;
attribute vec3 aNrm;
attribute vec3 aComb;
attribute vec4 aRnd;         // three random numbers per strand; w: 0 on the head, else the part's number (1 beard, 2 moustache, 3 brows, 4 sideburns, 5 lashes)
attribute vec3 aMap;         // the scalp map at the root: x the outline's edge, y the length of the head's hair there (m), z the share of follicles that carry a hair
#ifdef FACIAL
#define PARTS ${STRAND_PARTS.length}
attribute float aLen;        // this hair's length (m)
attribute float aLift;       // how far a brush has lifted it off the skin (+) or pressed it down (−)
attribute vec3 aPull;        // where its tip is drawn to, from where it would lie (m): a long beard's point, fork or flat bottom
uniform vec4 uPartCurl[PARTS];  // per part. x: curl, 0 straight .. 1 tight coils; y: radius of a coil (m); z: frizz, 0..1; w: relaxed, 0..2
uniform vec4 uPartBody[PARTS];  // per part. x: lean, 0 upright .. 1 lying flat; y: how widely the hairs spread (radians); z: how much long hair sags (below 0: it curls up instead); w: a hair's width, as a multiple
uniform vec4 uPartFlags[PARTS]; // per part. x: 1 for hair that does not grow from the skin the scalp map covers (eyelashes): every strand is drawn; y: how much darker than the hair it is, 0..1; z: its own share of grey hairs; w: clumping, 0..1
uniform vec4 uPartColor[PARTS]; // per part. rgb: a colour of its own; a: 1 if it has one, 0 if it takes the hair's
uniform float uFaceTurns;    // most turns a coil can be drawn with
varying float vCoil;
varying float vRelax;
varying float vDark;
varying vec4 vTint;
varying float vOwnGrey;
#else
attribute float aGather;     // hair lying on the scalp: its length (m). > 0 drawn in to a rope or a braid, < 0 root hair under longer hair; 0 otherwise
uniform float uGatherWave;   // waviness of hair drawn in to a braid, 0..1
#endif
varying float vGather;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vTangent;
varying vec4 vShadowCoord;
varying float vT;
varying float vU;
varying float vAlpha;
varying float vRnd;

void main() {
  float t = position.x, side = position.y;
  vec4 m = vec4(aMap.x, aMap.y, 0.0, aMap.z);
  // Shorter and finer right at the outline (baby hairs), full a little way in.
  float baby = mix(0.4, 1.0, smoothstep(0.0, 1.4, m.x));
#ifdef FACIAL
  float gather = 0.0, cover = 0.0;
  int part = clamp(int(aRnd.w + 0.5) - 1, 0, PARTS - 1);
  vec4 pc = uPartCurl[part], pb = uPartBody[part];
  float unmapped = uPartFlags[part].x;
  vDark = uPartFlags[part].y;
  vTint = uPartColor[part];
  vOwnGrey = uPartFlags[part].z;
  baby = mix(baby, 1.0, unmapped);
  float curl = pc.x, frizz = pc.z;
  // Relaxing runs to 2: up to 1 it opens the curl; past 1 the hair is pressed flat and sleek as well.
  float open = min(pc.w, 1.0), pressed = max(pc.w - 1.0, 0.0);
  // A curl hides much of a hair's length: relaxed, the same hair hangs longer.
  float len = aLen * baby * (1.0 + 0.7 * curl * open) * (1.0 + 0.12 * pressed);
  vCoil = curl * (1.0 - open);
  vRelax = pc.w;
#else
  float gather = step(1e-5, abs(aGather));
  float cover = step(aGather, -1e-5);
  float len = m.y * baby;
  float ripple = sin(distance(aRoot, uCrown) * 520.0 + 2.0 * sin(aRoot.x * 61.0 + aRoot.z * 47.0));
  len *= 1.0 + uShellWaves * 0.5 * ripple;
#endif
  vGather = gather;
  // No two hairs are quite the same length.
  len *= mix(0.72, 1.0, aRnd.x);
#ifndef FACIAL
  len = mix(len, abs(aGather) * mix(mix(0.9, 0.6, cover), 1.0, aRnd.x), gather);
#endif
  float dens = m.w * scalpDensityEdge(aRoot, m.x);
#ifdef FACIAL
  dens = mix(dens, 1.0, unmapped);
#endif
  float keep = fract(aRnd.z * 7.31 + aRnd.x * 3.7);
#ifdef FACIAL
  // (Eyelashes are few: all of them are drawn at every level of detail.)
  keep *= 1.0 - unmapped;
#endif
#ifdef DEPTH_ONLY
  // Only hair long enough to throw a shadow goes into the shadow map.
  if (len < 0.004) dens = 0.0;
#endif
  if (aRnd.y >= dens || keep >= uStrandKeep || len < 0.00015) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  // The strand's own line: the grain here, turned a little to one side, leaning more or less.
  vec3 N = normalize(aNrm);
  vec3 c = normalize(aComb - N * dot(aComb, N) + 1e-5);
  vec3 b = cross(N, c);
#ifdef FACIAL
  // A full beard stands out from the face and its hairs go every way; a thin one lies close and combed.
  // Relaxed hair lies flatter, more of it the same way, and straighter; frizzy hair is less of one mind.
  float spread = pb.y * (1.0 - 0.5 * open) * (1.0 - 0.6 * pressed);
  float leanBase = clamp(pb.x + 0.22 * open + 0.25 * pressed - aLift, 0.0, 1.0);
  float straighten = (1.0 - 0.7 * open) * (1.0 - 0.8 * pressed) * (0.5 + frizz);
  float unruly = (0.5 + frizz) * (1.0 - 0.5 * pressed);
#else
  float spread = 0.8;
  float leanBase = uShellLean;
  float straighten = 1.0;
  float unruly = 1.0;
#endif
  float ang = (aRnd.z - 0.5) * mix(spread, 0.3, gather);
  vec3 grain = c * cos(ang) + b * sin(ang);
  float lean = clamp(leanBase + (fract(aRnd.x * 13.7) - 0.5) * 0.3 * unruly, 0.0, 1.0);
  vec3 dir = normalize(N * mix(1.0, 0.3, lean) + grain * (0.95 * lean));
  // Gathered hair is pulled flat along the scalp.
  dir = normalize(mix(dir, grain + N * mix(0.04, 0.1, cover), gather));
  // A slight bow to one side: real hair is never ruler straight.
  vec3 s1 = normalize(cross(dir, N) + 1e-5);
  vec3 s2 = cross(dir, s1);
  float ph = aRnd.y * 41.0;
  vec3 bow = (s1 * sin(ph) + s2 * cos(ph)) * (uStrandBend * 0.16 * len) * (1.0 - 0.8 * gather) * straighten;
  vec3 p = aRoot + dir * (t * len) + bow * (t * t);
  // The strand's direction, as the change of p over t.
  vec3 T = dir * len + bow * (2.0 * t);
#ifdef FACIAL
  // Long hair hangs: it bends down under its own weight, the more the longer it is. Coils hold themselves up.
  // "Down" is where gravity pulls now, which turns in the head's own space as the head does.
  // (An eyelash's bend is its curl, not its weight: it stays as it was set.)
  float sag = pb.z * (1.0 - 0.75 * curl * (1.0 - open)) * 9.0 * len * len;
  vec3 down = mix(uHang, vec3(0.0, -1.0, 0.0), unmapped);
  p += down * (sag * t * t);
  T += down * (sag * 2.0 * t);
  // Its tip is drawn to the beard's point, fork or flat bottom.
  p += aPull * (t * t);
  T += aPull * (2.0 * t);
  // Clumping: hairs gather into locks, their tips drawn to the lock's middle. (Asked per part: hair that does not clump skips the work.)
  float clump = uPartFlags[part].w;
  if (clump > 0.0) {
    float lock = 0.004 + 0.25 * len;
    vec3 cell = floor(aRoot / lock);
    vec3 mid = (cell + 0.5 + 0.5 * (vec3(scalpHash3(cell), scalpHash3(cell + 17.3), scalpHash3(cell + 41.7)) - 0.5)) * lock - aRoot;
    mid -= N * dot(mid, N);
    p += mid * (0.85 * clump * t * sqrt(t));
    T += mid * (1.275 * clump * sqrt(t));
  }
  // Curling hair leaves the skin straight, then winds round its own line: no two curls the
  // same size or turning the same way, and short hair only gets as far as a hook. A little
  // curl is a few wide turns (waves); a lot is many (coils).
  float R = min(pc.y * mix(0.7, 1.3, fract(aRnd.y * 7.7)), len * 0.45) * smoothstep(0.0, 0.2, curl);
  // (Straight hair, and hair relaxed straight, has no curl to wind: it skips the work.)
  if (R > 0.0 && open < 1.0) {
    float turns = min(len * 2.4 / max(6.2832 * R, 1e-6), uFaceTurns) * mix(0.3, 1.0, curl) * (aRnd.z > 0.5 ? 1.0 : -1.0);
    // Relaxing opens the curls: fewer turns, each wider, until the hair is straight.
    turns *= 1.0 - open;
    R *= (1.0 + 0.8 * open) * (1.0 - open * open * open);
    float th = turns * 6.2832 * t + ph;
    float ease = smoothstep(0.0, 0.3, t);
    float easeD = 6.0 * clamp(t / 0.3, 0.0, 1.0) * (1.0 - clamp(t / 0.3, 0.0, 1.0)) / 0.3;
    // Frizzy, nappy hair kinks as it curls: the curl's width wanders along the strand.
    float kinkA = 0.6 * frizz;
    float kink = 1.0 + kinkA * sin(t * 11.0 + ph * 3.0);
    vec3 round = s1 * cos(th) + s2 * sin(th);
    p += round * (R * ease * kink);
    T += round * (R * (easeD * kink + ease * kinkA * 11.0 * cos(t * 11.0 + ph * 3.0))) + (s2 * cos(th) - s1 * sin(th)) * (R * ease * kink * turns * 6.2832);
  }
#else
  p += N * (0.0003 * gather);
  // Waves across its line, in the plane of the scalp, dying out where it joins the braid.
  float amp = uGatherWave * 0.0011 * gather * (1.0 - cover);
  if (amp > 0.0) {
    float turns = clamp(len / 0.007, 0.75, 2.0) * 6.2832;
    vec3 wav = s1 * amp;
    float env = t * (1.0 - 0.6 * t);
    p += wav * (sin(turns * t + ph) - sin(ph)) * env * 2.0;
    T += wav * (cos(turns * t + ph) * turns * env * 2.0);
  }
#endif
  T = normalize(T);
#ifdef FACIAL
  // A beard that swings towards the neck lies against it: it keeps the clearance from the skin it hangs with when the head is upright.
  if (uSwing.w != 0.0 && unmapped < 0.5 && sag * t * t > 0.0003) {
    float keep = swingClearance(p - (down + vec3(0.0, 1.0, 0.0)) * (sag * t * t));
    vec4 f = headField(p);
    p += f.xyz * max(0.0, keep - f.a);
  }
#endif
  // The head turns on the shoulders: a hair that grows from the neck goes where the skin at its root goes.
  vec3 Nn = N;
  float yaw = uTurn.x == 0.0 || aRoot.y > NECK_ABOVE ? 0.0 : -uTurn.x * neckShare(aRoot);
  if (yaw != 0.0) {
    p = neckTurn(p, yaw);
    T = neckTurnDir(T, yaw);
    Nn = neckTurnDir(N, yaw);
  }

  vec4 wp = modelMatrix * vec4(p, 1.0);
  vec3 Tw = normalize(mat3(modelMatrix) * T);
  vec3 V = normalize(cameraPosition - wp.xyz);
  vec3 across = normalize(cross(Tw, V) + 1e-6);
  // Never thinner than a pixel and a bit: a finer hair is drawn that wide and fainter.
  vec4 clip = projectionMatrix * viewMatrix * wp;
  float px = 2.0 * clip.w / (projectionMatrix[1][1] * uViewHeight);
  // A free hair thins to its tip. Hair drawn in to a braid is the other way about: it comes to a
  // point at its far end, out on the scalp, and is at its fullest where it joins the braid.
  float taper = mix(1.0 - 0.75 * t * t, mix(0.06 + 0.94 * smoothstep(0.0, 0.75, t), (0.3 + 0.7 * smoothstep(0.0, 0.3, t)) * (1.0 - 0.8 * t * t), cover), gather);
#ifdef FACIAL
  float width = uStrandWidth * pb.w * taper / sqrt(uStrandKeep);
#else
  float width = uStrandWidth * mix(1.0, mix(2.2, 1.6, cover), gather) * taper / sqrt(uStrandKeep);
#endif
  float drawn = max(width, 1.3 * px);
  vAlpha = width / drawn;
  wp.xyz += across * (side * 0.5 * drawn);

  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * Nn);
  vTangent = Tw;
  vShadowCoord = uShadowMatrix * wp;
  vT = t;
  vU = side;
  vRnd = aRnd.x;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const fragment = /* glsl */ `
${commonPars}
${hairBsdf}
uniform vec3 uHairBase;
uniform float uHairRoughness;
uniform float uShadowDensity;
uniform float uAmbient;
uniform float uGrey;
uniform int uDebug;
uniform float uSegments;     // segments along a strand's ribbon
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vTangent;
varying vec4 vShadowCoord;
varying float vT;
varying float vU;
varying float vAlpha;
varying float vRnd;
varying float vGather;
#ifdef FACIAL
varying float vCoil;
varying float vRelax;
varying float vDark;
varying vec4 vTint;
varying float vOwnGrey;
#endif

void main() {
  float alpha = vAlpha * (1.0 - smoothstep(0.35, 1.0, abs(vU)));
#ifdef DEPTH_ONLY
  // The shadow map only needs to know where hair is.
  if (alpha < 0.25) discard;
  gl_FragColor = vec4(1.0);
  return;
#endif
  vec3 N = normalize(vNormal);
  vec3 T = normalize(vTangent);
  vec3 V = normalize(cameraPosition - vWorldPos);
  if (uDebug == 8) {
    // The cards view: the ribbon itself, plain. Its outline and the joins of its segments
    // are drawn once it is wide enough on screen for them to show.
    float perPixel = fwidth(vU);
    float seg = vT * uSegments;
    float wide = 1.0 - smoothstep(0.2, 0.5, perPixel);
    float outline = smoothstep(1.0 - 2.2 * perPixel, 1.0 - 1.2 * perPixel, abs(vU));
    float join = 1.0 - smoothstep(0.6, 1.4, abs(fract(seg + 0.5) - 0.5) / max(fwidth(seg), 1e-5));
    vec3 plain = vec3(0.9) * (0.62 + 0.38 * abs(dot(N, V)));
    gl_FragColor = vec4(mix(plain, vec3(0.0116, 0.0144, 0.178), max(outline, join) * wide), 1.0);
    #include <colorspace_fragment>
    return;
  }
  if (alpha < 0.004) discard;
  vec3 base = dyed(uHairBase, vT, vWorldPos.y) * mix(0.8, 1.2, vRnd);
#ifdef FACIAL
  // A part with a colour of its own takes that (and its own share of grey) instead of the hair's.
  base = mix(base, vTint.rgb * mix(0.8, 1.2, vRnd), vTint.a);
  float grey = mix(uGrey, vOwnGrey, vTint.a);
#else
  float grey = uGrey;
#endif
  base = mix(base, vec3(0.72, 0.7, 0.66), step(fract(vRnd * 7.137 + 0.31), grey));
#ifdef FACIAL
  base *= 1.0 - vDark;
#endif
  // Roots sit in the shade of their neighbours; tips catch the light.
  float ao = mix(mix(0.45, 1.0, vT), 0.8, vGather);
  float shadow = shadowTransmittance(vShadowCoord, uShadowDensity, 0.0015, 2.5);
  vec3 color = vec3(0.0);
#ifdef FACIAL
  // Curly hair is matte and soft whatever the hair on the head is; relaxed hair takes a gloss, pressed hair more.
  float opened = min(vRelax, 1.0), press = max(vRelax - 1.0, 0.0);
  float softness = max(uSoftness * (1.0 - 0.6 * opened) * (1.0 - 0.4 * press), 0.75 * vCoil);
  float roughness = max(0.14, uHairRoughness - 0.16 * opened - 0.08 * press);
#else
  float softness = uSoftness;
  float roughness = uHairRoughness;
#endif
  vec3 soft = pow(base, vec3(0.45)) * 0.55 * softness;
  for (int i = 0; i < LIGHT_COUNT; i++) {
    float sh = i == 0 ? shadow : ao;
    float wrap = clamp((dot(N, uLightDir[i]) + 0.35) / 1.35, 0.0, 1.0);
    color += hairShading(uLightDir[i], V, T, N, base, roughness, 0.5, 0.75, sh, 0.05) * uLightColor[i] * sh
           * clamp(dot(N, uLightDir[i]) + 0.6, 0.0, 1.0);
    color += soft * wrap * uLightColor[i] * (i == 0 ? shadow : 1.0) * ao / PI;
  }
  color += hemisphere(N) * (sqrt(base) * 0.35 + base * 0.5) * ao * uAmbient;
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** The ribbon every strand is drawn with: x runs 0..1 from root to tip, y is −1 / +1 across. */
export function strandRibbon(segments = STRAND_SEGMENTS): { position: Float32Array; index: Uint16Array } {
  const position = new Float32Array((segments + 1) * 2 * 3);
  const index = new Uint16Array(segments * 6);
  for (let i = 0; i <= segments; i++) {
    position.set([i / segments, -1, 0, i / segments, 1, 0], i * 6);
    if (i < segments) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
  }
  return { position, index };
}

/**
 * The strand material. `facial`: the version for the parts with settings of their own
 * (beard, moustache, brows, sideburns, lashes). `shared` holds the uniforms both versions
 * read from the same objects (lights, shadow, colour, map).
 */
export function createStrandMaterial(shared: Record<string, THREE.IUniform>, facial = false): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    name: facial ? 'FaceStrands' : 'HairStrands',
    vertexShader: vertex,
    fragmentShader: fragment,
    defines: facial ? { FACIAL: '' } : {},
    uniforms: {
      ...shared,
      uStrandBend: { value: 0 },
      uStrandWidth: { value: 0.00017 },
      uStrandKeep: { value: 1 },
      uSegments: { value: STRAND_SEGMENTS },
      uViewHeight: { value: 800 },
      ...(facial
        ? {
            uPartCurl: { value: STRAND_PARTS.map(() => new THREE.Vector4(0, 0.0015, 0.5, 0)) },
            uPartBody: { value: STRAND_PARTS.map(() => new THREE.Vector4(0.72, 1.7, 1, 1.25)) },
            uPartFlags: { value: STRAND_PARTS.map(() => new THREE.Vector4(0, 0, 0, 0)) },
            uFaceTurns: { value: 3 },
          }
        : { uGatherWave: { value: 0 } }),
    },
    side: THREE.DoubleSide,
  });
  // Hairs are all much the same colour, so blending them in any order looks right.
  m.transparent = true;
  m.depthWrite = false;
  // A ribbon faces the camera, so it never lies behind itself: one pass draws both of its
  // sides (three.js would otherwise send every strand twice, back faces then front faces).
  m.forceSinglePass = true;
  return m;
}

/**
 * The facial strands as the shadow map sees them: the same strands (the same uniforms, so
 * every setting follows), drawn for their depth only. `size`: the shadow map's height (px).
 */
export function createStrandShadowMaterial(of: THREE.ShaderMaterial, size: number): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    name: 'FaceStrandShadow',
    vertexShader: vertex,
    fragmentShader: fragment,
    defines: { FACIAL: '', DEPTH_ONLY: '' },
    uniforms: { ...of.uniforms, uViewHeight: { value: size } },
    side: THREE.DoubleSide,
  });
  m.colorWrite = false;
  return m;
}
