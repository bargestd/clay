// The city's selling points (Kobina, 19 Dec 2026: "make the markets and selling points in the city AAA level"; the design:
// docs/worklog/markets-session.md): umbrella stands, MoCa booths, food kiosks, market and roadside sellers' goods, the
// umbrella on its own. A stand is a recipe of pieces that every stand shares (tools/trade/pack.py makes trade.bin from
// tools/trade/<family>/), so a record of fourteen numbers is all the city keeps of one. Which stands are drawn at which
// level, made into which pieces' instances: wasm/accra-trade, on a refresh (8 m of travel, a new view, the hour), never a
// frame. Three levels:
//
//   close (Quality.tradeClose m)       the bottles, sachets and baked goods again as a hand would hold them, in place of
//                                      their near pieces: a pack of its own (src/render/tradeClose.ts)
//   near  (Quality.tradeNear m)        the pieces, each mesh one draw; glass and clear plastic in a pass of their own
//   mid   (MID of the far reach)       the whole stand one mesh of 250 to 600 triangles, one draw a kind of stand
//   far   (Quality.trade m)            a few plain boxes and cones: two draws for every far stand there is
//
// The bottles, glasses, cups and ice of whatever sells drinks are not in these meshes: a piece names the places they stand
// in (tools/trade/drinks), and within Quality.drinks m each is drawn one by one (src/render/tradeDrinks.ts), in place of the
// painted faces the middle mesh has of them.
//
// The middle mesh is the only shadow caster: a near stand is in its list too, marked, and the main pass folds it away, so
// a stand of twenty pieces casts in one draw.
//
// Colours: each stand's A, B and C come with its instance (0xRRGGBB as a float: exact), so a new paint is a number and no
// texture. Colour, normals (the height of a bed of grain in their blue) and occlusion-roughness-metal are one array of
// the families' layers; with no near level (Low, Medium) only the colours are loaded, at half the size.
import * as THREE from 'three';
import init, { Trade as TradeCore } from '../wasm/trade/accra_trade.js';
import { getQuality } from '../core/quality';
import { castApart, castCopies } from '../core/scene';
import { DATA_ROOT } from '../data/manifest';
import { LAMPED, lampList, lampRows } from '../gen/landmarkLamps';
import { LANDMARKS } from '../hero/landmarks.gen';
import { memory } from '../stream/memory';
import { BAR_LIGHT, BAR_LIT, CASE_COLOUR, CASE_LIGHT, CASE_ON } from './barLight';
import { loadKtx2 } from './ktx2';
import { NO_PROBE_LAYER } from './lighting/probes';
import { STREETLIGHT_GLSL, streetLightUniforms, wetPatch, type SharedUniforms } from './materials';
import { SHOP_KINDS } from './shopStock';
import { AROUND_STEEL, BOTTLE_REC, bottleAround } from './tradeBottles';
import { closeClearMaterial } from './tradeClose';
import { GLASS_ORDER, StandDrinks, type DrinksQuality } from './tradeDrinks';
import { viewCull } from './viewCull';
import { warmPrograms } from './warm';
import CLOSE from './tradeClose.json';
import KINDS from './tradeKinds.json';

/** the lists are chosen again after this much travel (m), and after this much of the clock (hours) */
const REFRESH = 8;
/** and after this much where a stand is near enough to be, or to become, what is at arm's reach (m) */
const CLOSE_STEP = 1.5;
const HOUR = 0.1;
/** the middle level's share of the far reach */
const MID = 0.4;
/** floats a record and an edit (wasm/accra-trade REC, EDIT), a recipe and a piece in trade.bin */
export const TRADE_REC = 14;
export const TRADE_EDIT = 16;
const RECIPE = 32, PIECE = 20;
const TEX_ROOT = `${import.meta.env.BASE_URL}textures/`;
const CASTS = 1, CLEAR = 2, DROPS = 4, NEAR_AT = 8;

/** on people's heads instead of on the ground (src/render/tradeLoads.ts): where each vertex goes in place of an instance's
 *  matrix, and its uniforms */
export interface Carry { pars: string; place: string; uniforms: Record<string, { value: unknown }> }
export interface Maps { albedo: THREE.Texture; normal: THREE.Texture | null; orm: THREE.Texture | null; /** what the painted drinks are (SEEN_GLSL) */ seen?: THREE.Texture | null;
  /** the bottles' own labels (tradeDrinks.ts), for the plain ones in a fridge, and how far those show them (Quality.drinks) */ labels?: { ink: THREE.Texture; to: number } | null }

/** a vertex of a middle mesh whose piece this stand is without: the piece's slot is over its kind, the instance has a bit a
 *  slot (wasm/accra-trade `look`). Folded away in the picture and in the shadow, so a stand throws no shadow of goods it
 *  does not have and keeps the same goods as one walks up to it */
const GONE_GLSL = '(mod(aA.y, 128.0) > 7.5 && ((trW >> (12 + int(mod(aA.y, 128.0) / 8.0))) & 1) != 0)';
/** a vertex of a drink's painted face (128 over its kind), where the stand's drinks are drawn one by one: its instance's C is
 *  told below 0 (wasm/accra-trade `serve`). Not those that never are (32 in its gloss): the third and fourth lines in a fridge */
const DRAWN_GLSL = '(aA.y > 127.5 && aInst.z < 0.0 && aA.w < 31.5)';

/** the middle meshes' shadow: three's own depth with that fold. Their painted drinks are not in it (`Pack.casts`) */
function tradeDepth(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aA; attribute vec4 aInst;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        int trW = int(abs(aInst.w) + 0.5);
        if (${GONE_GLSL}) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);`);
  };
  m.customProgramCacheKey = () => 'trade-depth';
  return m;
}

/** GLSL, after three's lights: the sun through a canopy or an awning (Kobina, 22 Dec 2026: "the umbrella lask subsurface
 *  scattering / translucence. add some. not too much but visible"). Thin dyed cloth lets by about a third of what falls on
 *  its other side, deeper in colour for having gone through the dye, and more of it straight on toward the sun; the sky
 *  over it comes through a little too. Only the side turned from the sun, so a lit canopy costs nothing. The shadow is
 *  asked for 18 cm nearer the sun: at the cloth's own place its own shadow lies on it. */
const CLOTH_LIGHT = /* glsl */ `#include <lights_fragment_end>
        if (trCloth > 0.5) {
          vec3 clSun = vec3(0.0), clDir = vec3(0.0, 1.0, 0.0);
          #if NUM_SUN_LIGHTS > 0
            clSun = sunLights[0].color; clDir = sunLights[0].direction;
          #elif NUM_DIR_LIGHTS > 0
            clSun = directionalLights[0].color; clDir = directionalLights[0].direction;
          #endif
          // (a slice of fruit, wet and full of juice, lets more through than a cloth)
          float clBack = -dot(normal, clDir), clWet = smoothstep(0.40, 0.24, roughnessFactor);
          vec3 clDye = pow(max(diffuseColor.rgb, vec3(0.002)), vec3(1.25));
          if (clBack > 0.0) {
            #if defined(USE_SHADOWMAP) && NUM_SUN_LIGHT_SHADOWS > 0
              if (receiveShadow) {
                trShift = (vec4(clDir, 0.0) * viewMatrix).xyz * 0.18;
                clSun *= getSunShadow(sunShadowMap[0], sunLightShadows[0], 0);
              }
            #elif defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
              if (receiveShadow) clSun *= getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity,
                directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0] - vec4(0.0, 0.0, 0.0013, 0.0));
            #endif
            float clOn = pow(clamp(dot(-normalize(vViewPosition), clDir), 0.0, 1.0), 10.0);
            reflectedLight.directDiffuse += clDye * clSun * RECIPROCAL_PI * (clBack * (0.34 + 0.34 * clWet) + clOn * 0.30);
          }
          #if NUM_HEMI_LIGHTS > 0
            reflectedLight.indirectDiffuse += clDye * hemisphereLights[0].skyColor * RECIPROCAL_PI * (0.22 + 0.30 * clWet) * clamp(0.5 - 0.5 * dot(normal, hemisphereLights[0].direction), 0.0, 1.0);
          #endif
        }`;

/** A drink's painted face, past where the drinks are drawn one by one (Quality.drinks): what stands there is what the stand's own
 *  bottle there is, so nothing changes its drink as one walks up to it. The face says in its unused texture coordinates and layer
 *  which place it is (tools/trade/drinks/make.py `prism`, pack.py `numbered`); the pick is wasm/accra-trade drinks.rs `lay`'s own,
 *  by the six bits of the stand's seed the instance has; its colours are what each drink looks like from afar (seen.py). */
const SEEN_HASH = /* glsl */ `
        uniform highp sampler2D uSeen;
        uint trHash(uint x) { x ^= x >> 16; x *= 0x21f0aaadu; x ^= x >> 15; x *= 0x735a2d97u; return x ^ (x >> 15); }`;
const SEEN_GLSL = /* glsl */ `
        uvec2 trD = uvec2(uv * 65535.0 + 0.5);
        float trThin = 0.0;
        vec2 trRect = vec2(-1.0); vec3 trGlass = vec3(0.0);
        if (aA.y > 127.5 && trD.y > 32767u && !trGone) {
          uint seed = uint((trW >> 6) & 63), n = (trD.y >> 8) & 127u, group = trD.x >> 9;
          // (127: the instance says which of the stand's pieces; 126: a load on somebody's head, packed one of four ways)
          if (n == 127u) n = uint((trW >> 15) & 127);
          else if (n == 126u) { n = 0u; seed &= 3u; }
          uint sort = trHash(seed ^ (n * 0x9e3779b1u)), which = trHash(sort ^ ((trD.y & 255u) * 0x85ebca6bu));
          uvec2 list = uvec2(texelFetch(uSeen, ivec2(int(trD.x & 127u), 0), 0).xy * 255.0 + 0.5);
          if (list.y > 0u) {
            uint pick = (group > 0u ? trHash(sort ^ (group * 0x0019660du)) : trHash(which ^ 9u)) % list.y;
            int drink = int(texelFetch(uSeen, ivec2(int(list.x + pick), 1), 0).x * 255.0 + 0.5);
            // (its body, label, cap or clean glass; its body in the open, where the light comes from all round, and at the back of a fridge,
            //  before its white wall. In a fridge the last is its neck: that one's label, or its glass over the drink)
            int part = int((trD.x >> 7) & 3u), of = int(aA.w + 0.5), body = (of & 64) != 0 ? 8 : (of & 4) != 0 ? 6 : 2;
            vec4 c = texelFetch(uSeen, ivec2(drink, part == 0 ? body : part == 3 && (of & 16) != 0 ? 7 : 2 + part), 0);
            vCol = pow(c.rgb, vec3(2.2));
            // (glass with a clear drink in it: darker towards its sides, where more of it is looked through)
            trThin = part == 0 && c.a > 0.9 ? 1.0 : 0.0;
            // (the tip of a neck in a crate, a third its cap)
            if ((of & 2) != 0) vCol = mix(pow(texelFetch(uSeen, ivec2(drink, body), 0).rgb, vec3(2.2)), vCol, 0.35);
            // (a can's lid, bare metal: a bottle has none. A can has no neck and no cap; and some places are empty)
            if ((of & 8) != 0) vCol = vec3(0.42, 0.44, 0.47);
            if ((of & 8) != 0 && c.a > 0.5 || (of & 1) != 0 && c.a < 0.5) trGone = true;
            if (aA.x < 254.5 && float(trHash(which ^ 1u) >> 8) / 16777216.0 >= aA.x / 255.0) trGone = true;
            #ifdef TRADE_LABELS
              // (one in a fridge is stood before within arm's reach: its own label, or its neck's. Its colour, that is of no other use there,
              //  says how far round from its front it is and how high, in tenths of a millimetre: make.py told_round)
              if ((of & 16) != 0 && aCol.g < 0.16 && distance(cameraPosition, (modelMatrix * instanceMatrix[3]).xyz) < uLabelsTo) {
                int row = part == 3 ? 12 : 9;
                uvec4 lo = uvec4(texelFetch(uSeen, ivec2(drink, row), 0) * 255.0 + 0.5), hi = uvec4(texelFetch(uSeen, ivec2(drink, row + 1), 0) * 255.0 + 0.5);
                vec4 at = floor(texelFetch(uSeen, ivec2(drink, row + 2), 0) * 255.0 + 0.5);
                if (at.x > 0.0) {
                  vec3 how = floor(aCol.rgb * 255.0 + 0.5);
                  trGlass = pow(texelFetch(uSeen, ivec2(drink, body), 0).rgb, vec3(2.2));
                  // (across it and down it; its sheet, 4 more if it runs right round; its place there, four numbers of eleven bits in two)
                  vCol = vec3(0.5 - (how.x - 127.5) / at.x, (at.z - (how.y * 256.0 + how.z) * 0.1) / (at.z - at.y), -1.0 - at.w);
                  uvec4 r = lo + 256u * (hi & 15u);
                  trRect = vec2(float(r.x + 2048u * r.y), float(r.z + 2048u * r.w));
                }
              }
            #endif
          }
        }`;

/** `clear`: glass, clear plastic and what is in a bottle (kind 2), blended. `carry`: on people's heads. `clean`: without the
 *  ground's dust (the goods at arm's reach). `bare`: without the painted drinks (a load whose bottles are drawn one by one) */
export function tradeMaterial(shared: SharedUniforms, maps: Maps, clear: boolean, carry?: Carry | null, clean = false, bare = false): THREE.MeshStandardMaterial {
  const full = maps.normal !== null && !clear;
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, transparent: clear, depthWrite: !clear });
  m.forceSinglePass = true;
  const labels = clear || carry ? null : maps.labels ?? null;
  m.defines = { ...m.defines, ...(full ? { TRADE_FULL: '' } : {}), ...(clear ? { TRADE_CLEAR: '' } : {}), ...(labels ? { TRADE_LABELS: '' } : {}) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uAlb: { value: maps.albedo }, uNrm: { value: maps.normal }, uOrm: { value: maps.orm }, uSeen: { value: maps.seen ?? null }, uInk: { value: labels?.ink ?? null }, uLabelsTo: { value: labels?.to ?? 0 }, uNight: shared.uNight, uClean: { value: clean ? 1 : 0 }, uBare: { value: bare ? 1 : 0 }, ...(full ? bottleAround : {}) }, streetLightUniforms(shared), carry?.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uClean;   // 1: what is sold as food, close by: the street's dust is not on it
        uniform float uBare;    // 1: no painted drinks
        uniform float uLabelsTo;
        attribute vec4 aA;      // layer, kind + 8 slot (GONE_GLSL) + 128 a drink's painted face, occlusion, gloss
        attribute vec4 aCol;    // its colour (sRGB), alpha: its paint
        attribute float aLit;   // the light its bar's lamps give it (barLight.ts)
        uniform float uNight; uniform vec2 uLLFade; flat varying vec4 vBar;
        ${BAR_LIGHT}
        ${CASE_ON}
        ${CASE_LIGHT}
        ${SEEN_HASH}
        attribute vec4 aInst;   // the stand's colours A, B, C (C below 0, as -C - 1: DRAWN_GLSL); age (6 bits), seed (6), shadow only (1), pieces it is without (11); below 0: its lamp is out
        varying vec2 vUvT; varying vec3 vCol; varying vec3 vPaint; varying vec3 vPW; varying vec3 vPL; varying float vAge;
        flat varying vec4 vA; flat varying float vPainted; flat varying float vSeed;
        #ifdef TRADE_FULL
          flat varying float vRoof;
        #endif
        vec3 trColour(float f) { vec3 c = vec3(floor(f / 65536.0), floor(mod(f, 65536.0) / 256.0), mod(f, 256.0)) / 255.0; return pow(c, vec3(2.2)); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // (the seed and the age are the stand's; its middle mesh under its own pieces is for the shadow pass alone)
        int trW = int(abs(aInst.w) + 0.5);
        bool trGone = (trW & 4096) != 0 || ${GONE_GLSL} || ${DRAWN_GLSL} || aA.y > 127.5 && uBare > 0.5;
        vSeed = float((trW >> 6) & 63) / 63.0; vAge = float(trW & 63) / 63.0;
        float trP = floor(aCol.a * 255.0 + 0.5);
        vUvT = uv; vA = vec4(aA.x, mod(aA.y, 8.0), aA.zw / 255.0); if (aInst.w < 0.0 && vA.y > 4.5) vA.y = 2.0; vCol = pow(aCol.rgb, vec3(2.2));
        ${SEEN_GLSL}
        // (it is told apart by its layer, that it has no other use for)
        if (aA.y > 127.5 && vA.y > 0.5 && vA.y < 1.5) vA.x = -1.0;
        vPainted = trP > 0.5 ? 1.0 : 0.0;
        vPaint = trP < 0.5 ? vec3(1.0) : trP < 1.5 ? trColour(aInst.x) : trP < 2.5 ? trColour(aInst.y) : trP < 3.5 ? trColour(aInst.z < 0.0 ? -aInst.z - 1.0 : aInst.z) : vCol;
        vPL = transformed; vPL.y += vA.x < 0.0 ? 1.0 : uClean;   // (nor on a drink, that its bottle has none of)
        vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        vBar = barLight(aLit, vPW);
        // (in a fridge: the light of its own lamps and white walls, as the bottles drawn one by one have it, and not the bar's or the
        //  street's. Told by its layer; its light goes in the paint's place, where the lamps are in the bar's, and in the picture's how much
        //  of what light there is comes so far down between the bottles and whether it is glass: it has no use for any of them. No load on
        //  a head is in one)
        ${carry ? '' : `if (vA.x < -0.5 && mod(aA.w, 32.0) > 15.5) {
          vA.x = -2.0; vA.z = 1.0;
          vUvT = vec2(aA.z / 255.0, trThin);
          vPaint = caseOn(uNight) * CASE_WHITE * caseLight(vec3(objectNormal.x, objectNormal.y, -objectNormal.z), transformed.x, smoothstep(-0.10, -0.04, transformed.z)) * vUvT.x;
          mat4 trM = modelMatrix * instanceMatrix;
          vBar = vec4((trM * vec4(CASE_LAMP, 0.0, -0.225, 1.0)).xz, (trM * vec4(-CASE_LAMP, 0.0, -0.225, 1.0)).xz);
          // (its label's place on its sheet and the colour of the glass beside it go where the seed, the occlusion and the dust are in others)
          if (trRect.x > -0.5) { vA.z = trRect.x; vSeed = trRect.y; vPL = trGlass + vec3(0.0, 1.0, 0.0); }
        }`}
        #ifdef TRADE_FULL
          // (polished steel and varnish say by their gloss what is over them: from 0.88 a bar's roof, that looks out the way the piece does; from 0.8
          //  an umbrella or a roof with the day all round. On somebody's head: the open)
          vRoof = 0.0;
          if (vA.y < 0.5 && vA.w > 0.8) { vec3 trF = ${carry ? 'vec3(0.0)' : 'mat3(modelMatrix) * mat3(instanceMatrix) * vec3(0.0, 0.0, -1.0)'}; vRoof = vA.w < 0.88 ? 2.0 : 1.0 + min(fract(atan(trF.x, -trF.z) * 0.15915494 + 1.0), 0.998); }
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        if (trGone) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uAlb;
        #ifdef TRADE_FULL
          uniform sampler2DArray uNrm, uOrm;
        #endif
        #ifdef TRADE_LABELS
          uniform sampler2DArray uInk;
        #endif
        uniform float uNight;
        varying vec2 vUvT; varying vec3 vCol; varying vec3 vPaint; varying vec3 vPW; varying vec3 vPL; varying float vAge;
        flat varying vec4 vA; flat varying float vPainted; flat varying float vSeed;
        #ifdef TRADE_FULL
          flat varying float vRoof;
        #endif
        vec3 trO = vec3(1.0, 0.8, 0.0); vec3 trUv = vec3(0.0); float trGlow = 0.0, trCloth = 0.0, trTex = 0.0, trPane = 0.0;
        flat varying vec4 vBar;
        ${STREETLIGHT_GLSL}
        ${BAR_LIT}
        ${CASE_ON}`)
      .replace('#include <map_fragment>', `
        float trKind = vA.y;
        trTex = trKind < 0.5 || trKind > 2.5 && trKind < 4.5 ? 1.0 : 0.0;
        // (a canopy from afar has no picture: pack.py's cone says by its layer that it is cloth)
        trCloth = trKind > 2.5 && trKind < 3.5 || trKind > 0.5 && trKind < 1.5 && vA.x > 254.5 ? 1.0 : 0.0;
        trUv = vec3(vUvT, vA.x);
        // (the derivatives here, outside the branches)
        vec2 trDx = dFdx(vUvT), trDy = dFdy(vUvT);
        float trOcc = vA.z, trThin = vUvT.y;
        #ifdef TRADE_LABELS
          vec2 trLx = dFdx(vCol.xy), trLy = dFdy(vCol.xy);
        #endif
        #ifdef TRADE_FULL
          // a bed of grain, beans or small fish: the picture pushed along the view by its own height (1 cm deep), in
          // three steps of refinement, near only. The push is worked out on the surface itself, from the derivatives,
          // so it needs no tangents and no scale
          if (trKind > 3.5 && trKind < 4.5 && vViewPosition.z < 12.0) {
            vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), V = normalize(vViewPosition), N = normalize(cross(px, py));
            N *= sign(dot(N, V));
            vec3 along = (V - N * dot(N, V)) / max(dot(N, V), 0.25) * 0.012;
            float a = dot(px, px), b = dot(px, py), c = dot(py, py), d = dot(px, along), e = dot(py, along), det = a * c - b * b;
            // (vViewPosition points to the eye: its derivatives are the surface's, turned about)
            vec2 push = det > 0.0 ? -(trDx * (c * d - b * e) + trDy * (a * e - b * d)) / det : vec2(0.0);
            float h = textureGrad(uNrm, trUv, trDx, trDy).b;
            for (int k = 0; k < 2; k++) h = mix(h, textureGrad(uNrm, vec3(vUvT + push * (h - 1.0), vA.x), trDx, trDy).b, 0.7);
            trUv.xy += push * (h - 1.0) * smoothstep(12.0, 7.0, vViewPosition.z);
          }
        #endif
        vec3 trC;
        if (trTex > 0.5) {
          vec4 t = textureGrad(uAlb, trUv, trDx, trDy);
          // (the painted parts are kept as their shading, grey at 0.214: paint x t / 0.214)
          trC = mix(t.rgb * (vPainted > 0.5 ? vec3(1.0) : vCol), vPaint * t.rgb * 4.67, t.a * vPainted);
        }
        #ifdef TRADE_LABELS
        else if (vCol.z < -0.5) {
          // (a bottle's label: its picture where the paper is, the glass beside it; its edges as wide as a pixel)
          float sheet = floor(-vCol.z - 0.5), round_ = step(3.5, sheet);
          vec4 at = vec4(mod(vA.z, 2048.0), floor(vA.z / 2048.0), mod(vSeed, 2048.0), floor(vSeed / 2048.0)) / 2048.0;
          vec2 f = vec2(mix(vCol.x, fract(vCol.x), round_), vCol.y), e = clamp(min(f, 1.0 - f) / max(abs(trLx) + abs(trLy), 1e-5) + 0.5, 0.0, 1.0);
          vec4 ink = textureGrad(uInk, vec3(at.xy + clamp(f, 0.0, 1.0) * at.zw, sheet - 4.0 * round_), trLx * at.zw, trLy * at.zw);
          float on = ink.a * max(e.x, round_) * e.y;
          trC = mix(vPL - vec3(0.0, 1.0, 0.0), ink.rgb, on);
          trOcc = 1.0; trThin *= 1.0 - on;
        }
        #endif
        else {
          trC = vPainted > 0.5 ? vPaint : vCol;
          trGlow = step(4.5, trKind);
        }
        // ---- its age, in the stand's own frame: the sun's fading on what is painted (little of it on a cloth of a strong colour,
        // that is dyed through: Kobina's photo of the yellow umbrellas), dust from the ground up, splashes
        float trTop = max(trC.r, max(trC.g, trC.b)), trDeep = (trTop - min(trC.r, min(trC.g, trC.b))) / max(trTop, 0.01);
        float trBlot = fract(sin(dot(floor(vPL.xz * 9.0) + vSeed * 37.0, vec2(127.1, 311.7))) * 43758.5);
        trC = mix(trC, vec3(dot(trC, vec3(0.3333))) * 1.15 + 0.015, vAge * 0.28 * (1.0 - 0.8 * trCloth * trDeep) * vPainted * (1.0 - trGlow));
        float trLow = 1.0 - smoothstep(0.0, 0.32, vPL.y);
        trC = mix(trC, vec3(0.30, 0.19, 0.12) * (0.9 + 0.2 * trBlot), trLow * (0.12 + 0.35 * vAge) * (1.0 - trGlow)
          * mix(0.25, 1.0, smoothstep(0.01, 0.12, dot(trC, vec3(0.3333)))));   // (little of it on charcoal: it would be brown)
        diffuseColor.rgb *= trC * (trTex > 0.5 ? 1.0 : mix(1.0, trOcc, 0.8));
        #ifdef TRADE_CLEAR
          // (glass shows by its edge and its shine; a drink, a tinted sheet or a full tank by its colour)
          float trHi = max(trC.r, max(trC.g, trC.b)), trSat = (trHi - min(trC.r, min(trC.g, trC.b))) / max(trHi, 0.01);
          vec3 trNv = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          float trRim = pow(1.0 - abs(dot(trNv, normalize(vViewPosition))), 3.0);
          diffuseColor.a = clamp(0.13 + 0.68 * smoothstep(0.12, 0.6, trSat) + 0.4 * trRim, 0.0, 0.92);
          // (a pane of polished glass, a case's or a fridge's door: no light stays on it but on its dirt, and what it mirrors
          // it mirrors whole, whatever of the goods is seen through it: 0.13 of a sunlit white would lie on them as milk)
          trPane = smoothstep(0.93, 0.945, vA.w) * (1.0 - smoothstep(0.12, 0.3, trSat));
          diffuseColor.rgb *= 1.0 - 0.8 * trPane;
        #endif`)
      .replace('#include <roughnessmap_fragment>', `
        #ifdef TRADE_FULL
          if (trTex > 0.5) { trO = textureGrad(uOrm, trUv, trDx, trDy).rgb; diffuseColor.rgb *= mix(1.0, trO.r, 0.6); }
        #endif
        float roughnessFactor = clamp((trTex > 0.5 ? trO.g : mix(0.92, 0.06, vA.w)) + 0.12 * vAge, 0.05, 1.0);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = trTex > 0.5 ? trO.b * 0.9 : 0.0;')
      .replace('#include <normal_fragment_maps>', `
        #ifdef TRADE_FULL
          // (the picture's normal in a frame made from the derivatives; blue is the height, so z is found from x and y)
          if (trTex > 0.5) {
            vec3 n; n.xy = textureGrad(uNrm, trUv, trDx, trDy).xy * 2.0 - 1.0; n.z = sqrt(max(0.05, 1.0 - dot(n.xy, n.xy)));
            vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), q1p = cross(q1, normal), q0p = cross(normal, q0);
            vec3 T = q1p * trDx.x + q0p * trDy.x, B = -(q1p * trDx.y + q0p * trDy.y);
            float s = max(dot(T, T), dot(B, B));
            if (s > 0.0) normal = normalize((T * n.x + B * n.y) * inversesqrt(s) + normal * n.z);
          }
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (trGlow > 0.5) totalEmissiveRadiance += diffuseColor.rgb * (0.12 + 2.6 * uNight);
        float trShine = 0.0;
        if (vA.x < -1.5) {
          // (round glass before a white wall: darker to its rim, where more of it is in the way; and in it the lamps and the white walls)
          vec3 n = inverseTransformDirection(normal, viewMatrix), v = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
          float rim = 1.0 - max(dot(n, v), 0.0); vec2 r = reflect(-v, n).xz; r /= max(length(r), 1e-3);
          diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.0 + 1.6 * rim * rim * trThin)) * (1.0 - 0.5 * rim * rim * trThin);
          trShine = 0.30 * rim * rim * rim * vUvT.x;
          float lamps = smoothstep(0.955, 0.995, dot(r, normalize(vBar.xy - vPW.xz))) + smoothstep(0.955, 0.995, dot(r, normalize(vBar.zw - vPW.xz)));
          totalEmissiveRadiance += diffuseColor.rgb * vPaint + (0.36 * trShine + 0.10 * lamps * vUvT.x) * caseOn(uNight) * ${CASE_COLOUR};
        }
        else if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5 * barWash(vBar);
        // (its bar's lamps where they are no real ones, as the counter it stands on has them)
        if (vA.x > -1.5 && vBar.w > 0.0) {
          vec3 trN = inverseTransformDirection(normal, viewMatrix);
          totalEmissiveRadiance += diffuseColor.rgb * BAR_COLOUR * (max(dot(trN, vBar.xyz), 0.0) + barRound(vBar, trN));
        }`)
      // (steel, varnish: the city's map is sky alone, and in a bar a bucket came out of it as grey plastic, a rack's boards pale blue from
      //  below. What they mirror is worked out as the bottles' is: the roof, the day beyond its edge, people before the light, the ground)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>${full ? `\n${AROUND_STEEL}` : ''}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #ifdef RE_IndirectDiffuse
          // (what light there is outside a fridge comes in through its door alone)
          if (vA.x < -1.5) { irradiance *= 0.47 * vUvT.x; iblIrradiance *= 0.47 * vUvT.x; }
        #endif
        #if defined(TRADE_FULL) && defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
          vec3 trR = inverseTransformDirection(normalize(mix(reflect(-geometryViewDir, geometryNormal), geometryNormal, pow4(material.roughness))), viewMatrix);
          float trRun = 0.6 * length(fwidth(trR));        // (over the whole pixel)
          if (vRoof > 0.5 && uGroundLit.w > 0.5) {
            float trRo = min(max(material.roughness, trRun), 1.0), trB = 0.01 + 0.12 * trRo;
            aPix = 1.67 * trRun;
            // (turned steel smears what it mirrors up and down: seen twice, a hand apart, or a head outside is a crack in the bucket)
            vec3 trUp = vec3(0.0, 0.13 * length(trR.xz), 0.0);
            radiance = 0.5 * (bAround(trR + trUp, trRo) + bAround(trR - trUp, trRo));
            // (what it stands on, a hand and a half round it, half hidden by what else stands there; one hung up has nothing under
            //  it. And of the sand's colour little, or steel on a white counter is brass)
            radiance = mix(radiance, aSky * vec3(0.36, 0.355, 0.34), 0.45 * smoothstep(-trB, trB, -0.30 * trR.y / max(length(trR.xz), 1e-3) - (vPL.y < -0.001 ? 9.0 : vPL.y)));
            radiance = mix(vec3(dot(radiance, vec3(0.2126, 0.7152, 0.0722))), radiance, mix(1.0, 0.22, trO.b));
          }
        #endif`)
      // (the sun's shadow asked for a second time, at a place moved toward the sun: CLOTH_LIGHT)
      .replace('#include <shadowmap_pars_fragment>', `vec3 trShift = vec3(0.0);\n${THREE.ShaderChunk.shadowmap_pars_fragment.replace(/vSunShadowWorldPosition\.xyz/g, '( vSunShadowWorldPosition.xyz + trShift )')}`)
      .replace('#include <lights_fragment_end>', `${CLOTH_LIGHT}
        // (a weave's threads shade one another: what they mirror of a white sky is a third of what a smooth sheet does)
        // (not a slice of fruit's: it is wet)
        if (trCloth > 0.5) { float trDry = mix(1.0, 0.35, smoothstep(0.24, 0.40, roughnessFactor)); reflectedLight.indirectSpecular *= trDry; reflectedLight.directSpecular *= trDry; }
        if (vA.x < 0.0) {
          // (a drink's painted face: what its bottle mirrors is in its colour already, and as one flat face it would mirror a whole sky)
          reflectedLight.indirectSpecular = trShine * RECIPROCAL_PI * irradiance; reflectedLight.directSpecular *= 0.15;
        }
        #ifdef TRADE_CLEAR
          // (both its faces would make it 2: but a case or a fridge stands under a roof or an umbrella, where the most of what
          //  the sky's picture has round it is dark)
          reflectedLight.indirectSpecular *= mix(1.0, 1.1 / diffuseColor.a, trPane);
          reflectedLight.directSpecular *= mix(1.0, 1.0 / diffuseColor.a, trPane);
        #endif`);
    if (carry) {
      const was = sh.vertexShader;
      sh.vertexShader = was
        .replace('attribute vec4 aInst;   // the', `${carry.pars}\n        // in place of the instance's: the`)
        .replace('#include <beginnormal_vertex>', `${carry.place}\n        vec3 objectNormal = turnY(normal, cyCs, cySn);`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n        vec4 aInst = cyInst;')
        // (clean: the dust is the ground's)
        .replace('vPL = transformed;', 'vPL = transformed + vec3(0.0, 1.0, 0.0);\n        transformed = cyGone ? vec3(0.0) : turnY(transformed * cySize, cyCs, cySn) + cyAt;')
        .replace('modelMatrix * instanceMatrix * vec4', 'modelMatrix * vec4');
    }
    wetPatch(sh, shared);
  };
  m.customProgramCacheKey = () => `trade${full ? 'F' : ''}${clear ? 'C' : ''}${carry ? 'H' : ''}`;
  return m;
}

interface Pack { geoms: THREE.BufferGeometry[]; flags: number[]; /** how many of each one's indices cast a shadow: a middle mesh's painted drinks come last and cast none */ casts: number[];
  recipes: Float32Array; pieces: Float32Array; colours: Float32Array;
  /** where drinks stand (wasm/accra-trade drinks.rs `put`), at the file's end */
  drinks: { sets: Float32Array; places: Float32Array; lists: Float32Array; items: Uint32Array } | null;
  /** what the painted drinks are looked up in (SEEN_GLSL) */
  seen: THREE.DataTexture | null }

/** trade.bin (tools/trade/pack.py): every mesh a view of the file's own bytes */
export function parseTrade(buf: ArrayBuffer): Pack {
  const dv = new DataView(buf), u = (o: number) => dv.getUint32(o, true), [nm, nr, np, nc] = [4, 8, 12, 16].map(u);
  let o = 20 + nm * 16;
  const floats = (n: number) => { const f = new Float32Array(buf, o, n); o += n * 4; return f; };
  const recipes = floats(nr * RECIPE), pieces = floats(np * PIECE), colours = floats(nc);
  const geoms: THREE.BufferGeometry[] = [], flags: number[] = [], casts: number[] = [];
  for (let k = 0; k < nm; k++) {
    const nv = u(20 + k * 16), ni = u(24 + k * 16), g = new THREE.BufferGeometry();
    flags.push(u(28 + k * 16));
    casts.push(u(32 + k * 16));
    const add = (name: string, a: THREE.BufferAttribute, bytes: number) => { g.setAttribute(name, a); o += bytes; };
    add('position', new THREE.BufferAttribute(new Float32Array(buf, o, nv * 3), 3), nv * 12);
    add('normal', new THREE.BufferAttribute(new Int8Array(buf, o, nv * 4), 4, true), nv * 4);
    add('uv', new THREE.BufferAttribute(new Uint16Array(buf, o, nv * 2), 2, true), nv * 4);
    add('aA', new THREE.BufferAttribute(new Uint8Array(buf, o, nv * 4), 4), nv * 4);
    add('aCol', new THREE.BufferAttribute(new Uint8Array(buf, o, nv * 4), 4, true), nv * 4);
    if (flags[k] & DROPS) add('aDrop', new THREE.BufferAttribute(new Uint16Array(buf, o, nv * 2), 2, true), nv * 4);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, ni), 1));
    o += ni * 2; o += (4 - (o % 4)) % 4;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 8);
    geoms.push(g);
  }
  let drinks: Pack['drinks'] = null;
  if (o + 20 <= buf.byteLength && u(o) === 0x31544553) {
    const [nl, ni, ns, npl] = [4, 8, 12, 16].map((k) => u(o + k));
    o += 20;
    const lists = floats(nl * 2), items = new Uint32Array(buf, o, ni);
    o += ni * 4;
    drinks = { lists, items, sets: floats(ns * 8), places: floats(npl * 16) };
  }
  let seen: Pack['seen'] = null;
  if (o + 12 <= buf.byteLength && u(o) === 0x31454553) {
    const w = u(o + 4), h = u(o + 8);
    seen = new THREE.DataTexture(new Uint8Array(buf, o + 12, w * h * 4), w, h, THREE.RGBAFormat);
    seen.needsUpdate = true;
  }
  return { geoms, flags, casts, recipes, pieces, colours, drinks, seen };
}

/** what a ray met: which of the city's (its record's index; -1 - n the nth placed one), its recipe, place, foot */
/** the recipes' solid boxes, seven floats each: the recipe, its middle, its size */
const SOLIDS = new Float32Array(KINDS.kinds.flatMap((k, i) => ((k as { solid?: number[][] }).solid ?? []).flatMap((b) => [i, ...b])));

/** what a customer does at their place (hawk.rs A_SIT and on) */
const ACTS = ['', 'sit', 'lounge', 'drink', 'dance', 'stand'];
/** who stands at each recipe's stands, seventeen floats each (wasm/accra-trade set_people): a customer's place is x, z
 *  and, where they do more than stand and look at it, what and which way they face (degrees from the stand's front) */
const PEOPLE = new Float32Array(KINDS.kinds.flatMap((r) => {
  const { seller: s, customers: c = [] } = r as { seller?: { at: number[]; pose?: string } | null; customers?: (number | string)[][] }, at = s?.at ?? [0, 0, 0];
  return [...at, s ? (s.pose === 'sit' ? 1 : 0) : -1, Math.min(4, c.length), ...Array.from({ length: 4 }, (_, i) => (c[i] ?? [0, 0]).slice(0, 2) as number[]).flat(),
    ...Array.from({ length: 4 }, (_, i) => (c[i]?.[2] ? Math.max(0, ACTS.indexOf(c[i][2] as string)) * 1000 + ((((c[i][3] as number) ?? 0) % 360) + 360) % 360 : 0))];
}));
/** what is sat on and at in the recipes, eight floats each (set_seats; tools/trade/seats.py) */
const SEATS = new Float32Array(KINDS.kinds.flatMap((r, i) => ((r as { seats?: number[][] }).seats ?? []).flatMap((q) => [i, ...q])));
/** each recipe's lamp for the core (set_lamps): x, height (-1: none), z */
const LAMPS = new Float32Array(KINDS.kinds.flatMap((r) => (r as { lamp?: number[] }).lamp ?? [0, -1, 0]));
/** what each kind of shop puts out in front of it (src/gen/openings.ts SHOP_KINDS) */
const FRONTS = new Uint32Array(SHOP_KINDS.map((k) => KINDS.kinds.findIndex((r) => r.id === `front-${k}`)));
const BASE = KINDS.kinds.findIndex((r) => r.id === 'hawker-base');
/** the lamps lit round the camera: how many at most, within (m) */
const LAMP_CAP = 96, LAMP_R = 90;
/** the street life is told of the stands round the player again after this much travel (m), and of this many at most
 *  (wasm/accra-sim hawk.rs MAX_STAND) */
const CROWD_STEP = 20, CROWD = 1024;

const NO_LAMPS = new Float32Array(0);

export interface TradeHit { distance: number; own: number; recipe: number; x: number; y: number; z: number }

export class Trade {
  readonly group = new THREE.Group();
  /** stands drawn now: near, middle, far */
  readonly shown = [0, 0, 0];
  private core: TradeCore | null = null;
  private mem: WebAssembly.Memory | null = null;
  private pack: Pack | null = null;
  private mats: THREE.MeshStandardMaterial[] = [];
  private maps: Maps | null = null;
  private meshes: (THREE.InstancedMesh | null)[] = [];
  private early: { file?: Uint8Array; city?: Float32Array; placed?: Float32Array; edits?: Float32Array } = {};
  private placed: Float32Array = new Float32Array(0);
  private feet: Float32Array = new Float32Array(0);
  /** counts up when the placed ones' solids are other than they were */
  version = 0;
  /** counts up when the city's own are (here at last, edited, or opened and shut: every half hour of the clock) */
  cityVersion = 0;
  private hour = 12;
  private halfHour = -1;
  private readonly view = new Float32Array(33);
  private dirty = false;
  private visible = true;
  private lastX = Infinity; private lastY = Infinity; private lastZ = Infinity; private lastHour = -99;
  private cullVersion = -1;
  private step = REFRESH;
  private closeMaps: Maps | null = null;
  /** the first of the pack's meshes that is one of the close ones */
  closeFrom = -1;
  private warmed: (() => boolean) | null = null;
  /** the bottles, glasses and ice drawn one by one (Quality.drinks), once loaded */
  drinks: StandDrinks | null = null;
  private readonly bottles: DrinksQuality;

  /** `far` Quality.trade, `near` Quality.tradeNear (m; 0 no near level), `nearCap` how many at that level at most, `long` Quality.tradeLong; `ground`: the drawn ground's
   *  heights at points (local x, y pairs), written into `out` */
  constructor(private readonly scene: THREE.Scene, private readonly shared: SharedUniforms, private far: number, private near: number,
    private readonly ground: (xy: Float64Array, out: Float64Array) => void, private close = 0, private readonly nearCap = 0,
    private long = 0) {
    this.group.name = 'trade';
    this.group.matrixAutoUpdate = false;
    scene.add(this.group);
    const q = getQuality();
    this.bottles = { reach: q.drinks, real: near > 0 ? q.drinksReal : 0, most: q.drinksMost };
    this.depth = tradeDepth();
  }

  /** the module, the meshes and their pictures, after the city is ready */
  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    const full = this.near > 0, kernel = init();
    if (!full) this.close = 0;
    const [out, geo, tex, closeGeo, closeTex, drinks] = await Promise.all([
      kernel, fetch(`${TEX_ROOT}trade.bin`).then((r) => { if (!r.ok) throw new Error(`trade.bin: HTTP ${r.status}`); return r.arrayBuffer(); }),
      full ? loadKtx2(renderer, ['albedo', 'normal', 'orm'].map((k) => `${TEX_ROOT}trade_${k}.ktx2`), { color: [true, false, false], aniso: 4 })
        : loadKtx2(renderer, [`${TEX_ROOT}trade_small.ktx2`], { color: [true], aniso: 2 }),
      this.close > 0 ? fetch(`${TEX_ROOT}trade_close.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)) : null,
      this.close > 0 ? loadKtx2(renderer, ['albedo', 'normal', 'orm'].map((k) => `${TEX_ROOT}trade_close_${k}.ktx2`), { repeat: true, color: [true, false, false], aniso: 8 }) : null,
      this.bottles.reach > 0 ? StandDrinks.load(renderer, this.bottles, kernel, { uNight: this.shared.uNight, ...streetLightUniforms(this.shared) }) : null,
    ]);
    const p = this.pack = parseTrade(geo);
    this.mem = out.memory;
    const core = this.core = new TradeCore(p.geoms.length, p.recipes, p.pieces, p.colours);
    this.meshes = new Array(p.geoms.length).fill(null);
    const maps: Maps = { albedo: tex.textures[0], normal: tex.textures[1] ?? null, orm: tex.textures[2] ?? null, seen: p.seen,
      labels: drinks ? { ink: drinks.maps.ink, to: this.bottles.reach } : null };
    this.maps = maps;
    this.mats = [tradeMaterial(this.shared, maps, false), ...(full ? [tradeMaterial(this.shared, maps, true)] : [])];
    memory.add('trade', tex.gpuBytes + geo.byteLength);
    if (closeGeo && closeTex) {
      const c = parseTrade(closeGeo), cm: Maps = this.closeMaps = { albedo: closeTex.textures[0], normal: closeTex.textures[1], orm: closeTex.textures[2], labels: maps.labels };
      this.closeFrom = p.geoms.length;
      p.geoms.push(...c.geoms);
      p.flags.push(...c.flags.map((f) => f | NEAR_AT));
      this.meshes = new Array(p.geoms.length).fill(null);
      core.set_close(this.close, p.geoms.length, new Int32Array(CLOSE.swaps.flat()));
      this.mats.push(tradeMaterial(this.shared, cm, false, null, true), closeClearMaterial(this.shared, cm));
      memory.add('trade', closeTex.gpuBytes + closeGeo.byteLength);
    } else this.close = 0;
    if (drinks && p.drinks) {
      core.set_drinks(p.drinks.sets, p.drinks.places, p.drinks.lists, p.drinks.items);
      drinks.tell(core);
      this.drinks = drinks;
      drinks.group.traverse((o) => this.out(o));
      this.group.add(drinks.group);
    }
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(this.group, [...(this.drinks?.warm() ?? []), ...[...this.mats, this.mats[0]].map((m, i, all) => {
      const w = new THREE.InstancedMesh(p.geoms[0].clone(), m, 1), caster = i === all.length - 1;
      if (i === 3) w.geometry.setAttribute('aDrop', new THREE.BufferAttribute(new Uint16Array(p.geoms[0].getAttribute('position').count * 2), 2, true));
      w.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
      w.setMatrixAt(0, zero);
      w.name = caster ? 'props' : 'trade_warm';
      w.castShadow = caster;
      if (caster) w.customDepthMaterial = this.depth;
      return w;
    })], true);
    core.set_solids(SOLIDS);
    core.set_people(PEOPLE);
    core.set_seats(SEATS);
    core.set_near_cap(this.nearCap);
    core.set_long(this.long);
    core.set_lamps(LAMPS);
    // (the hand-built bars' lamps, for what stands in them where no real light reaches: barLight.ts)
    void Promise.all(LANDMARKS.filter((l) => LAMPED.test(l.id)).map((l) => lampList(DATA_ROOT, l.id))).then((r) => {
      const rows = r.flat();
      if (rows.length) { core.set_bar_lamps(lampRows(rows)); this.dirty = true; }
    });
    core.set_front_recipes(FRONTS);
    for (const [k, r] of this.earlyFronts) core.set_fronts(k, r);
    this.earlyFronts.clear();
    const e = this.early;
    this.early = {};
    if (e.edits) core.set_edits(e.edits);
    if (e.city) core.set_city(e.city);
    if (e.file) { core.set_city_file(e.file); this.told.say(); }
    if (e.placed) { core.set_placed(e.placed); this.version++; }
    this.cityVersion++;
    this.dirty = true;
  }

  /** what the goods on people's heads are made from, once loaded: the meshes, the pictures (src/render/tradeLoads.ts) */
  get stuff(): { geoms: THREE.BufferGeometry[]; maps: Maps; shared: SharedUniforms; near: number; close: { maps: Maps; loads: Record<string, number[]> } | null } | null {
    return this.pack && this.maps ? { geoms: this.pack.geoms, maps: this.maps, shared: this.shared, near: this.near,
      close: this.closeMaps ? { maps: this.closeMaps, loads: CLOSE.loads as Record<string, number[]> } : null } : null;
  }

  /** a load's bottles packed `ways` different ways, in its own frame: as many records a way, those not there with row -1 */
  packed(set: number, ways: number): { recs: Float32Array; each: number } | null {
    if (!this.core) return null;
    const all = Array.from({ length: ways }, (_, i) => this.core!.carried_drinks(set, i, 0)), each = Math.max(...all.map((a) => a.length)) / BOTTLE_REC;
    if (!each) return null;
    const recs = new Float32Array(each * BOTTLE_REC * ways);
    for (let i = 3; i < recs.length; i += BOTTLE_REC) recs[i] = -1;
    all.forEach((a, i) => recs.set(a, i * each * BOTTLE_REC));
    return { recs, each };
  }

  private mesh(k: number, cap: number): THREE.InstancedMesh {
    const old = this.meshes[k], src = this.pack!.geoms[k], flag = this.pack!.flags[k];
    if (old) { this.group.remove(old); old.dispose(); memory.remove('trade', old.instanceMatrix.count * 84); }
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
    g.setIndex(src.getIndex());
    g.boundingSphere = src.boundingSphere;
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(g, this.mats[(flag & NEAR_AT ? 2 : 0) + (flag & CLEAR && this.mats.length > 1 ? 1 : 0)], cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    // (the middle meshes are small casters with the street's props; the rest cast nothing: src/render/lighting)
    m.name = flag & CASTS ? 'props' : k < 2 ? 'trade_far' : flag & CLEAR ? (flag & NEAR_AT ? 'trade_close_clear' : 'trade_glass') : 'trade_near';
    m.castShadow = (flag & CASTS) !== 0;
    if (m.castShadow) {
      m.customDepthMaterial = this.depth;
      // (the shadow pass ends before its painted drinks: tools/trade/pack.py)
      // and it alone draws the ones at the end of the list, whose own picture is made of pieces or is out of the view
      const casts = this.pack!.casts[k];
      castApart(m, () => { g.drawRange.count = casts; }, () => { g.drawRange.count = Infinity; });
    }
    m.receiveShadow = !(flag & CLEAR) || (flag & NEAR_AT) !== 0;
    // (glass and film over the bottles that stand behind them, which hide what is behind them)
    if (flag & CLEAR) m.renderOrder = GLASS_ORDER;
    memory.add('trade', cap * 84);
    this.meshes[k] = m;
    this.group.add(this.out(m));
    return m;
  }

  /** left out of the city's reflection probes, as small things are: src/render/lighting does it for what is in the scene when
   *  it starts, and the goods come after (a page without the lighting has no such layer) */
  out<T extends THREE.Object3D>(o: T): T {
    if (this.scene.userData.nightLights) o.layers.set(NO_PROBE_LAYER);
    return o;
  }

  /** each mesh's instances in the picture, and with those that only throw their shadow into it */
  private readonly seen: number[] = [];
  private readonly casting: number[] = [];
  private readonly depth: THREE.MeshDepthMaterial;
  private readonly told = { say: (): void => {} };
  /** resolves once the city's own are in: world.json's edits are laid over them then */
  readonly cityIn = new Promise<void>((r) => { this.told.say = r; });
  /** the city's own as the pipeline packs them (public/data/v1/stands.bin), once; with none the city has only placed ones */
  setCityFile(b: Uint8Array): void { if (this.core) { this.core.set_city_file(b); this.dirty = true; this.cityVersion++; this.told.say(); } else this.early.file = b; }
  /** the city's own, all of them, once: TRADE_REC floats each */
  setCity(recs: Float32Array): void { if (this.core) { this.core.set_city(recs); this.dirty = true; this.cityVersion++; } else this.early.city = recs; }
  /** the ones placed from the asset library, all of them each time, and the height each one's foot stands at */
  setPlaced(recs: Float32Array, feet: Float32Array = new Float32Array(0)): void {
    this.placed = recs;
    this.feet = feet;
    this.version++;
    if (this.core) { this.core.set_placed(recs); this.dirty = true; } else this.early.placed = recs;
  }
  /** the placed ones as the game's collision takes them (wasm/accra-phys PRIM_REC, the city's metres) */
  solid(): Float32Array { return this.core?.placed_solids(this.feet, this.hour) ?? new Float32Array(0); }
  /** a chunk's props as its building detail comes (src/render/props.ts): the goods out in front of its shops among them */
  setFronts(key: number, props: Float32Array | null): void {
    if (this.core) { this.core.set_fronts(key, props ?? NO_LAMPS); this.dirty = true; }
    else if (props?.length) this.earlyFronts.set(key, props); else this.earlyFronts.delete(key);
  }
  /** where the hawkers at red lights keep their stores (src/render/tradeLoads.ts): x, y, height, heading each */
  setBases(at: Float32Array): void { if (this.core && BASE >= 0) { this.core.set_bases(BASE, at); this.dirty = true; } }
  private readonly earlyFronts = new Map<number, Float32Array>();
  private frontsAt = 0;
  /** the city's own standing in a box of the ground, for its block's collision (src/gen/collide.ts collideStands) */
  citySolid(x0: number, y0: number, x1: number, y1: number): Float32Array { return this.core?.city_solids(x0, y0, x1, y1, this.hour) ?? new Float32Array(0); }
  /** a car knocked loose what stood solid at (x, y): not drawn there any more; its body is debrisMesh's */
  knocked(x: number, y: number): void { if (this.core?.knock(x, y).length) { this.dirty = true; this.changes++; } }

  /** what draws the stands of a recipe knocked loose (src/game/draw.ts drawLoose): its middle mesh, each in the colours
   *  and size of the very stand that stood where its body says (its record's size and more: east and north) */
  debrisMesh(recipe: number, cap: number): THREE.Object3D | null {
    const k = this.pack ? this.pack.recipes[recipe * RECIPE + 12] : -1;
    if (k < 0) return null;
    const g = new THREE.BufferGeometry(), src = this.pack!.geoms[k], inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
    g.setIndex(src.getIndex());
    g.setAttribute('aInst', inst.setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(g, this.mats[0], cap);
    m.name = 'trade-loose'; m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = this.depth;
    memory.add('trade', cap * 80);
    const core = this.core!, mem = this.mem!, mats = m.instanceMatrix.array as Float32Array, insts = inst.array as Float32Array;
    // (the kernel's answer where it lies: the views are made again when its memory has grown)
    let one = new Float32Array(mem.buffer, core.loose_ptr(), 16), look = new Float32Array(mem.buffer, core.loose_ptr() + 64, 4);
    m.userData = { cap,
      place: (i: number, at: THREE.Vector3, q: THREE.Quaternion, rec: Float32Array, o: number): void => {
        core.loose(rec[o + 8], rec[o + 11], at.x, at.y, at.z, q.x, q.y, q.z, q.w);
        if (one.buffer !== mem.buffer) { const p = core.loose_ptr(); one = new Float32Array(mem.buffer, p, 16); look = new Float32Array(mem.buffer, p + 64, 4); }
        mats.set(one, i * 16);
        insts.set(look, i * 4);
      },
      count: (n: number): void => { m.count = n; m.instanceMatrix.needsUpdate = inst.needsUpdate = n > 0; } };
    return m;
  }
  /** the city's own as the editor changed them (TRADE_EDIT floats each), all of them each time */
  setEdits(edits: Float32Array): void { if (this.core) { this.core.set_edits(edits); this.dirty = true; this.cityVersion++; } else this.early.edits = edits; }
  /** the ground was shaped again: the stands stand on it anew */
  unground(): void { this.core?.unground(); this.dirty = true; }

  pick(ray: THREE.Ray): TradeHit | null {
    const { origin: o, direction: d } = ray, r = this.visible ? this.core?.pick(o.x, o.y, o.z, d.x, d.y, d.z, this.far) : undefined;
    return r?.length ? { distance: r[0], own: r[1], recipe: r[2], x: r[3], y: r[4], z: r[5] } : null;
  }
  /** one of the city's own as the city has it */
  record(i: number): Float32Array | null { const r = this.core?.record(i); return r?.length ? r : null; }
  /** the one of a kind (its recipe) the city stands at a place, within 0.35 m, by its record's index, or -1; `z` its foot's height,
   *  where others stand right over it (NaN: on the ground, or not known) */
  find(kind: number, x: number, y: number, z: number): number { return this.core?.find(kind, x, y, z) ?? -1; }
  /** the city's own standing in a box of the ground, by their records' indices */
  within(x0: number, y0: number, x1: number, y1: number): Uint32Array { return this.core?.within(x0, y0, x1, y1) ?? new Uint32Array(0); }
  /** the stands out near a place, for their people and their solids (wasm/accra-trade `near`: 8 floats each) */
  nearby(x: number, y: number, r: number, cap: number, hour: number): Float32Array { return this.core?.near(x, y, r, cap, hour) ?? new Float32Array(0); }

  /** the colour a stand of a recipe and seed picks for itself ('#rrggbb'): slot 0 its A, 1 its B, 2 its C */
  ownColour(recipe: number, seed: number, slot: number): string | null {
    return this.core ? `#${this.core.own_colour(recipe, seed, slot).toString(16).padStart(6, '0')}` : null;
  }

  /** counts up when a stand is knocked over or gets its ground */
  private changes = 0;
  private lampX = Infinity; private lampY = Infinity; private lampHour = -99; private lampVersion = -2;
  private crowdX = Infinity; private crowdY = Infinity; private crowdHour = -99; private crowdVersion = -1;
  /** the stands round a place for their sellers and customers (src/npc/life.ts setStands), when they are other than the last
   *  given: 20 m on, a quarter of an hour on, one edited, placed or knocked over. Null: as they were. Once a frame: five
   *  comparisons, a list one frame in hundreds */
  crowd(x: number, y: number, r: number): Float32Array | null {
    const v = this.version + this.cityVersion + this.changes;
    if (!this.core || Math.abs(x - this.crowdX) < CROWD_STEP && Math.abs(y - this.crowdY) < CROWD_STEP && Math.abs(this.hour - this.crowdHour) < 0.25 && v === this.crowdVersion) return null;
    this.crowdX = x; this.crowdY = y; this.crowdHour = this.hour; this.crowdVersion = v;
    return this.core.crowd(x, y, r, CROWD, this.hour);
  }

  /** the stands' outlines in a box of the ground, for a building-detail job (src/gen/porchRoom.ts) */
  outlines(x0: number, y0: number, x1: number, y1: number): Float32Array | undefined { return this.core?.outlines(x0, y0, x1, y1); }
  private pressX = Infinity; private pressZ = Infinity; private pressVersion = -1;
  /** the ground the stands take round a place (three's x, z), for the grass (src/render/grassPress.ts), when it is other than
   *  the last given, as `crowd` is; null: as it was */
  pressBoxes(x: number, z: number, r: number, cap: number): Float32Array | null {
    const v = this.version + this.cityVersion + this.changes;
    if (!this.core || v === this.pressVersion && Math.abs(x - this.pressX) < 8 && Math.abs(z - this.pressZ) < 8) return null;
    this.pressX = x; this.pressZ = z; this.pressVersion = v;
    return this.core.press_boxes(x, -z, r, cap);
  }

  /** the stands' lamps as local lights round a place (src/render/lights `set`), when they are other than the last given:
   *  as `crowd` is; an empty list once by day, null while nothing has changed */
  lamps(x: number, y: number, night: boolean): Float32Array | null {
    const v = night ? this.version + this.cityVersion + this.changes : -2;
    if (!this.core || v === this.lampVersion && (!night || Math.abs(x - this.lampX) < CROWD_STEP && Math.abs(y - this.lampY) < CROWD_STEP && Math.abs(this.hour - this.lampHour) < 0.25)) return null;
    this.lampX = x; this.lampY = y; this.lampHour = this.hour; this.lampVersion = v;
    return night ? this.core.lamps(x, y, LAMP_R, LAMP_CAP, this.hour) : NO_LAMPS;
  }

  /** the stations round a place, where porters go besides the markets (src/npc/life.ts setPorters) */
  porters(x: number, y: number): Float32Array { return this.core?.stations_near(x, y, 64) ?? new Float32Array(0); }

  setShown(on: boolean): void {
    this.visible = on;
    this.meshes.forEach((m, k) => { if (m) m.visible = on && this.casting[k] + this.seen[k] > 0; });
    if (this.drinks) this.drinks.group.visible = on;
  }
  /** stands at the near level at most (Quality.tradeNearCap), changed while running: an A/B in one page */
  setNearCap(n: number): void { this.core?.set_near_cap(n); this.dirty = true; }
  /** how far the beaches' umbrellas are seen (Quality.tradeLong), changed while running: an A/B in one page */
  setLong(m: number): void { this.long = m; this.core?.set_long(m); this.dirty = true; }
  /** its two reaches set at run time (for an A/B, and the page of its own: playground/trade.html) */
  setReach(far: number, near: number): void { this.far = far; this.near = this.mats.length > 1 ? near : 0; this.dirty = true; }

  /** once a frame: the camera (three's axes) and the hour (0..24); the lists only when due */
  update(p: THREE.Vector3, hour: number): void {
    if (this.warmed?.()) this.warmed = null;
    const core = this.core;
    if (!core || !this.mem) return;
    this.drinks?.frame(this.scene, performance.now());
    // (the shops' goods came or went: their solids again, once in 180 frames at most)
    if (++this.frontsAt > 180 && core.fronts_moved()) { this.frontsAt = 0; this.version++; }
    const step = this.step;
    if (!this.dirty && Math.abs(p.x - this.lastX) < step && Math.abs(p.z - this.lastZ) < step && Math.abs(p.y - this.lastY) < step
      && Math.abs(hour - this.lastHour) < HOUR && this.cullVersion === viewCull.version) {
      // (the same stands, the eye a step nearer to a drink or further: their drinks dealt to their meshes again, no more)
      if (this.drinks && p.distanceToSquared(this.dealtAt) > this.dealt) { core.deal_drinks(p.x, p.y, p.z); this.serve(core, p); }
      return;
    }
    this.dirty = false;
    // (what is shut for the night and gone is not solid either: asked for again at each half hour)
    if (Math.floor(hour * 2) !== this.halfHour) {
      if (this.halfHour >= 0) { this.cityVersion++; this.version++; }
      this.halfHour = Math.floor(hour * 2);
    }
    this.hour = hour;
    this.lastX = p.x; this.lastY = p.y; this.lastZ = p.z; this.lastHour = hour;
    this.cullVersion = viewCull.version;
    viewCull.pack(this.view, 0);
    core.select(this.view, p.x, p.y, p.z, this.near, this.far * MID, this.far, hour);
    if (this.close > 0) this.step = Math.min(REFRESH, Math.max(CLOSE_STEP, core.closest() - this.close));
    // (sooner where a stand comes within its drinks' reach, or one was left out for being beside the view)
    this.step = Math.min(this.close > 0 ? this.step : REFRESH, core.stands_step());
    // (stands come in reach for the first time: the ground under them, then the lists at the next frame)
    const n = core.asked();
    if (n) {
      this.ground(new Float64Array(this.mem.buffer, core.points_ptr(), n * 8), new Float64Array(this.mem.buffer, core.heights_ptr(), n * 4));
      core.grounded();
      this.dirty = true;
      this.changes++;
    }
    // (the lists are told from a place near the eye: `origin_x`)
    this.group.position.set(core.origin_x(), 0, -core.origin_y());
    this.group.updateMatrix();
    const buf = this.mem.buffer;
    this.serve(core, p);
    for (let i = 0; i < 3; i++) this.shown[i] = core.at_level(i);
    for (let k = 0; k < this.meshes.length; k++) {
      const c = core.count(k);
      let m = this.meshes[k];
      if (c && (!m || c > m.instanceMatrix.count)) m = this.mesh(k, Math.max(8, Math.ceil(c * 1.5)));
      if (!m) continue;
      this.casting[k] = m.castShadow ? c : 0; this.seen[k] = core.seen(k);
      m.count = this.seen[k]; if (m.castShadow) castCopies(m, this.casting[k]);
      m.visible = this.visible && this.casting[k] + this.seen[k] > 0;
      if (!c) continue;
      const a = m.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute, l = m.geometry.getAttribute('aLit') as THREE.InstancedBufferAttribute;
      (m.instanceMatrix.array as Float32Array).set(new Float32Array(buf, core.mats_ptr(k), c * 16));
      (a.array as Float32Array).set(new Float32Array(buf, core.insts_ptr(k), c * 4));
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, c * 16); m.instanceMatrix.needsUpdate = true;
      a.clearUpdateRanges(); a.addUpdateRange(0, c * 4); a.needsUpdate = true;
      (l.array as Float32Array).set(new Float32Array(buf, core.lits_ptr(k), c));
      l.clearUpdateRanges(); l.addUpdateRange(0, c); l.needsUpdate = true;
    }
  }

  /** where the eye was when the drinks were dealt to their meshes, and how far it may go before they are again (squared) */
  private readonly dealtAt = new THREE.Vector3();
  private dealt = Infinity;
  private serve(core: TradeCore, p: THREE.Vector3): void {
    if (!this.drinks) return;
    this.drinks.show(core, this.mem!.buffer);
    this.dealtAt.copy(p);
    this.dealt = core.drinks_step() ** 2;
  }

  get draws(): number { let n = 0; for (const m of this.meshes) if (m?.count) n++; this.drinks?.group.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh) n++; }); return n; }
  get total(): number { return this.core?.total() ?? 0; }
}
