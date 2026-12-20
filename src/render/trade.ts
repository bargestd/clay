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
// The middle mesh is the only shadow caster: a near stand is in its list too, marked, and the main pass folds it away, so
// a stand of twenty pieces casts in one draw.
//
// Colours: each stand's A, B and C come with its instance (0xRRGGBB as a float: exact), so a new paint is a number and no
// texture. Colour, normals (the height of a bed of grain in their blue) and occlusion-roughness-metal are one array of
// the families' layers; with no near level (Low, Medium) only the colours are loaded, at half the size.
import * as THREE from 'three';
import init, { Trade as TradeCore } from '../wasm/trade/accra_trade.js';
import { memory } from '../stream/memory';
import { loadKtx2 } from './ktx2';
import { STREETLIGHT_GLSL, streetLightUniforms, wetPatch, type SharedUniforms } from './materials';
import { SHOP_KINDS } from './shopStock';
import { closeClearMaterial } from './tradeClose';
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
export const TRADE_EDIT = 17;
const RECIPE = 32, PIECE = 20;
const TEX_ROOT = `${import.meta.env.BASE_URL}textures/`;
const CASTS = 1, CLEAR = 2, DROPS = 4, NEAR_AT = 8;

/** on people's heads instead of on the ground (src/render/tradeLoads.ts): where each vertex goes in place of an instance's
 *  matrix, and its uniforms */
export interface Carry { pars: string; place: string; uniforms: Record<string, { value: unknown }> }
export interface Maps { albedo: THREE.Texture; normal: THREE.Texture | null; orm: THREE.Texture | null }

/** a vertex of a middle mesh whose piece this stand is without: the piece's slot is over its kind, the instance has a bit a
 *  slot (wasm/accra-trade `look`). Folded away in the picture and in the shadow, so a stand throws no shadow of goods it
 *  does not have and keeps the same goods as one walks up to it */
const GONE_GLSL = '(aA.y > 7.5 && ((trW >> (12 + int(aA.y / 8.0))) & 1) != 0)';

/** the middle meshes' shadow: three's own depth with that fold */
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

/** `clear`: glass, clear plastic and what is in a bottle (kind 2), blended. `carry`: on people's heads. `clean`: without the
 *  ground's dust (the goods at arm's reach) */
export function tradeMaterial(shared: SharedUniforms, maps: Maps, clear: boolean, carry?: Carry | null, clean = false): THREE.MeshStandardMaterial {
  const full = maps.normal !== null && !clear;
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, transparent: clear, depthWrite: !clear });
  m.forceSinglePass = true;
  m.defines = { ...m.defines, ...(full ? { TRADE_FULL: '' } : {}), ...(clear ? { TRADE_CLEAR: '' } : {}) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uAlb: { value: maps.albedo }, uNrm: { value: maps.normal }, uOrm: { value: maps.orm }, uNight: shared.uNight, uClean: { value: clean ? 1 : 0 } }, streetLightUniforms(shared), carry?.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uClean;   // 1: what is sold as food, close by: the street's dust is not on it
        attribute vec4 aA;      // layer, kind + 8 slot (GONE_GLSL), occlusion, gloss
        attribute vec4 aCol;    // its colour (sRGB), alpha: its paint
        attribute vec4 aInst;   // the stand's colours A, B, C; age (6 bits), seed (6), shadow only (1), pieces it is without (11); below 0: its lamp is out
        varying vec2 vUvT; varying vec3 vCol; varying vec3 vPaint; varying vec3 vPW; varying vec3 vPL; varying float vAge;
        flat varying vec4 vA; flat varying float vPainted; flat varying float vSeed;
        vec3 trColour(float f) { vec3 c = vec3(floor(f / 65536.0), floor(mod(f, 65536.0) / 256.0), mod(f, 256.0)) / 255.0; return pow(c, vec3(2.2)); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // (the seed and the age are the stand's; its middle mesh under its own pieces is for the shadow pass alone)
        int trW = int(abs(aInst.w) + 0.5);
        bool trGone = (trW & 4096) != 0 || ${GONE_GLSL};
        vSeed = float((trW >> 6) & 63) / 63.0; vAge = float(trW & 63) / 63.0;
        float trP = floor(aCol.a * 255.0 + 0.5);
        vUvT = uv; vA = vec4(aA.x, mod(aA.y, 8.0), aA.zw / 255.0); if (aInst.w < 0.0 && vA.y > 4.5) vA.y = 2.0; vCol = pow(aCol.rgb, vec3(2.2));
        vPainted = trP > 0.5 ? 1.0 : 0.0;
        vPaint = trP < 0.5 ? vec3(1.0) : trP < 1.5 ? trColour(aInst.x) : trP < 2.5 ? trColour(aInst.y) : trP < 3.5 ? trColour(aInst.z) : vCol;
        vPL = transformed; vPL.y += uClean;
        vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        if (trGone) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uAlb;
        #ifdef TRADE_FULL
          uniform sampler2DArray uNrm, uOrm;
        #endif
        uniform float uNight;
        varying vec2 vUvT; varying vec3 vCol; varying vec3 vPaint; varying vec3 vPW; varying vec3 vPL; varying float vAge;
        flat varying vec4 vA; flat varying float vPainted; flat varying float vSeed;
        vec3 trO = vec3(1.0, 0.8, 0.0); vec3 trUv = vec3(0.0); float trGlow = 0.0, trCloth = 0.0, trTex = 0.0;
        ${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', `
        float trKind = vA.y;
        trTex = trKind < 0.5 || trKind > 2.5 && trKind < 4.5 ? 1.0 : 0.0;
        trCloth = trKind > 2.5 && trKind < 3.5 ? 1.0 : 0.0;
        trUv = vec3(vUvT, vA.x);
        // (the derivatives here, outside the branches)
        vec2 trDx = dFdx(vUvT), trDy = dFdy(vUvT);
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
        } else {
          trC = vPainted > 0.5 ? vPaint : vCol;
          trGlow = step(4.5, trKind);
        }
        // ---- its age, in the stand's own frame: the sun's fading on what is painted, dust from the ground up, splashes
        float trBlot = fract(sin(dot(floor(vPL.xz * 9.0) + vSeed * 37.0, vec2(127.1, 311.7))) * 43758.5);
        trC = mix(trC, vec3(dot(trC, vec3(0.3333))) * 1.15 + 0.015, vAge * 0.28 * vPainted * (1.0 - trGlow));
        float trLow = 1.0 - smoothstep(0.0, 0.32, vPL.y);
        trC = mix(trC, vec3(0.30, 0.19, 0.12) * (0.9 + 0.2 * trBlot), trLow * (0.12 + 0.35 * vAge) * (1.0 - trGlow)
          * mix(0.25, 1.0, smoothstep(0.01, 0.12, dot(trC, vec3(0.3333)))));   // (little of it on charcoal: it would be brown)
        diffuseColor.rgb *= trC * (trTex > 0.5 ? 1.0 : mix(1.0, vA.z, 0.8));
        #ifdef TRADE_CLEAR
          // (glass shows by its edge and its shine; a drink, a tinted sheet or a full tank by its colour)
          float trHi = max(trC.r, max(trC.g, trC.b)), trSat = (trHi - min(trC.r, min(trC.g, trC.b))) / max(trHi, 0.01);
          vec3 trNv = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          float trRim = pow(1.0 - abs(dot(trNv, normalize(vViewPosition))), 3.0);
          diffuseColor.a = clamp(0.13 + 0.68 * smoothstep(0.12, 0.6, trSat) + 0.4 * trRim, 0.0, 0.92);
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
        #if NUM_DIR_LIGHTS > 0
          // the sun through a canopy or an awning, seen from under it: the cloth's own colour
          if (trCloth > 0.5) totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * max(0.0, -dot(normal, directionalLights[0].direction)) * 0.17;
        #endif
        if (trGlow > 0.5) totalEmissiveRadiance += diffuseColor.rgb * (0.12 + 2.6 * uNight);
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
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

interface Pack { geoms: THREE.BufferGeometry[]; flags: number[]; recipes: Float32Array; pieces: Float32Array; colours: Float32Array }

/** trade.bin (tools/trade/pack.py): every mesh a view of the file's own bytes */
export function parseTrade(buf: ArrayBuffer): Pack {
  const dv = new DataView(buf), u = (o: number) => dv.getUint32(o, true), [nm, nr, np, nc] = [4, 8, 12, 16].map(u);
  let o = 20 + nm * 16;
  const floats = (n: number) => { const f = new Float32Array(buf, o, n); o += n * 4; return f; };
  const recipes = floats(nr * RECIPE), pieces = floats(np * PIECE), colours = floats(nc);
  const geoms: THREE.BufferGeometry[] = [], flags: number[] = [];
  for (let k = 0; k < nm; k++) {
    const nv = u(20 + k * 16), ni = u(24 + k * 16), g = new THREE.BufferGeometry();
    flags.push(u(28 + k * 16));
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
  return { geoms, flags, recipes, pieces, colours };
}

/** what a ray met: which of the city's (its record's index; -1 - n the nth placed one), its recipe, place, foot */
/** the recipes' solid boxes, seven floats each: the recipe, its middle, its size */
const SOLIDS = new Float32Array(KINDS.kinds.flatMap((k, i) => ((k as { solid?: number[][] }).solid ?? []).flatMap((b) => [i, ...b])));

/** who stands at each recipe's stands, thirteen floats each (wasm/accra-trade set_people) */
const PEOPLE = new Float32Array(KINDS.kinds.flatMap((r) => {
  const { seller: s, customers: c = [] } = r as { seller?: { at: number[]; pose?: string } | null; customers?: number[][] }, at = s?.at ?? [0, 0, 0];
  return [...at, s ? (s.pose === 'sit' ? 1 : 0) : -1, Math.min(4, c.length), ...Array.from({ length: 4 }, (_, i) => c[i] ?? [0, 0]).flat()];
}));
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

  /** `far` Quality.trade, `near` Quality.tradeNear (m; 0 no near level); `ground`: the drawn ground's
   *  heights at points (local x, y pairs), written into `out` */
  constructor(scene: THREE.Scene, private readonly shared: SharedUniforms, private far: number, private near: number,
    private readonly ground: (xy: Float64Array, out: Float64Array) => void, private close = 0) {
    this.group.name = 'trade';
    scene.add(this.group);
  }

  /** the module, the meshes and their pictures, after the city is ready */
  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    const full = this.near > 0;
    if (!full) this.close = 0;
    const [out, geo, tex, closeGeo, closeTex] = await Promise.all([
      init(), fetch(`${TEX_ROOT}trade.bin`).then((r) => { if (!r.ok) throw new Error(`trade.bin: HTTP ${r.status}`); return r.arrayBuffer(); }),
      full ? loadKtx2(renderer, ['albedo', 'normal', 'orm'].map((k) => `${TEX_ROOT}trade_${k}.ktx2`), { color: [true, false, false], aniso: 4 })
        : loadKtx2(renderer, [`${TEX_ROOT}trade_small.ktx2`], { color: [true], aniso: 2 }),
      this.close > 0 ? fetch(`${TEX_ROOT}trade_close.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)) : null,
      this.close > 0 ? loadKtx2(renderer, ['albedo', 'normal', 'orm'].map((k) => `${TEX_ROOT}trade_close_${k}.ktx2`), { repeat: true, color: [true, false, false], aniso: 8 }) : null,
    ]);
    const p = this.pack = parseTrade(geo);
    this.mem = out.memory;
    const core = this.core = new TradeCore(p.geoms.length, p.recipes, p.pieces, p.colours);
    this.meshes = new Array(p.geoms.length).fill(null);
    const maps: Maps = { albedo: tex.textures[0], normal: tex.textures[1] ?? null, orm: tex.textures[2] ?? null };
    this.maps = maps;
    this.mats = [tradeMaterial(this.shared, maps, false), ...(full ? [tradeMaterial(this.shared, maps, true)] : [])];
    memory.add('trade', tex.gpuBytes + geo.byteLength);
    if (closeGeo && closeTex) {
      const c = parseTrade(closeGeo), cm: Maps = this.closeMaps = { albedo: closeTex.textures[0], normal: closeTex.textures[1], orm: closeTex.textures[2] };
      this.closeFrom = p.geoms.length;
      p.geoms.push(...c.geoms);
      p.flags.push(...c.flags.map((f) => f | NEAR_AT));
      this.meshes = new Array(p.geoms.length).fill(null);
      core.set_close(this.close, p.geoms.length, new Int32Array(CLOSE.swaps.flat()));
      this.mats.push(tradeMaterial(this.shared, cm, false, null, true), closeClearMaterial(this.shared, cm));
      memory.add('trade', closeTex.gpuBytes + closeGeo.byteLength);
    } else this.close = 0;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(this.group, [...this.mats, this.mats[0]].map((m, i, all) => {
      const w = new THREE.InstancedMesh(p.geoms[0].clone(), m, 1), caster = i === all.length - 1;
      if (i === 3) w.geometry.setAttribute('aDrop', new THREE.BufferAttribute(new Uint16Array(p.geoms[0].getAttribute('position').count * 2), 2, true));
      w.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
      w.setMatrixAt(0, zero);
      w.name = caster ? 'props' : 'trade_warm';
      w.castShadow = caster;
      if (caster) w.customDepthMaterial = this.depth;
      return w;
    }), true);
    core.set_solids(SOLIDS);
    core.set_people(PEOPLE);
    core.set_lamps(LAMPS);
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

  private mesh(k: number, cap: number): THREE.InstancedMesh {
    const old = this.meshes[k], src = this.pack!.geoms[k], flag = this.pack!.flags[k];
    if (old) { this.group.remove(old); old.dispose(); memory.remove('trade', old.instanceMatrix.count * 80); }
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
    g.setIndex(src.getIndex());
    g.boundingSphere = src.boundingSphere;
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(g, this.mats[(flag & NEAR_AT ? 2 : 0) + (flag & CLEAR && this.mats.length > 1 ? 1 : 0)], cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    // (the middle meshes are small casters with the street's props; the rest cast nothing: src/render/lighting)
    m.name = flag & CASTS ? 'props' : k < 2 ? 'trade_far' : flag & CLEAR ? (flag & NEAR_AT ? 'trade_close_clear' : 'trade_glass') : 'trade_near';
    m.castShadow = (flag & CASTS) !== 0;
    if (m.castShadow) m.customDepthMaterial = this.depth;
    m.receiveShadow = !(flag & CLEAR) || (flag & NEAR_AT) !== 0;
    memory.add('trade', cap * 80);
    this.meshes[k] = m;
    this.group.add(m);
    return m;
  }

  private readonly depth = tradeDepth();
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
  /** the one the city stands at a place (within 0.35 m), as the city has it */
  at(x: number, y: number): Float32Array | null { const i = this.within(x - 0.35, y - 0.35, x + 0.35, y + 0.35); return i.length ? this.record(i[0]) : null; }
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
    for (const m of this.meshes) if (m) m.visible = on && m.count > 0;
  }
  /** its two reaches set at run time (for an A/B, and the page of its own: playground/trade.html) */
  setReach(far: number, near: number): void { this.far = far; this.near = this.mats.length > 1 ? near : 0; this.dirty = true; }

  /** once a frame: the camera (three's axes) and the hour (0..24); the lists only when due */
  update(p: THREE.Vector3, hour: number): void {
    if (this.warmed?.()) this.warmed = null;
    const core = this.core;
    if (!core || !this.mem) return;
    // (the shops' goods came or went: their solids again, once in 180 frames at most)
    if (++this.frontsAt > 180 && core.fronts_moved()) { this.frontsAt = 0; this.version++; }
    const step = this.step;
    if (!this.dirty && Math.abs(p.x - this.lastX) < step && Math.abs(p.z - this.lastZ) < step && Math.abs(p.y - this.lastY) < step
      && Math.abs(hour - this.lastHour) < HOUR && this.cullVersion === viewCull.version) return;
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
    // (stands come in reach for the first time: the ground under them, then the lists at the next frame)
    const n = core.asked();
    if (n) {
      this.ground(new Float64Array(this.mem.buffer, core.points_ptr(), n * 8), new Float64Array(this.mem.buffer, core.heights_ptr(), n * 4));
      core.grounded();
      this.dirty = true;
      this.changes++;
    }
    const buf = this.mem.buffer;
    for (let i = 0; i < 3; i++) this.shown[i] = core.at_level(i);
    for (let k = 0; k < this.meshes.length; k++) {
      const c = core.count(k);
      let m = this.meshes[k];
      if (c && (!m || c > m.instanceMatrix.count)) m = this.mesh(k, Math.max(8, Math.ceil(c * 1.5)));
      if (!m) continue;
      m.count = c;
      m.visible = this.visible && c > 0;
      if (!c) continue;
      const a = m.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute;
      (m.instanceMatrix.array as Float32Array).set(new Float32Array(buf, core.mats_ptr(k), c * 16));
      (a.array as Float32Array).set(new Float32Array(buf, core.insts_ptr(k), c * 4));
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, c * 16); m.instanceMatrix.needsUpdate = true;
      a.clearUpdateRanges(); a.addUpdateRange(0, c * 4); a.needsUpdate = true;
    }
  }

  get draws(): number { let n = 0; for (const m of this.meshes) if (m?.count) n++; return n; }
  get total(): number { return this.core?.total() ?? 0; }
}
