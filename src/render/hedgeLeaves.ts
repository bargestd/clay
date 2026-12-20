// The hedges' leaves (Kobina, 16 Oct 2026: "fake leaves like the trees do, and look really good on High and Ultra
// without sacrificing performance"): a hedge is drawn as the trees' canopies are (src/render/vegetation.ts leafMaterial,
// spiderbench's leaf shader), with the trees' own leaf atlas (and its per-leaf normals on High and Ultra), loaded once
// for them: no texture of its own.
//   core   the solid lumpy section (src/gen/hedges.ts) with the atlas laid over it as a canopy's core has it: leaf
//          coverage on the solid mass, deep shade between, its silhouette ragged with the leaves' coverage. Within the
//          cards' reach it is the shade behind them; beyond it, it is the hedge's face, lit as the outer leaves are and
//          in flower (the cards hand over to it as they shrink away)
//   cards  leaf-spray quads over the core, facing out of it (bent normals: the hedge reads as a mass, the atlas's
//          normals as leaves), the thin-leaf light through them, a flutter in the wind, the edge-on ones dissolved;
//          ranked so fewer and larger ones stand in for them further away (a canopy's continuous level of detail), the
//          ones on the far side shrunk away, all of them gone by `Quality.hedgeCards`; some in the plant's flower colour
// The tones are each plant's (src/data/worldEdits.ts HEDGE_PLANTS), not the trees' palette. Until the atlas is in (and
// where it never is: Low, the trees off) the hedges keep their noise shader (src/render/lines.ts createHedgeMaterial).
import * as THREE from 'three';
import { HEDGE_PLANTS } from '../data/worldEdits';
import type { HedgeCards } from '../gen/hedges';
import { lineCommon } from './lines';
import { grassWind } from './grassGlsl';
import type { SharedUniforms } from './materials';

const lin = (hex: number) => { const c = new THREE.Color().setHex(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
const P = HEDGE_PLANTS;
const PLANTS = /* glsl */ `
  const vec3 H_LEAF[${P.length}] = vec3[](${P.map((p) => lin(p.leaf)).join(', ')});
  const vec3 H_DARK[${P.length}] = vec3[](${P.map((p) => lin(p.dark)).join(', ')});
  const vec3 H_FLOWER[${P.length}] = vec3[](${P.map((p) => lin(p.flower ?? 0)).join(', ')});`;

/** the leaf kit the trees load (src/render/vegetation.ts Vegetation.leafKit) */
export interface LeafKit { col: THREE.Texture; nrm: THREE.Texture | null; sky: { value: number }; season: { value: THREE.Vector2 } }

/** the sun's light and direction as three's light loop leaves them (as src/render/vegetation.ts does) */
function lightsWithSunCapture(): string {
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (!chunk.includes(call)) throw new Error('hedge leaves: three\'s light loop changed');
  return 'vec3 leafSun = vec3(0.0); vec3 leafSunDir = vec3(0.0, 1.0, 0.0);\n' + chunk.split(call).join(`leafSun = directLight.color; leafSunDir = directLight.direction;\n${call}`);
}

/** a stand-in for the atlas until it is in: the programs compile with it (the same format: no other program) */
function placeholder(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat);
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** the leaf shading both share: the tone of a leaf by the atlas's channels, its shade, the light through it */
const LEAF_PARS = /* glsl */ `
  uniform sampler2D uLeafN; uniform float uLeafSky; uniform vec2 uLeafSeason; uniform vec4 uCardLod;
  ${PLANTS}
  float hedgeIGN(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  // a leaf's colour: the plant's sunlit and shaded tones by the atlas's hue selector and the card's own variation,
  // a scatter of dry leaves, the harmattan's dust
  vec3 hedgeLeaf(int pi, vec4 tx, float vary) {
    float hsel = tx.g * 0.8 + vary * 0.55 - 0.18;
    vec3 leaf = mix(H_LEAF[pi] * (0.93 + 0.14 * vary), H_DARK[pi], smoothstep(0.15, 0.85, hsel));
    float l = dot(leaf, vec3(0.2126, 0.7152, 0.0722));
    leaf = mix(leaf, mix(leaf, vec3(l), 0.25) * vec3(1.22, 1.02, 0.84), uLeafSeason.x * 0.6);
    float odd = fract(tx.g * 13.7 + vary * 5.3);
    leaf = odd > 0.97 ? vec3(0.13, 0.06, 0.025) : (odd < 0.015 ? vec3(0.16, 0.14, 0.035) : leaf);
    return leaf * (0.42 + 0.72 * tx.r);
  }`;

/** the per-leaf normals from the atlas in the derivative frame (as the trees' cards), `k` their strength */
const LEAF_NORMAL = (strong: string) => /* glsl */ `
  {
    vec3 mapN = texture2D(uLeafN, leafUv).xyz * 2.0 - 1.0;
    mapN.xy *= ${strong};
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
    vec3 Tt = q1p * gx.x + q0p * gy.x, Bt = q1p * gx.y + q0p * gy.y;
    float det = max(dot(Tt, Tt), dot(Bt, Bt));
    float sc = det == 0.0 ? 0.0 : inversesqrt(det);
    normal = normalize(normal * max(mapN.z, 0.3) + (Tt * mapN.x + Bt * mapN.y) * sc * 0.9);
  }`;

/** thin-leaf translucency and the sky's warm light through the leaves (the trees' terms) */
const LEAF_LIGHT = /* glsl */ `#include <lights_fragment_end>
  {
    vec3 V = normalize(vViewPosition);
    float thr = pow(clamp(dot(-V, leafSunDir), 0.0, 1.0), 4.0);
    float back = clamp(dot(-normal, leafSunDir), 0.0, 1.0);
    float k = leafExpo * leafExpo * (1.0 - twig);
    reflectedLight.directDiffuse += diffuseColor.rgb * leafSun * RECIPROCAL_PI * k * (thr * 2.2 + back * 0.6);
  }`;

export interface HedgeLeafMaterials {
  core: THREE.MeshStandardMaterial;
  cards: THREE.MeshStandardMaterial;
  /** the atlas is in: the materials take it */
  setKit(kit: LeafKit): void;
  /** a few times a second: the sky's light and the season, as the trees have them */
  update(): void;
  ready: boolean;
}

/** both materials, made at load (their programs compiled then, on a stand-in atlas); `nrm`: the atlas has normals
 *  (High and Ultra); `cardR`: Quality.hedgeCards (m) */
export function createHedgeLeafMaterials(shared: SharedUniforms, nrm: boolean, cardR: number): HedgeLeafMaterials {
  const ph = placeholder();
  const u = {
    uLeafN: { value: ph as THREE.Texture },
    uLeafSky: { value: 1 },
    uLeafSeason: { value: new THREE.Vector2(0.4, 0) },
    // cards' reach (m), the distance within which every card shows (m), wind, -
    uCardLod: { value: new THREE.Vector4(cardR, 10, 1, 0) },
  };
  let kit: LeafKit | null = null;

  // ---- the core
  const core = new THREE.MeshStandardMaterial({ map: ph, alphaTest: 0.42, roughness: 0.8, metalness: 0 });
  core.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    lineCommon(sh, shared,
      'attribute vec2 aUv;\nattribute vec4 aHedge;\nvarying vec2 vLUv;\nflat varying vec3 vPlant;\nvarying float vHf;',
      'vLUv = aUv; vPlant = aHedge.xyz * vec3(255.0, 1.0, 1.0); vHf = aHedge.w;',
      `varying vec2 vLUv;\nflat varying vec3 vPlant;\nvarying float vHf;\n${LEAF_PARS}`);
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = aUv * 0.9;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        // the canopy's core: leaf texture where it has coverage, deep shade otherwise; its grazing surface (the
        // silhouette) takes the leaves' coverage, so the mass never shows a faceted edge
        int pi = min(int(vPlant.x + 0.5), ${P.length - 1});
        vec2 leafUv = fract(vMapUv), gx = dFdx(vMapUv), gy = dFdy(vMapUv);
        vec4 tx = textureGrad(map, leafUv, gx, gy);
        vec4 t2 = textureGrad(map, fract(vMapUv * 0.7 + 0.31), gx * 0.7, gy * 0.7);
        float cov = max(tx.a, t2.a);
        tx = tx.a > 0.5 ? tx : t2;
        float twig = step(0.96, tx.g);
        tx.r = twig > 0.5 ? 0.55 : (tx.a > 0.5 ? tx.r * 0.85 : 0.45); tx.b = 0.0; tx.g = min(tx.g, 0.94);
        float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        tx.a = facing > 0.45 ? 1.0 : cov;
        diffuseColor.a *= tx.a;
        float vary = lnN(vLUv * 1.3 + 7.0);
        vec3 c = hedgeLeaf(pi, tx, vary);
        // within the cards' reach the core is the shade behind them; beyond it, the hedge's face (as its outer leaves)
        float dist = length(vHazeW - cameraPosition);
        float face = uCardLod.x > 0.0 ? smoothstep(uCardLod.x * 0.55, uCardLod.x * 0.95, dist) : 1.0;
        float expo = clamp(vHf, 0.0, 1.0);
        float occ = mix(mix(0.3, 0.55, expo) * (0.75 + 0.5 * tx.r), mix(0.45, 1.0, pow(expo, 1.2)), face);
        // its flowers where the cards no longer carry them
        if (vPlant.y > 0.0 && dot(H_FLOWER[pi], vec3(1.0)) > 0.0) {
          float fl = lnN(vLUv * (pi == 3 ? 1.6 : 3.2) + 31.0) * 0.75 + tx.r * 0.25, th = 1.0 - vPlant.y * (pi == 3 ? 0.55 : 0.36);
          c = mix(c, H_FLOWER[pi] * (0.7 + 0.5 * tx.r), smoothstep(th, th + 0.06, fl) * smoothstep(0.3, 0.6, expo) * face);
        }
        diffuseColor.rgb *= c * occ;
        float leafExpo = expo * face;`)
      .replace('#include <alphatest_fragment>', `
        { float n = hedgeIGN(floor(gl_FragCoord.xy) + 17.0); if (diffuseColor.a < mix(0.3, 0.58, n)) discard; diffuseColor.a = 1.0; }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal);
        ${nrm ? LEAF_NORMAL('2.2') : ''}`)
      .replace('#include <lights_fragment_begin>', lightsWithSunCapture())
      .replace('#include <lights_fragment_end>', LEAF_LIGHT)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.11, 0.095, 0.06) * leafExpo * uLeafSky;');
  };
  core.customProgramCacheKey = () => `hedge-core-${nrm ? 'n' : ''}`;

  // ---- the cards
  const cards = new THREE.MeshStandardMaterial({ map: ph, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78, metalness: 0 });
  cards.onBeforeCompile = (sh) => {
    // (the one wind's speed on the flutter, the grass's uniform: src/core/wind.ts, 1 at the sea breeze, 0 still air)
    Object.assign(sh.uniforms, u, grassWind);
    lineCommon(sh, shared,
      /* glsl */ `attribute vec3 aC; attribute vec4 aN; attribute vec4 aP; attribute vec4 aV;
        uniform vec4 uCardLod; uniform vec4 uClock; uniform vec4 uWindAir;
        varying vec4 vCard; flat varying float vPlantF; flat varying float vBloom;`,
      /* glsl */ `{
        // the card's frame: facing out of the hedge, turned about that by its roll
        vec3 n = normalize(aN.xyz);
        float roll = aN.w * 3.14159265;
        vec3 up = abs(n.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 t0 = normalize(cross(up, n)), b0 = cross(n, t0);
        vec3 T = t0 * cos(roll) + b0 * sin(roll), B = b0 * cos(roll) - t0 * sin(roll);
        float size = aP.x * 1.275, expo = aP.z, rank = aP.w;
        vec3 tc = cameraPosition - aC;
        float d = max(length(tc), 0.5);
        // the share of the cards shown at this distance (the first by rank); the rest shrink to nothing, the kept grow
        float keep = clamp(uCardLod.y / d, 0.22, 1.0);
        float k = 1.0 - smoothstep(keep - 0.05, keep + 0.05, rank);
        // a card on the far side, behind the core, is not drawn (not close up, where a hedge is seen round)
        float cut = mix(-0.25, -1.3, smoothstep(0.55, 1.0, keep));
        k *= smoothstep(cut - 0.25, cut, dot(n, tc / d));
        // none beyond the cards' reach: the core carries the look there
        k *= 1.0 - smoothstep(uCardLod.x * 0.7, uCardLod.x * 0.95, d);
        vec3 p = aC + (T * position.x + B * position.y) * (size * k * mix(1.0, inversesqrt(keep), 0.55));
        // the outer sprays flutter
        p += vec3(sin(uClock.x * 4.1 + dot(p, vec3(3.1, 1.7, 2.3))), 0.0, sin(uClock.x * 3.3 + dot(p, vec3(1.9, 2.9, 1.3)))) * (0.02 * uCardLod.z * uWindAir.z) * expo;
        transformed = p;
        float tile = mod(aP.y * 255.0, 4.0);
        vMapUv = (vec2(mod(tile, 2.0), floor(tile * 0.5)) + uv) * 0.5;
        vCard = vec4(expo, aV.x, aV.y, k);
        vPlantF = floor(aP.y * 255.0 / 8.0 + 0.001);
        vBloom = mod(floor(aP.y * 255.0 / 4.0 + 0.001), 2.0);
      }`,
      `varying vec4 vCard; flat varying float vPlantF; flat varying float vBloom;\n${LEAF_PARS}`);
    sh.vertexShader = sh.vertexShader
      // (the bent normal: out of the hedge, the same at the card's four corners)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = normalize(aN.xyz);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        int pi = min(int(vPlantF + 0.5), ${P.length - 1});
        vec2 leafUv = vMapUv, gx = dFdx(vMapUv), gy = dFdy(vMapUv);
        vec4 tx = textureGrad(map, leafUv, gx, gy);
        // cards seen edge-on smear the texture: dissolve them (the neighbouring cards fill in)
        vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        tx.a *= smoothstep(0.12, 0.4, abs(dot(fn, normalize(vViewPosition))));
        diffuseColor.a *= tx.a;
        float twig = step(0.97, tx.g);
        vec3 c = vBloom > 0.5 ? H_FLOWER[pi] * (0.55 + 0.75 * tx.r) * (0.85 + 0.3 * vCard.y) : hedgeLeaf(pi, tx, vCard.y);
        float expo = vCard.x;
        // self-occlusion: deep and low leaves and the back of each spray fall into shade
        float occ = mix(0.4, 1.0, pow(expo, 1.4)) * mix(0.62, 1.0, tx.b);
        c = twig > 0.5 ? vec3(0.085, 0.06, 0.042) : c;
        diffuseColor.rgb *= c * occ;
        float leafExpo = expo;`)
      .replace('#include <alphatest_fragment>', `
        { float n = hedgeIGN(floor(gl_FragCoord.xy) + 17.0); if (diffuseColor.a < mix(0.3, 0.58, n)) discard; diffuseColor.a = 1.0; }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal);
        ${nrm ? LEAF_NORMAL('1.0') : ''}`)
      .replace('#include <lights_fragment_begin>', lightsWithSunCapture())
      .replace('#include <lights_fragment_end>', LEAF_LIGHT)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.13, 0.1, 0.06) * uLeafSky;');
  };
  cards.customProgramCacheKey = () => `hedge-cards-${nrm ? 'n' : ''}`;

  const out: HedgeLeafMaterials = {
    core, cards, ready: false,
    setKit(k) {
      kit = k;
      core.map = cards.map = k.col;
      if (k.nrm) u.uLeafN.value = k.nrm;
      out.ready = true;
      out.update();
    },
    update() {
      if (!kit) return;
      u.uLeafSky.value = kit.sky.value;
      u.uLeafSeason.value.copy(kit.season.value);
    },
  };
  return out;
}

/** a chunk's cards as a geometry: one quad, drawn once a card (its record as instance attributes) */
export function cardGeometry(c: HedgeCards, bufs: THREE.BufferAttribute[]): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3);
  const uv = new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2);
  g.setAttribute('position', quad);
  g.setAttribute('uv', uv);
  // (a normal, or three would shade the cards flat: the vertex shader puts the card's own bent one in its place)
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
  for (const [name, array, size, norm] of [['aC', c.centre, 3, false], ['aN', c.facing, 4, true], ['aP', c.prm, 4, true], ['aV', c.vary, 4, true]] as const) {
    const a = new THREE.InstancedBufferAttribute(array, size, norm);
    g.setAttribute(name, a);
    bufs.push(a);
  }
  g.instanceCount = c.count;
  const b = c.bounds;
  g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}

export const cardBytes = (c: HedgeCards | null | undefined): number => (c ? c.centre.byteLength + c.facing.byteLength + c.prm.byteLength + c.vary.byteLength : 0);
