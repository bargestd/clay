// The hair's look on the stage (ADR-0012): Clay's hair system's own materials, fed from the stage.
//
// - **Strands** (short hair, beard, moustache, brows, sideburns, lashes): his strand material (render/strandMaterial.ts)
//   as it is, with one splice before his world transform: the strand, grown on the hair's head, is set on the
//   character's skin where its root is bound (fit.ts: the root's place, the triangle's turn, the head's size), and the
//   expressions carry it as they carry the skin under it (stage.ts EXPR_GLSL at the root's nearest corner: a lash rides
//   its lid, a brow its brow).
// - **Cards** (long hair, braids, the stand-ins, an afro's body): Clay's street hair's way (src/hair/street.ts): three's
//   standard material, cut by the atlas's alpha to coverage, lit by his hair shading (render/glsl.ts hairBsdf) in place
//   of the standard one for each light; his strand atlas at its full size (the mask and the flow, as his viewer draws
//   his cards near: the street's is the same halved, for heads a few hundred pixels high).
// - **His uniforms** (lights, shadow, swing, colour) are built here as his HairSystem builds them; the lights follow the
//   stage's (its key, fill and rim, or the sun), the colour the DNA's.
import * as THREE from 'three';
import { rootSphere } from './place';
import { createStrandMaterial, strandRibbon } from '../../hair/vendor/render/strandMaterial';
import { headFieldTexture, swingGlsl, swingUniforms } from '../../hair/vendor/render/swing';
import { shortEdges } from '../../hair/vendor/render/cardView';
import { hairBsdf, LIGHT_COUNT } from '../../hair/vendor/render/glsl';
import { shellUniforms } from '../../hair/vendor/render/shellMaterial';
import { CROWN } from '../../hair/vendor/head/scalp';
import type { GrownCards, GrownStrands } from './protocol';
import type { RootKeep } from './fit';

/** his strand material's and head material's shared uniforms, as HairSystem's constructor makes them (his defaults);
 *  the hair's own shadow map off (the stage's shadows are three's) */
export function hairShared(): Record<string, THREE.IUniform> {
  const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const shadow = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  shadow.needsUpdate = true;
  const cube = new THREE.CubeTexture(Array.from({ length: 6 }, () => {
    const t = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    t.needsUpdate = true;
    return t;
  }) as unknown as HTMLImageElement[]);
  cube.needsUpdate = true;
  const live = new THREE.DataTexture(new Float32Array(1024 * 2 * 4), 1024, 2, THREE.RGBAFormat, THREE.FloatType);
  live.minFilter = live.magFilter = THREE.NearestFilter;
  live.needsUpdate = true;
  return {
    // the drag's slopes by render vertex (runtime.ts liveSlopes), for the strands' roots
    uLiveTex: { value: live }, uLiveRows: { value: 1 },
    uLightDir: { value: Array.from({ length: LIGHT_COUNT }, () => v3(0, 1, 0)) },
    uLightColor: { value: Array.from({ length: LIGHT_COUNT }, () => v3()) },
    uSkyColor: { value: v3() },
    uGroundColor: { value: v3() },
    uUp: { value: v3(0, 1, 0) },
    uShadowMap: { value: shadow },
    uShadowTexel: { value: new THREE.Vector2(1, 1) },
    uShadowRange: { value: 1 },
    uShadowEnabled: { value: 0 },
    uShadowMatrix: { value: new THREE.Matrix4() },
    ...swingUniforms(headFieldTexture(null)),
    // his coat's numbers (render/shellMaterial.ts shellUniforms), which his strand material reads too: how far the
    // short hair lies along its combing (uShellLean, his 0.9: without it every strand stands straight up off the
    // skin), the 360 waves' ripples (uShellWaves) and the crown they run out from (uCrown). The worker sends the
    // style's (grow.ts strandsOf); a uniform the material lacks is dropped (StrandMesh), so they must be here
    ...shellUniforms(),
    uCrown: { value: v3(CROWN[0], CROWN[1], CROWN[2]) },
    uPartColor: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    uScalpMap: { value: cube },
    uScalpCentre: { value: v3(0, -0.01, 0) },
    uEdgeNoise: { value: 0 },
    uSoftness: { value: 0.2 },
    uClumpSize: { value: 0.006 },
    uShellClump: { value: 0 },
    uHairBase: { value: v3(0.1, 0.06, 0.03) },
    uHairRoughness: { value: 0.32 },
    uShadowDensity: { value: 140 },
    uAmbient: { value: 1 },
    uGrey: { value: 0 },
    uDyeColor: { value: v3(0.6, 0.4, 0.15) },
    uDye: { value: new THREE.Vector4(0, 0.5, -1, 0.12) },
    uScalpShade: { value: 1 },
    uDebug: { value: 0 },
    // (the head's size against the base's, over his head space's scale: a strand's length on this character)
    uBScale: { value: 1 },
    // the cards' gravity and wind (CARD_SWING): his head space's turn into the cards' (the head's turn when they were
    // fitted), the wind (m, his head space) and its clock (s)
    uHeadRot: { value: new THREE.Matrix3() },
    uWind: { value: v3() },
    uTime: { value: 0 },
  };
}

/** the hair views (his HairSystem.debug): what the cards show in place of their shading; 8 his cards view (the cards
 *  as flat clay quads with their outlines, the strands as plain ribbons) */
export const HAIR_VIEWS = [
  { id: 0, name: 'Beauty', hint: 'The hair as it looks' },
  { id: 1, name: 'Alpha', hint: 'The cards\' coverage: the atlas\'s mask' },
  { id: 2, name: 'Root → tip', hint: 'Along each card, from the root (dark) to the tip' },
  { id: 3, name: 'Strand ID', hint: 'Each strand of the atlas by its number' },
  { id: 4, name: 'Flow', hint: 'The strands\' direction in the card' },
  { id: 5, name: 'Occlusion', hint: 'The baked ambient occlusion' },
  { id: 6, name: 'Tangent', hint: 'The strands\' direction, as colour' },
  { id: 8, name: 'Cards', hint: 'The cards as quads with their outlines; strands as plain ribbons' },
] as const;
export const CARDS_VIEW = 8;

// the cards' gravity and wind, his (render/swing.ts swingCard, render/hairMaterial.ts's wind) on his head space's
// places (hPos, the card as grown), the move carried onto the character by the head's turn at the fit and its size:
// the CPU's fit (fit.ts) warps the cards onto the body; the GPU swings them every frame from there. The hair keeps
// out of the head (his head field) as it swings
const CARD_SWING = /* glsl */ `
${swingGlsl}
attribute vec3 hPos; attribute vec4 hD; attribute vec4 hSw; attribute vec4 hHe; attribute vec4 hRi; attribute float hRe;
uniform mat3 uHeadRot; uniform float uBScale; uniform vec3 uWind; uniform float uTime;
vec3 hairSwing(out float own, out float yaw) {
  vec3 hp = hPos, hq = hp;
  own = 0.0; yaw = 0.0;
  if (swings(hSw.w)) hq = swingCard(hp, hSw, hHe, hRi, hRe, own, yaw);
  float ph = hD.y * 6.2831853 + uTime * 2.3;
  float gust = 0.6 + 0.4 * sin(uTime * 0.7 + hp.x * 9.0);
  hq += uWind * (sin(ph) * 0.65 + sin(ph * 2.37 + 1.3) * 0.35) * hD.x * hD.x * gust;
  return uHeadRot * (hq - hp) * uBScale;
}`;
const swingOf = (shared: Record<string, THREE.IUniform>) => {
  const o: Record<string, THREE.IUniform> = {};
  for (const k of ['uSwing', 'uHang', 'uSwingHold', 'uSwingFree', 'uTurn', 'uHeadField', 'uFieldMin', 'uFieldInv', 'uHeadRot', 'uBScale', 'uWind', 'uTime']) o[k] = shared[k];
  return o;
};

/** the splice: the strand from the hair's head onto the character (fit.ts placeBound), then the expressions at its
 *  root (chmExpr turns the root's normal; chmRoll turns the strand with it) */
// (the drag's slopes are read from a texture by the root's render vertex, aBRoot.w: a face's strands have 14
// attributes already, and the GPU 16 at most)
const BIND_PARS = /* glsl */ `
attribute vec4 aBRoot;
attribute vec4 aBRot;
uniform float uBScale;
uniform float uLiveUp;
uniform float uLiveDown;
uniform highp sampler2D uLiveTex;
uniform float uLiveRows;
vec3 hmLive() {
  if (uLiveUp == 0.0 && uLiveDown == 0.0) return vec3(0.0);
  int v = int(aBRoot.w + 0.5);
  ivec2 c = ivec2(v % 1024, v / 1024);
  return uLiveUp * texelFetch(uLiveTex, c, 0).xyz + uLiveDown * texelFetch(uLiveTex, c + ivec2(0, int(uLiveRows)), 0).xyz;
}
// (aBRot: the turn's x, y and z, its w >= 0 left out; in its place the root's share kept)
vec3 hmTurn(vec3 q, vec3 v) { return v + 2.0 * cross(q, cross(q, v) + sqrt(max(0.0, 1.0 - dot(q, q))) * v); }
`;
const BIND_MAIN = /* glsl */ `
  {
    vec3 hmN0 = hmTurn(aBRot.xyz, normalize(aNrm)), hmN1 = hmN0;
    vec3 hmR = chmExpr(aBRoot.xyz + hmLive(), hmN1);
    p = hmR + chmRoll(hmN0, hmN1, hmTurn(aBRot.xyz, (p - aRoot) * uBScale));
    T = chmRoll(hmN0, hmN1, hmTurn(aBRot.xyz, T));
    Nn = chmRoll(hmN0, hmN1, hmTurn(aBRot.xyz, Nn));
  }
  vec4 wp = modelMatrix * vec4(p, 1.0);`;

// (each root's share kept on the character, aBRot.w, fit.ts placeBound: the hair as thick on each of hm08's triangles
// as the skin's stretch round it says; never a lash's, all of which are drawn)
const DENS_AT = '  if (aRnd.y >= dens || keep >= uStrandKeep || len < 0.00015) {';
const BIND_DENS = /* glsl */ `
#ifdef FACIAL
  dens *= mix(aBRot.w, 1.0, unmapped);
#else
  dens *= aBRot.w;
#endif
`;

/** the stage's live drag (its two uniforms: how far up or down the dragged parameter is from the live set's) */
export interface LiveDrag { uUp: THREE.IUniform; uDown: THREE.IUniform }

/** his strand material, set on the character: `expr` the stage's expression uniforms (shared objects), `exprGlsl`
 *  its shader code; `live` the drag (a root moves with the skin under it as the body's slopes move it) */
export function strandMaterial(shared: Record<string, THREE.IUniform>, facial: boolean, expr: Record<string, THREE.IUniform>, exprGlsl: string, live: LiveDrag,
  own: Record<string, THREE.IUniform> = {}): THREE.ShaderMaterial {
  const m = createStrandMaterial(shared, facial);
  const at = 'vec4 wp = modelMatrix * vec4(p, 1.0);';
  if (!m.vertexShader.includes(at)) throw new Error('hair: his strand shader has changed (no world transform to splice before)');
  if (!m.vertexShader.includes(DENS_AT)) throw new Error('hair: his strand shader has changed (no density test to splice before)');
  m.vertexShader = exprGlsl + BIND_PARS + m.vertexShader.replace(at, BIND_MAIN).replace(DENS_AT, BIND_DENS + DENS_AT);
  // (`own`: a set's own in place of the shared: the body hair's scale, colours and dye)
  Object.assign(m.uniforms, expr, { uBScale: shared.uBScale, uLiveUp: live.uUp, uLiveDown: live.uDown, uLiveTex: shared.uLiveTex, uLiveRows: shared.uLiveRows }, own);
  return m;
}

/** one set of strands as a mesh: his ribbon, instanced; the bound places filled by `place` */
export class StrandMesh {
  readonly mesh: THREE.Mesh;
  readonly geometry = new THREE.InstancedBufferGeometry();
  readonly broot: THREE.InstancedBufferAttribute;
  readonly brot: THREE.InstancedBufferAttribute;
  readonly expr: THREE.InstancedBufferAttribute;
  readonly eye: THREE.InstancedBufferAttribute;
  readonly seal: THREE.InstancedBufferAttribute;
  /** the share of its roots kept on the character (made at its first fit) */
  keep: RootKeep | null = null;
  constructor(readonly grown: GrownStrands, readonly material: THREE.ShaderMaterial, facial: boolean) {
    const g = this.geometry, n = grown.count;
    const rib = strandRibbon(grown.segments);
    g.setAttribute('position', new THREE.BufferAttribute(rib.position, 3));
    g.setIndex(new THREE.BufferAttribute(rib.index, 1));
    const inst = (a: Float32Array, k: number) => new THREE.InstancedBufferAttribute(a, k);
    g.setAttribute('aRoot', inst(grown.root, 3));
    g.setAttribute('aNrm', inst(grown.nrm, 3));
    g.setAttribute('aComb', inst(grown.comb, 3));
    g.setAttribute('aRnd', inst(grown.rnd, 4));
    g.setAttribute('aMap', inst(grown.map, 3));
    if (facial) {
      g.setAttribute('aLen', inst(grown.len ?? new Float32Array(n), 1));
      g.setAttribute('aLift', inst(grown.lift ?? new Float32Array(n), 1));
      g.setAttribute('aPull', inst(grown.pull ?? new Float32Array(n * 3), 3));
    } else g.setAttribute('aGather', inst(grown.gather ?? new Float32Array(n), 1));
    this.broot = inst(new Float32Array(n * 4), 4);
    this.brot = inst(new Float32Array(n * 4), 4);
    this.expr = inst(new Float32Array(n * 2), 2);
    this.eye = inst(new Float32Array(n), 1);
    this.seal = inst(new Float32Array(n * 3), 3);
    g.setAttribute('aBRoot', this.broot);
    g.setAttribute('aBRot', this.brot);
    g.setAttribute('aExpr', this.expr);
    g.setAttribute('aEye', this.eye);
    g.setAttribute('aSeal', this.seal);
    g.instanceCount = n;
    const u = material.uniforms;
    for (const [k, v] of Object.entries(grown.uniforms)) {
      const cur = u[k];
      if (!cur) continue;
      if (typeof v === 'number') cur.value = v;
      else if (Array.isArray(cur.value)) (cur.value as THREE.Vector4[]).forEach((x, i) => x.set(v[i * 4], v[i * 4 + 1], v[i * 4 + 2], v[i * 4 + 3]));
      else if (cur.value instanceof THREE.Vector3) cur.value.set(v[0], v[1], v[2]);
    }
    u.uSegments.value = grown.segments;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = facial ? 'hair-face-strands' : 'hair-strands';
    // (culled by its roots' sphere and the strands' reach, bound() at each fit; none until the first)
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = facial ? 0.6 : 0.5;
    const size = new THREE.Vector2();
    this.mesh.onBeforeRender = (r) => { u.uViewHeight.value = r.getDrawingBufferSize(size).y; };
  }

  /** the expressions' lists at each root's nearest corner, and that corner (for the drag's slopes) (render vertices:
   *  `of` hm08 vertex -> render vertex) */
  carry(of: Uint32Array, aExpr: ArrayLike<number> | null, aEye: ArrayLike<number> | null, aSeal: ArrayLike<number> | null): void {
    const vx = this.grown.bind.vertex, n = this.grown.count;
    const e = this.expr.array as Float32Array, y = this.eye.array as Float32Array, s = this.seal.array as Float32Array;
    const br = this.broot.array as Float32Array;
    for (let r = 0; r < n; r++) {
      const rv = of[vx[r]];
      br[r * 4 + 3] = rv;
      e[r * 2] = aExpr ? aExpr[rv * 2] : 0; e[r * 2 + 1] = aExpr ? aExpr[rv * 2 + 1] : 0;
      y[r] = aEye ? aEye[rv] : 0;
      s[r * 3] = aSeal ? aSeal[rv * 3] : 0; s[r * 3 + 1] = aSeal ? aSeal[rv * 3 + 1] : 0; s[r * 3 + 2] = aSeal ? aSeal[rv * 3 + 2] : 0;
    }
    this.expr.needsUpdate = this.eye.needsUpdate = this.seal.needsUpdate = this.broot.needsUpdate = true;
  }

  /** culled off the picture by where it grows (Kobina, 28 Nov 2026: "cull all that needs to be culled"): its roots'
   *  sphere as placed, and `reach` (m) about it for the strands' length, their swing and the wind. The head's million
   *  triangles weren't drawn less with the camera on the shoes */
  bound(reach: number): void {
    // (place.ts rootSphere: the hair's worker makes the same for a placing made there)
    const s = rootSphere(this.broot.array as Float32Array, this.grown.count, reach);
    if (!s) return;
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3]);
    this.mesh.frustumCulled = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

// the drag on a card's vertex: the slopes of the head's skin near it (runtime.ts), as the body's own
const LIVE_PARS = 'attribute vec3 aLiveUp; attribute vec3 aLiveDown; uniform float uLiveUp; uniform float uLiveDown;';
const LIVE_MAIN = 'transformed += uLiveUp * aLiveUp + uLiveDown * aLiveDown;';

/** the cards' material: street hair's (src/hair/street.ts hairMaterial) without the crowd: one person, one style */
export function cardMaterial(mask: THREE.Texture, flow: THREE.Texture, look: { base: THREE.IUniform; grey: THREE.IUniform; look: THREE.IUniform }, live: LiveDrag,
  shared: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  mat.alphaToCoverage = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, swingOf(shared), { uHairMask: { value: mask }, uHairFlow: { value: flow }, uHairBase: look.base, uHairGrey: look.grey, uHairLook: look.look,
      uLiveUp: live.uUp, uLiveDown: live.uDown, uHairDebug: shared.uDebug });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec4 hN; attribute vec4 hT;
        ${CARD_SWING}
        ${LIVE_PARS}
        varying vec4 vHD; varying vec3 vHT; varying vec2 vHUv; varying float vHKind;`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        vec3 objectNormal = normalize(hN.xyz + 1e-5);
        vec3 hTan = hT.xyz;
        float hOwn, hYaw;
        vec3 hOff = hairSwing(hOwn, hYaw);
        if (hOwn != 0.0 || hYaw != 0.0) {
          mat3 hRT = transpose(uHeadRot);
          objectNormal = uHeadRot * swingTurn(neckTurnDir(hRT * objectNormal, hYaw), hOwn);
          hTan = uHeadRot * swingTurn(neckTurnDir(hRT * hTan, hYaw), hOwn);
        }
        vHT = normalMatrix * hTan;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        ${LIVE_MAIN}
        transformed += hOff;
        vHD = hD; vHUv = uv; vHKind = floor(hN.w * 127.0 + 0.5);`);
    const bsdf = hairBsdf.replace('uniform float uSoftness;', 'float uSoftness;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2D uHairMask;
        uniform sampler2D uHairFlow;
        uniform vec3 uHairBase;
        uniform float uHairGrey;
        uniform vec4 uHairLook;
        uniform int uHairDebug;
        varying vec4 vHD; varying vec3 vHT; varying vec2 vHUv; varying float vHKind;
        vec3 hDbgA_; vec3 hDbgF_;
        float pow5(float x) { float x2 = x * x; return x2 * x2 * x; }
        ${bsdf}
        vec3 hT_; vec3 hBase_; vec3 hGreyBase_; float hGrey_; float hOcc_;
        // (the game's lamps set it: src/render/lights/glsl.ts)
        float hLamp_ = 1.0;
        #define LL_HAIR hLamp_
        float hHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace('#include <map_fragment>', /* glsl */ `
      {
        vec3 hA = texture2D(uHairMask, vHUv).rgb;
        vec3 hF = texture2D(uHairFlow, vHUv).rgb;
        bool hBody = vHKind > 2.5;
        vec2 hdx = dFdx(vHUv * 2048.0), hdy = dFdy(vHUv * 2048.0);
        float hMip = max(0.0, 0.5 * log2(max(dot(hdx, hdx), dot(hdy, hdy))));
        float hAlpha = hA.r * (1.0 + hMip * 0.25) * smoothstep(0.0, 0.14, vHD.x);
        bool hShort = vHKind > 0.5 && vHKind < 1.5;
        hAlpha *= hShort ? smoothstep(0.0, 0.16, vHD.w) * smoothstep(1.0, 0.84, vHD.w) : 1.0;
        float hCut = hShort ? 0.32 : 0.5, hW = fwidth(hAlpha);
        hAlpha = hBody ? 1.0 : (hAlpha - hCut) / max(hW, 1e-4) + 0.5;
        hDbgA_ = hA; hDbgF_ = hF;
        // (the cards view draws the cards whole: their quads, not their hair)
        if (uHairDebug == 8) hAlpha = 1.0;
        if (hAlpha <= 0.0 || (hBody && vHD.w < 0.5)) discard;
        diffuseColor.a = clamp(hAlpha, 0.0, 1.0);
        float hId = hBody ? fract(vHD.y * 13.7) : hA.b;
        // (the strand's id picks its shade and whether it is grey. Once a strand is narrower than a pixel the atlas's
        // mips have averaged the ids, and a pick from them is noise: there a pixel holds both kinds of strand, the
        // shade is its mean and the grey its share. The fibre's shading is far from linear in its colour (a base a
        // fifth of the way to grey shades nearly white), so the share mixes the shaded dark and grey fibres, not the
        // colours)
        float hMean = hBody ? 0.0 : smoothstep(0.6, 2.2, hMip);
        vec3 hb = uHairBase * mix(0.72, 1.22, mix(hId, 0.5, hMean)), hg = vec3(0.72, 0.7, 0.66);
        hb = mix(hb, pow(hb, vec3(0.85)), vHD.x);
        hg = mix(hg, pow(hg, vec3(0.85)), vHD.x);
        hBase_ = clamp(hb, 0.0005, 0.98);
        hGreyBase_ = clamp(hg, 0.0005, 0.98);
        hGrey_ = mix(step(fract(hId * 7.137 + 0.31), uHairGrey), uHairGrey, hMean);
        if (hBody) { float hk = 0.62 * clamp(1.3 * vHD.z - 0.3, 0.15, 1.0); hBase_ *= hk; hGreyBase_ *= hk; }
        float hAo = hBody ? 1.0 : mix(1.0, hF.b, 0.85);
        hOcc_ = mix(0.5, 1.0, vHD.z) * hAo;
        diffuseColor.rgb = mix(pow(hBase_, vec3(0.75)), pow(hGreyBase_, vec3(0.75)), hGrey_) * 0.7 * mix(1.0, vHD.z, 0.8) * hAo;
      }`)
      .replace('#include <normal_fragment_begin>', /* glsl */ `
        float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
        vec3 normal = normalize(vNormal);
        {
          vec3 hM2 = texture2D(uHairMask, vHUv).rgb;
          vec2 hF2 = texture2D(uHairFlow, vHUv).rg;
          vec3 T0 = vHKind > 2.5 ? normalize(normal * 0.8 + vHT * 0.35 + 1e-4) : normalize(vHT + 1e-5);
          vec3 B = normalize(cross(normal, T0) + 1e-5);
          vec2 fd = hF2 * 2.0 - 1.0;
          vec3 T = vHKind > 2.5 ? T0 : normalize(T0 * max(fd.y, 0.05) + B * fd.x);
          T = normalize(T + normal * ((hM2.b - 0.5) * 0.55 + (vHD.y - 0.5) * 0.12));
          if (vHKind < 2.5) normal = normalize(normal + B * (vHD.w - 0.5) * 0.25);
          hT_ = T;
        }
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_physical_pars_fragment>', /* glsl */ `#include <lights_physical_pars_fragment>
        #undef RE_Direct
        #define RE_Direct RE_Direct_Hair
        void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          uSoftness = uHairLook.y;
          vec3 S = hGrey_ < 0.999 ? hairShading(directLight.direction, geometryViewDir, hT_, geometryNormal, hBase_, uHairLook.x, uHairLook.z, uHairLook.w, 1.0, 0.0) : vec3(0.0);
          if (hGrey_ > 0.001) S = mix(S, hairShading(directLight.direction, geometryViewDir, hT_, geometryNormal, hGreyBase_, uHairLook.x, uHairLook.z, uHairLook.w, 1.0, 0.0), hGrey_);
          // (what comes from the far side of the head goes no further than the hair's edge: a lamp has no shadow to stop it,
          // and black hair in a room with lamps all round shone white, lit through the skull: 22 Dec 2026)
          reflectedLight.directDiffuse += S * directLight.color * hOcc_ * hLamp_ * smoothstep(-0.45, 0.1, dot(geometryNormal, directLight.direction));
        }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n        material.specularColor *= 0.12; material.specularColorBlended *= 0.12; material.specularF90 *= 0.12;')
      // the views (his uDebug): the atlas's channels, the occlusion, the tangent; the cards view's flat clay, lit
      // from the eye by the quads' own slopes
      .replace('#include <dithering_fragment>', /* glsl */ `#include <dithering_fragment>
        if (uHairDebug > 0) {
          vec3 dc = vec3(0.0);
          if (uHairDebug == 1) dc = vec3(hDbgA_.r);
          else if (uHairDebug == 2) dc = vec3(vHD.x);
          else if (uHairDebug == 3) dc = vec3(hDbgA_.b);
          else if (uHairDebug == 4) dc = vec3(hDbgF_.rg, 0.0);
          else if (uHairDebug == 5) dc = vec3(vHD.z * hDbgF_.b);
          else if (uHairDebug == 6) dc = normalize(hT_) * 0.5 + 0.5;
          else if (uHairDebug == 8) {
            vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
            dc = vec3(0.957) * (0.35 + 0.65 * abs(fn.z));
          }
          gl_FragColor = vec4(dc, 1.0);
        }`);
  };
  mat.customProgramCacheKey = () => 'Adam-hair-cards6';
  return mat;
}

/** the cards' shadow: their depth where the atlas has hair */
export function cardDepthMaterial(mask: THREE.Texture, live: LiveDrag, shared: Record<string, THREE.IUniform>): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, swingOf(shared), { uHairMask: { value: mask }, uLiveUp: live.uUp, uLiveDown: live.uDown });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 hN; varying vec2 vHUv; varying float vHKind;\n${CARD_SWING}\n${LIVE_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${LIVE_MAIN}\n{ float o_, y_; transformed += hairSwing(o_, y_); }\nvHUv = uv; vHKind = floor(hN.w * 127.0 + 0.5);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uHairMask; varying vec2 vHUv; varying float vHKind;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vHKind < 2.5 && texture2D(uHairMask, vHUv).r < 0.35) discard;');
  };
  m.customProgramCacheKey = () => 'Adam-hair-cards-depth4';
  return m;
}

/** the cards view's outlines (his cardView.ts line material): the quads' edges, swung and dragged as the cards are */
export function cardLineMaterial(live: LiveDrag, shared: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...swingOf(shared), uLiveUp: live.uUp, uLiveDown: live.uDown, uColor: { value: new THREE.Color(0x1c2075) } },
    vertexShader: /* glsl */ `
      ${CARD_SWING}
      ${LIVE_PARS}
      void main() {
        float o_, y_;
        vec3 transformed = position;
        ${LIVE_MAIN}
        transformed += hairSwing(o_, y_);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
      }`,
    fragmentShader: 'uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.0); }',
  });
}

/** the cards as a mesh: his head space's places and directions kept, the character's written by `fit` */
export class CardMesh {
  readonly mesh: THREE.Mesh;
  readonly geometry = new THREE.BufferGeometry();
  readonly pos: THREE.BufferAttribute;
  readonly nrm: THREE.BufferAttribute;
  readonly tan: THREE.BufferAttribute;
  readonly liveUp: THREE.BufferAttribute;
  readonly liveDown: THREE.BufferAttribute;
  /** each vertex's four nearest anchors on the head (render vertices) and their weights, for the drag (runtime.ts) */
  near: { at: Uint32Array; w: Float32Array } | null = null;
  constructor(readonly grown: GrownCards, material: THREE.Material, depth: THREE.Material) {
    const g = this.geometry, n = grown.pos.length / 3;
    this.liveUp = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.liveDown = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    g.setAttribute('aLiveUp', this.liveUp);
    g.setAttribute('aLiveDown', this.liveDown);
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.nrm = new THREE.BufferAttribute(new Int8Array(n * 4), 4, true);
    this.tan = new THREE.BufferAttribute(new Int8Array(n * 4), 4, true);
    g.setAttribute('position', this.pos);
    // (three makes a geometry without normals flat-shaded, with no vNormal: the volume normal is hN's, read in the
    // vertex stage in place of this one, which shares its bytes)
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(this.nrm.array as Int8Array, 4), 3, 0, true));
    g.setAttribute('hN', this.nrm);
    g.setAttribute('hT', this.tan);
    g.setAttribute('uv', new THREE.BufferAttribute(grown.uv, 2, true));
    g.setAttribute('hD', new THREE.BufferAttribute(grown.data, 4, true));
    // (gravity: the card as grown, his head space, and his swing per vertex)
    g.setAttribute('hPos', new THREE.BufferAttribute(grown.pos, 3));
    g.setAttribute('hSw', new THREE.BufferAttribute(grown.swing, 4, true));
    g.setAttribute('hHe', new THREE.BufferAttribute(grown.held, 4, true));
    g.setAttribute('hRi', new THREE.BufferAttribute(grown.ride, 4, true));
    g.setAttribute('hRe', new THREE.BufferAttribute(grown.rest8, 1, true));
    g.setIndex(new THREE.BufferAttribute(grown.index, 1));
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'hair-cards';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.customDepthMaterial = depth;
    this.mesh.renderOrder = 0.4;
  }
  /** the cards view's outlines (made on first asking): the same vertices, the quads' edges */
  lines(material: THREE.Material): THREE.LineSegments {
    if (this.wire) return this.wire;
    const lg = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(this.geometry.attributes)) if (k !== 'normal') lg.setAttribute(k, a);
    lg.setIndex(new THREE.BufferAttribute(shortEdges(this.grown.index, this.grown.pos), 1));
    this.wire = new THREE.LineSegments(lg, material);
    this.wire.name = 'hair-cards-lines';
    this.wire.frustumCulled = false;
    this.wire.renderOrder = 0.45;
    return this.wire;
  }
  private wire: THREE.LineSegments | null = null;
  /** the drag's slopes at each vertex: its anchors' on the body, weighted */
  carry(up: ArrayLike<number> | null, down: ArrayLike<number> | null): void {
    const lu = this.liveUp.array as Float32Array, ld = this.liveDown.array as Float32Array, nr = this.near;
    lu.fill(0); ld.fill(0);
    if (nr && up && down) {
      for (let v = 0; v < nr.at.length / 4; v++) {
        for (let k = 0; k < 4; k++) {
          const r = nr.at[v * 4 + k] * 3, w = nr.w[v * 4 + k];
          lu[v * 3] += up[r] * w; lu[v * 3 + 1] += up[r + 1] * w; lu[v * 3 + 2] += up[r + 2] * w;
          ld[v * 3] += down[r] * w; ld[v * 3 + 1] += down[r + 1] * w; ld[v * 3 + 2] += down[r + 2] * w;
        }
      }
    }
    this.liveUp.needsUpdate = this.liveDown.needsUpdate = true;
  }
  dispose(): void { this.geometry.dispose(); this.wire?.geometry.dispose(); }
}
