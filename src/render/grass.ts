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
import { mainCull } from './mainCull';
import type { Quality } from '../core/quality';
import { SAND_COVER_GLSL, sandU } from './shore/sandGlsl';
import { GRASS_CANOPY_GLSL, GRASS_GLSL, TURF_BLADES_GLSL, TURF_MAP_GLSL, TURF_MASK_GLSL, grassCanopyLight, grassDry, grassWind, turfMask, turfU } from './grassGlsl';
import { turfMiddle } from './turfMap';
import { groundApi } from '../gen/groundKernel';
import { NOISE_SIZE, NOISE_SPAN } from '../grass/noise';
import { ERASE_ROW, GRASS_KINDS, PATCH_CAP, PATCH_CUM, PATCH_FLOWER, PATCH_PLANT, PATCH_TEX_W, PATCH_WITHER, PLANT_KINDS, PLANT_MODELS, PLUME_REACH, MISSION, plumesOf, ROAD_ROW, bladesFor, defaultGrass, fullMask, grassOf, growsMask, growsWeights, kempt, meanHeight, ringsFlat, thinShare, witherOf, UNDER_TREES_REACH, sharpPatch, type GrassPatchIn, type GrassRec } from '../grass/settings';
import { grassClasses, grassFrame, grassTold, grassGrows, grassFieldSet, grassMesh, grassMownSet, grassNoise, grassPlantMeshes, grassTiles, grassUnmesh } from '../grass/client';
import { GrassPlants } from './grassPlants';
import type { BladeShape, BladeTile } from '../grass/blades';
import { memory } from '../stream/memory';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { BED_GLSL, GRADE_GLSL, HEIGHT_GLSL, RIVER_CUT_GLSL, RIVER_CUT_U, SCULPT_GLSL, type TerrainRenderer } from './terrain';
import { grassWearUniforms } from './grassWear';
import { GrassPress, PRESS_PARS, type PressOptions } from './grassPress';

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
  /** the grass's settings (world.json `grass`; none: the defaults) */
  settings?: Partial<GrassRec> | null;
  /** the vehicles that press the grass (Quality.grassPress; src/render/grassPress.ts): the street life, the game's */
  life?: PressOptions['life'];
  game?: PressOptions['game'];
  /** the stands that keep it off their ground (src/render/trade.ts pressBoxes) */
  stands?: PressOptions['stands'];
}

/** the near field: its texel (m), samples of what lies on the ground across a texel, how much further it reaches than
 *  the near blades (m: the camera can move this far before it is drawn again), how far it serves (m), and the highest
 *  the camera may be over the ground for it to be kept up (above, every blade reads the far field) */
const TEXEL = 0.5;
const SUB = 4;
const MARGIN = 26;
const NEAR_R = 60;
const NEAR_AGL = 50;
/** the far field (to the reach): its texels at most a side, samples across one, how much further it reaches than the
 *  reach (m) */
const FAR_N = 768;
const FAR_SUB = 2;
const FAR_MARGIN = 80;
/** a far blade grows so that it stands at least this many pixels tall (by at most FAR_GROW times): far off a blade
 *  stands for a tuft, and the grass still reads as grass */
const MIN_PX = 4;
const FAR_GROW = 5;
/** metres a pixel covers at a metre at 1080p, for the rings' making (the shader takes the screen's own each frame) */
export const PX_1080 = (2 * Math.tan(THREE.MathUtils.degToRad(31))) / 1080;
/** what lies on the ground: roads and their shoulders and decks, kerbs, pavements and drains, drain cuts, the
 *  hand-built sites (whose lawns are told apart by their finish), the roads drawn in the editor (src/roads/drawn.ts),
 *  the hand-set surfaces not yet baked (src/roads/ways.ts) and the placed structures (footbridges' stairs, interchange
 *  kits: src/roads/structures.ts); the roads' grass is told apart by its layer. Their surfaces count from ON_BELOW below
 *  the ground to ON_ABOVE above it (a deck over a field is not on it) */
const LIE = ['roads_', 'detail_', 'drainmask_', 'landmark_', 'drawn_roads', 'surfpatch', 'structures', 'railside_station'];
/** what stands on the ground (Quality.grassStand 1; Kobina, 9 Nov 2026: "it's similar with other objects too"): the
 *  street furniture (kiosks, containers, stalls, benches, bus shelters, signs), walls and their gates and spikes, shop
 *  gates, hedges, the assets placed in the editor. Their surfaces up to STAND_ABOVE over the ground hold the grass out
 *  of their footprint (a bench's seat, a kiosk's roof, a wall's top), what is higher does not (a lamp's arm, a
 *  billboard's board); a pole's sides are not seen from above, so a pole holds out next to nothing */
const STAND = ['props', 'walls_', 'gates', 'hedges_', 'placed_assets', 'detail_shelters'];
const STAND_ABOVE = 4.5;
/** what holds no grass out, so is not drawn into the field (it cost 0.2 ms a field in Makola): poles and what is on
 *  them (street lights, road signs, signal heads: their sides are not seen from above, their arms and boards are high),
 *  shop gates (on shop fronts), wall spikes (on walls). And an instanced model taller than TALL m: a pole, a mast, a
 *  billboard or a palm, whose foot is a few centimetres */
const NONE = ['detail_streetlights', 'detail_roadsigns', 'detail_signalheads', 'shopgates', 'wall spikes'];
const TALL = 6;
/** the buildings (Quality.grassStand 2): the whole of their footprint, under the roof however high (seen from the
 *  field's camera: ABOVE over its base) */
const BUILD = ['chunk_'];
const BUILD_ABOVE = 1000;
/** what a mesh is to the field: lies on the ground (0), stands on it (1), a building (2); -1 nothing */
type Kind = 0 | 1 | 2;
function kindOf(name: string, stand: number): Kind | -1 {
  if (NONE.some((p) => name.startsWith(p))) return -1;
  if (stand >= 1 && STAND.some((p) => name.startsWith(p))) return 1;
  if (stand >= 2 && BUILD.some((p) => name.startsWith(p))) return 2;
  return LIE.some((p) => name.startsWith(p)) ? 0 : -1;
}
/** whether it and everything it is in are shown */
function shown(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}
/** the roads' grass: road layer 11 (src/gen/roadKinds.ts L.turf) */
const TURF_LAYER = 11;
/** the `lawn` finish (src/gen/landmark.ts FIN), and `turf`: grass on made ground (a cutting's banks, a planter) */
const LAWN_FINISH = 14;
const MADE_FINISH = 13;
/** a surface counts as lying on the ground from this far below it to this far above it (m); a lawn or made ground's
 *  grass (a cutting's banks: up to 6.7 m over the terrain at Achimota) up to MADE_ABOVE */
const ON_BELOW = 3, ON_ABOVE = 2.2, MADE_ABOVE = 10;
/** how often (frames) the instanced meshes that stand in the field are looked at for a change of their instances */
const INST_EVERY = 16;
/** the camera that looks down on what lies on the ground stands this far above the field's base height (m) and sees
 *  this far */
const ABOVE = 60, RANGE = 160;
/** how often the field may be drawn again for a change in the city (ms) */
const DIRTY_MS = 600;

/** a world matrix that leaves positions as they are (the patches' outlines go to the worker in world coordinates) */
const IDENTITY = new THREE.Matrix4().elements;

/** grass varieties the blade shader knows (src/grass/settings.ts GRASS_KINDS) */
const N_KINDS = GRASS_KINDS.length;

/** the varieties' shares added up, four at a time (a place past the last variety: more than any dice) */
const CUM_N = Math.ceil(N_KINDS / 4);
const CUM_DECL = Array.from({ length: CUM_N }, (_, t) => `vec4 pC${t} = vec4(${[0, 1, 2, 3].map((k) => (4 * t + k < N_KINDS ? `uGKD[${4 * t + k}].w` : '2.0')).join(', ')});`).join(' ');
const CUM_READ = Array.from({ length: CUM_N }, (_, t) => `pC${t} = texelFetch(uGPT, ivec2(${PATCH_CUM + t}, sl), 0);${[0, 1, 2, 3].filter((k) => 4 * t + k >= N_KINDS).map((k) => ` pC${t}.${'xyzw'[k]} = 2.0;`).join('')}`).join(' ');
/** which variety the dice fall on: how many shares they have passed */
const CUM_KIND = `min(int(${Array.from({ length: CUM_N }, (_, t) => `dot(step(pC${t}, vec4(ku)), vec4(1.0))`).join(' + ')} + 0.5), ${N_KINDS - 1})`;

const QUAD_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** the slot textures before any patch has settings of its own (never read: uGPatch is 0) */
const NO_SLOT = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
NO_SLOT.needsUpdate = true;

/** the varieties' shares added up (uGKD's w; a variety with no share is never dealt: its bound is the one before's; the
 *  last dealt takes what rounding leaves) */
function sharesOf(r: GrassRec): number[] {
  const tot = r.kinds.reduce((a, b) => a + b, 0) || 1;
  const out: number[] = [];
  let acc = 0;
  GRASS_KINDS.forEach((_k, i) => { acc += (r.kinds[i] ?? 0) / tot; out.push((r.kinds[i] ?? 0) > 0 ? Math.min(1, acc) : (i ? out[i - 1] : 0)); });
  for (let i = GRASS_KINDS.length - 1; i >= 0; i--) if ((r.kinds[i] ?? 0) > 0) { out[i] = 2; break; }
  return out;
}

// ---------------------------------------------------------------------------------------------- the field
/** the ground classes' cell coordinates of local p (east, north), jittered as the terrain jitters its class borders
 *  (terrain.ts, the ground classes' four nearest cells): what the ground pass reads its grass from, and the patches
 *  theirs (uDB: the detail domain, declared before) */
const CELL_GLSL = /* glsl */ `
  vec2 grsCellAt(vec2 p) {
    vec2 gp = vec2(p.x - uDB.x, uDB.w - p.y) * 0.1 - 0.5;
    return gp + (vec2(grsNoise(p * 0.11), grsNoise(p * 0.11 + 5.7)) - 0.5) * 1.3 + (vec2(grsNoise(p * 0.7 + 1.3), grsNoise(p * 0.7 + 9.1)) - 0.5) * 0.4;
  }`;

/** the patch slot (pass 0) under local p (east, north), read a metre and a half off by a slow noise, so that a patch's
 *  outline makes a ragged edge of grass, not a ruled one */
const SLOT_GLSL = /* glsl */ `
  ${TURF_MAP_GLSL}
  int grsSlotAt(sampler2D slots, vec2 p, vec4 fld) {
    vec2 jo = (vec2(grsNoise(p * 0.6 + 3.1), grsNoise(p * 0.6 + 7.7)) - 0.5) * 3.0;
    vec2 uv = clamp((vec2(p.x + jo.x, -(p.y + jo.y)) - fld.xy) / fld.z, 0.0, 0.999);
    ivec2 n = textureSize(slots, 0);
    int s = int(texelFetch(slots, ivec2(uv * vec2(n)), 0).r * 255.0 + 0.5);
    // (by a sharp edge the turf map says, a texel and a half past the outline, for the blades read between texels and
    // stop at the outline themselves)
    if (turfAt(vec2(p.x, -p.y)) && tfS > 0.02) {
      float d = tfD + (1.0 - tfS) * (jo.x + jo.y) * 0.7 + tfS * 1.5 * fld.z / float(n.x);
      if (d > 0.0) return tfI;
      if (tfO > 0) return tfO;
      if (s == tfI) {
        uv = clamp((vec2(p.x, -p.y) - tfW * 3.0 - fld.xy) / fld.z, 0.0, 0.999);
        s = int(texelFetch(slots, ivec2(uv * vec2(n)), 0).r * 255.0 + 0.5);
        if (s == tfI) s = 0;
      }
    }
    return s;
  }`;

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
  uniform float uGrows[10];   // how much of each ground class grows blades (the Grass settings' "grows on")
  uniform float uGPatch;      // 1 while some patch has settings of its own: this field's slots (pass 0) and their table
  uniform sampler2D uGSlotHere;
  uniform sampler2D uGPT;
  varying vec2 vUv;
  ${GRASS_GLSL}
  ${CELL_GLSL}
  ${SLOT_GLSL}
  #if SAND_MAP > 0
  ${SAND_COVER_GLSL}
  #endif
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
        vec2 gp = grsCellAt(p);
        ivec2 i0 = ivec2(floor(gp));
        vec2 f = gp - floor(gp);
        ivec2 mx = ivec2((uDB.zw - uDB.xy) * 0.1 + 0.5) - 1;
        int c[4];
        c[0] = int(texelFetch(uCls, clamp(i0, ivec2(0), mx), 0).r & 15u);
        c[1] = int(texelFetch(uCls, clamp(i0 + ivec2(1, 0), ivec2(0), mx), 0).r & 15u);
        c[2] = int(texelFetch(uCls, clamp(i0 + ivec2(0, 1), ivec2(0), mx), 0).r & 15u);
        c[3] = int(texelFetch(uCls, clamp(i0 + ivec2(1, 1), ivec2(0), mx), 0).r & 15u);
        float w[4];
        w[0] = (1.0 - f.x) * (1.0 - f.y); w[1] = f.x * (1.0 - f.y); w[2] = (1.0 - f.x) * f.y; w[3] = f.x * f.y;
        for (int k = 0; k < 4; k++) g += w[k] * uGrows[min(c[k], 9)];
      }
    }
    // (in a patch: grass everywhere in its outline, as full as its fullness, whatever the ground)
    bool mown = false;
    if (uGPatch > 0.5) {
      int sl = grsSlotAt(uGSlotHere, p, uFld);
      float own = sl > 0 ? texelFetch(uGPT, ivec2(1, sl), 0).w : -1.0;
      if (own >= 0.0) g = own;
      mown = own >= 0.0 && texelFetch(uGPT, ivec2(${PATCH_WITHER + 1}, sl), 0).x > 0.0;
    }
    #if SAND_MAP > 0
    // (none under a sand patch, whatever the ground beneath it: src/render/shore/sandMap.ts)
    g *= 1.0 - min(sandCovers(wp, vec2(grsNoise(p * 0.11), grsNoise(p * 0.7 + 1.3))), 1.0);
    #endif
    float lush = grassLush(uGrass.y), pch = grassPatch(p);
    gl_FragColor = vec4(h - uFld.w, g > 0.02 ? (mown ? g : grassCover(g, pch, lush)) : 0.0, clamp(glum(mac) / 0.15, 0.55, 1.5), pch);
  }`;

/** pass 2: what lies on the ground, seen from above (red: something; green: a lawn, half green: the roads' grass);
 *  nothing far above or below it (uWin: how far below and above the ground a surface counts, by what it is) */
const ON_VERT = /* glsl */ `
  #ifdef LAWN
  attribute vec4 aCol;
  #endif
  #ifdef TURF
  attribute float aLayer;
  varying float vSurf;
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
    // (a lawn; the made ground's grass of a cutting's banks or a planter grows wild grass from its surface, as the roads'
    // grass does)
    vLawn = abs(f - ${LAWN_FINISH.toFixed(1)}) < 0.5 ? 1.0 : abs(f - ${MADE_FINISH.toFixed(1)}) < 0.5 ? 0.5 : 0.0;
    #endif
    #ifdef TURF
    vLawn = abs(aLayer - ${TURF_LAYER.toFixed(1)}) < 0.5 ? 0.5 : 0.0;
    // (a surface an edited median's grass may cover: not kerbs, panels, paving and the like: roadMaterial.ts)
    float la = floor(aLayer + 0.5);
    vSurf = la <= 4.0 || la == 6.0 || la == 7.0 || la == 8.0 || la == 11.0 || la == 13.0 ? 1.0 : 0.0;
    #endif
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const ON_FRAG = /* glsl */ `
  uniform sampler2D uGround;
  uniform vec4 uFld;
  uniform vec2 uWin;
  varying vec3 vW;
  varying float vLawn;
  #ifdef TURF
  varying float vSurf;
  ${TURF_MASK_GLSL}
  #endif
  void main() {
    float dy = vW.y - (texture(uGround, (vW.xz - uFld.xy) / uFld.z).r + uFld.w);
    // (grass is ground however high it is laid: a lawn or a cutting's bank of made ground up to ${MADE_ABOVE} m over the
    // terrain; a deck over a field is not)
    float lawn = vLawn;
    #ifdef TURF
    // (the medians edited in the editor: their grass where their outlines are now, none where they were)
    if (vSurf > 0.5) { float tmk = turfMaskAt(vW.xz); if (tmk >= 0.0) lawn = tmk > 0.5 ? 0.5 : 0.0; }
    #endif
    if (dy > (lawn > 0.25 ? max(uWin.y, ${MADE_ABOVE.toFixed(1)}) : uWin.y) || dy < -uWin.x) discard;
    gl_FragColor = vec4(lawn > 0.25 ? 0.0 : 1.0, lawn, 0.0, 1.0);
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
  uniform float uGPatch;      // 1 while patches have settings of their own: this field's slots (pass 0), their table
  uniform sampler2D uGSlotHere;
  uniform sampler2D uGPT;
  uniform highp usampler2D uCls;
  ${GRASS_GLSL}
  ${SLOT_GLSL}
  void main() {
    ivec2 ij = ivec2(gl_FragCoord.xy);
    vec4 a = texelFetch(uGround, ij, 0);
    // (the samples' rows run north to south: the camera looked down with north up)
    int r0 = SUB * (textureSize(uGround, 0).y - 1 - ij.y);
    bool blocked = false, lawn = false, turf = false;
    float ly = -1e9, ty = -1e9;
    for (int dy = 0; dy < SUB; dy++) for (int dx = 0; dx < SUB; dx++) {
      ivec2 q = ivec2(SUB * ij.x + dx, r0 + dy);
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
    // (where a reshaped or moved patch was and is no longer: no grass, a lawn's or the roads' neither)
    if (uGPatch > 0.5) {
      vec2 wp = uFld.xy + (vec2(ij) + 0.5) / vec2(textureSize(uGround, 0)) * uFld.z;
      int sl = grsSlotAt(uGSlotHere, vec2(wp.x, -wp.y), uFld);
      if (sl > 0 && texelFetch(uGPT, ivec2(1, sl), 0).w < -1.5) a.g = 0.0;
    }
    if (blocked) a.g = 0.0;
    gl_FragColor = a;
  }`;

/** pass 0, only while some patch has settings or a ground cover of its own (it goes first: the ground pass reads it):
 *  which patch each texel of the field is in (its slot in the patches' table, 0 none), the patches' outlines
 *  triangulated (GrassBlades.setPatches) and laid flat over the field, a later one over an earlier */
const PATCH_VERT = /* glsl */ `
  attribute float aSlot;
  uniform vec4 uFld;          // the field's west edge x, north edge z (world), its size (m)
  varying float vS;
  void main() {
    vS = aSlot;
    gl_Position = vec4((position.xz - uFld.xy) / uFld.z * 2.0 - 1.0, 0.0, 1.0);
  }`;
const PATCH_FRAG = /* glsl */ `
  varying float vS;
  void main() { gl_FragColor = vec4(vS / 255.0, 0.0, 0.0, 1.0); }`;
/** the medians' mask (grassGlsl.ts turfMask): their outlines over their rectangle, 1 where a median's grass is now, 0
 *  where one was picked and is no longer */
const TURF_VERT = /* glsl */ `
  attribute float aSlot;
  uniform vec4 uRect;
  varying float vK;
  void main() {
    vK = aSlot;
    gl_Position = vec4((position.xz - uRect.xy) / uRect.zw * 2.0 - 1.0, 0.0, 1.0);
  }`;
const TURF_FRAG = /* glsl */ `
  varying float vK;
  void main() { gl_FragColor = vec4(vK, 1.0, 0.0, 1.0); }`;
/** its texels a side (RG8: 2 MB; made with the first median edited) */
const TURF_N = 1024;

// ---------------------------------------------------------------------------------------------- the blades
const BLADE_PARS = /* glsl */ `
  attribute vec4 aBlade;      // where in its tile (x, z: m), the share of the density it stands at (the tile's triangles
                              // are listed by it), a seed
  attribute vec2 aTile;       // the tile, from the ring's square's corner (the grass worker's list)
  uniform sampler2D uGField;  // the near field: ground height above its base, density, colour factor, patch (+ 2 on a lawn, + 4 on road grass)
  uniform vec4 uGFld;         // its west and north edges from the mesh's origin (x, z), 1 / its size (m), its base height
  uniform sampler2D uGFieldF; // the far field (the same, coarser, to the reach), and its place
  uniform vec4 uGFldF;
  uniform float uGNear;       // 1 while the near field is kept up (the camera near the ground)
  uniform vec4 uGGrid;        // tile size (m), -, -, -
  uniform vec4 uGHole;        // the ring inside this one: its square's west and north edges from this one's (m), its size (m; 0: none)
  uniform vec4 uGTile;        // -, -, 1 / the ring's blades a m², 1 for the new growth's ring
  uniform vec4 uGLod;         // the reach (m), the density (blades a m²), metres a pixel covers at a metre, 1 = drawing
  uniform float uGCov;        // the cover (layers of blades) over a far blade's screen size at a metre (settings.ts bladesFor)
  uniform vec4 uGOpt;         // height (times), bumpiness, new growth (blades a m²), its reach (m)
  uniform float uGHMid;       // All grass's varieties' mean height (m): every blade's at Bumpiness 0
  uniform vec4 uGKA[${N_KINDS}];       // the varieties: shortest and tallest (m), width at the foot (m), lean
  uniform vec4 uGKB[${N_KINDS}];       // their tint (rgb times), the share of seed stalks
  uniform vec4 uGKC[${N_KINDS}];       // the head's colour, its length (a share of the stalk)
  uniform vec4 uGKD[${N_KINDS}];       // the head's width (times), tussocks, stiffness, the shares added up to this one (0..1)
  uniform vec4 uGrass;        // time (s), dryness, -, wind
  uniform vec4 uWindAir;      // the one wind: the way it blows (east, north), its speed (a share of the sea breeze), gust
  uniform sampler2D uWearTex; // worn by tyres (grassWear.ts): wear in red, round the player
  uniform vec4 uWearRect;     // its west and north edges (world x, z), 1 / its size (m), 1 while there is any
  uniform sampler2D uGNoise;  // the blades' noise (src/grass/noise.ts): r, g 8 m, b 1 m, a 3.2 m, repeating every ${NOISE_SPAN} m
  uniform float uGPatch;      // 1 while patches have settings of their own (then the two below are read)
  uniform float uGRoad;       // 1 while the roads' grass has settings of its own (its row: ${ROAD_ROW})
  uniform sampler2D uGSlot;   // the near field's patch slots (/ 255), and the far field's
  uniform sampler2D uGSlotF;
  uniform sampler2D uGPT;     // the patches' table: a row a slot (${PATCH_TEX_W} texels; GrassBlades.slotRow)
  uniform vec4 uGBound;       // the most any patch or All grass asks: blades a m², cover over a blade's size, height, new growth
  uniform float uGPlume;      // Mission grass's heads drawn as models this far (m; grassPlants.ts, Quality.grassPlumes): its seed stalks not as blades within it
  uniform vec4 uGDry;         // All grass's withering (grassGlsl.ts grassWither)
  uniform vec2 uGWilt;        // and its wilting: share, level
  #ifdef GRASS_PRESS
  ${PRESS_PARS}
  #endif
  varying vec3 vGCol;
  varying vec3 vGW;
  varying float vGT;
  varying vec2 vGP;           // a plume's place up its head (0..1; under 0 not one) and across it (-1..1)
  ${RIVER_CUT_GLSL}
  ${GRASS_GLSL}
  // (the patches' sharp edges: compiled in only where a patch has one, GrassBlades.edged)
  #ifdef GRASS_EDGE
  ${TURF_BLADES_GLSL}
  #endif
  vec3 gP; vec3 gN; bool gGone; float gBase;   // (gBase: the ground under it, world y)
  // how much a far blade grows dp (m) from the eye, to stand ${MIN_PX} pixels tall on average, hgt its height (times)
  // (render/grass.ts grow)
  float grassGrow(float dp, float hgt) { return clamp(${MIN_PX.toFixed(1)} * dp * uGLod.z / (0.25 * hgt), 1.0, ${FAR_GROW.toFixed(1)}); }
  // blades a m² dp (m) from the eye, sn the camera's height over it: the density, or fewer where it would cover the
  // ground more layers deep than the cover allows (far blades grown, each covering more); fading out over the reach's
  // outer fifth by the distance across the ground, dr (src/grass/settings.ts densityAt). dens, cov, hgt: the patch's
  float grassDensity(float dp, float sn, float dr, float dens, float cov, float hgt) {
    return min(dens, cov * clamp(sn, 0.03, 1.0) / (max(dp, 0.5) * uGLod.z * grassGrow(dp, hgt))) * (1.0 - smoothstep(uGLod.x * 0.8, uGLod.x, dr));
  }
  #ifdef GRASS_MOWN
  uniform vec2 uGMow;         // the mown blades a m² at 30 mm, and the layers of them that may cover the ground
  // mown blades h (m) tall, dp (m) from the eye, sn the sine of its height over them: as many as there are, or as cover the
  // ground so many layers deep from there (each a pixel and a half wide at least; their sides seen from low down, their
  // lean from above), gone between six and three pixels tall: the ground carries the look from there (render/grass.ts mownDensity, the same)
  float mownDensity(float h, float dp, float sn) {
    float p = max(uGLod.z, ${PX_1080.toFixed(8)}), c = sqrt(max(1.0 - sn * sn, 0.0));
    float w = max(0.0038, 1.5 * dp * p), px = h * (c + 0.35 * sn) / (max(dp, 0.05) * p);
    return min(uGMow.x * min(1.25, 0.03 / h), uGMow.y * (2.2 - 1.2 * smoothstep(0.8, 3.0, dp)) / (w * h * (c / max(sn, 0.03) + 0.5))) * smoothstep(3.0, 6.0, px);
  }
  #endif
  void grassBlade() {
    gGone = true; gBase = 0.0; gP = vec3(0.0); gN = vec3(0.0, 1.0, 0.0); vGCol = vec3(0.0); vGT = 0.0; vGP = vec2(-1.0, 0.0);
    float T = uGGrid.x;
    float ix = aTile.x, iz = aTile.y;
    // its blades turned a quarter turn at a time by the tile's place in the world: no two neighbouring tiles look alike
    // (a ring's mesh is moved, never turned: its matrix is its corner)
    vec3 gO = modelMatrix[3].xyz;
    vec2 tw = floor(gO.xz / T + 0.5) + vec2(ix, iz);
    float th = grsHash(tw + vec2(0.37, 0.71));
    vec2 o = aBlade.xy - 0.5 * T;
    float qt = floor(th * 4.0);
    o = qt < 1.0 ? o : (qt < 2.0 ? vec2(-o.y, o.x) : (qt < 3.0 ? -o : vec2(o.y, -o.x)));
    vec2 root = (vec2(ix, iz) + 0.5) * T + o;
    // (the ring within draws its own square)
    if (uGHole.z > 0.0 && root.x >= uGHole.x && root.y >= uGHole.y && root.x < uGHole.x + uGHole.z && root.y < uGHole.y + uGHole.z) return;
    float r = aBlade.z;
    vec3 rw = vec3(root.x + gO.x, gO.y, root.y + gO.z);
    vec2 dxz = cameraPosition.xz - rw.xz;
    float d = length(dxz);
    bool young = uGTile.w > 0.5;
    // the most that may stand here (seen from straight above, in any patch), before anything is looked up
    float yf = 1.0 - smoothstep(uGOpt.w * 0.6, uGOpt.w, d);
    #ifdef GRASS_MOWN
    if (uGLod.w < 0.5) return;
    float k;
    // (the last of a tile's blades go a little sooner or later in each tile: the tiles share one list, so where they are
    // few they all went at one distance, a line across a tall cut field; two blades' worth either way)
    r = abs(r + (fract(th * 57.31) - 0.5) * 4.0 * uGTile.z / (T * T));
    #else
    float k = (young ? uGBound.w * yf : grassDensity(d, 1.0, d, uGBound.x, uGBound.y, uGBound.z)) * uGTile.z * uGLod.w;
    if (r >= k) return;
    #endif
    // the near field where it is kept up and holds the root, else the far one
    vec2 uvN = (root - uGFld.xy) * uGFld.z;
    bool nearF = uGNear > 0.5 && uvN.x > 0.01 && uvN.y > 0.01 && uvN.x < 0.99 && uvN.y < 0.99;
    vec2 uv = nearF ? uvN : (root - uGFldF.xy) * uGFldF.z;
    if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return;
    vec4 f = nearF ? textureLod(uGField, uv, 0.0) : textureLod(uGFieldF, uv, 0.0);
    if (f.g < 0.02) return;
    float fBase = nearF ? uGFld.w : uGFldF.w;
    // (none where a river drawn with the River tool has its own ground, carved; at its bank's top in patches, as the
    // terrain there: src/render/terrain.ts riverCut)
    if (riverCut(rw.xz, f.r + fBase)) return;
    // in view at all: a sphere round the tallest it could be (grown far off) against the clip volume
    vec3 base = vec3(root.x, f.r + fBase - gO.y - 0.015, root.y);
    float rs = 1.6 + 0.02 * d;
    vec4 cc = projectionMatrix * (modelViewMatrix * vec4(base + vec3(0.0, 0.6, 0.0), 1.0));
    if (cc.w < -rs || abs(cc.x) > cc.w + rs * (projectionMatrix[0][0] + 1.0) || abs(cc.y) > cc.w + rs * (projectionMatrix[1][1] + 1.0)) return;
    #ifdef GRASS_PRESS
    // pressed by a vehicle (grassPress.ts): none under it; beside it lower, laid away from it, still in the wind
    float pr = grassPressed(rw.xz);
    if (pr > 0.96) return;
    vec2 pAway = pr > 0.004 ? grassPressAway(rw.xz, pr) : vec2(0.0);
    #endif
    // (lawn, road grass or wild grass by the nearest texel: blended, a lawn's edge would grow wild grass; road grass is
    // wild grass standing on its surface)
    float fk = nearF ? texelFetch(uGField, ivec2(uv * vec2(textureSize(uGField, 0))), 0).a : texelFetch(uGFieldF, ivec2(uv * vec2(textureSize(uGFieldF, 0))), 0).a;
    bool turf = fk > 3.5, lawn = !turf && fk > 1.5;
    // its patch's settings, or the roads' grass's (All grass's elsewhere: the uniforms)
    float pDens = uGLod.y, pCov = uGCov, pH = uGOpt.x, pBump = uGOpt.y, pYoung = uGOpt.z, pWind = uGrass.w, pDry = uGrass.y;
    int sl = 0;
    if (uGPatch > 0.5) {
      // (the patch under its root give or take a metre and a quarter, the blade's own: no straight seam where a patch's
      // outline crosses grass)
      vec2 jo = (vec2(fract(aBlade.w * 17.31), fract(aBlade.w * 29.17)) - 0.5) * 2.5;
      vec2 su = clamp(nearF ? (root + jo - uGFld.xy) * uGFld.z : (root + jo - uGFldF.xy) * uGFldF.z, 0.0, 0.999);
      float sv = nearF ? texelFetch(uGSlot, ivec2(su * vec2(textureSize(uGSlot, 0))), 0).r : texelFetch(uGSlotF, ivec2(su * vec2(textureSize(uGSlotF, 0))), 0).r;
      sl = int(sv * 255.0 + 0.5);
      // by a sharp edge: on its side of the outline to the blade, the field past it being the patch's (grsSlotAt)
      #ifdef GRASS_EDGE
      if (turfAt(rw.xz) && tfS > 0.02) {
        float ed = tfD + (1.0 - tfS) * (jo.x + jo.y);
        if (ed > 0.0) sl = tfI;
        else {
          float fz = nearF ? uGFld.z : uGFldF.z, tx = 1.0 / (fz * float(nearF ? textureSize(uGField, 0).x : textureSize(uGFieldF, 0).x));
          vec2 uo = uv - tfW * (2.2 * tx * tfS + max(tfD, 0.0)) * fz;
          if (tfO > 0) sl = tfO;
          else { f.g = nearF ? textureLod(uGField, uo, 0.0).g : textureLod(uGFieldF, uo, 0.0).g; if (sl == tfI) sl = 0; }
          if (f.g < 0.02) return;
        }
      }
      #endif
    }
    // (the roads' grass's row where no patch of its own is: a median picked is a patch)
    if (turf && uGRoad > 0.5 && sl == 0) sl = ${ROAD_ROW};
    // a mown patch's blades are the mown rings': theirs alone, and nowhere else (src/grass/settings.ts witherOf). The
    // table is read as it is needed: most corners of most blades end here or at their number below
    vec4 pMow = sl > 0 ? texelFetch(uGPT, ivec2(${PATCH_WITHER + 1}, sl), 0) : vec4(0.0);
    #ifdef GRASS_MOWN
    const bool mown = true;
    if (!(pMow.x > 0.0)) return;
    #else
    const bool mown = false;
    if (pMow.x > 0.0) return;
    #endif
    if (sl > 0) {
      vec4 t0 = texelFetch(uGPT, ivec2(0, sl), 0), t1 = texelFetch(uGPT, ivec2(1, sl), 0);
      pDens = t0.x; pH = t0.y; pBump = t0.z; pYoung = t0.w; pWind = t1.x; pDry = t1.y; pCov = t1.z;
    }
    // as many as stand here, seen from the eye (its distance to this ground, and its height over it)
    float hy = cameraPosition.y - (f.r + fBase), d3 = sqrt(d * d + hy * hy);
    #ifdef GRASS_MOWN
    k = mownDensity(pMow.x, d3, hy / max(d3, 0.05)) * min(pDens / ${defaultGrass().density.toFixed(1)}, 1.0) * uGTile.z * uGLod.w;   // (its Density: the share of the preset's turf, whole from the default up)
    #else
    k = (young ? pYoung * yf : grassDensity(d3, hy / max(d3, 0.5), d, pDens, pCov, pH)) * uGTile.z * uGLod.w;
    #endif
    if (r >= k) return;
    f.a = turf ? fk : lawn ? max(f.a, 2.0) : min(f.a, 1.0);
    float pch = turf ? fk - 4.0 : lawn ? f.a - 2.0 : f.a, dens = f.g;
    float s1 = aBlade.w, s2 = fract(s1 * 91.7 + th * 3.1), s3 = fract(s1 * 47.3 + th * 11.9), s4 = fract(s1 * 13.7 + th * 5.3);
    vec2 wxz = vec2(rw.x, -rw.z);
    vec4 pDryK = sl > 0 ? texelFetch(uGPT, ivec2(${PATCH_WITHER}, sl), 0) : uGDry;
    // how dried (wi: its colour) and how wilted (wl: its shape) it is: its patch's, each blade a little before or after
    // its neighbours
    vec2 dw = grassWither2(wxz, pDryK, sl > 0 ? texelFetch(uGPT, ivec2(${PATCH_FLOWER}, sl), 0).zw : uGWilt);
    float wi = dw.x, wl = dw.y;
    if (wi > 0.0) wi = clamp(wi + (s3 - 0.5) * 1.4 * wi * (1.0 - wi), 0.0, 1.0);
    if (wl > 0.0) wl = clamp(wl + (s3 - 0.5) * 1.4 * wl * (1.0 - wl), 0.0, 1.0);
    if (mown) pch = mix(pch, 0.62, 0.8);
    // the variety: by patches some 6 m across, their cells warped by a slow noise into rounded shapes and their edges
    // mixed over a couple of metres (each blade looks well off its root), dealt by the shares; a lawn is carpet or couch
    #ifdef GRASS_MOWN
    // mown: every blade cut level at the mower's height, the two corners of the cut a little apart; among them new leaves
    // that have not reached it, still pointed
    vec4 mix0 = texelFetch(uGPT, ivec2(${PATCH_CUM}, sl), 0);
    bool cut = s4 < 0.72;
    const int kind = 0;
    vec4 KA = vec4(0.0, 0.0, mix0.w, 0.5), KB = vec4(mix0.rgb, 0.0), KC = vec4(0.0), KD = vec4(0.0, 0.0, 0.3, 0.0);
    #else
    vec4 nz = textureLod(uGNoise, wxz / ${NOISE_SPAN.toFixed(1)}, 0.0);
    vec2 kp = wxz / 6.0 + (nz.rg - 0.5) * 2.4 + (vec2(s1, s3) - 0.5) * 0.9;
    float ku = grsHash(floor(kp) + vec2(3.7, 1.3));
    ${CUM_DECL}
    if (sl > 0) { ${CUM_READ} }
    int kind = ${CUM_KIND};
    if (lawn) kind = ku < 0.5 ? 0 : 1;
    vec4 KA = uGKA[kind], KB = uGKB[kind], KC = uGKC[kind], KD = uGKD[kind];
    #endif
    // bumpiness: tufts (1 m) and mounds (3 m), the tall grass on their tops, the tussock grasses gathered on them; a
    // lawn is mown
    float bump = pBump * (lawn ? 0.12 : 1.0);
    #ifdef GRASS_MOWN
    float tuft = 0.0, gather = 1.0;
    #else
    float tuft = (nz.b - 0.5) * 1.3 + (nz.a - 0.5) * 0.9;
    float gather = young ? 1.0 : mix(1.0, clamp(0.45 + 1.8 * (tuft + 0.25), 0.0, 1.8), bump * KD.y);
    #endif
    // (withered grass thins: earth shows between it)
    if (r >= k * dens * gather * (1.0 - (young ? max(wi, wl) : 0.45 * smoothstep(0.4, 1.0, wl)))) return;
    float dry = pDry, lush = mown ? max(grassLush(dry), 0.85) : grassLush(dry);
    // its height: its variety's, spread more the bumpier, taller in its green patches, where it is dense, in the rains,
    // and on the tufts
    // (Bumpiness under 30% takes the spread away: at 0 every blade is one height, its varieties' mean, and the cut's)
    float even = clamp(pBump / 0.3, 0.0, 1.0);
    float h;
    if (young) h = (0.025 + 0.065 * s2) * sqrt(pH);
    #ifdef GRASS_MOWN
    else if (mown) h = pMow.x * mix(1.0, cut ? 0.94 + 0.06 * s2 : 0.45 + 0.5 * s2, even);
    #endif
    else if (lawn) h = mix(0.0725, 0.05 + 0.045 * s2, even) * pH;
    else {
      h = mix(KA.x, KA.y, mix(0.5, s2, 0.35 + 0.65 * bump)) * pH * (0.75 + 0.5 * smoothstep(0.25, 0.8, pch)) * (0.6 + 0.4 * dens) * (0.75 + 0.25 * lush);
      h *= max(0.2, 1.0 + 1.3 * bump * tuft);
      if (turf) h *= 0.8;
      if (even < 1.0) h = mix((sl > 0 ? texelFetch(uGPT, ivec2(${PATCH_FLOWER}, sl), 0).y : uGHMid) * pH, h, even);
    }
    h *= 1.0 - 0.4 * wl * (young ? 1.0 : even);
    // worn by tyres (grassWear.ts): crushed down, laid over and darker where a vehicle has driven
    float worn = 0.0;
    if (uWearRect.w > 0.5) {
      vec2 wuv = (rw.xz - uWearRect.xy) * uWearRect.z;
      if (wuv.x > 0.0 && wuv.y > 0.0 && wuv.x < 1.0 && wuv.y < 1.0) worn = textureLod(uWearTex, wuv, 0.0).r;
      h *= 1.0 - 0.75 * worn;
    }
    #ifdef GRASS_PRESS
    h *= 1.0 - 0.5 * pr;
    #endif
    // far off, grown to stay a few pixels tall: a blade stands for a tuft
    float grown = young || mown ? 1.0 : clamp(${MIN_PX.toFixed(1)} * d3 * uGLod.z / max(h, 0.02), 1.0, ${FAR_GROW.toFixed(1)});
    h *= grown;
    gGone = false;
    gBase = f.r + fBase;
    // a seed stalk (more of the spear grass's in the dry season): narrow, its head at the top
    bool head = !young && !lawn && !mown && s4 < KB.w * (kind == 3 ? 0.5 + dry : 1.0) * (0.6 + 0.8 * lush);
    // (Mission grass's heads: a feathery spindle that nods, settings.ts)
    bool plume = head && kind == 6;
    // (within the heads' models' reach, they are the heads: in and out over its last fifth, a stalk at a time)
    // (from the eye in a straight line, as the models' reach is: from high up they are too small to be worth models)
    if (plume && length(vec2(d, cameraPosition.y - gBase)) < uGPlume * (0.8 + 0.2 * s2)) { gGone = true; return; }
    // its face turned to the camera, so that a blade is never seen from behind (its normal stays on the lit side)
    float yaw = s3 * 6.2831853;
    vec3 across = vec3(cos(yaw), 0.0, sin(yaw)), face = vec3(-across.z, 0.0, across.x);
    vec3 toCam = cameraPosition - (base + gO);
    float dc = max(length(toCam), 0.01);
    if (dot(face, toCam) < 0.0) { face = -face; across = -across; }
    // its width: its variety's close up, never under a pixel and a half further out, and wider seen edge-on (a tuft's
    // three blades share the foot: each as wide as a blade of its own, so a tuft ring reads as the rings within it)
    bool tuftV = position.z > 0.5;
    #ifdef GRASS_MOWN
    float hw = max(KA.z * (0.4 + 0.2 * s1), dc * uGLod.z * 0.75)
    #else
    float hw = max(KA.z * 0.75 * (lawn ? 0.75 : 1.0) * (young ? 0.6 : 1.0) * grown, dc * uGLod.z * 0.75)
    #endif
      * (1.0 + 0.9 * (1.0 - abs(dot(face, toCam / dc))));
    // its lean, and the wind: the gusts the ground shows lay the blades over as they pass; a tuft's three blades fan out
    #ifdef GRASS_MOWN
    float gust = 0.4;
    float lean = 0.12 + 0.75 * s2 * s2 + 0.9 * worn + 0.24 * wl;
    #else
    float gust = grassGust(wxz, uGrass.x);
    float lean = young ? 0.06 : KA.w * (0.5 + 0.6 * s2) * (lawn ? 0.5 : 1.0) * (head ? (plume ? 1.15 : 0.4) : 1.0) * (mown ? 0.5 : 1.0) + 0.9 * worn + 0.6 * wl * (mown ? 0.4 : 1.0);
    #endif
    #ifdef GRASS_PRESS
    lean += 1.3 * pr;
    #endif
    // (a tuft's three blades: each its own height from its variety's spread, fanned a little)
    float ly = yaw * 2.3 + 1.0 + (tuftV ? (position.z - 2.0) * 0.5 : 0.0);
    vec3 leanDir = vec3(cos(ly), 0.0, sin(ly));
    // (mown: laid over the way the mower went, one swath away, the next back)
    float mowShade = 1.0;
    #ifdef GRASS_MOWN
    if (pMow.z >= 16.0) {
      vec2 pMid = texelFetch(uGPT, ivec2(${PATCH_WITHER + 2}, sl), 0).xy;
      float pat = floor(pMow.z / 8.0);
      vec2 al;
      float ms = grassMow(wxz, pMid, pat, pMow.y, pMow.z - pat * 8.0, d3 * uGLod.z, al);
      leanDir = normalize(leanDir * 0.5 + vec3(al.x, 0.0, -al.y) * ms);
      lean += 0.25 * pMow.w * abs(ms);
      mowShade = grassMowShade(ms, al, vec2(toCam.x, -toCam.z) / dc, pMow.w);
    }
    #endif
    #ifdef GRASS_PRESS
    if (pr > 0.004) {
      vec3 ld = mix(leanDir, vec3(pAway.x, 0.0, pAway.y), min(1.0, 2.5 * pr));
      float ll = dot(ld, ld);
      leanDir = ll > 1e-6 ? ld * inversesqrt(ll) : leanDir;
    }
    #endif
    if (tuftV) h *= mix(1.0, 0.7 + 0.6 * fract(s1 * (7.0 + position.z * 3.3)), even);
    vec3 wind = vec3(uWindAir.x, 0.0, -uWindAir.y) * (gust * 0.75 - 0.1 + 0.07 * sin(uGrass.x * (2.1 + s1) + s3 * 6.28))
      * pWind * uWindAir.z * (1.0 - 0.7 * KD.z) * (lawn || mown ? 0.25 : young ? 0.3 : 1.0) * (1.0 - 0.4 * wl);
    #ifdef GRASS_PRESS
    wind *= 1.0 - pr;
    #endif
    vec3 tip = (leanDir * lean + wind) * h;
    // the strip's four heights: a leaf narrowing to its tip, or a stalk carrying its head
    int slot = int(position.y + 0.5);
    float L = KC.w;
    // (their places up it and their widths; the foot at 0, the tip at 1 and no width: no arrays, dear to index here)
    vec4 W4 = vec4(1.0, 0.75, 0.38, 0.0);
    vec2 T2 = vec2(0.45, 0.8);
    if (head) { T2 = vec2(1.0 - L, 1.0 - 0.42 * L); W4 = vec4(0.32, 0.24, KD.x, 0.0); }
    // (a plume: thickest a little below its middle, a blunt tip, the spikelets drawn by the fragment, grassPlumeShade)
    if (plume) { T2 = vec2(1.0 - L, 1.0 - 0.6 * L); W4 = vec4(0.3, 0.5 * KD.x, KD.x, 0.3 * KD.x); }
    #ifdef GRASS_MOWN
    T2 = vec2(0.5, 1.0);
    W4 = vec4(0.8, cut ? 1.0 : 0.8, cut ? 0.85 : 0.06, 0.0);
    #endif
    float t = slot < 2 ? (slot < 1 ? 0.0 : T2.x) : (slot < 3 ? T2.y : 1.0);
    float wf = slot < 2 ? (slot < 1 ? W4.x : W4.y) : (slot < 3 ? W4.z : W4.w);
    vGT = t;
    if (plume) vGP = vec2(slot < 1 ? -1.0 : (t - T2.x) / L, position.x);
    float bend = min(dot(tip, tip) / (h * h), 0.8);
    #ifdef GRASS_MOWN
    // (the mower leaves them level whatever their lean; the cut itself slants a little one way or the other)
    gP = base + across * (position.x * hw * wf) + vec3(0.0, 0.015 + h * t + (cut && slot == 2 ? position.x * (s3 - 0.5) * 1.1 * min(hw, 0.003) : 0.0), 0.0) + vec3(tip.x, 0.0, tip.z) * (t * t);
    #else
    gP = base + across * (position.x * hw * wf) + vec3(0.0, h * t * (1.0 - 0.4 * bend * t), 0.0) + tip * (t * t);
    #endif
    // the normal: mostly the ground's, a little of the face and rounded across the blade, so that the blades are lit
    // as the ground they cover is and read by their colour and their edges, not as dark cards
    gN = normalize(vec3(0.0, 1.0, 0.0) + face * 0.35 + across * (position.x * 0.3));
    // its colour: the ground's grass in its variety's tint, a little of its own, darker at the root, the tips paler in
    // the dry season; new growth fresh and light; a head its own colour, paler when dry
    vec3 green = grassGreen(pch, lawn ? max(lush, 0.85) : lush) * (lawn ? 1.0 : f.b) * KB.rgb;
    if (young) green = grassGreen(pch, 1.0) * vec3(1.15, 1.22, 0.8) * (lawn ? 1.0 : f.b);
    green *= 0.8 + 0.4 * s1;
    if (!young) green = mix(green, vec3(0.25, 0.2, 0.07) * (lawn ? 1.0 : f.b), (mown ? 0.5 * smoothstep(0.965, 0.98, s3) * smoothstep(5.0, 1.5, d3) : (lawn ? 0.12 : 0.3 + 0.45 * dry) * smoothstep(0.82, 1.0, s2)));
    vGCol = green * mix(0.72, 1.3, t) * mix(vec3(1.0), vec3(1.2, 1.1, 0.72), (young ? 0.0 : 0.2 + 0.5 * dry) * t * t);
    if (head && (slot >= 2 || plume && slot >= 1)) vGCol = mix(KC.rgb, vec3(0.42, 0.36, 0.24), 0.35 * dry) * (0.85 + 0.3 * s1);
    // withered: from the tip down, to the ground's straw (grassGlsl.ts grassStraw)
    if (wi > 0.0) vGCol = mix(vGCol, vec3(0.36, 0.29, 0.125) * (0.75 + 0.5 * s2) * mix(0.72, 1.2, t), smoothstep(0.0, 0.75, wi + 0.3 * wi * (t - 0.5)));
    #ifdef GRASS_MOWN
    // (deep between them it is dark; vGT over 1 marks the cut, its frayed edge paler: the fragment's)
    vGCol *= mix(0.53, 1.06, smoothstep(0.0, 0.8, t));
    // (a fold down the middle: one half catches a little more light than the other; the cut too fine to tell from 4 m)
    vGCol *= 1.0 + 0.13 * position.x * (s1 < 0.5 ? 1.0 : -1.0);
    if (cut && slot == 2) vGT = 1.0 + 0.25 * smoothstep(5.0, 2.0, d3);
    #endif
    vGCol *= mowShade;
    vGCol *= mix(vec3(1.0), vec3(0.62, 0.56, 0.42), worn);
  }`;

function lightsWithSunCapture(): string {
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (!chunk.includes(call)) throw new Error('grass: three\'s light loop changed');
  return 'vec3 gSun = vec3(0.0); vec3 gSunDir = vec3(0.0, 1.0, 0.0);\n' + chunk.split(call).join(`gSun = directLight.color; gSunDir = directLight.direction;\n${call}`);
}

/** canopy: Quality.grassCanopy (the blades lit as the grass layer they stand in is beyond them: grassGlsl.ts); press:
 *  the vehicles' press map (Quality.grassPress; grassPress.ts), null for none */
function bladeMaterial(common: Record<string, { value: unknown }>, shared: SharedUniforms, canopy: number, press: GrassPress | null, edged: boolean, mown: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  if (press) mat.defines = { GRASS_PRESS: 1 };
  if (edged) mat.defines = { ...mat.defines, GRASS_EDGE: 1 };
  if (mown) mat.defines = { ...mat.defines, GRASS_MOWN: 1 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common, grassDry, turfU, streetLightUniforms(shared), { uNight: shared.uNight, uHaze: shared.uHaze, uGrass: shared.uGrass }, grassWind, grassWearUniforms, press?.u ?? {}, RIVER_CUT_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${BLADE_PARS}`)
      .replace('#include <beginnormal_vertex>', 'grassBlade();\nvec3 objectNormal = gN;')
      .replace('#include <begin_vertex>', 'vec3 transformed = gP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #ifdef GRASS_MOWN
        // the depth they leave is a level one 3 mm over the ground: the ambient occlusion works from depth alone, and to
        // it a turf of 3 cm blades was all crevices (half the light of the same ground without them, and on Ultra 4 ms more
        // for the pass, its samples scattered). The order among them is kept by the last half per cent of their height; the
        // 3 mm keep the ground from coming through (its height as they read it is true to a millimetre or two). What stands
        // on the turf hides the few blades just in front of its foot
        float mE = vGW.y - gBase - 0.003, mH = cameraPosition.y - gBase - 0.003;
        if (mE > 0.0 && mH > mE) {
          vec4 mQ = projectionMatrix * viewMatrix * vec4(mix(cameraPosition, vGW, 1.0 + 0.995 * min(mE / (mH - mE), 0.5)), 1.0);
          gl_Position.z = mQ.z / mQ.w * gl_Position.w;
        }
        #endif
        if (gGone) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vGCol; varying vec3 vGW; varying float vGT; varying vec2 vGP; uniform float uNight;
        ${PLUME_GLSL}
        ${HAZE_PARS}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vGCol * grassPlume(vGP);\n#ifdef GRASS_MOWN\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.5, 1.32, 1.5) + vec3(0.03, 0.028, 0.012), 0.75 * smoothstep(1.1, 1.17, vGT));\n#endif')
      // (the blade faces the camera, so its normal is used as it is: no flip for the back face)
      .replace('#include <normal_fragment_begin>', `float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
        vec3 normal = normalize(vNormal);
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_fragment_begin>', lightsWithSunCapture())
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { // sunlight through the thin blades, towards the camera: most at the tips
          float thr = pow(clamp(dot(-normalize(vViewPosition), gSunDir), 0.0, 1.0), 3.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * gSun * RECIPROCAL_PI * thr * (0.3 + 1.2 * min(vGT, 1.0));
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vGW));`)
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, 'vGW'));
    // (their normals are mostly the ground's, so they would take its sheen too: lit as the grass beyond them is)
    if (canopy > 0) {
      sh.fragmentShader = grassCanopyLight(sh.fragmentShader.replace('#include <common>', `#include <common>
        ${GRASS_GLSL}
        ${GRASS_CANOPY_GLSL}`).replace('#include <color_fragment>', '#include <color_fragment>\ngrsCanopy = 1.0;'));
    }
  };
  mat.customProgramCacheKey = () => `grass-blade${canopy > 0 ? '-gc' : ''}${press ? '-gp' : ''}`;
  mat.name = 'grass-blade';
  return mat;
}

/** The mown blades by day: their light, the sun's shadow with it, at the blades' corners. A turf of 3 cm blades is
 *  a million triangles of a few pixels, and three's whole lighting on each pixel of them was 3.4 of the 3.9 ms they cost
 *  looking down at them (High, 1080p); a blade is far smaller than anything the light does. The same light as
 *  bladeMaterial's: the sun by the canopy's shape and through the blade, the sky's from the environment and the
 *  hemisphere, the haze; without the faint sheen. At night (the street lamps, the local lights) bladeMaterial's own */
const DAY_PARS = /* glsl */ `
  #ifdef USE_ENVMAP
    #define ENVMAP_TYPE_CUBE_UV
    #define CUBEUV_H float(textureSize(envMap, 0).y)
    #define CUBEUV_MAX_MIP (log2(CUBEUV_H) - 2.0)
    #define CUBEUV_TEXEL_HEIGHT (1.0 / CUBEUV_H)
    #define CUBEUV_TEXEL_WIDTH (1.0 / float(textureSize(envMap, 0).x))
  #endif
  #include <envmap_common_pars_fragment>
  #include <cube_uv_reflection_fragment>
  #include <lights_pars_begin>
  SHADOW_PARS
  uniform float uHaze;
  varying vec4 vGLit;   // the light on it, over pi: its colour takes it whole; the haze before it (a)
  void grassDayLight(vec3 wp, vec3 n, vec3 vp) {
    vec3 v = normalize(vp), sky = ambientLightColor;
    #if NUM_HEMI_LIGHTS > 0
      sky += getHemisphereLightIrradiance(hemisphereLights[0], n);
    #endif
    #ifdef USE_ENVMAP
      sky += PI * envMapIntensity * textureCubeUV(envMap, envMapRotation * normalize(gN), 1.0).rgb;
    #endif
    vec3 l = sunLights[0].direction;
    float w = max(dot(n, l), 0.0);
    #ifdef GRASS_CANOPY
      w *= grassSunShape(normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), l, v);
    #endif
    float thr = clamp(dot(-v, l), 0.0, 1.0);
    w += thr * thr * thr * (0.3 + 1.2 * min(vGT, 1.0));
    #if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
      if (receiveShadow) w *= getSunShadow(sunShadowMap[0], sunLightShadows[0], 0);
    #endif
    vGLit.rgb = (sky + sunLights[0].color * w) * RECIPROCAL_PI;
    vGLit.a = clamp(1.0 - exp(-pow(length(wp - cameraPosition) / uHaze, 1.3)), 0.0, 0.9);
  }`;
/** a plume's spikelets (Mission grass's heads): chevrons up the spindle, darker between them and at its edges, gone to
 *  their mean where they are under a pixel (vGP, the vertex shader's). Arithmetic on a plume's pixels alone */
const PLUME_GLSL = /* glsl */ `
  float grassPlume(vec2 p) {
    if (p.x < 0.0) return 1.0;
    float a = p.x * 26.0 - abs(p.y) * 1.6;
    float s = smoothstep(0.2, 0.9, abs(fract(a) - 0.5) * 2.0);
    s = mix(s, 0.5, clamp(fwidth(a) * 1.5 - 0.5, 0.0, 1.0));
    // (the spikelets' hairs paler at its edges, the axis a little darker; more so towards the tip)
    return (0.86 + 0.24 * s) * (0.9 + 0.22 * p.y * p.y) * (0.92 + 0.14 * p.x);
  }`;
const DAY_FRAG = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  varying vec3 vGCol; varying float vGT; varying vec4 vGLit; varying vec2 vGP;
  ${PLUME_GLSL}
  void main() {
    vec3 c = mix(vGCol, vGCol * vec3(1.5, 1.32, 1.5) + vec3(0.03, 0.028, 0.012), 0.75 * smoothstep(1.1, 1.17, vGT)) * grassPlume(vGP);
    gl_FragColor = vec4(c * vGLit.rgb, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #ifdef USE_FOG
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, vGLit.a);
    #endif
  }`;
/** `full`: the ring's bladeMaterial. Only where the sun is the lit presets' (NUM_SUN_LIGHTS: three's SunLight) */
function mownDayMaterial(full: THREE.MeshStandardMaterial, canopy: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  mat.defines = { ...full.defines, ...(canopy > 0 ? { GRASS_CANOPY: 1 } : {}) };
  mat.onBeforeCompile = (sh, rd) => {
    full.onBeforeCompile(sh, rd);
    // (three's shadow lookup for a pixel, at the corner: its varyings are the vertex shader's own already, and the turn of
    // its samples goes by the place in the world)
    const shadow = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/varying vec[34] vSunShadowWorld\w+;/g, '').replace(/gl_FragCoord\.xy/g, '(vGW.xz * 1000.0)');
    sh.vertexShader = sh.vertexShader.replace('void main() {', () => `${canopy > 0 ? GRASS_CANOPY_GLSL : ''}${DAY_PARS.replace('SHADOW_PARS', () => shadow)}\nvoid main() {`)
      .replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>\n\tvGLit = vec4(0.0);\n\tif (!gGone) grassDayLight(vGW, normalize(vNormal), -mvPosition.xyz);');
    sh.fragmentShader = DAY_FRAG;
  };
  mat.customProgramCacheKey = () => `${full.customProgramCacheKey()}-day`;
  mat.name = 'grass-blade-day';
  return mat;
}

/** a tile made by the grass worker (src/grass/blades.ts) as a ring's geometry: one draw over the tiles the worker lists
 *  (aTile, an instance each) */
function tileGeometry(t: BladeTile, cap: number): THREE.InstancedBufferGeometry {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(t.pos, 3));
  geo.setAttribute('aBlade', new THREE.BufferAttribute(t.blade, 4));
  // (never read: the normal is the vertex shader's; without one three would compile the material flat-shaded)
  geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(t.pos.length), 3, true));
  const tiles = new THREE.InstancedBufferAttribute(new Uint16Array(Math.max(1, cap) * 2), 2);
  tiles.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aTile', tiles);
  geo.setIndex(new THREE.BufferAttribute(t.index, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  geo.instanceCount = 0;
  return geo;
}

/** the first ring's reach (m); each further ring reaches twice as far */
const D0 = 2;
/** candidates a tile is made with, about (its size the power of two nearest that at the ring's density): small tiles
 *  hug the view and the grass; large ones are fewer instances */
const PER_TILE = 400;
/** the most layers of mown blades over the ground from the eye, by the preset's blades (1.2 on High, 1.7 on Ultra) */
const mownCover = (n: number): number => n / 13000;
/** the new growth's reach (m): its blades are a few centimetres tall, gone in the grass beyond */
const YOUNG_REACH = 5;
/** tufts (three blades on one foot) in the rings from this far (m): they cover the ground less than three blades
 *  apart, which shows as a lighter ring nearer than this; beyond it a blade is a few pixels tall */
const TUFT_FROM = 8;
/** the culling's frustum padded by this much (degrees): the worker's lists are a frame old */
const PAD_DEG = 14;
/** most plants a kind and model a frame */
const PLANT_CAP = 2048;
/** the most the patches within reach ask is taken again when the camera has moved this far (m) */
const NEAR_STEP = 32;

/** a ring as planned: its distances (m), its tile (m) and shape, half its square (m), the blades a m² it is made for
 *  and its candidates a side a tile, the new growth's */
interface RingPlan { from: number; to: number; tile: number; shape: BladeShape; half: number; dens: number; n: number; young: boolean; mown: boolean }

/** A part of a ring: one draw over the tiles of it the worker lists at least `from` m from the camera, thinned for that
 *  distance (a ring's square reaches well past its own distance at its corners) */
interface RingPart {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  tiles: THREE.InstancedBufferAttribute;
  from: number;
  /** its tiles are over ground under trees only (the forest floor: fewer of their candidates drawn, none past
   *  UNDER_TREES_REACH) */
  thin: boolean;
}

/** A ring of tiles round the camera: three parts by distance, each on open ground and under trees, one material and one
 *  tile geometry between them. */
interface Ring {
  plan: RingPlan;
  parts: RingPart[];
  mat: THREE.MeshStandardMaterial;
  /** a mown ring's by day (mownDayMaterial), null with no lit sun */
  day: THREE.MeshStandardMaterial | null;
  /** its tiles' candidates, and the indices each takes */
  count: number; per: number;
  grid: THREE.Vector4; tileU: THREE.Vector4; fld: THREE.Vector4; fldF: THREE.Vector4; hole: THREE.Vector4;
  /** its square's west and north corner (world x, z) as the worker's list has it */
  x0: number; z0: number;
  /** the ring within (its index; -1 none) */
  inner: number;
}

/** outlines (local m) as triangles on the ground (world x, 0, z) and each corner's value, its ring's (wasm/accra-ground
 *  turf.rs ring_tris) */
type Tris = { pos: Float32Array<ArrayBuffer>; slot: Float32Array<ArrayBuffer>; box: Float32Array<ArrayBuffer> };
/** the mown rings' densities, one a ring (plan) */
const MOWN_OUT = new Float64Array(32);
function trisOf(rings: readonly (readonly (readonly [number, number])[])[], val: readonly number[]): Tris {
  const { pts, start } = ringsFlat(rings as readonly (readonly [number, number][])[]);
  const t = groundApi().ring_tris_ground(pts, start, Float32Array.from(val)) as Float32Array<ArrayBuffer>, n = (t.length - 4) / 4;
  return { pos: t.subarray(0, n * 3), slot: t.subarray(n * 3, n * 4), box: t.subarray(n * 4) };
}

/** how much a far blade grows at d (m) from the eye so that it stands MIN_PX pixels tall (on average: a quarter of a
 *  metre times the height), px being metres a pixel covers at a metre; the density over this, so the cover holds */
function grow(d: number, px: number, height: number): number {
  return Math.min(FAR_GROW, Math.max(1, (MIN_PX * d * px) / (0.25 * height)));
}

/** how far mown blades stand (m): where one h tall, seen level, is three pixels; the ground's grass carries on from there */
const mownReach = (h: number): number => (1.06 * h) / (3 * PX_1080);

/** A field: the ground round the camera and what lies on it, as the blades read it (the near one fine, the far one
 *  coarse): its three passes' targets and materials, where it was drawn, whether it is due again. */
class GrassField {
  readonly ground: THREE.WebGLRenderTarget;
  readonly on: THREE.WebGLRenderTarget;
  readonly field: THREE.WebGLRenderTarget;
  readonly groundMat: THREE.ShaderMaterial;
  readonly fieldMat: THREE.ShaderMaterial;
  /** its west and north edges (world x, z), its size (m), its base height */
  readonly fld = new THREE.Vector4();
  /** where it was drawn (world x, its base height, z) */
  readonly fc = new THREE.Vector3(NaN, 0, NaN);
  readonly cam = new THREE.OrthographicCamera();
  dirty = true;
  dirtyAt = 0;
  lastField = -1e9;
  /** the classes texture it was drawn with */
  cls: unknown = null;
  /** what it holds out (a bit a Kind: what lies on the ground, what stands on it, the buildings) */
  kinds = 7;
  /** begun and to be finished next frame (GrassBlades.finishField), round `next` (world x, base height, z) */
  pending = false;
  readonly next = new THREE.Vector3();
  /** which patch each texel is in (pass 4), made with the first patch that has settings of its own */
  slot: THREE.WebGLRenderTarget | null = null;
  /** its slots as its ground and field passes read them */
  private readonly slotU = { value: NO_SLOT as THREE.Texture };

  /** F: its half-size (m); N: texels a side; sub: samples of what lies on the ground across a texel; above, range:
   *  where the camera that looks down on what lies on the ground stands over the base, and how far it sees (m) */
  constructor(readonly F: number, readonly N: number, readonly sub: number, readonly above: number, readonly range: number, readonly margin: number,
    terrain: TerrainRenderer, shared: SharedUniforms, name: string, grows: { value: number[] }, patchU: Record<'uGPatch' | 'uGPT', { value: unknown }>) {
    const M = N * sub;
    const rt = (n: number, o2: THREE.RenderTargetOptions) => new THREE.WebGLRenderTarget(n, n, { generateMipmaps: false, ...o2 });
    this.ground = rt(N, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.field = rt(N, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const depth = new THREE.DepthTexture(M, M);
    depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.on = rt(M, { type: THREE.UnsignedByteType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthBuffer: true, depthTexture: depth });
    this.field.texture.name = name;
    const t = terrain.u, fld = { value: this.fld };
    this.groundMat = new THREE.ShaderMaterial({
      name: 'grass-ground',
      // (SEA_BED: the terrain's height code asks for it. The surf's bed lies under water, where no blade grows: never on)
      defines: { GRADE_N: terrain.gradeN, SCULPT: terrain.u.uSculpt.value ? 1 : 0, SAND_MAP: terrain.sandMapOn ? 1 : 0, SEA_BED: 0 },
      uniforms: {
        uHD: t.uHD, uHR: t.uHR, uDRect: t.uDRect, uRRect: t.uRRect, uDB: t.uDB, uHQ: t.uHQ, uExag: t.uExag,
        uCoast: t.uCoast, uCoastR: t.uCoastR, uCoastB: t.uCoastB, uCoastBand: t.uCoastBand, uCoastW: t.uCoastW, uGrade: t.uGrade, uGrQ: t.uGrQ, uGrR: t.uGrR, uGrO: t.uGrO, uGrX: t.uGrX,
        uCls: t.uCls, uClsOn: t.uClsOn, uMacC: t.uMacC, uMacG: t.uMacG, uMacGOn: t.uMacGOn, uMacSat: t.uMacSat, uMacWarm: t.uMacWarm,
        uGrass: shared.uGrass, uFld: fld, uSculpt: t.uSculpt, uScQ: t.uScQ, uScG: t.uScG, uBed: t.uBed, uBedQ: t.uBedQ, uBedT: t.uBedT, uGrows: grows,
        ...patchU, ...turfU, ...(terrain.sandKinds ? sandU : null), uGSlotHere: this.slotU,
      },
      vertexShader: QUAD_VERT, fragmentShader: GROUND_FRAG, depthTest: false, depthWrite: false,
    });
    // (the editor's sculpting compiles in and out of it with the terrain's: TerrainRenderer.setSculpt)
    terrain.sculptMaterials.push(this.groundMat);
    // (and the sand patches: TerrainRenderer.setSandMap)
    if (terrain.sandKinds) terrain.sandMaterials.push(this.groundMat);
    this.fieldMat = new THREE.ShaderMaterial({
      name: 'grass-field', defines: { SUB: sub },
      uniforms: { uGround: { value: this.ground.texture }, uOn: { value: this.on.texture }, uOnD: { value: depth }, uFld: fld, uOnY: { value: new THREE.Vector2() },
        ...patchU, ...turfU, uCls: t.uCls, uGSlotHere: this.slotU },
      vertexShader: QUAD_VERT, fragmentShader: FIELD_FRAG, depthTest: false, depthWrite: false,
    });
  }

  /** due again: the camera has left its middle, or the city under it changed a while ago */
  due(x: number, z: number, now: number): boolean {
    const away = Math.max(Math.abs(x - this.fc.x), Math.abs(z - this.fc.z));
    return !(away < this.margin * 0.8) || (this.dirty && now - this.dirtyAt > 150 && now - this.lastField > DIRTY_MS);
  }

  /** whether a mesh with this bounding sphere centre (world x, z) and radius is over it */
  over(x: number, z: number, r: number): boolean {
    return Math.max(Math.abs(x - this.fc.x), Math.abs(z - this.fc.z)) <= this.F + r;
  }

  /** its patch slots' target (once: pass 0 draws the patches' outlines into it; its ground pass reads it) */
  makeSlot(): void {
    if (this.slot) return;
    this.slot = new THREE.WebGLRenderTarget(this.N, this.N, { type: THREE.UnsignedByteType, format: THREE.RedFormat, minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    this.slotU.value = this.slot.texture;
  }

  get gpuBytes(): number { return this.N * this.N * (8 + 8 + this.sub * this.sub * (2 + 4) + (this.slot ? 1 : 0)); }

  dispose(): void {
    for (const t of [this.ground, this.on, this.field, this.slot]) t?.dispose();
    for (const m of [this.groundMat, this.fieldMat]) m.dispose();
  }
}

export class GrassBlades {
  /** programs warmed and the field drawn once: the blades draw from now on */
  ready = false;
  /** what the picker must leave out */
  readonly root = new THREE.Group();
  private readonly rings: Ring[] = [];
  private sharp = false;
  /** the near field (fine, round the camera while it is near the ground) and the far one (coarse, to the reach) */
  private readonly near: GrassField;
  /** the fields there are: the near one, and the far one where the blades reach past it */
  private readonly fields: readonly GrassField[];
  private readonly far: GrassField | null;
  private readonly onPlain: THREE.ShaderMaterial;
  private readonly onLawn: THREE.ShaderMaterial;
  private readonly onTurf: THREE.ShaderMaterial;
  /** what stands on the ground and the buildings: the plain program, their own windows (STAND_ABOVE, BUILD_ABOVE) */
  private readonly onStand: THREE.ShaderMaterial;
  private readonly onBuild: THREE.ShaderMaterial;
  /** the vehicles' press map (Quality.grassPress; grassPress.ts), null for none */
  private readonly press: GrassPress | null;
  /** the groups watched for meshes coming and going within them, by what their meshes are to the field */
  private readonly watched = new Map<THREE.Object3D, Kind>();
  /** the instanced meshes stood in for, and their stand-ins: their instances can change in place */
  private readonly inst = new Map<THREE.InstancedMesh, THREE.InstancedMesh>();
  private tick = 0;
  private readonly quad: THREE.Mesh;
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  /** the stand-ins for what lies on the ground, by the city's mesh they stand in for, in a scene of their own */
  private readonly onScene = new THREE.Scene();
  private readonly standIns = new Map<THREE.Object3D, THREE.Mesh>();
  /** the patches with settings or a ground cover of their own (a slot each, from 1), their table (a row a slot, row 0
   *  All grass's, ROAD_ROW the roads' grass's), and their outlines triangulated (pass 0), in a scene of their own */
  private patches: GrassPatchIn[] = [];
  private readonly table = new THREE.DataTexture(new Float32Array(PATCH_TEX_W * 4 * (ROAD_ROW + 1)), PATCH_TEX_W, ROAD_ROW + 1, THREE.RGBAFormat, THREE.FloatType);
  private readonly patchScene = new THREE.Scene();
  private readonly patchMat = new THREE.ShaderMaterial({ name: 'grass-patch', uniforms: { uFld: { value: new THREE.Vector4() } }, vertexShader: PATCH_VERT,
    fragmentShader: PATCH_FRAG, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  private patchMesh: THREE.Mesh | null = null;
  /** the medians' mask (grassGlsl.ts turfMask) and its program */
  private turfTarget: THREE.WebGLRenderTarget | null = null;
  private readonly turfMat = new THREE.ShaderMaterial({ name: 'grass-turf', uniforms: { uRect: { value: new THREE.Vector4() } }, vertexShader: TURF_VERT,
    fragmentShader: TURF_FRAG, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  /** what the outlines were made from (their shapes and covers), and the patches with a cover of their own sent to the
   *  worker as grass (their ids) */
  private patchKey = '';
  /** each outline's triangles (x, 0, z) and the mesh the worker has of it, by its nodes: an outline dragged is made again,
   *  the others are as they were */
  private readonly outlined = new Map<string, { pos: Float32Array<ArrayBuffer>; sent: number }>();
  /** the roads' grass's own settings (null: All grass's), hidden */
  private road: { rec: GrassRec | null; hidden: boolean } = { rec: null, hidden: false };
  /** the fields' slot targets made and pass 0 compiled */
  private slotsReady = false;
  /** the classes were sent (a "grows on" change goes to the worker from then on) */
  private classesIn = false;
  /** what grows on which ground, a weight a class (the ground and slot passes' uGrows), and the culling's mask sent */
  private readonly grows = { value: new Array(10).fill(0) as number[] };
  private growsSent = '';
  /** the fields that are not mown as last sent to the worker */
  private fieldsSent = '';
  /** the share of a ring's candidates its tiles under trees draw (settings.ts thinShare), and how far they reach (m;
   *  settings.ts UNDER_TREES_REACH, a field so the profilers can switch it) */
  private thin = 1;
  underReach = UNDER_TREES_REACH;
  /** new growth under trees (none: Kobina's "Cut further"; a field so the profilers can switch it) */
  youngUnderTrees = false;
  /** the most any patch or All grass asks: blades a m², the cover over a blade's size, height, new growth (the rings
   *  are made for it, and drawn to it before a blade's patch is known) */
  /** the mown patches' shortest and tallest cut (m; 0: none) */
  private mow = { lo: 0, hi: 0 };
  private bound = { density: 0, cov: 0, height: 1, young: 0 };
  /** the same over the rows within reach of the camera (update: where it was taken, local m): one short patch across
   *  the city made every ring there draw ten times the blades it needed, culled one by one in the vertex shader (Awudome
   *  from 25 m up: 6.9 M triangles, ~7 ms a frame, 21 Dec 2026) */
  private nearB = { density: 0, cov: 0, height: 1, young: 0 };
  /** the rings' bands for the shares a frame (wasm/accra-ground turf.rs grass_shares): four numbers a band (its near
   *  edge, kind, the ring's blades a m², its half size), each part's band, what the frame gives, the shares; made again
   *  with the rings */
  private bands = new Float64Array(0);
  private bandOf = new Int32Array(0);
  private shareIn = new Float64Array(11);
  private shares = new Float64Array(0);
  private bandsFor: Ring[] | null = null;
  private bandsN = -1;
  private readonly nearAt = new THREE.Vector2(NaN, NaN);
  /** the patches' table's rows that grow grass, and each one's box (local m; GrassBlades.fillTable) */
  private rows = new Uint32Array(1);
  private boxes = new Float32Array([-Infinity, -Infinity, Infinity, Infinity]);
  private readonly u = { uGField: { value: null as THREE.Texture | null }, uGFieldF: { value: null as THREE.Texture | null }, uGNear: { value: 1 }, uGLod: { value: new THREE.Vector4() }, uGCov: { value: 10 }, uGNoise: { value: null as THREE.Texture | null }, uGOpt: { value: new THREE.Vector4() }, uGHMid: { value: 0.3 },
    uGKA: { value: GRASS_KINDS.map(() => new THREE.Vector4()) }, uGKB: { value: GRASS_KINDS.map(() => new THREE.Vector4()) },
    uGKC: { value: GRASS_KINDS.map(() => new THREE.Vector4()) }, uGKD: { value: GRASS_KINDS.map(() => new THREE.Vector4()) },
    uGPatch: { value: 0 }, uGSlot: { value: NO_SLOT as THREE.Texture }, uGSlotF: { value: NO_SLOT as THREE.Texture }, uGPT: { value: this.table as THREE.Texture },
    uGBound: { value: new THREE.Vector4() }, uGMow: { value: new THREE.Vector2() }, uGRoad: { value: 0 }, uGPlume: { value: 0 } };
  /** how far the blades reach now (m), and the preset's cap (the field is made for it) */
  private R: number;
  private readonly Rmax: number;
  /** the settings (src/grass/settings.ts), and the blades as this preset draws them */
  private rec: GrassRec;
  private b = { density: 0, reach: 0, cover: 0, cov: 0 };
  /** a frame's lists asked of the worker and not yet back, the last that came, the rings they were for */
  private asking = false;
  /** what the last lists were asked with: the camera and its view (cam, vp), how much the worker had been told, and
   *  whether the settings or the rings have changed since (`stale`): all as they were, the lists are too */
  private readonly cam = new Float32Array(8);
  private readonly view = new Float32Array(16);
  private toldAt = -1;
  private stale = true;
  private ringsAsked: Float32Array = new Float32Array(0);
  private kindsAsked: Float32Array = new Float32Array(0);
  private lists: Awaited<ReturnType<typeof grassFrame>> = null;
  private listsKey = '';
  /** the height the rings' draws stand on (the field's base when the lists came) */
  private listsY = NaN;
  /** the culling's camera (padded) and its matrix */
  private readonly cullCam = new THREE.PerspectiveCamera();
  private readonly vp = new THREE.Matrix4();
  /** the part of the picture the open air shows in, from indoors (src/render/mainCull.ts outlook) */
  private readonly out = new Float32Array(4);
  /** the meshes sent to the worker for their grass, by id */
  private readonly sent = new Map<THREE.Object3D, number>();
  private nextMesh = 1;
  /** the rings' plan they were last made for, and a making under way */
  private ringKey = '';
  private making: Promise<void> | null = null;
  private remake = false;
  /** the game's own season (?season=wet|dry), for when the settings have none */
  private readonly season0: number;
  /** the plants and flowers in the grass (Quality.grassPlants; src/render/grassPlants.ts), made in warm() */
  private plants: GrassPlants | null = null;
  /** the rings' blade geometry (bytes; shared by each ring's quarters) */
  private geoBytes = 0;
  private active = false;
  private enabled = true;
  private readonly clear = new THREE.Color();
  private readonly st = { fields: 0, fieldMs: 0, fieldMsMax: 0, standIns: 0, drawn: 0 };
  /** something on the ground or standing on it came or went (in the scene, or in a group of it that is watched): its
   *  stand-ins follow, and the field is drawn again if it was within it */
  private readonly onChild = (e: { type: string; child: THREE.Object3D }) => {
    const c = e.child, kind = kindOf(c.name, this.o.q.grassStand);
    if (kind < 0) return;
    this.came(c, e.type === 'childadded', kind as Kind);
  };
  private readonly onSub = (e: { type: string; target: unknown; child: THREE.Object3D }) => {
    const kind = this.watched.get(e.target as THREE.Object3D);
    if (kind !== undefined) this.came(e.child, e.type === 'childadded', kind);
  };
  private came(c: THREE.Object3D, added: boolean, kind: Kind): void {
    if (added) { this.stand(c, false, kind); this.watch(c, kind); } else { this.unstand(c); this.unwatch(c); }
    this.touched(c);
  }
  /** a group's meshes may come and go after it came (a layer's batches, a structure's parts): watched, and its groups */
  private watch(o: THREE.Object3D, kind: Kind): void {
    if ((o as THREE.Mesh).isMesh || this.watched.has(o)) return;
    this.watched.set(o, kind);
    o.addEventListener('childadded', this.onSub);
    o.addEventListener('childremoved', this.onSub);
    for (const c of o.children) this.watch(c, kind);
  }
  private unwatch(o: THREE.Object3D): void {
    if (!this.watched.delete(o)) return;
    o.removeEventListener('childadded', this.onSub);
    o.removeEventListener('childremoved', this.onSub);
    for (const c of o.children) this.unwatch(c);
  }

  /** something on the ground came, went or was first drawn: the field is drawn again if it was within it (null: both
   *  fields, wherever it is) */
  private touched(c: THREE.Object3D | null): void {
    if (!this.active) return;
    const sph = c && !(c as THREE.InstancedMesh).isInstancedMesh ? (c as THREE.Mesh).geometry?.boundingSphere : null;
    for (const f of this.fields) {
      if (c && sph && !f.over(c.position.x + sph.center.x, c.position.z + sph.center.z, sph.radius)) continue;
      f.dirty = true;
      f.dirtyAt ||= performance.now();
    }
  }

  constructor(private readonly o: GrassOptions) {
    const { q } = o;
    const R = this.Rmax = this.R = q.grassBladeR;
    // the near field (half-metre texels) for the blades within NEAR_R; the far one (coarser) to the reach
    const nF = Math.min(R, NEAR_R) + MARGIN;
    const patchU = { uGPatch: this.u.uGPatch, uGPT: this.u.uGPT };
    this.near = new GrassField(nF, Math.ceil((2 * nF) / TEXEL / 16) * 16, SUB, 60, 160, MARGIN, o.terrain, o.shared, 'grass-field', this.grows, patchU);
    if (R > NEAR_R) {
      const fF = R + FAR_MARGIN;
      this.far = new GrassField(fF, Math.min(FAR_N, Math.ceil((2 * fF) / 1.5 / 16) * 16), FAR_SUB, 250, 500, FAR_MARGIN, o.terrain, o.shared, 'grass-field-far', this.grows, patchU);
    } else this.far = null;
    this.fields = this.far ? [this.near, this.far] : [this.near];
    // (what stands on the ground and the buildings: the plain program with a window of their own)
    const onMat = (kind: 'plain' | 'lawn' | 'turf', above = ON_ABOVE) => new THREE.ShaderMaterial({
      name: kind === 'plain' ? 'grass-on' : `grass-on-${kind}`, defines: kind === 'lawn' ? { LAWN: 1 } : kind === 'turf' ? { TURF: 1 } : {}, side: THREE.DoubleSide,
      uniforms: { uGround: { value: this.near.ground.texture }, uFld: { value: this.near.fld }, uWin: { value: new THREE.Vector2(ON_BELOW, above) }, ...(kind === 'turf' ? turfMask : {}) },
      vertexShader: ON_VERT, fragmentShader: ON_FRAG,
    });
    this.onPlain = onMat('plain');
    this.onLawn = onMat('lawn');
    this.onTurf = onMat('turf');
    this.onStand = onMat('plain', STAND_ABOVE);
    this.onBuild = onMat('plain', BUILD_ABOVE);
    // what each field holds out (Quality.grassStand); the far field's blades are a few pixels tall: what stands on the
    // ground is too small to show in them there
    this.near.kinds = q.grassStand >= 2 ? 7 : q.grassStand >= 1 ? 3 : 1;
    if (this.far) this.far.kinds = q.grassStand >= 2 ? 5 : 1;
    // the vehicles' press map
    this.press = q.grassPress > 0 ? new GrassPress({ renderer: o.renderer, range: q.grassPress, life: o.life ?? (() => null), game: o.game ?? (() => 0), stands: o.stands }) : null;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.near.groundMat);
    this.quad.frustumCulled = false;
    this.u.uGField.value = this.near.field.texture;
    this.u.uGFieldF.value = (this.far ?? this.near).field.texture;
    this.onScene.matrixWorldAutoUpdate = false;
    this.table.magFilter = this.table.minFilter = THREE.NearestFilter;
    this.table.generateMipmaps = false;
    memory.add('grass', this.table.image.data!.byteLength);

    // the settings: the saved ones, or the defaults (src/grass/settings.ts); the rings are made from them in warm()
    this.season0 = o.shared.uGrass.value.y;
    this.rec = grassOf(o.settings);
    this.uniforms();
    // (the ground the blades stand on is shaded darker within their reach: terrain.ts, heroMaterial.ts' lawn)
    o.shared.uGrass.value.z = this.R;
    o.scene.add(this.root);
    for (const ch of o.scene.children) {
      const kind = kindOf(ch.name, q.grassStand);
      // (what stands on the ground and the buildings once drawn: a building chunk behind the camera has its index
      // buffer put up by its first draw, which the field is not to be)
      if (kind >= 0) { this.stand(ch, kind === 0, kind as Kind); this.watch(ch, kind as Kind); }
    }
    o.scene.addEventListener('childadded', this.onChild);
    o.scene.addEventListener('childremoved', this.onChild);
  }

  /** the settings now (the editor's Grass row) */
  get settings(): GrassRec { return this.rec; }

  /** new settings: the uniforms at once; the rings made again in the grass worker only when their plan changes (the
   *  density, the reach, the blades a pixel, the new growth), swapped in when they are made */
  set(rec: GrassRec): void {
    this.rec = rec;
    this.uniforms();
    this.plants?.set(rec);
    if (this.plants) this.plants.plumes = plumesOf(rec, this.o.q.grassPlumes);
    this.stale = true;
    if (this.ready && this.planKey() !== this.ringKey) void this.makeRings();
  }

  /** the settings as uniforms (capped by the preset), the varieties' table, the wind and the season; what grows on which
   *  ground; the patches' table and the bound over them */
  private uniforms(): void {
    const r = this.rec, u = this.u;
    this.b = bladesFor(r, this.o.q);
    const gw = growsWeights(r.grows);
    if (gw.some((w, i) => w !== this.grows.value[i])) {
      this.grows.value = gw;
      // (the fields are drawn again with them; the culling marks its grass again)
      for (const f of this.fields) { f.dirty = true; f.dirtyAt ||= performance.now(); }
      const m = growsMask(r.grows), f = fullMask(r.grows);
      if (this.classesIn && `${m},${f}` !== this.growsSent) { grassGrows(m, f); this.growsSent = `${m},${f}`; }
    }
    this.thin = thinShare(r.grows, r.season ?? this.season0);
    this.R = this.b.density > 0 ? Math.min(this.b.reach, (this.far ?? this.near).F - 4) : 0;
    u.uGLod.value.x = this.R;
    u.uGLod.value.y = this.b.density;
    u.uGCov.value = this.b.cov;
    if (this.enabled) this.o.shared.uGrass.value.z = this.R;
    u.uGHMid.value = meanHeight(r);
    u.uGOpt.value.set(r.height, r.bumpiness, r.young.on ? Math.min(r.young.density, this.o.q.grassBlades) : 0, YOUNG_REACH);
    const cum = sharesOf(r);
    GRASS_KINDS.forEach((k, i) => {
      u.uGKA.value[i].set(k.h[0], k.h[1], k.w, k.lean);
      u.uGKB.value[i].set(k.tint[0], k.tint[1], k.tint[2], k.head.p);
      const hc = new THREE.Color().setRGB(k.head.col[0], k.head.col[1], k.head.col[2], THREE.SRGBColorSpace);
      u.uGKC.value[i].set(hc.r, hc.g, hc.b, k.head.len);
      u.uGKD.value[i].set(k.head.w, k.tussock, k.stiff, cum[i]);
    });
    const g = this.o.shared.uGrass.value;
    g.w = r.wind;
    g.y = r.season ?? this.season0;
    this.fillTable();
  }

  /** a slot's row of the patches' table (src/grass/settings.ts PATCH_TEX_W): its settings as the preset draws them
   *  (All grass's reach and cover), none of it if hidden; its own ground cover (null: the ground's) */
  private slotRow(r0: GrassRec, hidden: boolean, out: Float32Array, row: number, cover: number | null = null, p0?: GrassPatchIn): void {
    const q = this.o.q, o = row * PATCH_TEX_W * 4, r = kempt(r0), look = witherOf(r0);
    const b = bladesFor({ ...r, reach: this.rec.reach, cover: this.rec.cover }, q);
    out.fill(0, o, o + PATCH_TEX_W * 4);
    out.set([hidden ? 0 : b.density, r.height, r.bumpiness, hidden || !r.young.on ? 0 : Math.min(r.young.density, q.grassBlades)], o);
    out.set([r.wind, r.season ?? this.season0, b.cov, cover ?? -1], o + 4);
    // (mown: one even turf, its varieties' mean tint, half way to the ground's own green under it, and width: wild grass's
    // six-metre stretches of one variety or another showed on it as a line)
    if (look.mow[0] > 0) {
      const all = r.kinds.reduce((a, c) => a + c, 0) || 1, mean = (f: (k: (typeof GRASS_KINDS)[number]) => number) => GRASS_KINDS.reduce((a, k, i) => a + f(k) * (r.kinds[i] ?? 0), 0) / all;
      out.set([...[0, 1, 2].map((c) => 0.5 + 0.5 * mean((k) => k.tint[c])), Math.min(0.0038, Math.max(0.0027, mean((k) => k.w)))], o + PATCH_CUM * 4);
    } else out.set(sharesOf(r), o + PATCH_CUM * 4);
    const p = r.plants, tot = p.mix.reduce((a, c) => a + c, 0) || 1;
    out.set(PLANT_KINDS.map((_k, i) => (hidden || !p.on ? 0 : (p.density * (p.mix[i] ?? 0)) / tot)), o + PATCH_PLANT * 4);
    out[o + PATCH_PLANT * 4 + PLANT_KINDS.length] = hidden ? 0 : plumesOf(r, q.grassPlumes);
    out[o + PATCH_FLOWER * 4] = p.flowers ? 1 : 0;
    out[o + PATCH_FLOWER * 4 + 1] = meanHeight(r);
    out.set(look.wilt, o + PATCH_FLOWER * 4 + 2);
    out.set(look.dry, o + PATCH_WITHER * 4);
    out.set(look.mow, o + (PATCH_WITHER + 1) * 4);
    if (p0 && look.mow[0] > 0) out.set(turfMiddle(p0, this.o.terrain.u.uDB.value.toArray()), o + (PATCH_WITHER + 2) * 4);
  }

  /** the patches' table (row 0 All grass's, a row a patch with settings of its own), and the bound over them: the most
   *  any asks (the rings are made for it, the worker places the plants for it) */
  private fillTable(): void {
    const data = this.table.image.data as Float32Array;
    this.slotRow(this.rec, false, data, 0);
    this.patches.forEach((p, i) => this.slotRow(p.rec, p.hidden, data, i + 1, p.hidden ? -2 : p.cover, p));
    this.slotRow(this.rec, true, data, ERASE_ROW, -2);
    const road = this.road.rec !== null || this.road.hidden;
    this.slotRow(this.road.rec ?? this.rec, this.road.hidden, data, ROAD_ROW);
    this.u.uGRoad.value = road ? 1 : 0;
    this.table.needsUpdate = true;
    const W = PATCH_TEX_W * 4, rows = [...Array(this.patches.length + 1).keys(), ...(road ? [ROAD_ROW] : [])];
    const most = Array.from(groundApi().rows_most(data, W, Uint32Array.from(rows), PATCH_PLANT * 4, PLANT_MODELS.length));
    // (Mission grass's heads stand only where a row's varieties could make Mission grass: its share starts at the least)
    if (this.plants) this.plants.plumeLeast = Math.min(0.999, groundApi().rows_least(data, W, Uint32Array.from(rows), PATCH_CUM * 4 + MISSION - 1));
    // (each row's box: All grass's and the roads' everywhere, a patch's round its outline)
    const { pts, start } = ringsFlat(this.patches.map((p) => p.ring)), inf = Infinity;
    const boxes = new Float32Array(rows.length * 4);
    boxes.set([-inf, -inf, inf, inf]);
    boxes.set(groundApi().ring_boxes(pts, start), 4);
    if (road) boxes.set([-inf, -inf, inf, inf], (rows.length - 1) * 4);
    this.rows = Uint32Array.from(rows);
    this.boxes = boxes;
    // the rings are made for the most any asks anywhere; each frame draws what those within reach ask (update, nearB)
    this.bound = this.boundOf(Infinity, 0, 0);
    this.nearAt.set(NaN, NaN);
    this.plants?.setMost(this.patches.length || road ? most : null);
    this.stale = true;
    const cut = this.o.q.grassMown > 0 ? this.patches.filter((p) => p.rec.mow.on && !p.hidden && p.cover > 0).map((p) => p.rec.mow.height) : [];
    this.mow.lo = cut.length ? Math.min(...cut) : 0;
    this.mow.hi = cut.length ? Math.max(...cut) : 0;
    this.u.uGMow.value.set(this.o.q.grassMown, mownCover(this.o.q.grassMown));
  }

  private byNight = false;
  /** the mown rings in their material for the hour (mownDayMaterial) */
  private dress(): void {
    this.byNight = this.o.shared.uNight.value > 0;
    for (const r of this.rings) if (r.day) for (const q of r.parts) q.mesh.material = this.byNight ? r.mat : r.day;
  }

  /** whether a patch has a sharp edge: the blades' shader takes in what reads it (GRASS_EDGE). Set before warm() from the
   *  saved patches, or at the first such edit in the editor (the blades' programs compile once then), and kept */
  set edged(on: boolean) {
    if (!on || this.sharp) return;
    this.sharp = true;
    for (const r of this.rings) for (const m of [r.mat, r.day]) if (m) { m.defines = { ...m.defines, GRASS_EDGE: 1 }; m.needsUpdate = true; }
  }

  /** the patches with settings or a ground cover of their own, or hidden (the editor's, or world.json's): a slot each,
   *  their table; their outlines triangulated for pass 0 and the fields drawn again when they change (the first time,
   *  the slot targets made and pass 0 compiled); those with a ground cover of their own go to the worker as grass */
  /** the most the rows within r m of (x, y) (local m) ask: blades a m², the cover over a blade's size, the tallest, new
   *  growth (wasm/accra-ground turf.rs turf_bound) */
  private boundOf(r: number, x: number, y: number): { density: number; cov: number; height: number; young: number } {
    const data = this.table.image.data as Float32Array;
    const [density, young, lo, hi] = groundApi().turf_bound(data, PATCH_TEX_W * 4, this.rows, this.boxes, x, y, r);
    const hMin = hi > 0 ? lo : this.rec.height, hMax = hi > 0 ? hi : this.rec.height, cover = Math.min(this.rec.cover, this.o.q.grassCover);
    return { density, cov: cover / (1.5 * 0.25 * hMin), height: hMax, young };
  }

  setPatches(list: GrassPatchIn[]): void {
    if (list.length > PATCH_CAP) console.warn(`grass: ${list.length} patches with settings of their own, ${PATCH_CAP} drawn`);
    this.patches = list.slice(0, PATCH_CAP);
    if (this.patches.some(sharpPatch)) this.edged = true;
    this.fillTable();
    const key = JSON.stringify(this.patches.map((p) => [p.ring, p.orig, p.cover, p.hidden, p.edge, p.rec.mow.on]));
    if (key !== this.patchKey) {
      this.patchKey = key;
      this.outlines();
      for (const f of this.fields) { f.pending = false; f.dirty = true; f.dirtyAt = 1; f.lastField = -1e9; }
    }
    if (this.patches.length && !this.slotsReady) void this.makeSlots();
    this.u.uGPatch.value = this.slotsReady && this.patches.length ? 1 : 0;
    if (this.ready && this.planKey() !== this.ringKey) void this.makeRings();
  }

  /** what grass is at world (x, z), as the fields have it (a texel read: the editor's click, never a frame): the roads'
   *  grass (or the made ground's), a lawn, other grass, none; null where no field reaches (the camera above the reach) */
  groundAt(x: number, z: number): 'road' | 'lawn' | 'grass' | 'none' | null {
    if (!this.active) return null;
    for (const f of this.fields) {
      if (!Number.isFinite(f.fc.x)) continue;
      const u = (x - f.fld.x) / f.fld.z, v = (z - f.fld.y) / f.fld.z;
      if (u <= 0 || v <= 0 || u >= 1 || v >= 1) continue;
      const px = new Uint16Array(4);
      this.o.renderer.readRenderTargetPixels(f.field, Math.floor(u * f.N), Math.floor(v * f.N), 1, 1, px);
      const a = THREE.DataUtils.fromHalfFloat(px[3]), g = THREE.DataUtils.fromHalfFloat(px[1]);
      return a > 3.5 ? 'road' : a > 1.5 ? 'lawn' : g > 0.02 ? 'grass' : 'none';
    }
    return null;
  }

  /** the roads' grass's own settings (null: All grass's), or hidden (the editor's Road grass row, world.json grassRoad) */
  setRoad(rec: GrassRec | null, hidden: boolean): void {
    this.road = { rec, hidden };
    this.fillTable();
    if (this.ready && this.planKey() !== this.ringKey) void this.makeRings();
  }

  /** the patches' outlines as one mesh of triangles, a slot each (pass 0); those with a ground cover of their own to the
   *  worker as grass (its culling's map), the ones sent before taken back */
  private outlines(): void {
    if (this.patchMesh) { this.patchScene.remove(this.patchMesh); this.patchMesh.geometry.dispose(); this.patchMesh = null; }
    // (where the patches were picked first, as none; their outlines now over them; triangles by wasm/accra-ground turf.rs)
    const before = trisOf(this.patches.map((p) => p.orig), this.patches.map(() => ERASE_ROW)), kept = new Set<string>();
    const all = this.patches.map((p, i) => {
      let key = p.ring.join(' ');
      while (kept.has(key)) key += '+';          // (two patches of one outline)
      kept.add(key);
      let o = this.outlined.get(key);
      if (!o) this.outlined.set(key, o = { pos: trisOf([p.ring], [i + 1]).pos, sent: 0 });
      const grows = p.cover > 0 && !p.hidden && o.pos.length > 0;
      if (grows && !o.sent) {
        o.sent = this.nextMesh++;
        grassMesh(o.sent, o.pos.slice(), null, new Uint8Array(o.pos.length / 3).fill(TURF_LAYER), null, IDENTITY, true);
      } else if (!grows && o.sent) { grassUnmesh(o.sent); o.sent = 0; }
      return o.pos;
    });
    for (const [key, o] of this.outlined) if (!kept.has(key)) { if (o.sent) grassUnmesh(o.sent); this.outlined.delete(key); }
    this.turfOutlines();
    // (the mown ones to the worker: the mown rings' tiles stand on them)
    const { pts, start } = ringsFlat(this.patches.filter((p) => p.rec.mow.on && !p.hidden).map((p) => p.ring)), mown = Float32Array.from(pts, (v, i) => (i & 1 ? -v : v));
    grassMownSet(mown, start);
    // (and the others: grass in their outlines whatever the ground under them, as the ground's classes are painted from
    // them (patchCells): full from 60% fullness, thin from 20%. Sent only when they changed)
    const wild = this.patches.filter((p) => !p.rec.mow.on && !p.hidden && p.ring.length >= 3 && p.cover >= 0.2);
    const wf = ringsFlat(wild.map((p) => p.ring)), wkey = `${wf.pts.join(',')}|${wild.map((p) => (p.cover >= 0.6 ? 2 : 1)).join('')}`;
    if (wkey !== this.fieldsSent) { this.fieldsSent = wkey; grassFieldSet(Float32Array.from(wf.pts, (v, i) => (i & 1 ? -v : v)), Uint32Array.from(wf.start), Uint8Array.from(wild, (p) => (p.cover >= 0.6 ? 2 : 1))); }
    const n = all.reduce((c, t) => c + t.length / 3, before.slot.length);
    if (!n) return;
    const pos = new Float32Array(n * 3), slot = new Float32Array(n);
    pos.set(before.pos);
    slot.set(before.slot);
    let o = before.slot.length;
    all.forEach((t, i) => { pos.set(t, o * 3); slot.fill(i + 1, o, o + t.length / 3); o += t.length / 3; });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
    this.patchMesh = new THREE.Mesh(g, this.patchMat);
    this.patchMesh.frustumCulled = false;
    this.patchScene.add(this.patchMesh);
  }

  /** the medians' mask (Kobina, 10 Nov 2026: the median's green strip to follow its outline): the medians edited, their
   *  outlines as picked as none and their outlines now over them as grass (none if hidden or empty), over their
   *  rectangle, drawn now; the roads' material and the field's road stand-ins read it (grassGlsl.ts turfMask) */
  private turfOutlines(): void {
    const roads = this.patches.filter((p) => p.road);
    if (!roads.length) { turfMask.uTurfMaskR.value.set(0, 0, 0, 0); return; }
    const { pos, slot: val, box } = trisOf([...roads.map((p) => p.orig), ...roads.map((p) => p.ring)], [...roads.map(() => 0), ...roads.map((p) => (p.hidden || p.cover <= 0 ? 0 : 1))]);
    const [x0, z0, x1, z1] = box;
    if (!pos.length) { turfMask.uTurfMaskR.value.set(0, 0, 0, 0); return; }
    const pad = 4, rect = new THREE.Vector4(x0 - pad, z0 - pad, x1 - x0 + 2 * pad, z1 - z0 + 2 * pad);
    if (!this.turfTarget) {
      this.turfTarget = new THREE.WebGLRenderTarget(TURF_N, TURF_N, { type: THREE.UnsignedByteType, format: THREE.RGFormat, minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
      memory.add('grass', TURF_N * TURF_N * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSlot', new THREE.BufferAttribute(val, 1));
    const mesh = new THREE.Mesh(g, this.turfMat);
    mesh.frustumCulled = false;
    (this.turfMat.uniforms.uRect.value as THREE.Vector4).copy(rect);
    const r = this.o.renderer, target = r.getRenderTarget(), alpha = r.getClearAlpha();
    r.getClearColor(this.clear);
    r.setRenderTarget(this.turfTarget);
    r.setClearColor(0x000000, 0);
    r.clear(true, false, false);
    r.render(mesh, this.quadCam);
    r.setRenderTarget(target);
    r.setClearColor(this.clear, alpha);
    g.dispose();
    turfMask.uTurfMask.value = this.turfTarget.texture;
    turfMask.uTurfMaskR.value.copy(rect);
    // (the fields are drawn again by the caller: their road stand-ins read it)
  }

  /** the fields' slot targets and pass 0's program, once (compiled for the targets it draws into) */
  private slotsMaking = false;
  private async makeSlots(): Promise<void> {
    if (this.slotsMaking) return;
    this.slotsMaking = true;
    const r = this.o.renderer, target = r.getRenderTarget();
    for (const f of this.fields) { f.makeSlot(); memory.add('grass', f.N * f.N); }
    const warm = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3))
      .setAttribute('aSlot', new THREE.Float32BufferAttribute(new Float32Array(3), 1)), this.patchMat);
    warm.frustumCulled = false;
    // (the target put back before the wait: a frame drawn during it went into the slots, read after as patch 44 and no
    // blades on any patch, one load in four where the compile ended between a field's two halves)
    r.setRenderTarget(this.near.slot);
    const made = r.compileAsync(warm, this.quadCam).catch(() => {});
    r.setRenderTarget(target);
    await made;
    warm.geometry.dispose();
    this.u.uGSlot.value = this.near.slot!.texture;
    this.u.uGSlotF.value = (this.far ?? this.near).slot!.texture;
    this.slotsReady = true;
    this.u.uGPatch.value = this.patches.length ? 1 : 0;
    for (const f of this.fields) { f.pending = false; f.dirty = true; f.dirtyAt = 1; f.lastField = -1e9; }
  }

  /** pass 0: the patches' outlines over the field (where it is being drawn: its fld) */
  private drawSlot(f: GrassField): void {
    if (!f.slot) return;
    const r = this.o.renderer, target = r.getRenderTarget(), alpha = r.getClearAlpha();
    r.getClearColor(this.clear);
    (this.patchMat.uniforms.uFld.value as THREE.Vector4).copy(f.fld);
    r.setRenderTarget(f.slot);
    r.setClearColor(0x000000, 0);
    r.clear(true, false, false);
    if (this.patchMesh) r.render(this.patchScene, this.quadCam);
    r.setRenderTarget(target);
    r.setClearColor(this.clear, alpha);
  }

  /** the rings: the first to D0, each further one twice as far, to the reach. Each is made for the most blades a m² it
   *  may need (the density, or what the blades a pixel allow at its near edge seen from straight above); seen lower it
   *  draws the first part of its tiles' list (update). Near, seven-vertex blades; to TUFT_FROM one triangle; beyond,
   *  tufts of three on one foot. And the new growth's ring round the camera */
  private plan(): RingPlan[] {
    const out: RingPlan[] = [];
    // (made for the most any patch or All grass asks)
    const b = this.bound;
    if (this.R <= 0) return out;
    const make = (from: number, to: number, shape: BladeShape, dens: number, young: boolean, mown = false) => {
      const per = shape === 'tuft' ? 3 : 1, V = { fine: 7, tri: 3, tuft: 5, cut: 4, cutfine: 6 }[shape];
      const cand = dens / per;
      let tile = 2 ** Math.min(4, Math.max(mown ? -1 : 0, Math.round(Math.log2(Math.sqrt(PER_TILE / Math.max(cand, 1e-3))))));
      while (tile > (mown ? 0.5 : 1) && cand * tile * tile * V > 60000) tile /= 2;
      const n = Math.max(1, Math.min(Math.floor(Math.sqrt(60000 / V)), Math.round(Math.sqrt(cand * tile * tile))));
      out.push({ from, to, tile, shape, half: Math.ceil((to + tile * 0.71) / tile) * tile, dens: (n * n * per) / (tile * tile), n, young, mown });
    };
    let from = 0, to = D0;
    if (b.density > 0) for (;;) {
      const d = Math.max(from, 0.5), dens = Math.min(b.density, b.cov / (d * PX_1080 * grow(d, PX_1080, b.height)));
      make(from, Math.min(to, this.R), from < D0 ? 'fine' : from < TUFT_FROM ? 'tri' : 'tuft', dens, false);
      if (to >= this.R) break;
      from = to; to *= 2;
    }
    const y = b.young;
    if (y > 0) make(0, YOUNG_REACH, 'tri', y, true);
    // the mown patches' own rings, to where their blades are too small to see: the most any height of the eye needs
    const { lo, hi } = this.mow;
    if (hi > 0) {
      const reach = Math.min(mownReach(hi), this.R), n = this.o.q.grassMown;
      // (every ring's density in one call: wasm/accra-ground turf.rs mown_rings)
      const k = groundApi().mown_rings(n, mownCover(n), lo, hi, reach, D0, PX_1080, MOWN_OUT);
      for (let i = 0, a = 0, z = D0; i < k; i++, a = z, z *= 2) {
        if (MOWN_OUT[i] > 0) make(a, Math.min(z, reach), a < D0 ? 'cutfine' : 'cut', MOWN_OUT[i], false, true);
      }
    }
    return out;
  }
  private planKey(): string { return JSON.stringify(this.plan()); }

  /** the rings made again from the plan: their tiles in the grass worker, then swapped for the old ones */
  private async makeRings(): Promise<void> {
    if (this.making) { this.remake = true; return this.making; }
    this.making = (async () => {
      do {
        this.remake = false;
        const plan = this.plan(), key = JSON.stringify(plan);
        const tiles = await grassTiles(plan.map((p, k) => ({ n: p.n, size: p.tile, shape: p.shape, seed: 0x9e3779b9 + k * 7919 + (p.young ? 31 : 0) })));
        if (this.remake) continue;
        const rings: Ring[] = [], sunLit = !!this.o.scene.getObjectByProperty('isSunLight', true);
        let bytes = 0, inner = -1, innerM = -1;
        plan.forEach((p, k) => {
          const W = Math.round((2 * p.half) / p.tile);
          const geo = tileGeometry(tiles[k], W * W);
          for (const a of [...Object.values(geo.attributes), geo.index!]) bytes += (a.array as ArrayLike<number> & { byteLength: number }).byteLength;
          const grid = new THREE.Vector4(p.tile, 0, 0, p.shape === 'tuft' ? 1 : 0), tileU = new THREE.Vector4(0, 0, 1 / p.dens, p.young ? 1 : 0);
          const fld = new THREE.Vector4(), fldF = new THREE.Vector4(), hole = new THREE.Vector4();
          const mat = bladeMaterial({ ...this.u, uGGrid: { value: grid }, uGHole: { value: hole }, uGTile: { value: tileU }, uGFld: { value: fld }, uGFldF: { value: fldF } }, this.o.shared, this.o.q.grass > 0 ? this.o.q.grassCanopy : 0, this.press, this.sharp, p.mown);
          const day = p.mown && sunLit ? mownDayMaterial(mat, this.o.q.grassCanopy) : null;
          // its parts: the inner half of its band, the outer half, and the corners past its own distance; each over open
          // ground and under trees (the worker's lists in that order)
          const froms = [p.from, p.from > 0 ? p.from * Math.SQRT2 : p.to / 2, p.to].flatMap((f) => [f, f]);
          const parts = froms.map((from, q) => {
            // (each part its own list of tiles over the ring's one tile geometry)
            let g = geo;
            if (q > 0) {
              g = new THREE.InstancedBufferGeometry();
              for (const [name, attr] of Object.entries(geo.attributes)) if (name !== 'aTile') g.setAttribute(name, attr);
              const t = new THREE.InstancedBufferAttribute(new Uint16Array(W * W * 2), 2);
              t.setUsage(THREE.DynamicDrawUsage);
              g.setAttribute('aTile', t);
              g.setIndex(geo.index);
              g.boundingSphere = geo.boundingSphere;
              g.instanceCount = 0;
              bytes += W * W * 4;
            }
            // (a part in each of its two materials, so that both are compiled with the rest: dress() puts on the right one)
            const mesh = new THREE.Mesh(g, day && q === 1 ? day : mat);
            mesh.name = `grass_${k}_${q}`;
            mesh.matrixAutoUpdate = false;
            mesh.frustumCulled = false;
            mesh.receiveShadow = true;
            mesh.castShadow = false;
            // (the nearest ring first: what it covers is not shaded again by the others or the ground)
            mesh.renderOrder = -8 + k;
            mesh.layers.set(this.o.layer);
            mesh.visible = false;
            return { mesh, tiles: g.getAttribute('aTile') as THREE.InstancedBufferAttribute, from, thin: q % 2 === 1 };
          });
          rings.push({ plan: p, parts, mat, day, count: tiles[k].count, per: tiles[k].per, grid, tileU, fld, fldF, hole, x0: 0, z0: 0, inner: p.young ? -1 : p.mown ? innerM : inner });
          if (p.mown) innerM = k; else if (!p.young) inner = k;
        });
        // (the first mown patch of a session: its program compiled before its rings are swapped in, not at their first draw)
        if (this.ready && innerM >= 0 && !this.rings.some((r) => r.plan.mown)) {
          const g = new THREE.Group(), rd = this.o.renderer, target = rd.getRenderTarget();
          for (const r of rings) if (r.plan.mown) g.add(r.parts[0].mesh, r.parts[1].mesh);
          rd.setRenderTarget(this.o.sceneTarget());
          const done = rd.compileAsync(g, this.o.camera, this.o.scene).catch(() => {});
          rd.setRenderTarget(target);
          await done;
          if (this.remake) { for (const r of rings) { for (const q of r.parts) q.mesh.geometry.dispose(); r.mat.dispose(); r.day?.dispose(); } continue; }
        }
        // the old rings out, the new in; the lists in hand were for the old ones
        for (const r of this.rings) { for (const q of r.parts) { this.root.remove(q.mesh); q.mesh.geometry.dispose(); } r.mat.dispose(); r.day?.dispose(); }
        this.rings.length = 0;
        for (const r of rings) { this.rings.push(r); for (const q of r.parts) this.root.add(q.mesh); }
        this.bandsN = -1;
        if (this.ready) this.dress();
        memory.add('grass', bytes - this.geoBytes);
        this.geoBytes = bytes;
        this.ringKey = key;
        this.lists = null;
        this.stale = true;
      } while (this.remake);
    })();
    try { await this.making; } finally { this.making = null; }
  }

  /** A stand-in for each mesh of `root`: its geometry (the same GPU buffers), a plain material. A mesh that has just
   *  come is stood in for once the frame has drawn it: the streamer puts its vertex buffers up within its budget, but
   *  its index buffer goes up with its first draw, and the field is not to be the draw that sends it (a chunk behind
   *  the camera: tens of milliseconds on the main thread). A mesh that may bring grass (a landmark's lawns, a road's
   *  grass) goes to the grass worker too, for the culling's map of where grass is. `kind`: what its meshes are to the
   *  field (what lies on the ground, what stands on it, a building). */
  private stand(root: THREE.Object3D, drawn: boolean, kind: Kind): void {
    root.traverse((ob) => {
      const m = ob as THREE.Mesh;
      if (!m.isMesh || this.standIns.has(m) || !m.geometry?.getAttribute('position')) return;
      const inst = (m as THREE.InstancedMesh).isInstancedMesh;
      // (a tall model standing on the ground: a pole and what is on it)
      if (inst && kind === 1) {
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        const b = m.geometry.boundingBox!;
        if (b.max.y - b.min.y > TALL) return;
      }
      const lawn = kind === 0 && !inst && m.name.startsWith('landmark_') && !!m.geometry.getAttribute('aCol');
      // (a road mesh: its grass is told apart by its layer)
      const turf = kind === 0 && !inst && !lawn && this.o.q.roadGrass > 1 && !!m.geometry.getAttribute('aLayer');
      const plain = kind === 1 ? this.onStand : kind === 2 ? this.onBuild : this.onPlain;
      let s: THREE.Mesh;
      if (inst) {
        // (its instances as they are when the field is drawn: drawField; not culled, they spread wide)
        const src = m as THREE.InstancedMesh, im = new THREE.InstancedMesh(m.geometry, plain, 0);
        im.instanceMatrix = src.instanceMatrix;
        im.count = src.count;
        im.frustumCulled = false;
        this.inst.set(src, im);
        s = im;
      } else s = new THREE.Mesh(m.geometry, lawn ? this.onLawn : turf ? this.onTurf : plain);
      s.matrixAutoUpdate = false;
      s.matrixWorldAutoUpdate = false;
      s.userData.drawn = drawn;
      s.userData.kind = kind;
      if (lawn || turf) this.sendMesh(m, lawn);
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

  /** a lawn's or road's mesh to the grass worker: copies of its positions, triangles and grass marks, and where it
   *  stands (its grass found there, in the worker) */
  private sendMesh(m: THREE.Mesh, lawn: boolean): void {
    const g = m.geometry, pos = g.getAttribute('position') as THREE.BufferAttribute | undefined;
    const mark = g.getAttribute(lawn ? 'aCol' : 'aLayer') as THREE.BufferAttribute | undefined;
    if (!pos || !mark || (pos as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute || !(pos.array instanceof Float32Array) || !(mark.array instanceof Uint8Array)) return;
    const id = this.nextMesh++;
    this.sent.set(m, id);
    m.updateMatrixWorld();
    const idx = g.index?.array;
    grassMesh(id, pos.array, idx ? (idx as Uint32Array | Uint16Array) : null, lawn ? null : mark.array, lawn ? mark.array : null, m.matrixWorld.elements);
  }

  private unstand(root: THREE.Object3D): void {
    root.traverse((ob) => {
      const id = this.sent.get(ob);
      if (id !== undefined) { grassUnmesh(id); this.sent.delete(ob); }
      const s = this.standIns.get(ob);
      if (!s) return;
      this.onScene.remove(s);
      this.standIns.delete(ob);
      this.inst.delete(ob as THREE.InstancedMesh);
    });
    this.st.standIns = this.standIns.size;
  }

  /** Compiles the programs and draws each once (on Metal a program's pipeline is built at its first draw): the field
   *  where the camera is, and the blades for a few frames with none of them standing. */
  async warm(): Promise<void> {
    // the blades' noise from the grass worker, and their rings
    const nz = new THREE.DataTexture(await grassNoise(), NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat);
    nz.wrapS = nz.wrapT = THREE.RepeatWrapping;
    nz.magFilter = nz.minFilter = THREE.LinearFilter;
    nz.generateMipmaps = false;
    nz.needsUpdate = true;
    this.u.uGNoise.value = nz;
    memory.add('grass', NOISE_SIZE * NOISE_SIZE * 4);
    await this.makeRings();
    // the plants' models from the grass worker (they reach no further than the field)
    if (this.o.q.grassPlants > 0) {
      const meshes = await grassPlantMeshes();
      this.plants = new GrassPlants(meshes, this.u.uGField, this.o.shared, Math.min(this.o.q.grassPlants, this.near.F - 4), this.o.layer, PLANT_CAP, this.press?.u ?? null,
        { uGPatch: this.u.uGPatch, uGRoad: this.u.uGRoad, uGSlot: this.u.uGSlot, uGPT: this.u.uGPT });
      this.plants.set(this.rec);
      this.plants.plumes = plumesOf(this.rec, this.o.q.grassPlumes);
      // (the blades' own heads give way to these within their reach)
      this.u.uGPlume.value = this.o.q.grassPlumes > 0 ? Math.min(this.plants.reach, PLUME_REACH) : 0;
      this.fillTable();
      this.root.add(this.plants.root);
      memory.add('grass', this.plants.gpuBytes);
    }
    const { renderer, scene, camera } = this.o;
    const frame = () => new Promise<void>((res) => requestAnimationFrame(() => res()));
    const target = renderer.getRenderTarget();
    // (each ring drawn as one tile, none standing: the programs used with the real layout)
    for (const r of this.rings) for (const q of r.parts) { q.mesh.geometry.instanceCount = 1; q.mesh.visible = true; }
    this.plants?.warmUp(true);
    renderer.setRenderTarget(this.o.sceneTarget());
    const made = renderer.compileAsync(this.root, camera, scene).catch(() => {});
    renderer.setRenderTarget(target);
    await made;
    await frame();
    this.dress();
    // what lies on the ground (plain, instanced, a lawn, a road with its grass; each with normals and without: three
    // compiles a mesh with normals apart, HAS_NORMAL, and the street furniture and landmarks' parts have them) and the
    // two quads, compiled for the targets they draw into (a program's output differs from the screen's) and drawn once
    // each
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(12), 4, true));
    geo.setAttribute('aLayer', new THREE.BufferAttribute(new Uint8Array(3), 1));
    const geoN = geo.clone();
    geoN.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3));
    const warmScene = new THREE.Scene();
    for (const g of [geo, geoN]) warmScene.add(new THREE.Mesh(g, this.onPlain), new THREE.InstancedMesh(g, this.onPlain, 1), new THREE.Mesh(g, this.onLawn), new THREE.Mesh(g, this.onTurf));
    for (const ob of warmScene.children) ob.frustumCulled = false;
    const compileFor = (t: THREE.WebGLRenderTarget, ob: THREE.Object3D, c: THREE.Camera) => {
      renderer.setRenderTarget(t);
      const p = renderer.compileAsync(ob, c).catch(() => {});
      renderer.setRenderTarget(target);
      return p;
    };
    await compileFor(this.near.on, warmScene, this.near.cam);
    for (const f of this.fields) {
      for (const [m, t] of [[f.groundMat, f.ground], [f.fieldMat, f.field]] as const) {
        this.quad.material = m;
        await compileFor(t, this.quad, this.quadCam);
      }
    }
    await frame();
    renderer.setRenderTarget(this.near.on);
    renderer.render(warmScene, this.near.cam);
    renderer.setRenderTarget(target);
    geo.dispose();
    geoN.dispose();
    await frame();
    // (each field's halves a frame apart, as in flight)
    this.drawField(this.near, Math.round(camera.position.x / 4) * 4, Math.round(camera.position.z / 4) * 4);
    await frame();
    if (this.near.pending) this.finishField(this.near);
    if (this.far) {
      await frame();
      this.drawField(this.far, Math.round(camera.position.x / 16) * 16, Math.round(camera.position.z / 16) * 16);
      await frame();
      if (this.far.pending) this.finishField(this.far);
    }
    this.u.uGLod.value.w = 0;
    for (let k = 0; k < 4; k++) await frame();
    for (const r of this.rings) for (const q of r.parts) { q.mesh.visible = false; q.mesh.geometry.instanceCount = 0; }
    this.plants?.warmUp(false);
    this.u.uGLod.value.w = 1;
    this.near.fc.set(NaN, 0, NaN);
    this.far?.fc.set(NaN, 0, NaN);
    this.ready = true;
  }

  /** the ground classes (a byte a 10 m cell, rows north to south from y1, the domain's west edge x0) to the grass
   *  worker: where the culling looks for grass */
  setClasses(classes: Uint8Array, w: number, h: number, x0: number, y1: number): void {
    this.classesIn = true;
    const m = growsMask(this.rec.grows), f = fullMask(this.rec.grows);
    this.growsSent = `${m},${f}`;
    grassClasses(classes, w, h, x0, y1, m, f);
    // (painted in the editor: the classes texture changed in place, so the fields are drawn again from it)
    for (const f of this.fields) { f.dirty = true; f.dirtyAt ||= performance.now(); }
  }

  /** the classes texture changed in place under the fields (the editor's grass areas deleted: their cells made bare
   *  earth in it), so the fields are drawn again from it; once a delete, never a frame */
  groundChanged(): void {
    for (const f of this.fields) { f.dirty = true; f.dirtyAt ||= performance.now(); }
  }

  /** on and off while running (the profilers' A/B): off, nothing is drawn or done a frame, and the ground under the
   *  blades is not shaded for them */
  setEnabled(on: boolean): void {
    this.enabled = on;
    this.o.shared.uGrass.value.z = on ? this.R : 0;
    if (on) return;
    for (const r of this.rings) for (const q of r.parts) q.mesh.visible = false;
    this.plants?.hide();
    this.press?.off();
    this.active = false;
    this.near.fc.set(NaN, 0, NaN);
    this.far?.fc.set(NaN, 0, NaN);
    this.near.pending = false;
    if (this.far) this.far.pending = false;
  }

  /** a frame: whether there are blades at all (the camera within their reach of the ground), the field when the camera
   *  has left its middle or the city under it has changed; the worker's last lists put in the rings' draws, and the
   *  next asked for; each ring's share of its blades drawn for the camera's height. A few uniforms and small uploads */
  update(camera: THREE.PerspectiveCamera, agl: number): void {
    if (!this.ready || !this.enabled) return;
    if (this.o.shared.uNight.value > 0 !== this.byNight) this.dress();
    const on = agl < this.R * 0.9 && this.rings.length > 0;
    if (on !== this.active) {
      this.active = on;
      if (!on) {
        for (const r of this.rings) for (const q of r.parts) q.mesh.visible = false;
        this.plants?.hide();
        this.press?.off();
        // (back down, the fields are drawn afresh: the city may have changed under them while the camera was up)
        this.near.fc.set(NaN, 0, NaN);
        this.far?.fc.set(NaN, 0, NaN);
        this.near.pending = false;
        if (this.far) this.far.pending = false;
      }
    }
    if (!on) return;
    const p = camera.position;
    const now = performance.now();
    // (an instanced mesh standing in the field whose instances changed in place: the fields that hold its kind drawn
    // again; a look at the few such meshes, every INST_EVERY frames)
    if (++this.tick % INST_EVERY === 0) {
      for (const [src, s] of this.inst) {
        const d = s.userData;
        if (!d.drawn || (src.count === d.n && src.instanceMatrix.version === d.v)) continue;
        const was = d.n ?? 0;
        d.n = src.count;
        d.v = src.instanceMatrix.version;
        if (src.count === 0 && was === 0) continue;
        for (const f of this.fields) if (f.kinds & (1 << d.kind)) { f.dirty = true; f.dirtyAt ||= now; }
      }
    }
    // the fields: the near one only while the camera is near the ground (above, every blade reads the far one: its
    // ground is too far off to show what the near one knows better), each drawn again when the camera has left its middle
    // or the city under it changed
    const nearOn = !this.far || agl < NEAR_AGL;
    for (const f of this.fields) {
      if (f === this.near && !nearOn) { f.pending = false; continue; }
      if (f.pending) { this.finishField(f); continue; }
      if (this.o.terrain.u.uCls.value !== f.cls) { f.dirty = true; f.dirtyAt ||= now; }
      // (on a 4 m grid near, 16 m far, so that a field drawn again at the same place is the same)
      const g = f === this.near ? 4 : 16;
      if (f.due(p.x, p.z, now)) this.drawField(f, Math.round(p.x / g) * g, Math.round(p.z / g) * g);
    }
    if (!nearOn) this.near.fc.set(NaN, 0, NaN);
    this.u.uGNear.value = nearOn ? 1 : 0;
    const fN = this.near, fF = this.far ?? this.near;
    const baseY = nearOn ? fN.fc.y : fF.fc.y;
    // metres a pixel covers at a metre's distance
    const px = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / this.o.renderer.getContext().drawingBufferHeight;
    this.u.uGLod.value.z = px;
    const fx0 = fN.fc.x - fN.F, fz0 = fN.fc.z - fN.F;
    // the lists that came: each ring's parts' tiles, its square's corner, the ring within as its hole
    const L = this.lists;
    if (L && this.listsKey === this.ringKey) {
      this.lists = null;
      let at = 0;
      for (let k = 0; k < this.rings.length; k++) {
        const r = this.rings[k];
        r.x0 = L.info[k * 8 + 6]; r.z0 = L.info[k * 8 + 7];
        for (let j = 0; j < r.parts.length; j++) {
          const q = r.parts[j], n = L.info[k * 8 + j];
          if (n > 0) {
            (q.tiles.array as Uint16Array).set(L.tiles.subarray(at, at + n * 2));
            q.tiles.clearUpdateRanges();
            q.tiles.addUpdateRange(0, n * 2);
            q.tiles.needsUpdate = true;
            at += n * 2;
          }
          q.mesh.geometry.instanceCount = n;
          q.mesh.position.set(r.x0, baseY, r.z0);
          q.mesh.updateMatrix();
        }
        if (r.inner >= 0) { const q = this.rings[r.inner]; r.hole.set(q.x0 - r.x0, q.z0 - r.z0, 2 * q.plan.half, 0); } else r.hole.set(0, 0, 0, 0);
      }
      this.plants?.apply(L.plants, L.counts, L.origin);
      this.listsY = baseY;
    } else if (baseY !== this.listsY) {
      // (the lists as they were on a field drawn again at another height)
      this.listsY = baseY;
      for (const r of this.rings) for (const q of r.parts) { q.mesh.position.y = baseY; q.mesh.updateMatrix(); }
    }
    // the most the rows within reach ask (taken again every NEAR_STEP m: a patch is in it from the rings' farthest
    // corner and NEAR_STEP more)
    if (!(Math.hypot(p.x - this.nearAt.x, -p.z - this.nearAt.y) < NEAR_STEP)) {
      this.nearAt.set(p.x, -p.z);
      const nb = this.boundOf(this.R * Math.SQRT2 + 2 * NEAR_STEP, p.x, -p.z);
      this.nearB = nb;
      this.u.uGBound.value.set(nb.density, nb.cov, nb.height, nb.young);
    }
    // each ring's field, and the share of its blades each part may need: the most a m² at the part's near edge from
    // this height
    const gy = p.y - agl;
    // (each band's share of its blades from this height: in Rust, one call)
    if (this.bandsFor !== this.rings || this.bandsN !== this.rings.length) this.makeBands();
    const gi = this.shareIn, nb = this.nearB;
    gi[0] = agl; gi[1] = px; gi[2] = nb.density; gi[3] = nb.cov; gi[4] = nb.height; gi[5] = this.mow.lo; gi[6] = this.mow.hi;
    gi[7] = this.o.q.grassMown; gi[8] = MIN_PX; gi[9] = FAR_GROW; gi[10] = PX_1080;
    groundApi().grass_shares(this.bands, gi, this.shares);
    let pi = 0;
    for (const r of this.rings) {
      r.fld.set(fx0 - r.x0, fz0 - r.z0, 1 / (2 * fN.F), fN.fc.y);
      r.fldF.set(fF.fc.x - fF.F - r.x0, fF.fc.z - fF.F - r.z0, 1 / (2 * fF.F), fF.fc.y);
      for (const q of r.parts) {
        const share = this.shares[this.bandOf[pi++]], from = q.from;
        if (!(q.mesh.geometry.instanceCount > 0)) { q.mesh.visible = false; continue; }
        // (under trees: its own share, thinning from half its reach to none at it, the trunks and leaves hiding it; no new
        // growth there)
        const part = share * (q.thin ? (r.plan.young && !this.youngUnderTrees ? 0 : this.thin * (1 - THREE.MathUtils.smoothstep(from, this.underReach * 0.5, this.underReach))) : 1);
        // (two blades more of a mown tile: its tiles' last ones are dealt that much either way)
        q.mesh.geometry.setDrawRange(0, Math.min(r.count, Math.ceil(part * r.count) + (r.plan.mown ? 2 : 0)) * r.per);
        q.mesh.visible = part > 0;
      }
    }
    if (nearOn) this.plants?.place(fx0, fz0, 2 * fN.F, fN.fc.y); else this.plants?.hide();
    // the vehicles' press map round the camera, on the ground of the field the blades read there
    if (this.press) {
      // (where the field is as the blades read it: a field begun is not yet in its texture)
      const fp = nearOn ? fN : fF;
      this.press.ground.tex.value = fp.field.texture;
      this.press.ground.rect.value.set(fp.fc.x - fp.F, fp.fc.z - fp.F, 1 / (2 * fp.F), fp.fc.y);
      this.press.frame(p.x, p.z);
    }
    // the next lists, from this camera (one asked at a time; none while nothing they come from has changed)
    if (this.asking) return;
    const c = this.cullCam;
    c.fov = Math.min(170, camera.fov + PAD_DEG); c.aspect = camera.aspect * 1.25; c.near = 0.05; c.far = this.R + 20;
    c.position.copy(p); c.quaternion.copy(camera.quaternion);
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.vp.copy(c.projectionMatrix); if (mainCull.outlook(0.3, this.out, 'ground')) mainCull.narrow(this.vp, camera.projectionMatrix, this.out);
    const e = this.vp.multiply(c.matrixWorldInverse).elements, told = grassTold();
    let same = !this.stale && told === this.toldAt;
    const put = (a: Float32Array, i: number, v: number) => { const f = Math.fround(v); if (a[i] !== f) { a[i] = f; same = false; } };
    const C = this.cam;
    put(C, 0, p.x); put(C, 1, p.y); put(C, 2, p.z); put(C, 3, gy); put(C, 4, this.R); put(C, 5, this.plants?.near ?? 0); put(C, 6, this.plants?.reach ?? 0); put(C, 7, this.underReach);
    for (let i = 0; i < 16; i++) put(this.view, i, e[i]);
    if (same) return;
    if (this.stale) {
      this.stale = false;
      this.ringsAsked = new Float32Array(this.rings.length * 6);
      this.rings.forEach((r, k) => this.ringsAsked.set([r.plan.tile, r.plan.half, r.inner, r.parts[2].from, r.parts[4].from, r.plan.mown ? 1 : 0], k * 6));
      this.kindsAsked = this.plants?.kindsTable() ?? new Float32Array(0);
    }
    this.toldAt = told;
    this.asking = true;
    const key = this.ringKey;
    // (posted as copies: these stay for the next)
    void grassFrame({ cam: C, vp: this.view, pvp: this.view, rings: this.ringsAsked, kinds: this.kindsAsked, pcap: PLANT_CAP })
      .then((r) => { this.lists = r; this.listsKey = key; })
      .catch((err: unknown) => { this.stale = true; console.warn('grass culling', err); })
      .finally(() => { this.asking = false; });
  }

  /** the bands of the rings as they are: a band a ring and near edge (a part's two grounds share one) */
  private makeBands(): void {
    const b: number[] = [], of: number[] = [];
    for (const r of this.rings) {
      let from = NaN;
      for (const q of r.parts) {
        if (q.from !== from) { from = q.from; b.push(from, r.plan.mown ? 1 : r.plan.young ? 2 : 0, r.plan.dens, r.plan.half); }
        of.push(b.length / 4 - 1);
      }
    }
    this.bands = Float64Array.from(b);
    this.bandOf = Int32Array.from(of);
    this.shares = new Float64Array(b.length / 4);
    this.bandsFor = this.rings;
    this.bandsN = this.rings.length;
  }

  /** A field round (cx, cz) (world x, z): three passes on the GPU. What stands on the ground and the buildings
   *  (Quality.grassStand) go into it on the next frame, with the third pass (finishField), unless `whole`: no frame pays
   *  for both halves (in the city they cost about as much as the rest), and the blades read the field as it was until
   *  it is whole. */
  private drawField(f: GrassField, cx: number, cz: number, whole = false): void {
    const t0 = performance.now();
    const r = this.o.renderer;
    const F = f.F, base = this.o.groundAt(cx, -cz);
    f.fld.set(cx - F, cz - F, 2 * F, base);
    // (up to date from here: what changes between its two halves marks it again, and it is drawn once more. Cleared at
    // its end, an edit that came between them was lost until the camera left)
    f.cls = this.o.terrain.u.uCls.value;
    f.dirty = false;
    f.dirtyAt = 0;
    // 0. the patches' outlines (the ground pass reads them: a patch's own ground cover)
    if (this.slotsReady && this.patches.length) this.drawSlot(f);
    const target = r.getRenderTarget(), alpha = r.getClearAlpha();
    r.getClearColor(this.clear);
    // 1. the ground
    this.quad.material = f.groundMat;
    r.setRenderTarget(f.ground);
    r.render(this.quad, this.quadCam);
    // 2. what lies on it: the stand-ins of the meshes over the field, where their meshes are now, seen from above
    const cam = f.cam;
    cam.left = -F; cam.right = F; cam.top = F; cam.bottom = -F; cam.near = 0; cam.far = f.range;
    cam.position.set(cx, base + f.above, cz);
    cam.up.set(0, 0, -1);
    cam.lookAt(cx, base + f.above - 1, cz);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const later = whole ? 0 : f.kinds & 6;
    const drawn = this.pick(f, cx, cz, f.kinds & ~later);
    r.setRenderTarget(f.on);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    if (drawn) r.render(this.onScene, cam);
    r.setRenderTarget(target);
    r.setClearColor(this.clear, alpha);
    this.st.drawn = drawn;
    if (later) {
      f.next.set(cx, base, cz);
      f.pending = true;
      this.timed(t0);
      return;
    }
    this.fieldEnd(f, cx, base, cz, t0);
  }

  /** the field begun last frame: what stands on the ground and the buildings, over what lies on it (the same depth),
   *  and the third pass */
  private finishField(f: GrassField): void {
    const t0 = performance.now();
    const r = this.o.renderer, { x: cx, y: base, z: cz } = f.next;
    const drawn = this.pick(f, cx, cz, f.kinds & 6);
    if (drawn) {
      const target = r.getRenderTarget(), ac = r.autoClear;
      r.autoClear = false;
      r.setRenderTarget(f.on);
      r.render(this.onScene, f.cam);
      r.autoClear = ac;
      r.setRenderTarget(target);
    }
    this.st.drawn += drawn;
    this.fieldEnd(f, cx, base, cz, t0);
  }

  /** the stand-ins of the kinds in `mask` over the field (its middle cx, cz) shown, as their meshes are now; the
   *  what-lies-on-the-ground materials set to this field; how many */
  private pick(f: GrassField, cx: number, cz: number, mask: number): number {
    for (const m of [this.onPlain, this.onLawn, this.onTurf, this.onStand, this.onBuild]) { m.uniforms.uGround.value = f.ground.texture; m.uniforms.uFld.value = f.fld; }
    const F = f.F;
    let drawn = 0;
    for (const [src, s] of this.standIns) {
      if (!s.userData.drawn || !(mask & (1 << s.userData.kind))) { s.visible = false; continue; }
      const im = src as THREE.InstancedMesh;
      if (im.isInstancedMesh) {
        // (an instanced mesh's instances spread wide, and change in place: as they are now, uncull)
        const si = s as THREE.InstancedMesh;
        si.instanceMatrix = im.instanceMatrix;
        si.count = im.count;
        s.userData.n = im.count;
        s.userData.v = im.instanceMatrix.version;
        s.visible = im.count > 0 && shown(src);
      } else {
        const sph = (src as THREE.Mesh).geometry.boundingSphere;
        const e = src.matrixWorld.elements;
        s.visible = (!sph || Math.max(Math.abs(e[12] + sph.center.x - cx), Math.abs(e[14] + sph.center.z - cz)) < F + sph.radius) && shown(src);
      }
      if (!s.visible) continue;
      s.matrixWorld.copy(src.matrixWorld);
      drawn++;
    }
    return drawn;
  }

  /** 3. the ground and what lies on it together; the field is whole, at (cx, cz) on `base` */
  private fieldEnd(f: GrassField, cx: number, base: number, cz: number, t0: number): void {
    const r = this.o.renderer, target = r.getRenderTarget();
    (f.fieldMat.uniforms.uOnY.value as THREE.Vector2).set(base + f.above, f.range);
    this.quad.material = f.fieldMat;
    r.setRenderTarget(f.field);
    r.render(this.quad, this.quadCam);
    r.setRenderTarget(target);
    f.fc.set(cx, base, cz);
    f.pending = false;
    f.lastField = performance.now();
    this.st.fields++;
    this.timed(t0);
  }

  /** a field's frame's work took since t0 (ms): its average and the most */
  private timed(t0: number): void {
    const ms = performance.now() - t0;
    this.st.fieldMs += (ms - this.st.fieldMs) * 0.2;
    this.st.fieldMsMax = Math.max(this.st.fieldMsMax, ms);
  }

  stats(): { on: boolean; fields: number; fieldMs: number; fieldMsMax: number; standIns: number; drawn: number; texels: number; gpuBytes: number; press: { street: number; game: number; frames: number } | null } {
    return { on: this.active, ...this.st, texels: this.near.N + (this.far?.N ?? 0), gpuBytes: this.gpuBytes, press: this.press ? this.press.st : null };
  }

  /** the fields: the ground and the field (half floats), what lies on the ground (two bytes and a 24-bit depth, at sub x
   *  sub); the rings' tiles and the plants register themselves as they are made */
  get gpuBytes(): number { return this.near.gpuBytes + (this.far?.gpuBytes ?? 0); }

  dispose(): void {
    this.plants?.dispose();
    this.u.uGNoise.value?.dispose();
    this.table.dispose();
    this.patchMat.dispose();
    this.turfMat.dispose();
    this.turfTarget?.dispose();
    this.patchMesh?.geometry.dispose();
    this.o.scene.removeEventListener('childadded', this.onChild);
    this.o.scene.removeEventListener('childremoved', this.onChild);
    this.o.scene.remove(this.root);
    for (const r of this.rings) { for (const q of r.parts) q.mesh.geometry.dispose(); r.mat.dispose(); r.day?.dispose(); }
    this.near.dispose();
    this.far?.dispose();
    for (const m of [this.onPlain, this.onLawn, this.onTurf, this.onStand, this.onBuild]) m.dispose();
    this.press?.dispose();
    for (const o of [...this.watched.keys()]) this.unwatch(o);
    this.quad.geometry.dispose();
  }
}
