// The skin (PROMPT §7; ADR-0011): one material for every character, its look from the DNA alone. Made once by
// tools/human/skin.py (skin.json and its files in the pack); written as chunks into a MeshPhysicalMaterial's program,
// as Clay's people program takes its own (src/npc/materials.ts, at Phase 12), so the editor's stage and the street
// share the code.
//
// Per pixel:
// - Colour: the spectral LUT (melanin × hemoglobin × pheomelanin share) at the character's point (uSkBase, from the
//   DNA) plus the shared template's offsets (lips, palms, the redness of nose, cheeks and ears, the skin round the eyes)
//   and the age's (a baby pinker, an old face's thin skin redder), and freckles from the marks field where the sun
//   falls (the zones).
// - Detail: tiling pores and fine furrows (young and old tiles, blended by age), laid on each UV island by its frame
//   (aSkTile, per vertex, from the bake: a UV step into metres across the standing body and up it), so the tile keeps
//   its size in metres and its long lines run across the body on every island (hm08's head island lies on its side),
//   strongest where the template says (the nose, cheeks). The DNA's pores, detail and pore size scale them, the pores
//   (the tile's deep, round cavities) apart from the furrows. They bend the specular's normal and set the roughness
//   (cavities rougher); the diffuse takes the smooth normal.
// - Subsurface: Penner's pre-integrated table by cos θ and the surface's curvature (from the normal's and the
//   position's screen derivatives), in place of Lambert's cos θ for each direct light; a baby's reaches further.
// - Specular: two lobes, the base's and three's clearcoat as a tighter second (oil), F0 0.028 (ior 1.4); the sheen
//   stays as peach fuzz.
//
// - Marks (the DNA's seeds): moles, blemishes and age spots from the same marks field at each one's own offset and
//   size, each a fetch only while its density is above 0 (a uniform's branch). The age spots are the DNA's ageSpots
//   when set (0 none), the age's when not (Kobina, 27 Nov 2026: "setting something to 0 should mean zero").
// - Uneven tone (the DNA's unevenTone, on unless false): the template's own colour offsets carry the MakeHuman skins'
//   mottling, patches of lighter and redder skin; off, the even template (skin-even.png, tools/human/skin.py) is bound
//   in the template's place: the same lips, nipples, palms, soles and the face's shading, the patches gone. No texture
//   unit or fetch of its own (the program is at the GPU's 16 units).
// - The wrinkles' grooves (stage.ts chmWrOcc): a deep line a little darker, the light it hides.
// - The face's masks (skin-face.png, two boxes of the UV space at about 0.3 mm a texel: the lids' islands and the
//   face): the lips' vermilion (their tint), and makeup (eyeshadow, liner, blush, lipstick; foundation by the zones),
//   each layer a colour and an amount over the albedo and its roughness. Fetched only inside the boxes.
// - The lips' gloss (the DNA's lipGloss and lipGlossSharpness): below the lips' own (0.25) a drier, matte vermilion,
//   its clearcoat gone; above it a clear film over the vermilion (lipstick too), the clearcoat raised to 1 and its
//   roughness to the sharpness's, its normal taking the lips' lines (a gloss's highlight breaks along them), the base
//   lobe smoother, the lines' roughness half filled and the colour under it a little deeper. No fetch of its own.
//
// Fetches a pixel: the template, the zones, the two detail tiles, the marks (the cavity tile again, larger), the LUT,
// and the subsurface table once per direct light: 7 with one light; the face's masks inside the face's boxes (8);
// moles, blemishes and age spots one each while on; the wrinkles' three maps once more each (the groove's depth) inside
// the face's rect while any line shows. (The cost note: they scale with the skin's pixels on screen.)
import { retireTexture } from './wardrobe/retire';
import * as THREE from 'three';
import type { HumanLips, HumanSkin, MakeupLayerName } from './dna.gen';
// (uvIslands, islandFrames and ridgeLayout in Rust once its kernel is in: wasm/accra-figure skin.rs, figureWasm.ts, the
// same answers to the bit; their `...Ts` twins before that and under `?figure=ts`)
import { figureRs } from './figureWasm';

/** skin.json (tools/human/skin.py) */
export interface SkinJson {
  lut: { file: string; size: [number, number, number] };
  dna: { melaninCurve: number[]; hemoglobin: [number, number]; faceOffset?: [number, number] };
  template: { file: string; size: number; range: number; roughRange: number };
  zones: { file: string };
  face: { file: string; size: number; boxes: { uv: [number, number, number, number]; v: [number, number] }[] };
  detail: { normal: string; cavity: string; tileMetres: number; freckleMetres: number };
  /** the template's offsets without the mottling (absent in an older pack: the toggle then does nothing) */
  even?: { file: string };
  sss: { file: string; size: [number, number]; kappaMaxPerMm: number };
}

/** lips.json (tools/human/lips.py): the lips' line detail */
interface LipsJson { map: { file: string; uv: [number, number, number, number]; slopeRange: number } }

/** the DNA's skin, as the stage reads it */
export type SkinDna = HumanSkin;

/** the makeup's layers, in the order they go on */
export const MAKEUP_LAYERS: readonly MakeupLayerName[] = ['foundation', 'blush', 'eyeshadow', 'eyeliner', 'lips'];

const one = (r: number, g: number, b: number, a = 255) => new Uint8Array([r, g, b, a]);
function flat(data: Uint8Array, srgb = false): THREE.DataTexture {
  const t = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** the skin's uniforms: flat stand-ins (the old plain skin) until the pack's files come */
export function skinUniforms() {
  const lut = new THREE.Data3DTexture(one(154, 106, 79), 1, 1, 1);
  lut.colorSpace = THREE.SRGBColorSpace;
  lut.needsUpdate = true;
  return {
    uSkLut: { value: lut as THREE.Data3DTexture },
    /** the template, or the even template in its place (applySkin) */
    uSkTpl: { value: flat(one(128, 128, 128, 128)) as THREE.Texture },
    uSkZones: { value: flat(one(0, 0, 0)) as THREE.Texture },
    uSkDetN: { value: flat(one(128, 128, 128, 128)) as THREE.Texture },
    uSkDetC: { value: flat(one(0, 0, 128, 0)) as THREE.Texture },
    uSkSss: { value: flat(one(255, 255, 255), true) as THREE.Texture },
    uSkFace: { value: flat(one(0, 0, 0, 0)) as THREE.Texture },
    /** the face texture's two boxes: hm08's UV rectangle (min, 1 / size), and their v ranges in the texture */
    uSkFB: { value: [new THREE.Vector4(2, 2, 1, 1), new THREE.Vector4(2, 2, 1, 1)] },
    uSkFV: { value: new THREE.Vector4(0.5, 1, 0, 0.5) },
    /** x moles' density, y blemishes', z age spots', w makeup on (0/1) */
    uSkMarks: { value: new THREE.Vector4() },
    /** the moles' offset in the marks field, the blemishes' */
    uSkSeeds: { value: new THREE.Vector4() },
    /** foundation, blush, eyeshadow, eyeliner, lips: linear colour, amount */
    uSkMk: { value: MAKEUP_LAYERS.map(() => new THREE.Vector4()) },
    /** the character's point on the LUT's axes: melanin, hemoglobin, pheomelanin share */
    uSkBase: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
    /** x melanin by age, y hemoglobin by age, z the thin skin's redness, w freckles */
    uSkTone: { value: new THREE.Vector4() },
    /** x the old tile's share, y the pores, z the detail's strength, w the subsurface's reach */
    uSkAge: { value: new THREE.Vector4(0, 1, 1, 1) },
    /** x base roughness, y the cavities', z the noise's, w the template's offsets' range */
    uSkRough: { value: new THREE.Vector4(0.5, 0.25, 0.08, 0.25) },
    /** the DNA's detail: x the pores' relief, y the furrows', z the detail's tone (-1 darker .. 1 lighter) */
    uSkDet: { value: new THREE.Vector4(1, 1, 0, 0) },
    /** x the template's range, y 1 / the tile's metres, z 1 / the marks' metres, w the table's top curvature (1/mm) */
    uSkScale: { value: new THREE.Vector4(0.5, 50, 5, 1) },
    /** the lips (from the face's vermilion mask, at load): x, y the mouth line's middle in hm08's UV, z the lips' half
     *  width in UV; w 1 once measured (the lines need it) */
    uSkLip: { value: new THREE.Vector4(0, 0, 1, 0) },
    /** the lip colour (the DNA's lipColor on lipShift's path): the LUT's melanin and hemoglobin offsets */
    uSkLipC: { value: new THREE.Vector2() },
    /** the skin round the lips (the template's face offset) and how much of the lips' own colour shows over it (the
     *  DNA's lipOpacity, 1 all of it) */
    uSkLipO: { value: new THREE.Vector3(0, 0, 1) },
    /** the lips' gloss (lipGlossOf): x the vermilion's roughness offset, y its clearcoat, z the clearcoat's roughness,
     *  w the gloss film's share (0 at the lips' own and below) */
    uSkLipG: { value: new THREE.Vector4(-0.1, 0.05, 0.45, 0) },
    /** the lips' field (lipField, at load): R the signed distance to the vermilion's border (+ inside, the gap between
     *  the lips counted in), G the distance to that gap (the wet line), each over ±uSkLipS.z (G 0..z) of hm08's UV */
    uSkLipF: { value: flat(one(0, 0, 0, 0)) as THREE.Texture },
    /** the field's box in hm08's UV: min u, min v, 1 / its size in u and v */
    uSkLipB: { value: new THREE.Vector4(2, 2, 1, 1) },
    /** x, y the upper and the lower lip's fullness (the DNA's face.lips volumes, -1..1), z the field's range (UV), w 1
     *  once the field is built */
    uSkLipS: { value: new THREE.Vector4(0, 0, 1, 0) },
    /** the lips' line detail (lips.json, tools/human/lips.py: Todor Nikolov's lip alphas, baked): RG the height's
     *  gradient in u and v, B the cavity */
    uSkLipD: { value: flat(one(128, 128, 0)) as THREE.Texture },
    /** its box in hm08's UV: min u, min v, 1 / its size in u and v */
    uSkLipDB: { value: new THREE.Vector4(2, 2, 1, 1) },
    /** x the gradient's range (metres a UV unit at 1), w 1 once loaded */
    uSkLipDS: { value: new THREE.Vector4(0, 0, 0, 0) },
    /** the hands' prints (ridgeLayout): 16 a hand, in its print's plane (mm) */
    uSkRg: { value: Array.from({ length: 2 * RIDGE_BLOCK }, () => new THREE.Vector4()) },
    /** the LUT's and the table's sizes (texel centres) */
    uSkLutN: { value: new THREE.Vector3(1, 1, 1) },
    uSkSssN: { value: new THREE.Vector2(1, 1) },
  };
}
export type SkinUniforms = ReturnType<typeof skinUniforms>;

/** the textures every person of a pack shares (the skin's, the wrinkles', the parts' maps): never disposed by one of
 *  them (disposeOwn) */
const SHARED = new WeakSet<THREE.Texture>();
/** a texture every person of a pack shares: marked so that none of them disposes it */
export function shared<T extends THREE.Texture>(t: T): T {
  SHARED.add(t);
  return t;
}
/** a person's texture disposed, unless every person shares it */
export function disposeOwn(t: THREE.Texture | null | undefined): void {
  if (t && !SHARED.has(t)) retireTexture(t);
}

/** the pack's skin as loaded once a page and shared by every person of the pack (Kobina, 7 Dec 2026: "baking
 *  aggressively so we don't recompute things"): its textures (about 32 MB, identical for everyone: each person made
 *  them again before), its tables, and the lips measured on the face's pixels */
interface SkinPack {
  j: SkinJson; l3: THREE.Data3DTexture; s2: THREE.DataTexture; tpl: THREE.Texture; zones: THREE.Texture;
  detN: THREE.Texture; detC: THREE.Texture; face: THREE.Texture; even: THREE.Texture | null;
  lj: LipsJson | null; lipD: THREE.Texture | null; lips: LipsAt | null; lipF: THREE.DataTexture | null;
}
const PACKS = new Map<string, Promise<SkinPack | null>>();
function skinPack(at: URL): Promise<SkinPack | null> {
  let p = PACKS.get(at.href);
  if (!p) {
    p = makeSkinPack(at);
    PACKS.set(at.href, p);
    // (a load that failed is tried again by the next person)
    p.catch(() => PACKS.delete(at.href));
  }
  return p;
}
async function makeSkinPack(at: URL): Promise<SkinPack | null> {
  const r = await fetch(new URL('skin.json', at));
  if (!r.ok) return null;
  const j = (await r.json()) as SkinJson;
  const bin = async (f: string) => new Uint8Array(await (await fetch(new URL(f, at))).arrayBuffer());
  // (the PNGs carry data in alpha: decoded unpremultiplied, flipped so row 0 is v = 1 as the tools write them)
  const img = async (f: string) => {
    const blob = await (await fetch(new URL(f, at))).blob();
    const bmp = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = new THREE.Texture(bmp as unknown as HTMLImageElement);
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  // (the lips' line detail is its own tool's: without it, the lips go without their lines)
  const lipsJ = fetch(new URL('lips.json', at)).then((q) => (q.ok ? (q.json() as Promise<LipsJson>) : null)).catch(() => null);
  const [lut, sss, tpl, zones, detN, detC, face, lj] = await Promise.all([
    bin(j.lut.file), bin(j.sss.file), img(j.template.file), img(j.zones.file), img(j.detail.normal), img(j.detail.cavity), img(j.face.file), lipsJ,
  ]);
  const lipD = lj ? await img(lj.map.file) : null;
  const even = j.even ? await img(j.even.file).catch(() => null) : null;
  LUTS.set(j, lut);
  const [nx, ny, nz] = j.lut.size;
  const l3 = new THREE.Data3DTexture(lut, nx, ny, nz);
  Object.assign(l3, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
  l3.needsUpdate = true;
  const s2 = new THREE.DataTexture(sss, j.sss.size[0], j.sss.size[1], THREE.RGBAFormat);
  Object.assign(s2, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  s2.needsUpdate = true;
  for (const t of [tpl, zones, face]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; }
  for (const t of [detN, detC]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  if (even) { even.wrapS = even.wrapT = THREE.ClampToEdgeWrapping; even.anisotropy = 4; }
  if (lj && lipD) { lipD.wrapS = lipD.wrapT = THREE.ClampToEdgeWrapping; lipD.anisotropy = 4; }
  const lips = measureLips(j, face.image as unknown as ImageBitmap, tpl.image as unknown as ImageBitmap);
  if (lips) LIPS.set(j, lips);
  const f = lips?.field;
  let lipF: THREE.DataTexture | null = null;
  if (f) {
    lipF = new THREE.DataTexture(f.data, f.w, f.h, THREE.RGFormat);
    Object.assign(lipF, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, unpackAlignment: 1 });
    lipF.colorSpace = THREE.NoColorSpace;
    lipF.needsUpdate = true;
  }
  for (const t of [l3, s2, tpl, zones, detN, detC, face, even, lipD, lipF]) if (t) shared(t);
  return { j, l3, s2, tpl, zones, detN, detC, face, even, lj, lipD, lips, lipF };
}

/** the pack's skin files into the uniforms (loaded once a page, skinPack); skin.json back (for the DNA's mapping) */
export async function loadSkin(packUrl: string, u: SkinUniforms): Promise<SkinJson | null> {
  const p = await skinPack(new URL(packUrl || '/', location.href));
  if (!p) return null;
  const { j, l3, s2, tpl, zones, detN, detC, face, even, lj, lipD, lips, lipF } = p;
  for (const k of ['uSkLut', 'uSkSss', 'uSkTpl', 'uSkZones', 'uSkDetN', 'uSkDetC', 'uSkFace', 'uSkLipF', 'uSkLipD'] as const) disposeOwn(u[k].value);
  u.uSkFace.value = face;
  const was = TPLS.get(u);
  if (was) { disposeOwn(was.own); disposeOwn(was.even); }
  TPLS.set(u, { own: tpl, even });
  if (lj && lipD) {
    u.uSkLipD.value = lipD;
    const b = lj.map.uv;
    u.uSkLipDB.value.set(b[0], b[1], 1 / (b[2] - b[0]), 1 / (b[3] - b[1]));
    u.uSkLipDS.value.set(lj.map.slopeRange, 0, 0, 1);
  } else u.uSkLipDS.value.w = 0;
  j.face.boxes.forEach((b, i) => u.uSkFB.value[i].set(b.uv[0], b.uv[1], 1 / (b.uv[2] - b.uv[0]), 1 / (b.uv[3] - b.uv[1])));
  u.uSkFV.value.set(j.face.boxes[0].v[0], j.face.boxes[0].v[1], j.face.boxes[1].v[0], j.face.boxes[1].v[1]);
  u.uSkLut.value = l3;
  u.uSkSss.value = s2;
  u.uSkTpl.value = tpl;
  u.uSkZones.value = zones;
  u.uSkDetN.value = detN;
  u.uSkDetC.value = detC;
  const [nx, ny, nz] = j.lut.size;
  u.uSkLutN.value.set(nx, ny, nz);
  u.uSkSssN.value.set(j.sss.size[0], j.sss.size[1]);
  u.uSkScale.value.set(j.template.range, 1 / j.detail.tileMetres, 1 / j.detail.freckleMetres, j.sss.kappaMaxPerMm);
  u.uSkRough.value.w = j.template.roughRange;
  if (lips) u.uSkLip.value.set(lips.mouth[0], lips.mouth[1], lips.halfWidth, 1);
  const f = lips?.field;
  if (f && lipF) {
    u.uSkLipF.value = lipF;
    u.uSkLipB.value.set(f.box[0], f.box[1], 1 / (f.box[2] - f.box[0]), 1 / (f.box[3] - f.box[1]));
    u.uSkLipS.value.z = LIP_FIELD_RANGE;
    u.uSkLipS.value.w = 1;
  } else u.uSkLipS.value.w = 0;
  return j;
}

/** the lips as the face's vermilion mask places them in hm08's UV, the template's colour offsets on them, and their
 *  distance field (lipField) */
interface LipsAt { mouth: [number, number]; halfWidth: number; tpl: [number, number]; field: LipField | null }
/** the lips' distance field: RG bytes, its size, its box in hm08's UV (u0, v0, u1, v1) */
interface LipField { data: Uint8Array; w: number; h: number; box: [number, number, number, number] }
/** the field's range in hm08's UV (about 4 mm on the head) */
const LIP_FIELD_RANGE = 0.005;
const LIPS = new WeakMap<SkinJson, LipsAt>();

/** an image's RGBA bytes (as drawn: row 0 the bitmap's first, here v = 0 since the PNGs are decoded flipped) */
function pixels(bmp: ImageBitmap): Uint8ClampedArray | null {
  if (typeof OffscreenCanvas === 'undefined') return null;
  const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { willReadFrequently: true });
  if (!c) return null;
  c.drawImage(bmp, 0, 0);
  return c.getImageData(0, 0, bmp.width, bmp.height).data;
}

/** once, as the pack loads: the vermilion (the face masks' A, in the face's box) weighed for its middle across the
 *  mouth and its half width, and the mouth line (the gap between the lips, which lie side by side in hm08's UV) as the
 *  gap's middle over the rows near that middle; the template's colour offsets averaged over it (the panel's strip) */
function measureLips(j: SkinJson, face: ImageBitmap, tpl: ImageBitmap): LipsAt | null {
  const b = j.face.boxes[1];
  const px = pixels(face), tp = pixels(tpl);
  if (!b || !px) return null;
  const W = face.width, H = face.height;
  const r0 = Math.max(0, Math.floor(b.v[0] * H)), r1 = Math.min(H, Math.ceil(b.v[1] * H));
  const U = (c: number) => b.uv[0] + ((c + 0.5) / W) * (b.uv[2] - b.uv[0]);
  const V = (r: number) => b.uv[1] + (((r + 0.5) / H - b.v[0]) / (b.v[1] - b.v[0])) * (b.uv[3] - b.uv[1]);
  let sw = 0, su = 0, sv = 0, vMin = Infinity, vMax = -Infinity, tr = 0, tg = 0, tn = 0;
  for (let r = r0; r < r1; r++) for (let c = 0; c < W; c++) {
    const a = px[4 * (r * W + c) + 3] / 255;
    if (a < 0.02) continue;
    const u = U(c), v = V(r);
    sw += a; su += a * u; sv += a * v;
    if (a > 0.5) {
      vMin = Math.min(vMin, v); vMax = Math.max(vMax, v);
      if (tp) {
        const k = 4 * (Math.min(tpl.height - 1, Math.floor(v * tpl.height)) * tpl.width + Math.min(tpl.width - 1, Math.floor(u * tpl.width)));
        tr += tp[k]; tg += tp[k + 1]; tn++;
      }
    }
  }
  if (sw < 1 || !(vMax > vMin)) return null;
  const cu = su / sw, cv = sv / sw, half = (vMax - vMin) / 2;
  // the mouth line: across each row within a fifth of the half width of the middle, the gap's middle
  let gu = 0, gn = 0;
  for (let r = r0; r < r1; r++) {
    if (Math.abs(V(r) - cv) > 0.2 * half) continue;
    let first = -1, last = -1;
    for (let c = 0; c < W; c++) if (px[4 * (r * W + c) + 3] > 127) { if (first < 0) first = c; last = c; }
    if (first < 0) continue;
    let g0 = -1, g1 = -1;
    for (let c = first; c <= last; c++) if (px[4 * (r * W + c) + 3] <= 127) { if (g0 < 0) g0 = c; g1 = c; }
    if (g0 >= 0) { gu += (U(g0) + U(g1)) / 2; gn++; }
  }
  const s = (x: number) => ((x - 128) / 127) * j.template.range;
  return {
    mouth: [gn ? gu / gn : cu, cv],
    halfWidth: half,
    tpl: tn ? [s(tr / tn), s(tg / tn)] : j.dna.faceOffset ?? [0, 0],
    field: lipField(px, W, r0, r1, b.uv[2] - b.uv[0], (b.uv[3] - b.uv[1]) / ((b.v[1] - b.v[0]) * H), U, V),
  };
}

/** the squared distances along a line of `n` samples `sp` apart to its samples where f is 0 (Felzenszwalb and
 *  Huttenlocher's lower envelope of parabolas), from f into d */
function edt1(f: Float64Array, n: number, sp: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let x: number;
    for (;;) {
      const p = v[k];
      x = (f[q] + (q * sp) ** 2 - f[p] - (p * sp) ** 2) / (2 * sp * (q - p));
      if (x <= z[k]) k--; else break;
    }
    k++; v[k] = q; z[k] = x; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q * sp) k++;
    d[q] = (q - v[k]) ** 2 * sp * sp + f[v[k]];
  }
}

/** the distance (UV) from each of a w × h grid's cells to the nearest cell in `to`, the cells du and dv apart */
function distanceTo(to: Uint8Array, w: number, h: number, du: number, dv: number): Float64Array {
  const BIG = 1e20, n = Math.max(w, h);
  const g = new Float64Array(w * h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < w * h; i++) g[i] = to[i] ? 0 : BIG;
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) f[c] = g[r * w + c];
    edt1(f, w, du, d, v, z);
    for (let c = 0; c < w; c++) g[r * w + c] = d[c];
  }
  for (let c = 0; c < w; c++) {
    for (let r = 0; r < h; r++) f[r] = g[r * w + c];
    edt1(f, h, dv, d, v, z);
    for (let r = 0; r < h; r++) g[r * w + c] = Math.sqrt(d[r]);
  }
  return g;
}

/** once, at load: the lips' distance field over the vermilion's box (the face masks' own texels, about 0.17 mm across
 *  the mouth and 0.3 mm along it, 4 mm round it), for the shader's border and lines. The vermilion is the mask's A over
 *  a half; the gap between the lips (the wet line's side, which the mask leaves out) is what lies outside it but not
 *  joined to the box's edge. R: the signed distance to the skin (+ on the lips and the gap, − on the skin; half a
 *  texel off the cells' centres, smoothed over 3 × 3), G: the distance to the gap. ~27k cells, a few ms */
function lipField(px: Uint8ClampedArray, W: number, r0: number, r1: number, uW: number, dv: number,
  U: (c: number) => number, V: (r: number) => number): LipField | null {
  const du = uW / W;
  let c0 = W, c1 = -1, q0 = r1, q1 = -1;
  for (let r = r0; r < r1; r++) for (let c = 0; c < W; c++) {
    if (px[4 * (r * W + c) + 3] < 128) continue;
    c0 = Math.min(c0, c); c1 = Math.max(c1, c); q0 = Math.min(q0, r); q1 = Math.max(q1, r);
  }
  if (c1 < 0) return null;
  const mc = Math.ceil(LIP_FIELD_RANGE / du), mr = Math.ceil(LIP_FIELD_RANGE / dv);
  c0 = Math.max(0, c0 - mc); c1 = Math.min(W - 1, c1 + mc); q0 = Math.max(r0, q0 - mr); q1 = Math.min(r1 - 1, q1 + mr);
  const w = c1 - c0 + 1, h = q1 - q0 + 1, n = w * h;
  // 1 the vermilion, 2 the skin (outside, joined to the box's edge), 3 the gap
  const cls = new Uint8Array(n), stack: number[] = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) cls[r * w + c] = px[4 * ((q0 + r) * W + c0 + c) + 3] >= 128 ? 1 : 0;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if ((r === 0 || c === 0 || r === h - 1 || c === w - 1) && cls[r * w + c] === 0) { cls[r * w + c] = 2; stack.push(r * w + c); }
  }
  while (stack.length) {
    const i = stack.pop()!, r = (i / w) | 0, c = i - r * w;
    for (const k of [c > 0 ? i - 1 : -1, c < w - 1 ? i + 1 : -1, r > 0 ? i - w : -1, r < h - 1 ? i + w : -1]) {
      if (k >= 0 && cls[k] === 0) { cls[k] = 2; stack.push(k); }
    }
  }
  const skin = new Uint8Array(n), lips = new Uint8Array(n), gap = new Uint8Array(n);
  for (let i = 0; i < n; i++) { if (cls[i] === 2) skin[i] = 1; else lips[i] = 1; if (cls[i] === 0) gap[i] = 1; }
  const toSkin = distanceTo(skin, w, h, du, dv), toLips = distanceTo(lips, w, h, du, dv), toGap = distanceTo(gap, w, h, du, dv);
  const sd = new Float64Array(n);
  for (let i = 0; i < n; i++) sd[i] = skin[i] ? -(toLips[i] - 0.5 * du) : toSkin[i] - 0.5 * du;
  const data = new Uint8Array(2 * n), R = LIP_FIELD_RANGE;
  const byte = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 255);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    let a = 0, k = 0;
    for (let y = Math.max(0, r - 1); y <= Math.min(h - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(w - 1, c + 1); x++) { a += sd[y * w + x]; k++; }
    const i = r * w + c;
    data[2 * i] = byte(0.5 + a / k / (2 * R));
    data[2 * i + 1] = byte(toGap[i] / R);
  }
  return { data, w, h, box: [U(c0) - du / 2, V(q0) - dv / 2, U(c1) + du / 2, V(q1) + dv / 2] };
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** a 0..1 table's value at x (evenly spaced) */
function curve(t: number[], x: number): number {
  const f = Math.min(1, Math.max(0, x)) * (t.length - 1), i = Math.min(t.length - 2, Math.floor(f));
  return t[i] + (t[i + 1] - t[i]) * (f - i);
}

/** the LUT's bytes, by its skin.json (for the panel's picker and sampler) */
const LUTS = new WeakMap<SkinJson, Uint8Array>();

/** the LUT's sRGB colour (0..1) at its coordinates (trilinear over the bytes) */
export function lutRgb(j: SkinJson, x: number, y: number, z: number, out: number[] = [0, 0, 0]): number[] {
  const lut = LUTS.get(j);
  if (!lut) { out[0] = 0.6; out[1] = 0.42; out[2] = 0.31; return out; }
  const [nx, ny, nz] = j.lut.size;
  const f = (v: number, n: number) => Math.min(n - 1, Math.max(0, v * (n - 1)));
  const fx = f(x, nx), fy = f(y, ny), fz = f(z, nz);
  const x0 = Math.min(nx - 2, Math.floor(fx)), y0 = Math.min(ny - 2, Math.floor(fy)), z0 = Math.min(nz - 2, Math.floor(fz));
  const tx = fx - x0, ty = fy - y0, tz = fz - z0;
  for (let c = 0; c < 3; c++) {
    let acc = 0;
    for (let k = 0; k < 8; k++) {
      const dx = k & 1, dy = (k >> 1) & 1, dz = k >> 2;
      const w = (dx ? tx : 1 - tx) * (dy ? ty : 1 - ty) * (dz ? tz : 1 - tz);
      acc += w * lut[4 * ((z0 + dz) * nx * ny + (y0 + dy) * nx + (x0 + dx)) + c];
    }
    out[c] = acc / 255;
  }
  return out;
}

/** a DNA tone's sRGB colour (0..1); `face`: as on the face's cheeks and forehead (the template's face offset) */
export function skinRgb(j: SkinJson, s: Pick<SkinDna, 'melanin' | 'hemoglobin' | 'pheomelaninRatio'>, face = false): number[] {
  const [x, y] = skinPoint(j, s);
  const o = face ? j.dna.faceOffset ?? [0, 0] : [0, 0];
  return lutRgb(j, x + o[0], y + o[1], pheomelanin(s.pheomelaninRatio));
}

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function lab(rgb: number[]): [number, number, number] {
  const [r, g, b] = rgb.map(lin);
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}

/** the DNA tone nearest a picked sRGB colour (0..1) in Lab, and how far it is (ΔE); `face`: picked from a face */
export function toneOf(j: SkinJson, rgb: number[], face = true): { melanin: number; hemoglobin: number; pheomelaninRatio: number; dE: number } {
  const want = lab(rgb);
  const dist = (m: number, h: number, p: number) => {
    const c = lab(skinRgb(j, { melanin: m, hemoglobin: h, pheomelaninRatio: p }, face));
    return Math.hypot(c[0] - want[0], c[1] - want[1], c[2] - want[2]);
  };
  let best = { m: 0.5, h: 0.5, p: 0.5, d: Infinity };
  for (let m = 0; m <= 1.0001; m += 1 / 48) for (let h = 0; h <= 1.0001; h += 1 / 16) for (let p = 0; p <= 1.0001; p += 1 / 8) {
    const d = dist(m, h, p);
    if (d < best.d) best = { m, h, p, d };
  }
  // (then a finer search round the best)
  for (let step = 1 / 64; step > 1 / 2048; step /= 2) {
    for (const [dm, dh, dp] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const m = Math.min(1, Math.max(0, best.m + dm * step)), h = Math.min(1, Math.max(0, best.h + dh * step)), p = Math.min(1, Math.max(0, best.p + dp * step * 2));
      const d = dist(m, h, p);
      if (d < best.d) best = { m, h, p, d };
    }
  }
  return { melanin: best.m, hemoglobin: best.h, pheomelaninRatio: best.p, dE: best.d };
}

/** a seed's two offsets in the marks field (0..1) */
function seedOffset(seed: number, k: number): [number, number] {
  const h = (x: number) => (Math.imul((x ^ (x >>> 16)) >>> 0, 0x45d9f3b) >>> 0);
  const a = h(h(seed + k * 0x9e3779b9) + 1), b = h(a + 0x632be5ab);
  return [a / 4294967296, b / 4294967296];
}

/** the DNA's melanin and hemoglobin as the LUT's coordinates (skin.json's curve: lightness in even steps) */
export function skinPoint(j: SkinJson, s: Pick<SkinDna, 'melanin' | 'hemoglobin'>): [number, number] {
  return [curve(j.dna.melaninCurve, s.melanin), j.dna.hemoglobin[0] + s.hemoglobin * (j.dna.hemoglobin[1] - j.dna.hemoglobin[0])];
}

/** the DNA's pheomelanin ratio as the LUT's share: squared, so the middle (0.5) is a quarter, about where most skins
 *  sit (the fit's: 0.01-0.36, ADR-0011), and the whole range (red hair's skin) stays reachable */
export const pheomelanin = (r: number) => r * r;

/** the lip colour's path (the DNA's lipColor, -1..1) as steps of the DNA's own melanin and hemoglobin (even steps of
 *  lightness, so a step looks the same on every skin) over the skin's own lips: -1 pale pink (much less melanin, a
 *  little more blood), -0.5 rosy (less melanin, much more blood), 0 as the skin gives, 1 deep brown (more melanin,
 *  less blood showing). Relative to the skin, so a deep skin's pale lips are pale for it */
const LIP_PATH: readonly (readonly [number, number, number])[] = [[-1, -0.35, 0.14], [-0.5, -0.13, 0.36], [0, 0, 0], [1, 0.3, -0.1]];
/** a lip colour as offsets on the LUT's melanin and hemoglobin axes, for a skin of the DNA's `melanin` */
export function lipShift(j: SkinJson, melanin: number, t: number, out: [number, number] = [0, 0]): [number, number] {
  const x = Math.min(1, Math.max(-1, t));
  let i = 0;
  while (i < LIP_PATH.length - 2 && x > LIP_PATH[i + 1][0]) i++;
  const a = LIP_PATH[i], b = LIP_PATH[i + 1], f = (x - a[0]) / (b[0] - a[0]);
  const dm = a[1] + (b[1] - a[1]) * f, dh = a[2] + (b[2] - a[2]) * f;
  out[0] = curve(j.dna.melaninCurve, melanin + dm) - curve(j.dna.melaninCurve, melanin);
  out[1] = dh * (j.dna.hemoglobin[1] - j.dna.hemoglobin[0]);
  return out;
}

const srgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
/** the lips' sRGB colour (0..1) for a skin at a lip colour `t` (the panel's strip): the skin's point, the template's
 *  offsets on the lips, the path's, and the vermilion's tint, as the shader (no age, no makeup) */
export function lipRgb(j: SkinJson, s: Pick<SkinDna, 'melanin' | 'hemoglobin' | 'pheomelaninRatio'>, t: number): number[] {
  const [x, y] = skinPoint(j, s);
  const o = LIPS.get(j)?.tpl ?? j.dna.faceOffset ?? [0, 0];
  const [dx, dy] = lipShift(j, s.melanin, t);
  const c = lutRgb(j, x + o[0] + dx, y + o[1] + dy, pheomelanin(s.pheomelaninRatio));
  return [srgb(lin(c[0])), srgb(lin(c[1]) * VERMILION[1]), srgb(lin(c[2]) * VERMILION[2])];
}
/** the vermilion's tint over the LUT's colour (linear): thinner skin over the blood */
const VERMILION = [1, 0.84, 0.87] as const;

/** the character's skin and age into the uniforms. The age's part (ADR-0011):
 *  - a newborn lighter (melanin builds over the first years) and pinker; a baby's pores all but gone, its detail
 *    soft, its subsurface reaching further;
 *  - the old tile from 25 (all of it by 80), with ageDetail moving it ±0.4; an old face's thin skin redder, its
 *    roughness higher and more varied */
/** what the age (and the DNA's age detail) does to the skin: the old tile's share, the pores' and the detail's
 *  strength, the subsurface's reach, the age spots' amount */
export function skinAge(age: number, ageDetail: number) {
  const baby = 1 - smooth(0, 4, age), child = 1 - smooth(0, 14, age), old = smooth(50, 85, age);
  return {
    baby, child, old,
    oldTile: Math.min(1, Math.max(0, smooth(25, 80, age) + (ageDetail - 0.5) * 0.8)),
    pores: 0.15 + 0.85 * (1 - child),
    detail: (0.3 + 0.7 * smooth(0, 12, age)) * (0.6 + 0.8 * ageDetail),
    reach: 1 + 0.35 * baby - 0.05 * old,
    ageSpots: smooth(45, 85, age) * (0.6 + 0.8 * ageDetail),
  };
}

/** the age spots on show: the DNA's when set, else the age's */
export const ageSpotsOf = (s: Pick<SkinDna, 'ageSpots' | 'ageDetail'>, age: number) => Math.min(1, Math.max(0, s.ageSpots ?? skinAge(age, s.ageDetail).ageSpots));

/** a skin's two templates, its own and the even one (null in an older pack: the toggle then does nothing) */
const TPLS = new WeakMap<SkinUniforms, { own: THREE.Texture; even: THREE.Texture | null }>();
/** both templates let go (the stage's dispose: the uniforms hold only the one bound) */
export function disposeSkinTemplates(u: SkinUniforms): void {
  const t = TPLS.get(u);
  disposeOwn(u.uSkTpl.value);
  if (t) { disposeOwn(t.own); disposeOwn(t.even); TPLS.delete(u); }
}

export function applySkin(u: SkinUniforms, j: SkinJson, s: SkinDna, age: number, mat?: THREE.MeshPhysicalMaterial, lips?: HumanLips): void {
  const g = skinAge(age, s.ageDetail);
  // marks: moles and blemishes as the DNA asks, age spots as it asks or, unset, from 45 (more on a weathered skin)
  u.uSkMarks.value.set(s.moles?.density ?? 0, s.blemishes?.density ?? 0, ageSpotsOf(s, age), 0);
  const mo = seedOffset(s.moles?.seed ?? 0, 1), bo = seedOffset(s.blemishes?.seed ?? 0, 2);
  u.uSkSeeds.value.set(mo[0], mo[1], bo[0], bo[1]);
  let on = 0;
  MAKEUP_LAYERS.forEach((k, i) => {
    const l = s.makeup?.[k];
    const a = l ? Math.min(1, Math.max(0, l.amount)) : 0;
    if (a > 0) on = 1;
    u.uSkMk.value[i].set(lin(l?.color[0] ?? 0), lin(l?.color[1] ?? 0), lin(l?.color[2] ?? 0), a);
  });
  u.uSkMarks.value.w = on;
  const [x, y] = skinPoint(j, s);
  u.uSkBase.value.set(x, y, pheomelanin(s.pheomelaninRatio));
  const { baby, old } = g;
  u.uSkTone.value.set(-0.05 * (1 - smooth(0, 3, age)), 0.07 * baby + 0.02 * old, 0.04 + 0.12 * old, s.freckles);
  u.uSkAge.value.set(g.oldTile, g.pores, g.detail, g.reach * (s.subsurface ?? 1));
  u.uSkDet.value.set(s.pores ?? 1, s.detail ?? 1, s.detailBrightness ?? 0, 0);
  // (an even tone: the even template bound in the template's place)
  const tp = TPLS.get(u);
  if (tp) u.uSkTpl.value = s.unevenTone === false && tp.even ? tp.even : tp.own;
  const [lx, ly] = lipShift(j, s.melanin, s.lipColor ?? 0);
  u.uSkLipC.value.set(lx, ly);
  const fo = j.dna.faceOffset ?? [0, 0];
  u.uSkLipO.value.set(fo[0], fo[1], Math.min(1, Math.max(0, s.lipOpacity ?? 1)));
  // (the lips' lines: a fuller lip, stretched, shows them shallower; a thin one deeper)
  u.uSkLipS.value.x = lips?.upperVolume ?? 0;
  u.uSkLipS.value.y = lips?.lowerVolume ?? 0;
  // the tile at a quarter of skin.json's size (its 4 cm drew the pores twice life size), times the DNA's pore size
  u.uSkScale.value.y = 1 / (j.detail.tileMetres * PORE_TILE * (s.poreSize ?? 1));
  // (a matte skin: the base lobe rougher, the oil's lobe faint and broad)
  u.uSkRough.value.x = 0.5 + 0.26 * s.roughness + 0.05 * old;
  u.uSkRough.value.z = 0.06 + 0.1 * old;
  // (the oil's lobe a little less with age)
  const coat = 0.05 - 0.02 * old, coatRough = 0.45 + 0.08 * old;
  const lg = lipGlossOf(s.lipGloss ?? LIP_GLOSS_OWN, s.lipGlossSharpness ?? 0.5, coat, coatRough);
  u.uSkLipG.value.set(lg.rough, lg.coat, lg.coatRough, lg.film);
  if (mat) {
    // (a baby's vellus hair: more sheen)
    mat.sheen = 0.22 + 0.25 * baby;
    mat.clearcoat = coat;
    mat.clearcoatRoughness = coatRough;
  }
}

/** the lips' own gloss (the DNA's lipGloss at its default): their moisture as the skin has always drawn it */
export const LIP_GLOSS_OWN = 0.25;

/** the lips' gloss (the DNA's lipGloss, 0..1, and lipGlossSharpness, 0..1) over the skin's clearcoat (`coat` at
 *  `coatRough`), for the vermilion (Kobina, 25 Nov 2026: "add settings for controlling how glossy the lips look"):
 *  - below the lips' own, drier: the vermilion's roughness from 0.1 under the skin's to 0.15 over it, the clearcoat
 *    fading to none;
 *  - above it, a clear film: the clearcoat to 1, its roughness from the skin's to the sharpness's (0.35 a satin
 *    sheen, 0.06 a mirror-like highlight, even ratios between), `film` its share for the shader's other terms.
 *  At the lips' own it gives back the skin's (no change) */
export function lipGlossOf(gloss: number, sharpness: number, coat: number, coatRough: number) {
  const g = Math.min(1, Math.max(0, gloss)), sh = Math.min(1, Math.max(0, sharpness));
  const dry = Math.max(0, (LIP_GLOSS_OWN - g) / LIP_GLOSS_OWN);
  const film = Math.max(0, (g - LIP_GLOSS_OWN) / (1 - LIP_GLOSS_OWN));
  const sharpRough = 0.35 * Math.pow(0.06 / 0.35, sh);
  // (the coat comes on quickly: a thin balm already shines)
  const on = Math.sqrt(film);
  return {
    rough: -0.1 + 0.25 * dry,
    coat: film > 0 ? coat + (1 - coat) * on : coat * (1 - dry),
    coatRough: coatRough + (sharpRough - coatRough) * on,
    film,
  };
}

/** the detail tile's size at pore size 1, as a share of skin.json's tileMetres */
export const PORE_TILE = 0.25;

/** each render vertex's UV island frame, the same over the island (its connected triangles) so no seam inside it
 *  shows: a 2×2 matrix (row-major, 4 per vertex) taking a UV step to metres across the body (x: to the right as the
 *  skin faces out) and up it (y: the standing body's up, along the skin). Per triangle from its UV's tangents, weighed
 *  by its area and by how upright it stands (a crown or a sole says little about up), averaged over the island and
 *  scaled so its determinant is the island's own area in metres over its area in UV. An island with no upright
 *  triangles (or whose average cancels) takes the plain scale. `comp` from uvIslands */
export function islandFrames(comp: Int32Array, index: Uint32Array | Uint16Array, tris: number, pos: Float32Array, uv: Float32Array, out: Float32Array): void {
  const rs = figureRs();
  if (rs && index instanceof Uint32Array) rs.island_frames(comp, index, tris, pos, uv, out);
  else islandFramesTs(comp, index, tris, pos, uv, out);
}
export function islandFramesTs(comp: Int32Array, index: Uint32Array | Uint16Array, tris: number, pos: Float32Array, uv: Float32Array, out: Float32Array): void {
  const n = comp.length, a3 = new Float64Array(n), a2 = new Float64Array(n), m = new Float64Array(5 * n);
  for (let t = 0; t < tris; t += 3) {
    const i = index[t], j = index[t + 1], k = index[t + 2], c = comp[i];
    const ux = pos[3 * j] - pos[3 * i], uy = pos[3 * j + 1] - pos[3 * i + 1], uz = pos[3 * j + 2] - pos[3 * i + 2];
    const vx = pos[3 * k] - pos[3 * i], vy = pos[3 * k + 1] - pos[3 * i + 1], vz = pos[3 * k + 2] - pos[3 * i + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const e1u = uv[2 * j] - uv[2 * i], e1v = uv[2 * j + 1] - uv[2 * i + 1], e2u = uv[2 * k] - uv[2 * i], e2v = uv[2 * k + 1] - uv[2 * i + 1];
    const area = 0.5 * Math.hypot(cx, cy, cz), det = e1u * e2v - e1v * e2u;
    a3[c] += area;
    a2[c] += 0.5 * Math.abs(det);
    if (Math.abs(det) < 1e-14 || area < 1e-14) continue;
    // the tangents: metres per UV unit along u (T) and v (B)
    const tx = (ux * e2v - vx * e1v) / det, ty = (uy * e2v - vy * e1v) / det, tz = (uz * e2v - vz * e1v) / det;
    const bx = (vx * e1u - ux * e2u) / det, by = (vy * e1u - uy * e2u) / det, bz = (vz * e1u - uz * e2u) / det;
    // up along the skin (the room's up less its share along the normal), and across: up × the normal
    const l = 2 * area, nx = cx / l, ny = cy / l, nz = cz / l;
    let px = -ny * nx, py = 1 - ny * ny, pz = -ny * nz;
    const w = Math.hypot(px, py, pz);
    if (w < 1e-3) continue;
    px /= w; py /= w; pz /= w;
    const hx = py * nz - pz * ny, hy = pz * nx - px * nz, hz = px * ny - py * nx;
    const wt = area * w * w;
    m[5 * c] += wt * (hx * tx + hy * ty + hz * tz);
    m[5 * c + 1] += wt * (hx * bx + hy * by + hz * bz);
    m[5 * c + 2] += wt * (px * tx + py * ty + pz * tz);
    m[5 * c + 3] += wt * (px * bx + py * by + pz * bz);
    m[5 * c + 4] += wt;
  }
  const frame = new Float64Array(4 * n), done = new Uint8Array(n);
  for (let v = 0; v < n; v++) {
    const c = comp[v];
    if (!done[c]) {
      done[c] = 1;
      const s = a2[c] > 1e-12 ? Math.sqrt(a3[c] / a2[c]) : 1;
      const W = m[5 * c + 4];
      let a = s, b = 0, cc = 0, d = s;
      if (W > 0) {
        const ma = m[5 * c] / W, mb = m[5 * c + 1] / W, mc = m[5 * c + 2] / W, md = m[5 * c + 3] / W;
        const dt = Math.abs(ma * md - mb * mc);
        // (an average that all but cancels says the island turns about too much to have one up: the plain scale)
        if (dt > 0.05 * s * s) { const r = s / Math.sqrt(dt); a = ma * r; b = mb * r; cc = mc * r; d = md * r; }
      }
      frame.set([a, b, cc, d], 4 * c);
    }
    out[4 * v] = frame[4 * c]; out[4 * v + 1] = frame[4 * c + 1]; out[4 * v + 2] = frame[4 * c + 2]; out[4 * v + 3] = frame[4 * c + 3];
  }
}

/** a hand's uniforms (uSkRg) */
const RIDGE_BLOCK = 16;
/** the ridges' layout, once per topology (its islands) */
const RIDGED = new WeakSet<Int32Array>();

/** The friction ridges' places, once per topology from the first bake's rest (the pattern then keeps to the skin as
 *  the DNA changes the hand: a smaller hand has finer ridges). Into `out` (aSkRidge, 4 a vertex): the ridged share
 *  (the palm's side of a hand by its normal against the palm's, a foot's sole by its normal against down), the region
 *  (0, 1 the left and right hands, 2, 3 the left and right feet; 0 with no share elsewhere) and the place on the print
 *  (mm in the rest's palm or sole plane: a hand's x along it, y toward the thumb; a foot's x heel to toes, y toward the
 *  big toe). The hands' landmarks go into u.uSkRg: the five digits' tips, axes and lengths (the tips the five farthest
 *  points from the wrist over the welded surface, the thumb the nearest of them; the webs between digits the lowest
 *  points of the shortest paths between their tips, the bases on the webs' line), and from them the palm's three
 *  creases (circles through three points each, placed as fractions of the palm) and the wrist's. Returns whether it
 *  wrote (once); an island it cannot read stays smooth */
export function ridgeLayout(u: SkinUniforms, comp: Int32Array, index: ArrayLike<number>, tris: number, pos: ArrayLike<number>, nrm: ArrayLike<number>, out: Float32Array): boolean {
  const rs = figureRs();
  if (!rs || !(index instanceof Uint32Array) || !(pos instanceof Float32Array) || !(nrm instanceof Float32Array)) return ridgeLayoutTs(u, comp, index, tris, pos, nrm, out);
  if (RIDGED.has(comp)) return false;
  RIDGED.add(comp);
  const r = rs.ridge_layout(comp, index, tris, pos, nrm, out), bits = r.bits(), uni = r.uniforms();
  r.free();
  // (a hand's landmarks, each hand the kernel could read: handPrint's 16 uniforms)
  for (let h = 0; h < 2; h++) if (bits & (1 << h)) for (let k = 0; k < RIDGE_BLOCK; k++) { const i = h * RIDGE_BLOCK + k; u.uSkRg.value[i].set(uni[4 * i], uni[4 * i + 1], uni[4 * i + 2], uni[4 * i + 3]); }
  return true;
}
export function ridgeLayoutTs(u: SkinUniforms, comp: Int32Array, index: ArrayLike<number>, tris: number, pos: ArrayLike<number>, nrm: ArrayLike<number>, out: Float32Array): boolean {
  if (RIDGED.has(comp)) return false;
  RIDGED.add(comp);
  out.fill(0);
  const n = comp.length;
  let xp = 0, xm = 0, fp = -1, fm = -1;
  for (let i = 0; i < n; i++) {
    if (pos[3 * i] > pos[3 * xp]) xp = i;
    if (pos[3 * i] < pos[3 * xm]) xm = i;
    if (pos[3 * i] > 0.02 && (fp < 0 || pos[3 * i + 1] < pos[3 * fp + 1])) fp = i;
    if (pos[3 * i] < -0.02 && (fm < 0 || pos[3 * i + 1] < pos[3 * fm + 1])) fm = i;
  }
  const members = (c: number) => { const v: number[] = []; for (let i = 0; i < n; i++) if (comp[i] === c) v.push(i); return v; };
  [comp[xp], comp[xm]].forEach((c, r) => {
    const v = members(c);
    if (v.length > 50) handPrint(u.uSkRg.value, r * RIDGE_BLOCK, r, v, comp, index, tris, pos, nrm, out);
  });
  if (fp >= 0 && fm >= 0) [comp[fp], comp[fm]].forEach((c, k) => {
    const v = members(c), side = k === 0 ? 1 : -1;
    let cx = 0, cz = 0;
    for (const i of v) { cx += pos[3 * i] / v.length; cz += pos[3 * i + 2] / v.length; }
    for (const i of v) {
      out[4 * i] = smooth(0.4, 0.8, -nrm[3 * i + 1]);
      out[4 * i + 1] = 2 + k;
      out[4 * i + 2] = (pos[3 * i + 2] - cz) * 1000;
      out[4 * i + 3] = -side * (pos[3 * i] - cx) * 1000;
    }
  });
  return true;
}

type V2 = [number, number];
const sub2 = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]];
const add2 = (a: V2, b: V2): V2 => [a[0] + b[0], a[1] + b[1]];
const mul2 = (a: V2, k: number): V2 => [a[0] * k, a[1] * k];
const dot2 = (a: V2, b: V2) => a[0] * b[0] + a[1] * b[1];
const unit2 = (a: V2): V2 => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
/** the circle through three points: centre and radius (a straight line's: far off) */
function circle3(a: V2, b: V2, c: V2): [number, number, number] {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return [0, 0, 1e6];
  const a2 = dot2(a, a), b2 = dot2(b, b), c2 = dot2(c, c);
  const x = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
  const y = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return [x, y, Math.hypot(a[0] - x, a[1] - y)];
}

/** one hand's print (ridgeLayout): its vertices' share, region and place, its landmarks into uniforms[b..b+16] */
function handPrint(uni: THREE.Vector4[], b: number, region: number, vs: number[], comp: Int32Array, index: ArrayLike<number>, tris: number, pos: ArrayLike<number>, nrm: ArrayLike<number>, out: Float32Array): void {
  // the rest's palm plane: the vertices' principal axes, the longest along the hand, the least out of the palm
  const m = [0, 0, 0], C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const i of vs) for (let k = 0; k < 3; k++) m[k] += pos[3 * i + k] / vs.length;
  for (const i of vs) for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) C[3 * a + c] += (pos[3 * i + a] - m[a]) * (pos[3 * i + c] - m[c]);
  const eig = (prev: number[][]) => {
    let v = [0.3, 0.5, 0.7];
    for (let it = 0; it < 60; it++) {
      const w = [0, 1, 2].map((a) => C[3 * a] * v[0] + C[3 * a + 1] * v[1] + C[3 * a + 2] * v[2]);
      for (const p of prev) { const d = w[0] * p[0] + w[1] * p[1] + w[2] * p[2]; for (let k = 0; k < 3; k++) w[k] -= d * p[k]; }
      const l = Math.hypot(w[0], w[1], w[2]) || 1;
      v = w.map((x) => x / l);
    }
    return v;
  };
  const cross = (a: number[], c: number[]) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
  const side = Math.sign(m[0]) || 1;
  let e1 = eig([]);
  const e2p = eig([e1]);
  let e3 = cross(e1, e2p);
  // (out to the fingers; the palm, as the rest holds it, toward the body; y toward the thumb either hand)
  if (e1[0] * side < 0) e1 = e1.map((x) => -x);
  if (e3[0] * side > 0) e3 = e3.map((x) => -x);
  const e2 = side > 0 ? cross(e3, e1) : cross(e1, e3);
  const q = (x: number, y: number, z: number): V2 => {
    const dx = x - m[0], dy = y - m[1], dz = z - m[2];
    return [(dx * e1[0] + dy * e1[1] + dz * e1[2]) * 1000, (dx * e2[0] + dy * e2[1] + dz * e2[2]) * 1000];
  };
  // the surface welded (render vertices split at the UV's seams), its edges, its boundary (the wrist's cut)
  const key = new Map<string, number>(), weld = new Map<number, number>(), wp: number[] = [];
  for (const i of vs) {
    const k = `${Math.round(pos[3 * i] * 1e5)},${Math.round(pos[3 * i + 1] * 1e5)},${Math.round(pos[3 * i + 2] * 1e5)}`;
    let w = key.get(k);
    if (w === undefined) { w = wp.length / 3; key.set(k, w); wp.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); }
    weld.set(i, w);
  }
  const W = wp.length / 3, c0 = comp[vs[0]];
  const adj: number[][] = Array.from({ length: W }, () => []);
  const edges = new Map<number, number>();
  for (let t = 0; t < tris; t += 3) {
    if (comp[index[t]] !== c0) continue;
    const a = weld.get(index[t])!, c = weld.get(index[t + 1])!, d = weld.get(index[t + 2])!;
    for (const [x, y] of [[a, c], [c, d], [d, a]]) {
      const k = x < y ? x * W + y : y * W + x;
      const e = edges.get(k);
      if (e === undefined) { edges.set(k, 1); adj[x].push(y); adj[y].push(x); } else edges.set(k, e + 1);
    }
  }
  const len = (a: number, c: number) => Math.hypot(wp[3 * a] - wp[3 * c], wp[3 * a + 1] - wp[3 * c + 1], wp[3 * a + 2] - wp[3 * c + 2]) * 1000;
  const ring: number[] = [];
  for (const [k, e] of edges) if (e === 1) ring.push(Math.floor(k / W), k % W);
  if (!ring.length) return;
  const dist = (src: number[]) => {
    const d = new Float64Array(W).fill(Infinity), hd: number[] = [], hi: number[] = [];
    const push = (x: number, i: number) => {
      hd.push(x); hi.push(i);
      for (let k = hd.length - 1; k > 0;) { const p = (k - 1) >> 1; if (hd[p] <= hd[k]) break; [hd[p], hd[k]] = [hd[k], hd[p]]; [hi[p], hi[k]] = [hi[k], hi[p]]; k = p; }
    };
    const pop = () => {
      const x = hd[0], i = hi[0], lx = hd.pop()!, li = hi.pop()!;
      if (hd.length) {
        hd[0] = lx; hi[0] = li;
        for (let k = 0; ;) {
          const l = 2 * k + 1, r = l + 1;
          let s = k;
          if (l < hd.length && hd[l] < hd[s]) s = l;
          if (r < hd.length && hd[r] < hd[s]) s = r;
          if (s === k) break;
          [hd[s], hd[k]] = [hd[k], hd[s]]; [hi[s], hi[k]] = [hi[k], hi[s]]; k = s;
        }
      }
      return [x, i] as const;
    };
    for (const s of src) { d[s] = 0; push(0, s); }
    while (hd.length) {
      const [x, i] = pop();
      if (x > d[i]) continue;
      for (const j of adj[i]) { const y = x + len(i, j); if (y < d[j]) { d[j] = y; push(y, j); } }
    }
    return d;
  };
  const gw = dist(ring);
  // the tips: the farthest from the wrist within 12 mm (a ring's local maxima first), the five farthest
  const tips: number[] = [];
  for (let i = 0; i < W; i++) {
    if (!isFinite(gw[i]) || adj[i].some((j) => gw[j] > gw[i])) continue;
    let top = true;
    for (let j = 0; j < W && top; j++) if (gw[j] > gw[i] && len(i, j) < 12) top = false;
    if (top) tips.push(i);
  }
  tips.sort((a, c) => gw[c] - gw[a]);
  if (tips.length < 5) return;
  const five = tips.slice(0, 5), Q = (w: number) => q(wp[3 * w], wp[3 * w + 1], wp[3 * w + 2]);
  const thumb = five.reduce((a, c) => (gw[a] < gw[c] ? a : c));
  let wc: V2 = [0, 0];
  for (const w of ring) wc = add2(wc, mul2(Q(w), 1 / ring.length));
  // the fingers in order from the thumb's side: across their mean direction from the wrist
  const rest = five.filter((w) => w !== thumb);
  let md: V2 = [0, 0];
  for (const w of rest) md = add2(md, unit2(sub2(Q(w), wc)));
  md = unit2(md);
  let pv: V2 = [-md[1], md[0]];
  if (dot2(sub2(Q(thumb), wc), pv) < 0) pv = mul2(pv, -1);
  rest.sort((a, c) => dot2(sub2(Q(c), wc), pv) - dot2(sub2(Q(a), wc), pv));
  const digits = [thumb, ...rest], gd = digits.map((w) => dist([w]));
  // the webs: the shortest path between neighbouring tips, its point nearest the wrist
  const webs: V2[] = [];
  for (let k = 0; k < 4; k++) {
    const dab = gd[k][digits[k + 1]];
    let best = -1;
    for (let w = 0; w < W; w++) if (gd[k][w] + gd[k + 1][w] <= dab + 2 && (best < 0 || gw[w] < gw[best])) best = w;
    if (best < 0) return;
    webs.push(Q(best));
  }
  // each digit's axis: from the middle of its section 14..30 mm from the tip to the tip
  const T = digits.map(Q);
  const ax = digits.map((w, k) => {
    let c: V2 = [0, 0], cn = 0;
    for (let v = 0; v < W; v++) if (gd[k][v] > 14 && gd[k][v] < 30) { c = add2(c, Q(v)); cn++; }
    return cn ? unit2(sub2(T[k], mul2(c, 1 / cn))) : md;
  });
  const along = (k: number, p: V2) => dot2(sub2(T[k], p), ax[k]);
  const L = [along(0, webs[0]), along(1, webs[1]), along(2, mul2(add2(webs[1], webs[2]), 0.5)), along(3, mul2(add2(webs[2], webs[3]), 0.5)), along(4, webs[3])];
  if (L.some((x) => !(x > 10))) return;
  const B = T.map((t, k) => sub2(t, mul2(ax[k], L[k])));
  // the palm's frame: from the middle finger's base, a down its axis's way back (negative toward the wrist), v toward
  // the thumb
  const uu = ax[2];
  let vv: V2 = [-uu[1], uu[0]];
  if (dot2(sub2(T[0], B[2]), vv) < 0) vv = mul2(vv, -1);
  const O = B[2];
  const at = (a: number, bb: number): V2 => add2(O, add2(mul2(uu, a), mul2(vv, bb)));
  const bOf = (p: V2) => dot2(sub2(p, O), vv);
  const aw = dot2(sub2(wc, O), uu), Lp = Math.max(40, -aw);
  const bi = bOf(B[1]), bl = bOf(B[4]), br = bi + 0.45 * (bi - bOf(B[2])) + 6, bu = bl - 10;
  // the palm's creases (anatomy's usual places as fractions of the palm): the distal transverse (heart) line from
  // the ulnar edge to between the index and middle fingers; the proximal transverse (head) line from the radial edge
  // across; the thenar (life) line from the same start round the thumb's root to the wrist
  const crease = (p0: V2, p1: V2, p2: V2, w: number, k: number) => {
    const [cx, cy, r] = circle3(p0, p1, p2);
    uni[b + 7 + k].set(cx, cy, r, w);
    uni[b + 10 + k].set(p0[0], p0[1], p2[0], p2[1]);
  };
  // (each by the fingers' own bases: the little finger's sits lower than the middle's)
  const aOf = (p: V2) => dot2(sub2(p, O), uu);
  const bm = (bi + bOf(B[2])) / 2, b3 = bOf(B[3]), a1 = aOf(B[1]), a3 = aOf(B[3]), a4 = aOf(B[4]);
  crease(at(a4 - 0.17 * Lp, bu - 3), at(a3 - 0.16 * Lp, b3), at((a1 + 0) / 2 - 0.07 * Lp, bm), 0.9, 0);
  crease(at(a1 - 0.27 * Lp, br + 1), at(-0.36 * Lp, 0.1 * bi), at(a4 - 0.34 * Lp, bl + 3), 0.8, 1);
  crease(at(a1 - 0.265 * Lp, br + 1), at(-0.6 * Lp, bi - 6), at(-0.95 * Lp, 0.9 * bi), 1.0, 2);
  // the wrist's crease a little before the island's cut; the palm's arcs round a point far off toward the thumb's
  // root, the thenar's round the root itself (on the thumb's axis, a third of the palm past its web)
  const wr = at(-Lp + 5, 0);
  uni[b + 13].set(wr[0], wr[1], uu[0], uu[1]);
  const far = at(-2.4 * Lp, 0.9 * Lp), th = sub2(T[0], mul2(ax[0], L[0] + 0.3 * Lp));
  uni[b + 14].set(far[0], far[1], th[0], th[1]);
  uni[b + 15].set(vv[0], vv[1], bu - 4, br + 0.35 * Lp);
  for (let k = 0; k < 5; k++) uni[b + k].set(T[k][0], T[k][1], ax[k][0], ax[k][1]);
  const hw = 0.5 * Math.hypot(...sub2(webs[1], webs[3])) / 2 + 1.5;
  uni[b + 5].set(L[0], L[1], L[2], L[3]);
  uni[b + 6].set(L[4], hw, 0, 0);
  // each vertex: the palm's side by its normal, none behind the wrist's crease
  for (const i of vs) {
    const p = q(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
    const d = nrm[3 * i] * e3[0] + nrm[3 * i + 1] * e3[1] + nrm[3 * i + 2] * e3[2];
    out[4 * i] = smooth(0.1, 0.45, d) * smooth(-Lp + 1, -Lp + 5, dot2(sub2(p, O), uu));
    out[4 * i + 1] = region;
    out[4 * i + 2] = p[0];
    out[4 * i + 3] = p[1];
  }
}

/** each render vertex's UV island: connected over the body's triangles (render vertices are split at UV seams) */
export function uvIslands(n: number, index: Uint32Array | Uint16Array, tris: number): Int32Array {
  const rs = figureRs();
  return rs && index instanceof Uint32Array ? rs.uv_islands(n, index, tris) : uvIslandsTs(n, index, tris);
}
export function uvIslandsTs(n: number, index: Uint32Array | Uint16Array, tris: number): Int32Array {
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let t = 0; t < tris; t += 3) {
    const a = find(index[t]), b = find(index[t + 1]), c = find(index[t + 2]);
    parent[a] = c;
    parent[b] = c;
  }
  const out = new Int32Array(n);
  for (let i = 0; i < n; i++) out[i] = find(i);
  return out;
}

/** the fragment's declarations and functions (put first: the UV comes as an argument, the wrinkles' `vChmUv`) */
export const SKIN_FRAG = /* glsl */ `uniform highp sampler3D uSkLut;
uniform sampler2D uSkTpl;
uniform sampler2D uSkZones;
uniform sampler2D uSkDetN;
uniform sampler2D uSkDetC;
uniform sampler2D uSkSss;
uniform sampler2D uSkFace;
uniform vec4 uSkFB[2];
uniform vec4 uSkFV;
uniform vec4 uSkMarks;
uniform vec4 uSkSeeds;
uniform vec4 uSkMk[5];
uniform vec3 uSkBase;
uniform vec4 uSkTone;
uniform vec4 uSkAge;
uniform vec4 uSkRough;
uniform vec4 uSkDet;
uniform vec4 uSkScale;
uniform vec4 uSkLip;
uniform vec2 uSkLipC;
uniform vec3 uSkLipO;
uniform vec4 uSkLipG;
uniform sampler2D uSkLipF;
uniform vec4 uSkLipB;
uniform vec4 uSkLipS;
uniform sampler2D uSkLipD;
uniform vec4 uSkLipDB;
uniform vec4 uSkLipDS;
uniform vec3 uSkLutN;
uniform vec2 uSkSssN;
uniform vec4 uSkRg[32];
varying vec4 vSkTile;
varying vec4 vSkRidge;
vec3 chmSkMacroN;
float chmSkCurv;
// the detail's slope: into the UV's frame (chmSkD), and its own length in the tile's (chmSkDL)
vec2 chmSkD;
float chmSkDL;
float chmSkRough;
// the tile's cavities here (the dirt lies in them: dirt.ts)
float chmSkCav;
// the tear meniscus: the waterline (the lids' lining within a millimetre of the margin, the liner mask's G in box E)
float chmSkWet;
// the lips' vermilion (the face masks' A), for the gloss's clearcoat
float chmSkLipM;
// (stored 128 + 127·v: 0 is exact)
vec4 chmSkS(vec4 t) { return t * 2.007874 - 1.007874; }
// the wrinkles' groove depth at a UV (stage.ts's WRINKLE_FRAG, after this)
float chmWrOcc(vec2 uv);
// the muscles' grooves and veins over the colour (the same)
vec3 chmDefTint(vec3 a, vec2 uv);
// the friction ridges' and creases' tilt on the print's plane (-∇h, mm over mm) and its length
vec2 chmSkRg;
float chmSkRgL;
// a crease across the print: its share at signed distance d (mm) of half width w, and its tilt (the groove's sides)
float chmSkCrease(float d, float w, vec2 gd, float k, inout vec2 tilt) {
	float c = exp(-d * d / (w * w)) * k;
	// (a groove a fifth of its width deep: its height -D c, its tilt D ∇c)
	tilt += 0.2 * w * c * (-2.0 * d / (w * w)) * gd;
	return c;
}
// an arc crease (uSkRg's circle and its ends): its share, its tilt added
float chmSkArc(vec2 p, vec4 cr, vec4 ends, inout vec2 tilt) {
	vec2 q = p - cr.xy;
	float l = max(length(q), 1e-4);
	vec2 e = ends.zw - ends.xy;
	float tau = dot(p - ends.xy, e) / dot(e, e);
	float k = smoothstep(-0.02, 0.1, tau) * (1.0 - smoothstep(0.88, 1.02, tau));
	if (k <= 0.0) return 0.0;
	// (deeper in its middle, and coming and going a little along it)
	k *= 0.75 + 0.25 * sin(tau * 9.0 + cr.z);
	return chmSkCrease(l - cr.z, cr.w * (0.8 + 0.4 * sin(tau * 3.14159)), q / l, k, tilt);
}
// the friction ridges at p (mm on the print), share m, region r, a pixel px mm across: ridges 0.48 mm apart, their
// pattern by the place (a fingertip's whorl round its pad, the fingers' cross ridges, the palm's long arcs, the
// thenar's rings round the thumb's root, the sole's arcs), the creases through them (the fingers' joints, the palm's
// three lines, the wrist's); the tilt into chmSkRg, the creases' share back (they darken)
float chmSkRidges(vec2 p, float m, int r, float px) {
	float sp = 0.48, ph = 0.0, K = 0.0;
	vec2 gp = vec2(0.0), tilt = vec2(0.0);
	if (r >= 2) {
		// a sole: arcs across the foot, 0.5 mm apart
		sp = 0.5;
		ph = (p.x + 0.004 * p.y * p.y) / sp;
		gp = vec2(1.0, 0.008 * p.y) / sp;
	} else {
		int b = r * 16;
		vec4 Ls = uSkRg[b + 5], L4 = uSkRg[b + 6];
		float hw = L4.y;
		// the digit whose strip the point lies in (the nearest across it)
		int k = -1;
		float tk = 0.0, sk = 0.0, best = 1e9, Lk = 1.0;
		vec2 ak = vec2(1.0, 0.0), Tk = vec2(0.0);
		for (int i = 0; i < 5; i++) {
			vec4 d = uSkRg[b + i];
			float L = i < 4 ? Ls[i] : L4.x;
			vec2 q = p - d.xy;
			float t = -dot(q, d.zw), s = dot(q, vec2(-d.w, d.z));
			if (t > -3.0 && t < L + 2.0 && abs(s) < hw * (i == 0 ? 1.15 : 1.0) && abs(s) < best) { best = abs(s); k = i; tk = t; sk = s; Lk = L; ak = d.zw; Tk = d.xy; }
		}
		vec2 an = vec2(-ak.y, ak.x);
		float fade = smoothstep(hw, 0.75 * hw, abs(sk));
		if (k == 0) {
			// the thumb: its pad's whorl to the joint's crease (0.6 of it to the web), then the cross ridges
			K = max(K, chmSkCrease(tk - 0.6 * Lk, 0.5, -ak, fade, tilt));
			K = max(K, chmSkCrease(tk - 0.98 * Lk, 0.6, -ak, 0.8 * fade, tilt));
		} else if (k > 0) {
			// a finger's joints: the distal crease, the middle's two, the base's
			K = max(K, chmSkCrease(tk - 0.33 * Lk, 0.42, -ak, 0.85 * fade, tilt));
			K = max(K, chmSkCrease(tk - 0.6 * Lk, 0.38, -ak, fade, tilt));
			K = max(K, chmSkCrease(tk - 0.64 * Lk, 0.38, -ak, 0.7 * fade, tilt));
			K = max(K, chmSkCrease(tk - 0.97 * Lk, 0.5, -ak, 0.85 * fade, tilt));
		}
		if (k >= 0 && tk < (k == 0 ? 0.6 : 0.33) * Lk) {
			// a whorl round the pad (a little toward the base from the tip), longer along the digit, a spiral
			vec2 c = Tk - ak * (k == 0 ? 0.27 : 0.12) * Lk;
			vec2 q = p - c;
			float tt = dot(q, ak), ss = dot(q, an);
			float rho = max(sqrt(tt * tt / 1.69 + ss * ss), 1e-3);
			float r2 = max(tt * tt + ss * ss, 1e-6);
			float th = atan(ss, tt);
			// (a spiral, wavering so no two rings are quite true)
			ph = rho / sp + th * 0.159155 + 0.3 * sin(2.0 * th + 0.6 * rho + float(k)) + 0.12 * sin(5.0 * th - 1.1 * rho);
			gp = (tt / 1.69 * ak + ss * an) / (rho * sp) + (tt * an - ss * ak) / r2 * 0.159155;
		} else if (k >= 0 && tk < 0.97 * Lk) {
			// across the digit, bowed a little toward its tip
			ph = (tk + 0.03 * sk * sk) / sp;
			gp = (-ak + 0.06 * sk * an) / sp;
		} else {
			// the palm: arcs round a far point (across the palm, as the heart line runs), and rings round the thumb's
			// root inside the life line
			vec4 cf = uSkRg[b + 14], life = uSkRg[b + 9];
			vec2 c = length(p - life.xy) < life.z ? cf.zw : cf.xy;
			vec2 q = p - c;
			float l = max(length(q), 1e-3);
			ph = l / sp + 0.4 * sin(p.x * 0.21 + 1.7 * sin(p.y * 0.13));
			gp = q / (l * sp);
		}
		// the palm's three lines and the wrist's crease
		K = max(K, chmSkArc(p, uSkRg[b + 7], uSkRg[b + 10], tilt));
		K = max(K, chmSkArc(p, uSkRg[b + 8], uSkRg[b + 11], tilt));
		K = max(K, chmSkArc(p, uSkRg[b + 9], uSkRg[b + 12], tilt));
		vec4 wr = uSkRg[b + 13], wb = uSkRg[b + 15];
		float bw = dot(p - wr.xy, wb.xy);
		K = max(K, chmSkCrease(dot(p - wr.xy, wr.zw), 0.5, wr.zw, 0.7 * smoothstep(wb.z, wb.z + 6.0, bw) * (1.0 - smoothstep(wb.w - 6.0, wb.w, bw)), tilt));
	}
	// the ridges: h = A cos 2πφ (A 0.03 mm), broken up a little along their length, gone where a pixel spans more
	// than about half of one (the roughness takes them), and where a crease cuts through
	float gl = length(gp);
	float am = 0.03 * (1.0 - smoothstep(0.12, 0.3, px * gl)) * (1.0 - min(1.0, 1.5 * K))
		* (0.75 + 0.25 * sin(p.x * 1.3 + 2.0 * sin(p.y * 0.7)) * sin(p.y * 1.1 - p.x * 0.4));
	tilt += 6.283185 * am * sin(6.283185 * ph) * gp;
	chmSkRg = tilt * m;
	chmSkRgL = length(chmSkRg);
	return K * m;
}
// the face's masks (R eyeshadow, G liner, B blush, A the lips' vermilion): fetched only inside its two boxes, with the
// UV's own gradients scaled into the box (so the box's edge, a seam already, picks no wrong mip)
vec4 chmSkFace(vec2 uv) {
	chmSkWet = 0.0;
	vec2 gx = dFdx(uv), gy = dFdy(uv);
	vec2 e = (uv - uSkFB[0].xy) * uSkFB[0].zw;
	vec2 f = (uv - uSkFB[1].xy) * uSkFB[1].zw;
	if (all(greaterThanEqual(e, vec2(0.0))) && all(lessThanEqual(e, vec2(1.0)))) {
		vec2 k = vec2(1.0, uSkFV.y - uSkFV.x) * uSkFB[0].zw;
		vec4 m = textureGrad(uSkFace, vec2(e.x, mix(uSkFV.x, uSkFV.y, e.y)), gx * k, gy * k);
		chmSkWet = clamp(m.g / 0.8, 0.0, 1.0);
		return m;
	}
	if (all(greaterThanEqual(f, vec2(0.0))) && all(lessThanEqual(f, vec2(1.0)))) {
		vec2 k = vec2(1.0, uSkFV.w - uSkFV.z) * uSkFB[1].zw;
		return textureGrad(uSkFace, vec2(f.x, mix(uSkFV.z, uSkFV.w, f.y)), gx * k, gy * k);
	}
	return vec4(0.0);
}
vec3 chmSkinAlbedo(vec2 uv) {
	vec4 tpl = chmSkS(texture(uSkTpl, uv));
	vec4 zn = texture(uSkZones, uv);
	vec4 fm = chmSkFace(uv);
	chmSkLipM = fm.a;
	// the island's frame: a UV step into metres across and up the body (row-major in the attribute)
	mat2 fr = mat2(vSkTile.x, vSkTile.z, vSkTile.y, vSkTile.w);
	float iso = sqrt(abs(vSkTile.x * vSkTile.w - vSkTile.y * vSkTile.z));
	vec2 tile = (fr * uv) * uSkScale.y;
	vec4 dn = chmSkS(texture(uSkDetN, tile));
	vec4 dc = texture(uSkDetC, tile);
	vec2 mu = uv * iso * uSkScale.z;
	float marks = texture(uSkDetC, mu * 1.6).a;
	float pores = 0.5 + 0.5 * tpl.b;
	// the detail: young to old, strongest where the pores are; none on the lips' vermilion. The pores are the tile's
	// deep cavities (the furrows stay shallow), so each takes its own share of the DNA's relief
	// the palms', the fingers' and the soles' print: no pores, the friction ridges and creases instead
	float rm = vSkRidge.x;
	float rpx = length(fwidth(vSkRidge.zw));
	chmSkRg = vec2(0.0);
	chmSkRgL = 0.0;
	float rk = rm > 0.004 ? chmSkRidges(vSkRidge.zw, rm, int(vSkRidge.y + 0.5), rpx) : 0.0;
	float s = uSkAge.z * (0.7 + 0.9 * pores * uSkAge.y) * (1.0 - fm.a) * (1.0 - rm);
	float cav0 = mix(dc.r, dc.g, uSkAge.x);
	s *= mix(uSkDet.y, uSkDet.x, smoothstep(0.18, 0.45, cav0));
	vec2 d = mix(dn.rg, dn.ba, uSkAge.x) * s;
	// the lips (their field: the distance to the vermilion's border, and to the wet line between the lips):
	// - the white roll: the pale rim the orbicularis raises along the border, on the skin's side, a ridge 0.1 mm high
	//   half a millimetre out and paler for a millimetre or so, sharpest along the upper lip and its bow, a third of it
	//   along the lower, gone at the corners, flatter with age;
	// - the lines: Todor Nikolov's lip alphas, stamped onto hm08's lips as his guide lays them and baked
	//   (tools/human/lips.py): the height's gradient in hm08's UV and its cavity. Deeper with age, shallower on a
	//   fuller (stretched) lip; mostly in the normal, the roughness and the colour a little in the grooves, the
	//   finer ones showing in the colour as the lips age. lp: metres across the mouth from its middle (x) and up
	//   from the mouth line (y): the island's frame times the lips' own share of it (hm08 gives the lips about half
	//   the UV a metre the head's island has)
	vec2 lp = fr * (uv - uSkLip.xy) * vec2(1.8, 1.5);
	float px = length(fwidth(lp)) * 0.7071;
	float lipG = 0.0, roll = 0.0;
	vec2 lb = (uv - uSkLipB.xy) * uSkLipB.zw;
	if (uSkLipS.w > 0.5 && uSkLip.w > 0.5 && all(greaterThan(lb, vec2(0.0))) && all(lessThan(lb, vec2(1.0)))) {
		vec2 te = 1.0 / vec2(textureSize(uSkLipF, 0));
		vec2 lf = texture(uSkLipF, lb).rg;
		vec2 gu = vec2(texture(uSkLipF, lb + vec2(te.x, 0.0)).r - texture(uSkLipF, lb - vec2(te.x, 0.0)).r,
			texture(uSkLipF, lb + vec2(0.0, te.y)).r - texture(uSkLipF, lb - vec2(0.0, te.y)).r) * uSkLipB.zw / te;
		// (the border's normal, into the lips: the field's gradient through the frame's inverse transpose)
		vec2 gt = transpose(inverse(fr)) * gu;
		vec2 nin = gt / max(length(gt), 1e-9);
		float dOut = (lf.r * 2.0 - 1.0) * uSkLipS.z * iso * 1.5, dWet = lf.g * uSkLipS.z * iso * 1.5;
		float ax = abs(lp.x) / (uSkLip.z * iso * 1.8), up = step(0.0, lp.y);
		float o = -dOut, rw = mix(0.35, 1.0, up) * (1.0 - smoothstep(0.7, 1.0, ax)) * (1.0 - 0.4 * uSkAge.x);
		float t = (o - 0.00045) / 0.0005;
		d += nin * (0.00009 * rw * exp(-t * t) * (1.0 - smoothstep(0.0003, 0.0008, px)) * (-2.0 * t / 0.0005));
		roll = rw * smoothstep(-0.00015, 0.0001, o) * (1.0 - smoothstep(0.0005, 0.0016, o));
		vec2 lq = (uv - uSkLipDB.xy) * uSkLipDB.zw;
		float am = smoothstep(0.0, 0.0004, dOut);
		if (am > 0.001 && uSkLipDS.w > 0.5 && all(greaterThan(lq, vec2(0.0))) && all(lessThan(lq, vec2(1.0)))) {
			vec3 lt = texture(uSkLipD, lq).rgb;
			float vol = clamp(up > 0.5 ? uSkLipS.x : uSkLipS.y, -1.0, 1.0);
			float amp = am * (0.45 + 0.55 * uSkAge.z) * (1.0 + 0.8 * uSkAge.x) * (1.0 - 0.35 * vol);
			// (the gradient per UV into the lips' metres: the frame's inverse transpose, then the lips' own share)
			vec2 gh = (lt.rg * 255.0 - 128.0) / 127.0 * uSkLipDS.x;
			d -= (transpose(inverse(fr)) * gh) / vec2(1.8, 1.5) * amp;
			lipG = pow(lt.b, mix(1.4, 0.8, uSkAge.x)) * min(1.0, amp);
		}
	}
	chmSkDL = length(d);
	// (into the UV's frame: the slope's gradient goes back through the frame's transpose)
	chmSkD = d * fr;
	float cav = cav0 * s;
	chmSkCav = cav;
	// (the vermilion smoother than the skin by the lips' own moisture, uSkLipG.x; a gloss half fills the lines)
	chmSkRough = uSkRough.x + tpl.a * uSkRough.w + cav * uSkRough.y + (dc.b - 0.5) * uSkRough.z + uSkLipG.x * fm.a
		+ 0.1 * lipG * (1.0 - 0.5 * uSkLipG.w) - 0.04 * roll + 0.06 * rm + 0.1 * rk;
	// (the relief the mip filters away where a pixel spans many of the tile's texels goes into the roughness, so a
	// skin seen from further off stays as matte as its pores make it up close)
	vec2 fw = fwidth(tile) * float(textureSize(uSkDetN, 0).x);
	chmSkRough += 0.12 * smoothstep(1.0, 6.0, max(fw.x, fw.y)) * min(s, 2.0);
	// freckles: the marks' lowest-ranked first as the DNA's amount grows, where the sun falls
	float thr = 1.0 - 0.9 * uSkTone.w;
	float freckle = uSkTone.w > 0.001 ? smoothstep(thr, thr + 0.1, marks) * zn.r : 0.0;
	// moles, blemishes, age spots: the marks field again, each at its seed's offset and its own size; a density shows
	// the highest-ranked spots first (moles 5 % of the field's spots at 1, blemishes half of them where the zones allow, soft-edged, age
	// spots 35 % where the sun falls, larger, soft and lighter)
	float mole = 0.0, blem = 0.0, spot = 0.0;
	if (uSkMarks.x > 0.0) {
		float t = 0.95 - 0.0475 * uSkMarks.x;
		mole = smoothstep(t, t + 0.012, texture(uSkDetC, mu * 0.3 + uSkSeeds.xy).a);
	}
	if (uSkMarks.y > 0.0) {
		float t = 0.95 - 0.475 * uSkMarks.y;
		blem = smoothstep(t, t + 0.22, texture(uSkDetC, mu * 0.42 + uSkSeeds.zw).a) * zn.a;
	}
	if (uSkMarks.z > 0.0) {
		float t = 0.95 - 0.33 * uSkMarks.z;
		spot = smoothstep(t, t + 0.15, texture(uSkDetC, mu * 0.22 + uSkSeeds.yx + 0.37).a) * zn.r;
	}
	chmSkRough -= 0.06 * blem;
	// (the lips' own colour, the template's on the vermilion and the DNA's, shown by the DNA's opacity: at 0 the lips
	// take the tone of the skin round them, the face's offset; Kobina, 21 Nov 2026: "add opacity setting for lip color")
	vec2 xy = uSkBase.xy + mix(tpl.rg * uSkScale.x, uSkLipO.xy, fm.a * (1.0 - uSkLipO.z)) + uSkTone.xy + uSkLipC * fm.a * uSkLipO.z
		+ vec2(0.16 * freckle + 0.32 * mole + 0.12 * spot + 0.03 * blem, uSkTone.z * zn.g - 0.05 * mole + 0.5 * blem);
	vec3 c = clamp(vec3(xy, uSkBase.z), 0.0, 1.0);
	vec3 a = texture(uSkLut, c * (uSkLutN - 1.0) / uSkLutN + 0.5 / uSkLutN).rgb;
	// the lips' vermilion: thinner skin over the blood, a little more saturated than the LUT's two layers give
	// (the lines' grooves: their own shade, the light they hide, more than any colour)
	a *= mix(vec3(1.0), vec3(1.0, 0.84, 0.87), fm.a * uSkLipO.z) * (1.0 - 0.12 * lipG) * (1.0 - 0.2 * rk);
	// (the white roll: paler and a little less red than the skin it rims)
	a = mix(a, vec3(dot(a, vec3(0.2126, 0.7152, 0.0722))), 0.15 * roll) * (1.0 + 0.09 * roll);
	// makeup: each layer its colour over the skin by its amount and mask, and its own finish
	if (uSkMarks.w > 0.5) {
		float k = uSkMk[0].a * zn.b * 0.9;
		a = mix(a, uSkMk[0].rgb, k); chmSkRough = mix(chmSkRough, 0.55, 0.6 * k);
		k = uSkMk[1].a * fm.b * 0.55;
		a = mix(a, uSkMk[1].rgb, k); chmSkRough = mix(chmSkRough, 0.6, k);
		k = uSkMk[2].a * fm.r;
		a = mix(a, uSkMk[2].rgb, k); chmSkRough = mix(chmSkRough, 0.62, k);
		k = uSkMk[3].a * fm.g;
		a = mix(a, uSkMk[3].rgb, k); chmSkRough = mix(chmSkRough, 0.35, k);
		k = uSkMk[4].a * fm.a;
		a = mix(a, uSkMk[4].rgb, k); chmSkRough = mix(chmSkRough, 0.4, k);
	}
	// the lips' gloss film, over the lipstick: the base lobe smoother, the colour under it a little deeper (a wet
	// surface scatters less from its top); its shine is the clearcoat's (patchSkin)
	if (uSkLipG.w > 0.0) {
		float k = fm.a * uSkLipG.w;
		chmSkRough = mix(chmSkRough, 0.28, 0.8 * k);
		a = mix(a, pow(a, vec3(1.12)), k);
	}
	// (a wrinkle's groove: the light it hides, none on the lips' vermilion)
	a *= 1.0 - 0.16 * chmWrOcc(uv) * (1.0 - fm.a);
	a = chmDefTint(a, uv);
	// (the pores and furrows darken a little, or lighten by the DNA's tone: their look is mostly the light they catch)
	return a * max(0.0, 1.0 - (0.05 - 0.25 * uSkDet.z) * cav);
}
// the detail's slope into the normal: its direction from the UV's surface gradients (three's getTangentFrame) in the
// UV's frame, its length the tile's own (the island's frame keeps the tile's metres even, so a slope is a slope)
vec3 chmSkinNormal(vec3 p, vec3 n, float faceDir, vec2 t) {
	vec3 q0 = dFdx(p), q1 = dFdy(p);
	vec2 st0 = dFdx(t), st1 = dFdy(t);
	vec3 q1perp = cross(q1, n), q0perp = cross(n, q0);
	vec3 T = q1perp * st0.x + q0perp * st1.x;
	vec3 B = q1perp * st0.y + q0perp * st1.y;
	vec3 g = T * chmSkD.x + B * chmSkD.y;
	float gl = length(g);
	vec3 o = gl > 1e-30 && chmSkDL > 0.0 ? g * (chmSkDL / gl) : vec3(0.0);
	// the print's ridges and creases: the same, by the print's own coordinates (mm)
	vec2 r0 = dFdx(vSkRidge.zw), r1 = dFdy(vSkRidge.zw);
	if (chmSkRgL > 0.0) {
		vec3 gr = (q1perp * r0.x + q0perp * r1.x) * chmSkRg.x + (q1perp * r0.y + q0perp * r1.y) * chmSkRg.y;
		float grl = length(gr);
		if (grl > 1e-30) o += gr * (chmSkRgL / grl);
	}
	if (dot(o, o) <= 0.0) return n;
	return normalize(n + o * faceDir);
}
// the light a direct light gives the diffuse: Penner's table at cos θ (the smooth normal's) and the curvature
vec3 chmSkSss(float c) {
	float k = sqrt(clamp(chmSkCurv * 0.001 * uSkAge.w / uSkScale.w, 0.0, 1.0));
	return texture(uSkSss, (vec2(c * 0.5 + 0.5, k) * (uSkSssN - 1.0) + 0.5) / uSkSssN).rgb;
}
`;

/** a skin material's program: the colour, roughness, normals (after the wrinkles'), the clearcoat's normal and the
 *  direct lights' diffuse. `wrinkleLine` is the wrinkles' line the detail goes after */
export function patchSkin(sh: { vertexShader: string; fragmentShader: string }, wrinkleLine: string): void {
  sh.vertexShader = 'attribute vec4 aSkTile;\nvarying vec4 vSkTile;\nattribute vec4 aSkRidge;\nvarying vec4 vSkRidge;\n' + sh.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvSkTile = aSkTile;\n\tvSkRidge = aSkRidge;');
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  const diffuse = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );';
  if (!pars.includes(diffuse) || !sh.fragmentShader.includes(wrinkleLine)) throw new Error('skin: three\'s chunks are not as expected');
  sh.fragmentShader = SKIN_FRAG + sh.fragmentShader
    .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb = chmSkinAlbedo(vChmUv);')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix(clamp(chmSkRough, 0.18, 0.95), 0.1, chmSkWet);')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT'
      + '\n\tmaterial.clearcoat = mix(material.clearcoat, uSkLipG.y, chmSkLipM);'
      + '\n\tmaterial.clearcoatRoughness = mix(material.clearcoatRoughness, uSkLipG.z, chmSkLipM);'
      + '\n\tmaterial.clearcoat = mix(material.clearcoat, 0.9, chmSkWet);\n\tmaterial.clearcoatRoughness = mix(material.clearcoatRoughness, 0.05, chmSkWet);\n#endif')
    .replace(wrinkleLine, wrinkleLine
      + '\n\tchmSkMacroN = normal;'
      + '\n\tchmSkCurv = length(fwidth(nonPerturbedNormal)) / max(length(fwidth(vViewPosition)), 1e-6);'
      + '\n\tnormal = chmSkinNormal(-vViewPosition, normal, faceDirection, vChmUv);')
    // (the clearcoat's normal the smooth one, but on a glossed lip half the lines', so its highlight breaks along them)
    .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n#ifdef USE_CLEARCOAT\n\tclearcoatNormal = normalize(mix(chmSkMacroN, normal, 0.5 * chmSkLipM * uSkLipG.w));\n#endif')
    .replace('#include <lights_physical_pars_fragment>', pars.replace(diffuse,
      'reflectedLight.directDiffuse += chmSkSss( dot( chmSkMacroN, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );'));
}
