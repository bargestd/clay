// Grass blades (Quality.grassBlades, High and Ultra). Blades stand where the terrain's grass shader is green and as
// densely as it is green (grassGlsl.ts: the same classes, patches, season and gusts), on the hand-built sites' lawns
// (the `lawn` finish), and on the roads' grass (planted medians, the drawn roads' verges, medians and islands: road layer
// 11, wild grass growing from its surface), round the camera out to `grassBladeR` metres; beyond, the grass shader
// carries on.
//
// Nothing about a blade is on the CPU, and the main thread's part is WebGL calls and a few uniforms. Three instanced
// draws (rings of tiles: 1 m tiles of fine blades close up, 2 m tiles of them further out, 4 m tiles of single-triangle
// blades to the radius) are laid as square grids snapped to the world round the camera; the vertex shader finds each
// blade's place from its tile and its own offset in it, reads the ground under it from a field texture, and drops what
// is out of view, too far for its share of the density, or not on grass. A dropped blade is not rasterised (its
// vertices go outside the clip volume). Each blade carries a threshold that it is dropped at against the density
// there, so the grass thins evenly towards the radius, and the blades left widen so that none is under a pixel and a
// half.
//
// The field (0.5 m texels, a square round the camera a few tens of metres wider than the radius) is drawn on the GPU
// when the camera has moved far enough from its middle or the city under it has changed, in three passes:
//   1. the ground: its height (the terrain's own height code), how much of it is grass (the grass shader's classes and
//      patches) and the photograph's brightness there;
//   2. what lies on it, at four times the resolution (so a kerb is not missed between two samples): the road,
//      street-detail, drain and hand-built meshes, their own geometry on the GPU drawn by stand-ins with a plain
//      material, seen from above; whatever is more than 2.2 m above the ground or 3 m below it is discarded, so the
//      depth buffer keeps the highest surface near the ground (a deck over a field, a canopy or a roof is not on it). A
//      lawn draws itself in a colour of its own, and so does the roads' grass;
//   3. the two together: no blade where something lies on the ground in any of a texel's sixteen samples (roads,
//      pavements, kerbs, drains, paving, hedges, floors); on a lawn, the blades grow from the lawn's own surface, mown;
//      on the roads' grass, from its surface, as wild grass.
// The stand-ins sit in a scene of their own, kept up as the city's meshes come and go, so drawing the field walks only
// them. From the air (above the radius) there is no field, no draw and no work at all.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { GRASS_GLSL, GRASS_WIND } from './grassGlsl';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { BED_GLSL, GRADE_GLSL, HEIGHT_GLSL, SCULPT_GLSL, type TerrainRenderer } from './terrain';
import { grassWearUniforms } from './grassWear';

export interface GrassOptions {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; q: Quality; shared: SharedUniforms;
  /** the terrain: its heights, classes and colour (the field shares its uniforms and textures) */
  terrain: TerrainRenderer;
  /** ground height (m) at local x, y (TerrainSampler.heightAt) */
  groundAt: (x: number, y: number) => number;
  /** what the scene is drawn into (the post chain's buffer, or null for the screen): the program is warmed for it */
  sceneTarget: () => THREE.WebGLRenderTarget | null;
  /** the layer the blades are drawn on (the reflection probes leave it out) */
  layer: number;
}

/** field texel (m) */
const TEXEL = 0.5;
/** samples of what lies on the ground across a field texel */
const SUB = 4;
/** the field reaches this much further than the blades (m): the camera can move this far before it is drawn again */
const MARGIN = 26;
/** what lies on the ground: roads and their shoulders and decks, kerbs, pavements and drains, drain cuts, the
 *  hand-built sites (whose lawns are told apart by their finish) and the roads drawn in the editor (src/roads/drawn.ts);
 *  the roads' grass is told apart by its layer */
const BLOCKERS = ['roads_', 'detail_', 'drainmask_', 'landmark_', 'drawn_roads'];
/** the roads' grass: road layer 11 (src/gen/roadKinds.ts L.turf) */
const TURF_LAYER = 11;
/** the `lawn` finish (src/gen/landmark.ts FIN) */
const LAWN_FINISH = 14;
/** a surface counts as lying on the ground from this far below it to this far above it (m) */
const ON_BELOW = 3, ON_ABOVE = 2.2;
/** the camera that looks down on what lies on the ground stands this far above the field's base height (m) and sees
 *  this far */
const ABOVE = 60, RANGE = 160;
/** how often the field may be drawn again for a change in the city (ms) */
const DIRTY_MS = 600;

const QUAD_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// ---------------------------------------------------------------------------------------------- the field
/** pass 1: the ground's height above the field's base, how much of it is grass, the photograph's brightness, the patch */
const GROUND_FRAG = /* glsl */ `
  precision highp float;
  precision highp int;
  ${HEIGHT_GLSL}
  ${BED_GLSL}
  ${GRADE_GLSL}
  ${SCULPT_GLSL}
  uniform highp usampler2D uCls;
  uniform float uClsOn;
  uniform sampler2D uMacC;
  uniform sampler2D uMacG;
  uniform float uMacGOn;
  uniform float uMacSat;
  uniform vec3 uMacWarm;
  uniform vec4 uGrass;
  uniform vec4 uFld;          // the field's west edge x, north edge z (world), its size (m), its base height
  varying vec2 vUv;
  ${GRASS_GLSL}
  float glum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  void main() {
    vec2 wp = uFld.xy + vUv * uFld.z;                 // world x, z
    vec2 p = vec2(wp.x, -wp.y);                       // local x, y: east, north
    // the ground's height, as the terrain's vertex shader has it (and the ground laid flat under the roads, flat
    // between the mesh's corners as it is drawn: TerrainSampler.heightAt)
    float b0 = terrainBase(p);
    #if GRADE_N > 0
    float h = (coastH(b0, p) + bedFlat(p) + gradeOf(gradeF(p))) * uExag;
    #else
    float h = (coastH(b0, p) + bedFlat(p)) * uExag;
    #endif
    #if SCULPT > 0
    h += sculptAt(p).x * uExag;           // the editor's sculpting, as the terrain's vertex shader adds it
    #endif
    // how much of it is grass: the ground classes as the terrain's fragment shader reads them (the four nearest 10 m
    // cells, with the same jittered borders; terrain.ts FRAG_MAP)
    float g = 0.0;
    vec3 mac = vec3(0.15);
    float eD = min(min(p.x - uDB.x, uDB.z - p.x), min(p.y - uDB.y, uDB.w - p.y));
    if (eD > 0.0) {
      vec2 dUv = vec2((p.x - uDB.x) / (uDB.z - uDB.x), (uDB.w - p.y) / (uDB.w - uDB.y));
      mac = uMacGOn > 0.5 ? texture(uMacG, dUv).rgb : texture(uMacC, dUv).rgb;
      mac = max(mix(vec3(glum(mac)), mac, uMacSat), 0.0) * uMacWarm;
      if (uClsOn > 0.5) {
        vec2 gp = vec2(p.x - uDB.x, uDB.w - p.y) * 0.1 - 0.5;
        gp += (vec2(grsNoise(p * 0.11), grsNoise(p * 0.11 + 5.7)) - 0.5) * 1.3 + (vec2(grsNoise(p * 0.7 + 1.3), grsNoise(p * 0.7 + 9.1)) - 0.5) * 0.4;
        ivec2 i0 = ivec2(floor(gp));
        vec2 f = gp - floor(gp);
        ivec2 mx = textureSize(uCls, 0) - 1;
        int c[4];
        c[0] = int(texelFetch(uCls, clamp(i0, ivec2(0), mx), 0).r & 15u);
        c[1] = int(texelFetch(uCls, clamp(i0 + ivec2(1, 0), ivec2(0), mx), 0).r & 15u);
        c[2] = int(texelFetch(uCls, clamp(i0 + ivec2(0, 1), ivec2(0), mx), 0).r & 15u);
        c[3] = int(texelFetch(uCls, clamp(i0 + ivec2(1, 1), ivec2(0), mx), 0).r & 15u);
        float w[4];
        w[0] = (1.0 - f.x) * (1.0 - f.y); w[1] = f.x * (1.0 - f.y); w[2] = (1.0 - f.x) * f.y; w[3] = f.x * f.y;
        for (int k = 0; k < 4; k++) g += c[k] == 2 ? w[k] : (c[k] == 4 ? 0.4 * w[k] : 0.0);
      }
    }
    float lush = grassLush(uGrass.y), pch = grassPatch(p);
    gl_FragColor = vec4(h - uFld.w, g > 0.02 ? grassCover(g, pch, lush) : 0.0, clamp(glum(mac) / 0.15, 0.55, 1.5), pch);
  }`;

/** pass 2: what lies on the ground, seen from above (red: something; green: a lawn, half green: the roads' grass);
 *  nothing far above or below it */
const ON_VERT = /* glsl */ `
  #ifdef LAWN
  attribute vec4 aCol;
  #endif
  #ifdef TURF
  attribute float aLayer;
  #endif
  varying vec3 vW;
  varying float vLawn;
  void main() {
    vec4 p = vec4(position, 1.0);
    #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    #endif
    vec4 w = modelMatrix * p;
    vW = w.xyz;
    vLawn = 0.0;
    #ifdef LAWN
    // (the finish rides in the colour's alpha; a flat polygon's faces carry it plus 128: heroMaterial.ts)
    float f = floor(aCol.a * 255.0 + 0.5);
    f -= f >= 128.0 ? 128.0 : 0.0;
    vLawn = abs(f - ${LAWN_FINISH.toFixed(1)}) < 0.5 ? 1.0 : 0.0;
    #endif
    #ifdef TURF
    vLawn = abs(aLayer - ${TURF_LAYER.toFixed(1)}) < 0.5 ? 0.5 : 0.0;
    #endif
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const ON_FRAG = /* glsl */ `
  uniform sampler2D uGround;
  uniform vec4 uFld;
  varying vec3 vW;
  varying float vLawn;
  void main() {
    float dy = vW.y - (texture(uGround, (vW.xz - uFld.xy) / uFld.z).r + uFld.w);
    if (dy > ${ON_ABOVE.toFixed(2)} || dy < ${(-ON_BELOW).toFixed(2)}) discard;
    gl_FragColor = vec4(vLawn > 0.25 ? 0.0 : 1.0, vLawn, 0.0, 1.0);
  }`;

/** pass 3: the ground and what lies on it, a texel's sixteen samples together */
const FIELD_FRAG = /* glsl */ `
  precision highp float;
  precision highp int;
  uniform sampler2D uGround;
  uniform sampler2D uOn;
  uniform highp sampler2D uOnD;
  uniform vec4 uFld;
  uniform vec2 uOnY;          // the height the camera that drew them stands at, the depth it sees
  void main() {
    ivec2 ij = ivec2(gl_FragCoord.xy);
    vec4 a = texelFetch(uGround, ij, 0);
    // (the samples' rows run north to south: the camera looked down with north up)
    int r0 = ${SUB} * (textureSize(uGround, 0).y - 1 - ij.y);
    bool blocked = false, lawn = false, turf = false;
    float ly = -1e9, ty = -1e9;
    for (int dy = 0; dy < ${SUB}; dy++) for (int dx = 0; dx < ${SUB}; dx++) {
      ivec2 q = ivec2(${SUB} * ij.x + dx, r0 + dy);
      float d = texelFetch(uOnD, q, 0).r;
      if (d >= 1.0) continue;
      vec2 c = texelFetch(uOn, q, 0).rg;
      if (c.r > 0.5) blocked = true;
      else if (c.g > 0.75) { lawn = true; ly = max(ly, uOnY.x - d * uOnY.y); }
      else if (c.g > 0.25) { turf = true; ty = max(ty, uOnY.x - d * uOnY.y); }
    }
    // a lawn: the blades grow from its surface (and where something stands on it, it is still a lawn's edge); the
    // roads' grass: wild grass from its surface, three quarters as dense as the terrain's at its densest (+ 4: its kind)
    if (lawn) a = vec4(ly - uFld.w, 1.0, 1.0, 2.0 + a.a);
    else if (turf) a = vec4(ty - uFld.w, 0.75, 1.0, 4.0 + a.a);
    if (blocked) a.g = 0.0;
    gl_FragColor = a;
  }`;

// ---------------------------------------------------------------------------------------------- the blades
const BLADE_PARS = /* glsl */ `
  attribute vec4 aBlade;      // where in its tile (x, z: m), the share of the density it stands at, a seed
  uniform sampler2D uGField;  // the field: ground height above its base, density, colour factor, patch (+ 2 on a lawn, + 4 on road grass)
  uniform vec4 uGFld;         // the field's west and north edges from the mesh's origin (x, z), 1 / its size (m), -
  uniform vec4 uGGrid;        // tile size (m), tiles a row of this quarter of the ring, the quarter's first tile (x, z)
  uniform vec4 uGHole;        // the hole in the ring (the ring inside it): its first tile (x, z), tiles across (0: none)
  uniform vec4 uGTile;        // the world tile index of the ring's tile (0, 0) (x, z); the near density over this ring's; -
  uniform vec4 uGLod;         // radius (m), full-density radius (m), metres a pixel covers at a metre, 1 = drawing
  uniform vec4 uGClose;       // the close boost (Quality.grassClose): its factor near the camera, and from and to (m) where it fades out
  uniform vec4 uGrass;        // time (s), dryness
  uniform sampler2D uWearTex; // worn by tyres (grassWear.ts): wear in red, round the player
  uniform vec4 uWearRect;     // its west and north edges (world x, z), 1 / its size (m), 1 while there is any
  varying vec3 vGCol;
  varying vec3 vGW;
  varying float vGT;
  ${GRASS_GLSL}
  vec3 gP; vec3 gN; bool gGone;
  void grassBlade() {
    gGone = true; gP = vec3(0.0); gN = vec3(0.0, 1.0, 0.0); vGCol = vec3(0.0); vGT = 0.0;
    float T = uGGrid.x, W = uGGrid.y;
    float id = float(gl_InstanceID);
    float iz = floor(id / W), ix = id - iz * W;
    ix += uGGrid.z; iz += uGGrid.w;
    if (uGHole.z > 0.0 && ix >= uGHole.x && ix < uGHole.x + uGHole.z && iz >= uGHole.y && iz < uGHole.y + uGHole.z) return;
    // its blades turned a quarter turn at a time, and the share each stands at shifted, by the tile's place in the world:
    // no two neighbouring tiles look alike
    float th = grsHash(uGTile.xy + vec2(ix, iz) + vec2(0.37, 0.71));
    vec2 o = aBlade.xy - 0.5 * T;
    float qt = floor(th * 4.0);
    o = qt < 1.0 ? o : (qt < 2.0 ? vec2(-o.y, o.x) : (qt < 3.0 ? -o : vec2(o.y, -o.x)));
    vec2 root = (vec2(ix, iz) + 0.5) * T + o;
    float r = fract(aBlade.z + th * 7.13);
    // the density: four times the near density within half the full-density radius, then falling as the square of the
    // distance, to nothing at the radius, and close to the camera more again (uGClose); this ring holds 1 / uGTile.z of
    // the near density
    vec3 rw = (modelMatrix * vec4(root.x, 0.0, root.y, 1.0)).xyz;
    float d = length(cameraPosition - rw), d1 = 0.5 * uGLod.y;
    float close = 1.0 + (uGClose.x - 1.0) * (1.0 - smoothstep(uGClose.y, uGClose.z, d));
    float k = 4.0 * (d < d1 ? 1.0 : d1 * d1 / (d * d)) * close * (1.0 - smoothstep(uGLod.x * 0.72, uGLod.x, d)) * uGTile.z * uGLod.w;
    if (r >= k) return;
    vec2 uv = (root - uGFld.xy) * uGFld.z;
    if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return;
    vec4 f = textureLod(uGField, uv, 0.0);
    if (r >= k * f.g) return;
    // (lawn, road grass or wild grass by the nearest texel: blended, a lawn's edge would grow wild grass; road grass is
    // wild grass standing on its surface)
    float fk = texelFetch(uGField, ivec2(uv * vec2(textureSize(uGField, 0))), 0).a;
    bool turf = fk > 3.5, lawn = !turf && fk > 1.5;
    f.a = turf ? fk : lawn ? max(f.a, 2.0) : min(f.a, 1.0);
    float pch = turf ? fk - 4.0 : lawn ? f.a - 2.0 : f.a, dens = f.g;
    float s1 = aBlade.w, s2 = fract(s1 * 91.7 + th * 3.1), s3 = fract(s1 * 47.3 + th * 11.9);
    float dry = uGrass.y, lush = grassLush(dry);
    // height: a lawn is mown; wild grass is taller in its green patches, where it is dense, and in the rains
    float h = lawn ? 0.05 + 0.045 * s2
                   : mix(0.13, 0.42, smoothstep(0.25, 0.8, pch)) * (0.65 + 0.7 * s2) * (0.55 + 0.45 * dens) * (0.75 + 0.25 * lush);
    // worn by tyres (grassWear.ts): crushed down, laid over and darker where a vehicle has driven
    float worn = 0.0;
    if (uWearRect.w > 0.5) {
      vec2 wuv = (rw.xz - uWearRect.xy) * uWearRect.z;
      if (wuv.x > 0.0 && wuv.y > 0.0 && wuv.x < 1.0 && wuv.y < 1.0) worn = textureLod(uWearTex, wuv, 0.0).r;
      h *= 1.0 - 0.75 * worn;
    }
    vec3 base = vec3(root.x, f.r - 0.015, root.y);
    // in view at all: a sphere round the blade against the clip volume
    vec4 cc = projectionMatrix * (modelViewMatrix * vec4(base + vec3(0.0, h * 0.5, 0.0), 1.0));
    float rr = h * 0.7 + 0.08;
    if (cc.w < -rr || abs(cc.x) > cc.w + rr * (projectionMatrix[0][0] + 1.0) || abs(cc.y) > cc.w + rr * (projectionMatrix[1][1] + 1.0)) return;
    gGone = false;
    // its face turned to the camera, so that a blade is never seen from behind (its normal stays on the lit side)
    float yaw = s3 * 6.2831853;
    vec3 across = vec3(cos(yaw), 0.0, sin(yaw)), face = vec3(-across.z, 0.0, across.x);
    vec3 toCam = cameraPosition - (modelMatrix * vec4(base, 1.0)).xyz;
    float dc = max(length(toCam), 0.01);
    if (dot(face, toCam) < 0.0) { face = -face; across = -across; }
    // its width: fine close up, never under a pixel and a half further out, and wider seen edge-on
    float hw = max(lawn ? 0.0042 : 0.0065, dc * uGLod.z * 0.75) * (1.0 + 0.9 * (1.0 - abs(dot(face, toCam / dc))));
    // its lean, and the wind: the gusts the ground shows lay the blades over as they pass
    vec2 wxz = vec2(rw.x, -rw.z);
    float gust = grassGust(wxz, uGrass.x);
    float lean = (0.12 + 0.3 * s2) * (lawn ? 0.5 : 1.0) + 0.9 * worn;
    vec3 leanDir = vec3(cos(yaw * 2.3 + 1.0), 0.0, sin(yaw * 2.3 + 1.0));
    vec3 wind = vec3(${GRASS_WIND[0]}, 0.0, ${-GRASS_WIND[1]}) * (gust * 0.75 - 0.1 + 0.07 * sin(uGrass.x * (2.1 + s1) + s3 * 6.28)) * (lawn ? 0.25 : 1.0);
    vec3 tip = (leanDir * lean + wind) * h;
    float t = position.y;
    vGT = t;
    float bend = min(dot(tip, tip) / (h * h), 0.8);
    gP = base + across * (position.x * hw * (1.0 - 0.6 * t)) + vec3(0.0, h * t * (1.0 - 0.4 * bend * t), 0.0) + tip * (t * t);
    // the normal: mostly the ground's, a little of the face and rounded across the blade, so that the blades are lit
    // as the ground they cover is and read by their colour and their edges, not as dark cards
    gN = normalize(vec3(0.0, 1.0, 0.0) + face * 0.35 + across * (position.x * 0.3));
    // its colour: the ground's grass, a little of its own, darker at the root, the tips paler in the dry season
    vec3 green = grassGreen(pch, lawn ? max(lush, 0.85) : lush) * (lawn ? 1.0 : f.b);
    green *= 0.8 + 0.4 * s1;
    green = mix(green, vec3(0.25, 0.2, 0.07) * (lawn ? 1.0 : f.b), (lawn ? 0.12 : 0.3 + 0.45 * dry) * smoothstep(0.82, 1.0, s2));
    vGCol = green * mix(0.72, 1.3, t) * mix(vec3(1.0), vec3(1.2, 1.1, 0.72), (0.2 + 0.5 * dry) * t * t);
    vGCol *= mix(vec3(1.0), vec3(0.62, 0.56, 0.42), worn);
  }`;

function lightsWithSunCapture(): string {
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (!chunk.includes(call)) throw new Error('grass: three\'s light loop changed');
  return 'vec3 gSun = vec3(0.0); vec3 gSunDir = vec3(0.0, 1.0, 0.0);\n' + chunk.split(call).join(`gSun = directLight.color; gSunDir = directLight.direction;\n${call}`);
}

function bladeMaterial(common: Record<string, { value: unknown }>, shared: SharedUniforms): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common, streetLightUniforms(shared), { uNight: shared.uNight, uHaze: shared.uHaze, uGrass: shared.uGrass }, grassWearUniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${BLADE_PARS}`)
      .replace('#include <beginnormal_vertex>', 'grassBlade();\nvec3 objectNormal = gN;')
      .replace('#include <begin_vertex>', 'vec3 transformed = gP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        if (gGone) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vGCol; varying vec3 vGW; varying float vGT; uniform float uNight;
        ${HAZE_PARS}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vGCol;')
      // (the blade faces the camera, so its normal is used as it is: no flip for the back face)
      .replace('#include <normal_fragment_begin>', `float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
        vec3 normal = normalize(vNormal);
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_fragment_begin>', lightsWithSunCapture())
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { // sunlight through the thin blades, towards the camera: most at the tips
          float thr = pow(clamp(dot(-normalize(vViewPosition), gSunDir), 0.0, 1.0), 3.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * gSun * RECIPROCAL_PI * thr * (0.3 + 1.2 * vGT);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vGW));`)
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, 'vGW'));
  };
  mat.customProgramCacheKey = () => 'grass-blade';
  mat.name = 'grass-blade';
  return mat;
}

/** A tile's blades: `n` x `n` jittered over a `size` m square, each a strip of five vertices (`fine`) or one triangle. */
function tileGeometry(n: number, size: number, fine: boolean, seed: number): THREE.InstancedBufferGeometry {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const V = fine ? 5 : 3, blades = n * n;
  // across (-1..1), up (0..1)
  const shape = fine ? [-1, 0, 1, 0, -1, 0.55, 1, 0.55, 0, 1] : [-1, 0, 1, 0, 0, 1];
  const tris = fine ? [0, 1, 2, 2, 1, 3, 2, 3, 4] : [0, 1, 2];
  const pos = new Float32Array(blades * V * 3), blade = new Float32Array(blades * V * 4);
  const index = new Uint16Array(blades * tris.length);
  for (let b = 0; b < blades; b++) {
    const i = b % n, j = Math.floor(b / n);
    const x = ((i + 0.1 + 0.8 * rnd()) / n) * size, z = ((j + 0.1 + 0.8 * rnd()) / n) * size, r = rnd(), sd = rnd();
    for (let v = 0; v < V; v++) {
      const k = b * V + v;
      pos[k * 3] = shape[v * 2]; pos[k * 3 + 1] = shape[v * 2 + 1];
      blade[k * 4] = x; blade[k * 4 + 1] = z; blade[k * 4 + 2] = r; blade[k * 4 + 3] = sd;
    }
    for (let t = 0; t < tris.length; t++) index[b * tris.length + t] = b * V + tris[t];
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aBlade', new THREE.BufferAttribute(blade, 4));
  // (never read: the normal is the vertex shader's; without one three would compile the material flat-shaded)
  geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(blades * V * 3), 3, true));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  return geo;
}

/** A ring of tiles round the camera, drawn as its four quarters (three leaves out the ones out of view). */
interface Ring {
  quarters: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>[];
  /** tile size (m), half the ring's square (m), the grid its middle is snapped to (m) */
  tile: number; half: number; snap: number;
  tileAt: THREE.Vector4; fld: THREE.Vector4; hole: THREE.Vector4;
  /** its square's west and north edges (world x, z) this frame */
  x0: number; z0: number;
}

export class GrassBlades {
  /** programs warmed and the field drawn once: the blades draw from now on */
  ready = false;
  /** what the picker must leave out */
  readonly root = new THREE.Group();
  private readonly rings: Ring[] = [];
  /** pass 1, what lies on the ground (with its depth), and the field */
  private readonly ground: THREE.WebGLRenderTarget;
  private readonly on: THREE.WebGLRenderTarget;
  private readonly field: THREE.WebGLRenderTarget;
  private readonly groundMat: THREE.ShaderMaterial;
  private readonly fieldMat: THREE.ShaderMaterial;
  private readonly onPlain: THREE.ShaderMaterial;
  private readonly onLawn: THREE.ShaderMaterial;
  private readonly onTurf: THREE.ShaderMaterial;
  private readonly quad: THREE.Mesh;
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly cam = new THREE.OrthographicCamera();
  /** the stand-ins for what lies on the ground, by the city's mesh they stand in for, in a scene of their own */
  private readonly onScene = new THREE.Scene();
  private readonly standIns = new Map<THREE.Object3D, THREE.Mesh>();
  private readonly fld = new THREE.Vector4();
  private readonly u = { uGField: { value: null as THREE.Texture | null }, uGLod: { value: new THREE.Vector4() }, uGClose: { value: new THREE.Vector4(1, 0, 1, 0) } };
  private readonly R: number;
  /** the rings' blade geometry (bytes; shared by each ring's quarters) */
  private geoBytes = 0;
  /** the field's half-size (m) and texels a side */
  private readonly F: number;
  private readonly N: number;
  private readonly fc = new THREE.Vector3(NaN, 0, NaN);
  private dirty = true;
  private dirtyAt = 0;
  private lastField = -1e9;
  private active = false;
  private enabled = true;
  private readonly clear = new THREE.Color();
  private readonly st = { fields: 0, fieldMs: 0, fieldMsMax: 0, standIns: 0, drawn: 0 };
  /** the classes texture the field was drawn with (they arrive after the terrain) */
  private cls: unknown = null;
  /** something that lies on the ground came or went: its stand-in follows, and the field is drawn again if it was
   *  within it */
  private readonly onChild = (e: { type: string; child: THREE.Object3D }) => {
    const c = e.child;
    if (!BLOCKERS.some((p) => c.name.startsWith(p))) return;
    if (e.type === 'childadded') this.stand(c, false); else this.unstand(c);
    this.touched(c);
  };

  /** something on the ground came, went or was first drawn: the field is drawn again if it was within it */
  private touched(c: THREE.Object3D): void {
    if (!this.active) return;
    const sph = (c as THREE.Mesh).geometry?.boundingSphere;
    if (sph) {
      const dx = c.position.x + sph.center.x - this.fc.x, dz = c.position.z + sph.center.z - this.fc.z;
      if (Math.max(Math.abs(dx), Math.abs(dz)) > this.F + sph.radius) return;
    }
    this.dirty = true;
    this.dirtyAt ||= performance.now();
  }

  constructor(private readonly o: GrassOptions) {
    const { q } = o;
    const D = q.grassBlades, R = this.R = q.grassBladeR;
    // four times D within d0 / 2, D at d0, then falling as 1 / d^2 (Quality.grassNear)
    const d0 = Math.max(2, q.grassNear);
    this.F = R + MARGIN;
    this.N = Math.ceil((2 * this.F) / TEXEL / 16) * 16;
    const N = this.N, M = N * SUB;
    const rt = (n: number, o2: THREE.RenderTargetOptions) => new THREE.WebGLRenderTarget(n, n, { generateMipmaps: false, ...o2 });
    this.ground = rt(N, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.field = rt(N, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const depth = new THREE.DepthTexture(M, M);
    depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.on = rt(M, { type: THREE.UnsignedByteType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthBuffer: true, depthTexture: depth });
    this.field.texture.name = 'grass-field';
    const t = o.terrain.u;
    const fld = { value: this.fld };
    this.groundMat = new THREE.ShaderMaterial({
      name: 'grass-ground',
      defines: { GRADE_N: o.terrain.gradeN, SCULPT: o.terrain.u.uSculpt.value ? 1 : 0 },
      uniforms: {
        uHD: t.uHD, uHR: t.uHR, uDRect: t.uDRect, uRRect: t.uRRect, uDB: t.uDB, uHQ: t.uHQ, uExag: t.uExag,
        uCoast: t.uCoast, uCoastR: t.uCoastR, uCoastB: t.uCoastB, uCoastBand: t.uCoastBand, uCoastW: t.uCoastW, uGrade: t.uGrade, uGrQ: t.uGrQ, uGrR: t.uGrR, uGrO: t.uGrO,
        uCls: t.uCls, uClsOn: t.uClsOn, uMacC: t.uMacC, uMacG: t.uMacG, uMacGOn: t.uMacGOn, uMacSat: t.uMacSat, uMacWarm: t.uMacWarm,
        uGrass: o.shared.uGrass, uFld: fld, uSculpt: t.uSculpt, uScQ: t.uScQ, uScG: t.uScG, uBed: t.uBed, uBedQ: t.uBedQ, uBedT: t.uBedT,
      },
      vertexShader: QUAD_VERT, fragmentShader: GROUND_FRAG, depthTest: false, depthWrite: false,
    });
    const onMat = (kind: 'plain' | 'lawn' | 'turf') => new THREE.ShaderMaterial({
      name: kind === 'plain' ? 'grass-on' : `grass-on-${kind}`, defines: kind === 'lawn' ? { LAWN: 1 } : kind === 'turf' ? { TURF: 1 } : {}, side: THREE.DoubleSide,
      uniforms: { uGround: { value: this.ground.texture }, uFld: fld }, vertexShader: ON_VERT, fragmentShader: ON_FRAG,
    });
    // (the editor's sculpting compiles in and out of it with the terrain's: TerrainRenderer.setSculpt)
    o.terrain.sculptMaterials.push(this.groundMat);
    this.onPlain = onMat('plain');
    this.onLawn = onMat('lawn');
    this.onTurf = onMat('turf');
    this.fieldMat = new THREE.ShaderMaterial({
      name: 'grass-field',
      uniforms: { uGround: { value: this.ground.texture }, uOn: { value: this.on.texture }, uOnD: { value: depth }, uFld: fld, uOnY: { value: new THREE.Vector2() } },
      vertexShader: QUAD_VERT, fragmentShader: FIELD_FRAG, depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.groundMat);
    this.quad.frustumCulled = false;
    this.u.uGField.value = this.field.texture;
    this.onScene.matrixWorldAutoUpdate = false;

    // the rings: tiles of 1, 2, 4, 8 m at 4 D, D, D / 4, D / 16, each square the hole of the next. The density falls as
    // 1 / d^2 from d0 / 2, so ring k must reach 2^k d0 from the camera (where it falls to the next ring's): its middle is
    // snapped to the next ring's tiles (so that the hole is whole tiles), up to 0.71 of one of them from the camera,
    // and its half-size is that much more, rounded to the next ring's tiles. The last reaches the radius.
    // Close to the camera the density is C times more again (Quality.grassClose; Kobina, 22 Oct 2026: "let's increase it
    // more the closer we get"), to 0.75 d0 and fading out by 2.25 d0 (3 and 9 m at d0 4: at eye level the nearest
    // ground in view is about 2.3 m away): the rings that begin inside that carry C times their blades.
    const C = Math.max(1, q.grassClose), closeTo = d0 * 2.25;
    this.u.uGClose.value.set(C, d0 * 0.75, closeTo, 0);
    let prevHalf = 0;
    for (let k = 0; ; k++) {
      const tile = 2 ** k, dens = ((4 * D) / 4 ** k) * (prevHalf < closeTo ? C : 1), reach = d0 * tile;
      const last = reach >= R;
      const snap = last ? tile : 2 * tile;
      const half = Math.ceil(((last ? R : reach) + snap * 0.71) / snap) * snap;
      const across = (2 * half) / tile, W = across / 2;
      const per = Math.max(1, Math.round(Math.sqrt(dens * tile * tile)));
      const geo = tileGeometry(per, tile, k === 0, 0x9e3779b9 + k * 7919);
      for (const a of [...Object.values(geo.attributes), geo.index!]) this.geoBytes += (a.array as ArrayLike<number> & { byteLength: number }).byteLength;
      // (the shader's density is in units of D: this ring holds dens / D of it)
      const tileAt = new THREE.Vector4(0, 0, D / dens, 0), fld = new THREE.Vector4(), hole = new THREE.Vector4(0, 0, k ? (2 * prevHalf) / tile : 0, 0);
      const quarters = [];
      for (let q = 0; q < 4; q++) {
        // (each quarter its own geometry object, for its own bounds, over the same buffers)
        const g = new THREE.InstancedBufferGeometry();
        for (const [name, attr] of Object.entries(geo.attributes)) g.setAttribute(name, attr);
        g.setIndex(geo.index);
        g.instanceCount = W * W;
        const qx = (q & 1) * W, qz = (q >> 1) * W;
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3((qx + W / 2) * tile, 0, (qz + W / 2) * tile), 1);
        const grid = new THREE.Vector4(tile, W, qx, qz);
        const mat = bladeMaterial({ ...this.u, uGGrid: { value: grid }, uGHole: { value: hole }, uGTile: { value: tileAt }, uGFld: { value: fld } }, o.shared);
        const mesh = new THREE.Mesh(g, mat);
        mesh.name = `grass_${k}_${q}`;
        mesh.matrixAutoUpdate = false;
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        // (the nearest ring first: what it covers is not shaded again by the others or the ground)
        mesh.renderOrder = -8 + k;
        mesh.layers.set(o.layer);
        mesh.visible = false;
        this.root.add(mesh);
        quarters.push(mesh);
      }
      this.rings.push({ quarters, tile, half, snap, tileAt, fld, hole, x0: 0, z0: 0 });
      prevHalf = half;
      if (last) break;
    }
    this.u.uGLod.value.set(R, d0, 0, 0);
    // (the ground the blades stand on is shaded darker within their reach: terrain.ts, heroMaterial.ts' lawn)
    o.shared.uGrass.value.z = R;
    o.scene.add(this.root);
    for (const ch of o.scene.children) if (BLOCKERS.some((p) => ch.name.startsWith(p))) this.stand(ch, true);
    o.scene.addEventListener('childadded', this.onChild);
    o.scene.addEventListener('childremoved', this.onChild);
  }

  /** A stand-in for each mesh of `root`: its geometry (the same GPU buffers), a plain material. A mesh that has just
   *  come is stood in for once the frame has drawn it: the streamer puts its vertex buffers up within its budget, but
   *  its index buffer goes up with its first draw, and the field is not to be the draw that sends it (a chunk behind
   *  the camera: tens of milliseconds on the main thread). */
  private stand(root: THREE.Object3D, drawn: boolean): void {
    root.traverse((ob) => {
      const m = ob as THREE.Mesh;
      if (!m.isMesh || this.standIns.has(m)) return;
      const inst = (m as THREE.InstancedMesh).isInstancedMesh;
      const lawn = !inst && m.name.startsWith('landmark_') && !!m.geometry.getAttribute('aCol');
      // (a road mesh: its grass is told apart by its layer)
      const turf = !inst && !lawn && this.o.q.roadGrass > 1 && !!m.geometry.getAttribute('aLayer');
      let s: THREE.Mesh;
      if (inst) {
        const src = m as THREE.InstancedMesh, im = new THREE.InstancedMesh(m.geometry, this.onPlain, 0);
        im.instanceMatrix = src.instanceMatrix;
        im.count = src.count;
        im.boundingSphere = src.boundingSphere;
        s = im;
      } else s = new THREE.Mesh(m.geometry, lawn ? this.onLawn : turf ? this.onTurf : this.onPlain);
      s.matrixAutoUpdate = false;
      s.matrixWorldAutoUpdate = false;
      s.userData.drawn = drawn;
      if (!drawn) {
        // (once: the hook puts back what was there)
        const prev = m.onAfterRender;
        m.onAfterRender = (...a) => {
          m.onAfterRender = prev;
          s.userData.drawn = true;
          // (the mesh itself: a group's meshes are not named as the group is)
          this.touched(m);
          prev.apply(m, a);
        };
      }
      this.standIns.set(m, s);
      this.onScene.add(s);
    });
    this.st.standIns = this.standIns.size;
  }

  private unstand(root: THREE.Object3D): void {
    root.traverse((ob) => {
      const s = this.standIns.get(ob);
      if (!s) return;
      this.onScene.remove(s);
      this.standIns.delete(ob);
    });
    this.st.standIns = this.standIns.size;
  }

  /** Compiles the programs and draws each once (on Metal a program's pipeline is built at its first draw): the field
   *  where the camera is, and the blades for a few frames with none of them standing. */
  async warm(): Promise<void> {
    const { renderer, scene, camera } = this.o;
    const frame = () => new Promise<void>((res) => requestAnimationFrame(() => res()));
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(this.o.sceneTarget());
    await renderer.compileAsync(this.root, camera, scene).catch(() => {});
    renderer.setRenderTarget(target);
    await frame();
    // what lies on the ground (plain, instanced, a lawn, a road with its grass) and the two quads, compiled and drawn
    // once each
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(12), 4, true));
    geo.setAttribute('aLayer', new THREE.BufferAttribute(new Uint8Array(3), 1));
    const warmScene = new THREE.Scene();
    warmScene.add(new THREE.Mesh(geo, this.onPlain), new THREE.InstancedMesh(geo, this.onPlain, 1), new THREE.Mesh(geo, this.onLawn), new THREE.Mesh(geo, this.onTurf));
    for (const ob of warmScene.children) ob.frustumCulled = false;
    await renderer.compileAsync(warmScene, this.cam).catch(() => {});
    for (const m of [this.groundMat, this.fieldMat]) {
      this.quad.material = m;
      await renderer.compileAsync(this.quad, this.quadCam).catch(() => {});
    }
    await frame();
    renderer.setRenderTarget(this.on);
    renderer.render(warmScene, this.cam);
    renderer.setRenderTarget(target);
    geo.dispose();
    await frame();
    this.drawField(Math.round(camera.position.x / 4) * 4, Math.round(camera.position.z / 4) * 4);
    this.u.uGLod.value.w = 0;
    for (const r of this.rings) for (const m of r.quarters) m.visible = true;
    for (let k = 0; k < 4; k++) await frame();
    for (const r of this.rings) for (const m of r.quarters) m.visible = false;
    this.u.uGLod.value.w = 1;
    this.fc.set(NaN, 0, NaN);
    this.ready = true;
  }

  /** on and off while running (the profilers' A/B): off, nothing is drawn or done a frame, and the ground under the
   *  blades is not shaded for them */
  setEnabled(on: boolean): void {
    this.enabled = on;
    this.o.shared.uGrass.value.z = on ? this.R : 0;
    if (on) return;
    for (const r of this.rings) for (const m of r.quarters) m.visible = false;
    this.active = false;
    this.fc.set(NaN, 0, NaN);
  }

  /** a frame: whether there are blades at all (the camera within their radius of the ground), the field when the camera
   *  has left its middle or the city under it has changed, the rings' places. A few uniforms. */
  update(camera: THREE.PerspectiveCamera, agl: number): void {
    if (!this.ready || !this.enabled) return;
    const on = agl < this.R * 0.9;
    if (on !== this.active) {
      this.active = on;
      for (const r of this.rings) for (const m of r.quarters) m.visible = on;
      // (back down, the field is drawn afresh: the city may have changed under it while the camera was up)
      if (!on) this.fc.set(NaN, 0, NaN);
    }
    if (!on) return;
    const p = camera.position;
    const now = performance.now();
    if (this.o.terrain.u.uCls.value !== this.cls) { this.dirty = true; this.dirtyAt ||= now; }
    const away = Math.max(Math.abs(p.x - this.fc.x), Math.abs(p.z - this.fc.z));
    if (!(away < MARGIN * 0.8) || (this.dirty && now - this.dirtyAt > 150 && now - this.lastField > DIRTY_MS)) {
      // (on a 4 m grid, so that a field drawn again at the same place is the same)
      this.drawField(Math.round(p.x / 4) * 4, Math.round(p.z / 4) * 4);
    }
    // each ring a square round the camera, on the world's grid of its tiles (the tiles' blades stay put), its hole the
    // ring inside it; each quarter's bounds round the ground under the camera, so three leaves out what is out of view
    const fx0 = this.fc.x - this.F, fz0 = this.fc.z - this.F;
    const gy = p.y - agl - this.fc.y;
    let inner: Ring | null = null;
    for (const r of this.rings) {
      r.x0 = Math.round(p.x / r.snap) * r.snap - r.half;
      r.z0 = Math.round(p.z / r.snap) * r.snap - r.half;
      r.tileAt.x = r.x0 / r.tile; r.tileAt.y = r.z0 / r.tile;
      r.fld.set(fx0 - r.x0, fz0 - r.z0, 1 / (2 * this.F), 0);
      if (inner) { r.hole.x = (inner.x0 - r.x0) / r.tile; r.hole.y = (inner.z0 - r.z0) / r.tile; }
      const qs = r.half / 2;
      for (const m of r.quarters) {
        m.position.set(r.x0, this.fc.y, r.z0);
        m.updateMatrix();
        // (a quarter's ground may lie a little above or below the camera's: a slope's worth)
        m.geometry.boundingSphere!.center.y = gy;
        m.geometry.boundingSphere!.radius = Math.hypot(qs * 1.42, 2 + 0.15 * r.half);
      }
      inner = r;
    }
    // metres a pixel covers at a metre's distance
    this.u.uGLod.value.z = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / this.o.renderer.getContext().drawingBufferHeight;
  }

  /** The field round (cx, cz) (world x, z): three passes on the GPU. */
  private drawField(cx: number, cz: number): void {
    const t0 = performance.now();
    const r = this.o.renderer;
    const F = this.F, base = this.o.groundAt(cx, -cz);
    this.fld.set(cx - F, cz - F, 2 * F, base);
    const target = r.getRenderTarget(), alpha = r.getClearAlpha();
    r.getClearColor(this.clear);
    // 1. the ground
    this.quad.material = this.groundMat;
    r.setRenderTarget(this.ground);
    r.render(this.quad, this.quadCam);
    // 2. what lies on it: the stand-ins of the meshes over the field, where their meshes are now, seen from above
    const cam = this.cam;
    cam.left = -F; cam.right = F; cam.top = F; cam.bottom = -F; cam.near = 0; cam.far = RANGE;
    cam.position.set(cx, base + ABOVE, cz);
    cam.up.set(0, 0, -1);
    cam.lookAt(cx, base + ABOVE - 1, cz);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    let drawn = 0;
    for (const [src, s] of this.standIns) {
      if (!s.userData.drawn) { s.visible = false; continue; }
      const sph = (src as THREE.InstancedMesh).boundingSphere ?? (src as THREE.Mesh).geometry.boundingSphere;
      const e = src.matrixWorld.elements;
      s.visible = src.visible && (!sph || Math.max(Math.abs(e[12] + sph.center.x - cx), Math.abs(e[14] + sph.center.z - cz)) < F + sph.radius);
      if (!s.visible) continue;
      s.matrixWorld.copy(src.matrixWorld);
      drawn++;
    }
    r.setRenderTarget(this.on);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    if (drawn) r.render(this.onScene, cam);
    // 3. the two together
    (this.fieldMat.uniforms.uOnY.value as THREE.Vector2).set(base + ABOVE, RANGE);
    this.quad.material = this.fieldMat;
    r.setRenderTarget(this.field);
    r.render(this.quad, this.quadCam);
    r.setRenderTarget(target);
    r.setClearColor(this.clear, alpha);
    this.fc.set(cx, base, cz);
    this.cls = this.o.terrain.u.uCls.value;
    this.dirty = false;
    this.dirtyAt = 0;
    this.lastField = performance.now();
    const ms = this.lastField - t0;
    this.st.fields++;
    this.st.drawn = drawn;
    this.st.fieldMs += (ms - this.st.fieldMs) * 0.2;
    this.st.fieldMsMax = Math.max(this.st.fieldMsMax, ms);
  }

  stats(): { on: boolean; fields: number; fieldMs: number; fieldMsMax: number; standIns: number; drawn: number; texels: number; gpuBytes: number } {
    return { on: this.active, ...this.st, texels: this.N, gpuBytes: this.gpuBytes };
  }

  /** the ground and the field (half floats), what lies on the ground (two bytes and a 24-bit depth, at SUB x SUB), the
   *  blades' tiles */
  get gpuBytes(): number { return this.N * this.N * (8 + 8 + SUB * SUB * (2 + 4)) + this.geoBytes; }

  dispose(): void {
    this.o.scene.removeEventListener('childadded', this.onChild);
    this.o.scene.removeEventListener('childremoved', this.onChild);
    this.o.scene.remove(this.root);
    for (const r of this.rings) for (const m of r.quarters) { m.geometry.dispose(); m.material.dispose(); }
    for (const t of [this.ground, this.on, this.field]) t.dispose();
    for (const m of [this.groundMat, this.fieldMat, this.onPlain, this.onLawn]) m.dispose();
    this.quad.geometry.dispose();
  }
}
