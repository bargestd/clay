// What the mall's shops sell, loaded (tools/mall/goods.py: the city's own stock, one picture and one table): the labelled goods are stood up in rows by
// the shader from the table (wasm/accra-mall stock.rs says where), the fruit, shoes, clothes, laptops and phones are meshes with places on the same picture.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { loadKtx2 } from '../render/ktx2';
import list from './goods.json';
import { NEW, SIZES, type Home } from './home';

const TABLE = 16;
/** a row of goods: each corner finds its product's sizes and outline in the table */
const ROW = /* glsl */ `
uniform highp sampler2D uItems; varying vec2 gUv; varying vec4 gCell; varying vec4 gLook; varying float gLid; varying vec2 gSide;
attribute vec4 tint;
float gh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
const ROW_AT = /* glsl */ `
  ivec4 gT = ivec4(tint * 255.0 + 0.5); ivec3 gI = ivec3(instanceColor.rgb * 255.0 + 0.5);
  #define ITEM(k) texelFetch(uItems, ivec2(k, gI.r), 0)
  vec4 gSize = ITEM(2), gMade = ITEM(3); int gN = gI.g & 15, gDeep = (gI.g >> 4) & 3, gUp = (gI.g >> 6) + 1;
  int gHid = 0;
  #ifdef GOODS_LINES
    gHid = gUp - 1; gUp = 1;
  #endif
  float gSeed = float(gI.b) / 255.0; vec3 gP = position, gNn = normal.xyz; gLid = 0.0;
  gCell = ITEM(0); gLook = vec4(gMade.xy, 1.0, 0.0);
  // Where the eye is, from the row: each thing turns the part of it that is made (stock.rs, piece) towards it, as the city's bottles do, so no side of it is open
  mat4 gAt = modelMatrix * instanceMatrix; vec3 gE = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * 1000.0 : cameraPosition - gAt[3].xyz;
  gE = vec3(dot(gAt[0].xyz, gE), dot(gAt[1].xyz, gE), dot(gAt[2].xyz, gE)); gSide = vec2(1.0, 0.0);
  if (gT.a == 3) {
    // (the whole row in one box, its picture across and up it: gLook.w tells the pixel to repeat it)
    gUv = vec2((0.5 - gP.x) * float(gN), (1.0 - gP.y) * float(gUp)); gCell = ITEM(1); gLook.w = gNn.z < -0.5 ? 1.0 : 2.0;
    vec3 gBig = vec3(gSize.w * float(gN), gSize.y * float(gUp), (gSize.z + 0.006) * float(gDeep));
    if (gNn.z < -0.5 ? gE.z > gBig.z * 0.5 : gNn.x > 0.5 && gE.x < 0.0) { gP.xz = vec2(-gP.x, 1.0 - gP.z); gNn.xz = -gNn.xz; }
    gP *= gBig;
  } else {
    int gB = gT.g; float gC = float(gT.r), gR = gh(vec2(gSeed * 97.0 + gC, float(gB) + 3.0));
    // (one missing here and there from the front, so the one behind shows)
    bool gGone = gT.r >= gN || gB >= gDeep || gB < gHid || (gB == 0 && gDeep > 1 && gUp == 1 && gR < 0.05);
    vec3 gO = vec3((float(gN - 1) * 0.5 - gC) * gSize.w, 0.0, float(gB) * (gSize.z + 0.006) + gR * 0.006);
    vec2 gV = gE.xz - gO.xz - vec2(0.0, gSize.z * 0.5);
    if (gT.a == 1) {
      // (what is as deep as it is wide or not: its half towards the eye is the round one's, drawn in with it)
      int gK = int(gP.y + 0.5); bool gOver = gT.b == 1; vec4 gQ = ITEM(4 + gK), gRim = gOver ? ITEM(3 + gK) : gQ; float gW = gSize.z / gSize.x, gTo = atan(-gV.x * gW, -gV.y), gA = gTo + (gOver ? 3.14159265 - gP.x : gP.x);
      vec2 gF = -vec2(sin(gA), cos(gA)); gUv = vec2(0.5 + (gTo + gP.x) / 6.2831853 + (gR - 0.5) * 0.12, 1.0 - gQ.y / gSize.y); gLook.w = 3.0;
      gNn = normalize(vec3(gF.x * gQ.z, gQ.w, gF.y * gQ.z)); gLid = gMade.w * step(2.5, gP.y);
      gP = vec3(gF.x * gRim.x, gQ.y, gF.y * gRim.x * gW + gSize.z * 0.5);
    } else if (gT.a == 5) {
      // (its print goes on past its edge as its back's, the same again: gUv.x runs on by one)
      float gA = atan(-gV.x * gSize.z / gSize.x, -gV.y) + gP.x, gHalf = floor(gA / 3.14159265 + 0.5), gS = sin(gA - gHalf * 3.14159265), gX = 0.5 * sign(gS) * pow(abs(gS), 0.769);
      float gY = sqrt(max(1.0 - pow(abs((gP.y - 0.45) * 1.818), 2.6), 0.0)), gTurned = mod(gHalf, 2.0) > 0.5 ? -1.0 : 1.0; gUv = vec2(0.5 + gHalf + gX, 1.0 - gP.y); gLook.w = 3.0;
      gNn = normalize(vec3(-sin(gA) * gSize.z / gSize.x, (gP.y - 0.45) * gSize.z / gSize.y * 2.4, -cos(gA))); gP = vec3(-gX * gTurned * gSize.x, gP.y * gSize.y, gSize.z * (0.5 - 0.5 * cos(gA) * gY));
    } else {
      vec3 gA = abs(gNn); gUv = vec2(0.5 - gP.x, 1.0 - gP.y);
      // (one lying down has its print on top; of one standing the side is a panel of its own: SIDE)
      if (gT.a == 6) gUv = gA.y > 0.5 ? vec2(0.5 - gP.x, 1.0 - gP.z) : gA.x > 0.5 ? vec2(0.03, 1.0 - gP.z) : vec2(0.5 - gP.x, 0.97 - gP.y * 0.12);
      else if (gA.x > 0.5) { gUv.x = 1.0 - gP.z; gLook.w = 4.0; gSide = vec2(gSize.z / gSize.x, gSize.y); } else if (gA.y > 0.5) gUv.y = 0.03;
      if (gA.z > 0.5 ? gV.y > 0.0 : gA.x > 0.5 && gV.x < 0.0) { gP.xz = vec2(-gP.x, 1.0 - gP.z); gNn.xz = -gNn.xz; }
      gP *= gSize.xyz;
      float gK = (gR - 0.5) * 0.05; gP.xz = mat2(cos(gK), sin(gK), -sin(gK), cos(gK)) * gP.xz;
    }
    gP += gO; if (gGone) gP = vec3(0.0);
    gLook.z = gB == 0 ? 1.0 : gB == 1 ? 0.72 : 0.45;
  }
`;
const THING = /* glsl */ `varying vec2 gUv; varying vec4 gTint; varying float gFin; attribute vec4 tint; attribute float finish; uniform vec2 uScreens; uniform float uPrint;`;
const THING_AT = /* glsl */ `
  gFin = floor(finish + 0.5); gUv = uv; gTint = vec4(tint.rgb, 1.0);
  if (gFin > 2.5 && gFin < 3.5) { gUv.x += floor(fract(dot(instanceColor.rgb, vec3(13.7, 7.1, 3.3))) * 3.999) * (tint.r > 0.5 ? uScreens.y : uScreens.x); gTint = vec4(1.0); }
  // (a printed cloth: which of the eight side by side, by the copy's red)
  else if (gFin > 4.5) gUv.x += floor(instanceColor.r * 7.999) * uPrint;
  else if (tint.a > 0.002) { vec3 c = instanceColor.rgb; gTint.rgb = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
`;

/** every mesh's name in the crate's order: the first pack's, then what only the second has */
const ALL = [...list.meshes.map((q) => q.id), ...NEW(new Set(list.meshes.map((q) => q.id))).map((q) => q.id)];
/** its number there (stock.rs, home.rs) */
export const numberOf = (id: string): number => ALL.indexOf(id);

export class Goods {
  /** width, height, depth, pitch, kind and departments of each product; each mesh's size (stock.rs) */
  readonly items = new Float32Array(list.items.flatMap((q) => [q.w, q.h, q.d, q.pitch, q.kind, q.depts.reduce((b, d) => b | (1 << d), 0)]));
  sizes = new Float32Array(list.meshes.flatMap((q) => q.size));
  /** what each mesh is drawn with, where it is not `things` */
  readonly own: (THREE.Material | undefined)[] = [];
  readonly near: THREE.BufferGeometry[] = [];
  readonly far: THREE.BufferGeometry[] = [];
  readonly rows: THREE.MeshStandardMaterial;
  readonly things: THREE.MeshStandardMaterial;
  /** rows of drinks, whose front lines may be real bottles (drinks.ts): their count's top bits say how many lines are not drawn */
  readonly drinks: THREE.MeshStandardMaterial;
  private constructor(pack: ArrayBuffer, map: THREE.Texture, lamps: { value: number }) {
    const v = new DataView(pack), n = v.getUint32(4, true);
    if (v.getUint32(0, true) !== 0x3144474d || n !== list.items.length || v.getUint32(8, true) !== list.meshes.length) throw new Error('mall_goods.bin and goods.json are not of one making: run tools/mall/goods.py');
    const table = new THREE.DataTexture(new Float32Array(pack.slice(12, 12 + n * TABLE * 16)), TABLE, n, THREE.RGBAFormat, THREE.FloatType);
    table.needsUpdate = true;
    let o = 12 + n * TABLE * 16;
    for (let k = 0; k < list.meshes.length; k++) for (const to of [this.near, this.far]) {
      const nv = v.getUint32(o, true), ni = v.getUint32(o + 4, true), g = new THREE.BufferGeometry(); o += 8;
      const cut = (b: number): ArrayBuffer => { const s = pack.slice(o, o + b); o += b; return s; };
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cut(nv * 12)), 3)); const n4 = new THREE.InterleavedBuffer(new Int8Array(cut(nv * 4)), 4);
      g.setAttribute('normal', new THREE.InterleavedBufferAttribute(n4, 3, 0, true)); g.setAttribute('finish', new THREE.InterleavedBufferAttribute(n4, 1, 3, false));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cut(nv * 8)), 2)); g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(cut(nv * 4)), 4, true));
      g.setIndex(new THREE.BufferAttribute(Uint16Array.from(new Uint32Array(cut(ni * 4))), 1)); to.push(g);
    }
    memory.add('mall goods', pack.byteLength);
    const rows = (s: THREE.WebGLProgramParametersWithUniforms): void => {
      s.uniforms.uItems = { value: table };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${ROW}`).replace('#include <beginnormal_vertex>', `${ROW_AT}\nvec3 objectNormal = gNn;`).replace('#include <begin_vertex>', 'vec3 transformed = gP;').replace('#include <color_vertex>', '');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uGoods; varying vec2 gUv; varying vec4 gCell; varying vec4 gLook; varying float gLid; varying vec2 gSide;')
        // (the far box repeats its picture: its size on the screen is taken before it is wrapped, so no line shows at the joins)
        .replace('#include <color_fragment>', `vec2 gA = gLook.w > 0.5 && gLook.w < 3.5 ? fract(gUv) : clamp(gUv, 0.012, 0.988), gX = dFdx(gUv), gY = dFdy(gUv); vec3 gO = vec3(gCell.xy - vec2(floor(gCell.x), 0.0), floor(gCell.x)); vec3 gC;
          if (gLook.w > 1.5 && gLook.w < 2.5) gC = textureLod(uGoods, vec3(gO.xy + gCell.zw * 0.5, gO.z), 6.0).rgb * 0.7;
          else if (gLook.w > 3.5) {
            // SIDE, a box's: its paper, the front's picture again as wide as the side, and under it the small print
            vec2 q = vec2(gUv.x, (gUv.y - 0.05) / gSide.x), d = vec2(1.0, 1.0 / gSide.x); q.x = (q.x - 0.5) * 1.12 + 0.5; q.y = q.y * 1.12; d *= 1.12; bool in_ = q.x > 0.02 && q.x < 0.98 && q.y > 0.02 && q.y < 0.98;
            gC = textureLod(uGoods, vec3(gO.xy + vec2(0.03, gA.y) * gCell.zw, gO.z), 2.0).rgb; vec3 gPic = textureGrad(uGoods, vec3(gO.xy + clamp(q, 0.02, 0.98) * gCell.zw, gO.z), gX * d * gCell.zw, gY * d * gCell.zw).rgb; if (in_) gC = gPic;
            float t = (gUv.y - max(0.6, 0.1 + gSide.x)) / 0.3; float m = gSide.y * 0.3 / 0.0045, w = fwidth(t * m);
            if (gSide.x < 0.55 && t > 0.0 && t < 1.0 && abs(gUv.x - 0.5) < 0.38) { float l = step(0.45, fract(t * m)) * step(fract(sin(floor(t * m) * 12.99) * 43758.5) * 0.5 + 0.35, (gUv.x - 0.12) / 0.76 + 0.02); gC = vec3(0.78) * (1.0 - 0.75 * mix(0.2, 1.0 - max(l, step(0.92, t)), clamp(1.4 - w * 2.0, 0.0, 1.0))); }
          } else gC = textureGrad(uGoods, vec3(gO.xy + gA * gCell.zw, gO.z), gX * gCell.zw, gY * gCell.zw).rgb;
          float gM = step(0.5, gLid); diffuseColor.rgb *= mix(gC * gLook.z, vec3(0.62, 0.63, 0.65), gM);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gLook.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(gLook.y, 0.7, gM);');
    };
    this.rows = this.material('rows', map, rows);
    this.drinks = this.material('drinks', map, rows); this.drinks.defines = { GOODS_LINES: '' };
    this.things = this.material('things', map, (s) => {
      s.uniforms.uScreens = { value: new THREE.Vector2(...(list.screens as [number, number])) }; s.uniforms.uMallLamps = lamps; s.uniforms.uPrint = { value: list.print };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${THING}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${THING_AT}`).replace('#include <color_vertex>', '');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uGoods; uniform float uMallLamps; varying vec2 gUv; varying vec4 gTint; varying float gFin;')
        .replace('#include <color_fragment>', 'vec3 gC = texture(uGoods, vec3(fract(gUv.x), gUv.y, floor(gUv.x))).rgb; bool gChrome = gFin > 3.5 && gFin < 4.5, gOn = gFin > 2.5 && gFin < 3.5; diffuseColor.rgb *= gOn ? vec3(0.02) : gChrome ? vec3(0.96, 0.97, 0.98) : gC * gTint.rgb;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gOn || gChrome ? 0.12 : gFin > 4.5 ? 0.85 : gFin > 1.5 ? 0.38 : gFin > 0.5 ? 0.42 : 0.9;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gFin > 1.5 && gFin < 2.5 ? 0.55 : 0.0;')
        .replace('#include <emissivemap_fragment>', `if (gOn) totalEmissiveRadiance += gC * uMallLamps * 2.4;
          // (a mirror, with no picture of the room to look in: the ceiling's lamps as bright bands, the shelves between them dark, moving as the eye does)
          if (gChrome) {
            // (domed a little, as it is pressed: what it mirrors runs across it)
            vec3 gE = normalize(dFdx(vViewPosition)), gB = cross(normal, gE); vec2 gD = gTint.rg - 0.5;
            vec3 gBend = normalize(normal + 0.55 * (gD.x + gD.y) * gE + 0.35 * (gD.y - gD.x) * gB);
            vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), gBend), viewMatrix); float k = atan(r.x, r.z) * 0.8 + r.y * 1.3, w = 0.06 + fwidth(k);
            float band = smoothstep(0.26 + w, 0.26 - w, abs(fract(k) - 0.5)), up = smoothstep(-0.2, 0.5, r.y);
            diffuseColor.rgb *= mix(0.05, 0.20, up) + band * mix(0.45, 1.5, up);
          }`);
    });
  }
  /** the second pack's (home.ts): in place of what is here under the same name, the rest after them (stock.rs) */
  join(home: Home): void {
    ALL.forEach((id, k) => { const n = home.near.get(id); if (n) { this.near[k] = n; this.far[k] = home.far.get(id)!; this.own[k] = id === 'seats' ? home.pierced : home.material; } });
    this.sizes = new Float32Array(ALL.flatMap((id, k) => SIZES.get(id) ?? list.meshes[k].size));
  }
  private material(name: string, map: THREE.Texture, cut: (s: THREE.WebGLProgramParametersWithUniforms) => void): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff });
    m.onBeforeCompile = (s) => { s.uniforms.uGoods = { value: map }; cut(s); };
    m.customProgramCacheKey = () => `mall-goods-${name}`;
    return m;
  }
  /** `side`: the picture's pixels a side (Quality.mallGoods) */
  static async load(renderer: THREE.WebGLRenderer, side: number, lamps: { value: number }): Promise<Goods> {
    const at = `${import.meta.env.BASE_URL}textures/`;
    const [pack, art] = await Promise.all([fetch(`${at}mall_goods.bin`).then((r) => { if (!r.ok) throw new Error(`mall_goods.bin: HTTP ${r.status}`); return r.arrayBuffer(); }), loadKtx2(renderer, [`${at}mall_goods${side > 2048 ? '' : '_small'}.ktx2`], { aniso: 4 })]);
    memory.add('mall goods', art.gpuBytes);
    return new Goods(pack, art.textures[0], lamps);
  }
}
