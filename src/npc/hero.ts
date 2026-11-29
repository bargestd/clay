// The main character (Kobina, 31 Oct 2026: "use the african among them as our main character", dressed in "proper
// clothing ... not NPC clothing"): his model as tools/npc/hero/build.py packs it, at the level Quality.playerModel asks
// for, and his atlas. The game draws him in the player's record (src/game/draw.ts) with the life kit's hero material
// (src/npc/materials.ts heroMaterial), skinned on his own skeleton: his pack's `heads` (tools/npc/hero/skin.py: his
// joints set in his own limbs), which the game gives the physics as the skeleton after the people pack's and the
// physics poses the player on (src/game/game.ts, wasm/accra-phys anim.rs set_heads). A pack without them (before 19 Nov
// 2026) is skinned on skeleton 2, the street's Sketchfab man's.
//
// What his clothes cover (his skin, the pants' top under the tee) is in the model but not drawn (Kobina, 31 Oct 2026: "keep
// the skin so it shows beneath the clothing when it appears. with appropriate culling"): each of its vertices knows the
// garments over it (two where they overlap: the tee over the waistband, the pants over a shoe), each as the garment's
// vertex over it and the garment's open edges (a hem, a cuff, the collar, the waistband, a shoe's opening). When his
// clothes change (an edit, or the saved edits when the game starts), each is tested where the edit put the cloth: still
// inside an edge's plane and inside the plane of the cloth vertex over it (moved and turned by its rings), a garment
// covers it; covered by none, it shows. His drawn triangles are rebuilt then: the hidden ones any of whose corners
// shows go after the always drawn ones, and each view of him draws that many. A garment he has off (heroRings.ts
// heroOff) is left out of them, and covers nothing. Nothing of it runs a frame, and the program is as it was.
//
// His shirts (Kobina, 1 Nov 2026: "I've added 4 new shirts ... make the changable"): each is in the model, a mesh of its
// own; only the one he wears (heroRings.ts heroShirt) is drawn, and only its covers count (a vertex has a record for
// the pants and shoes and one for each shirt over it, and shows where none covers it). Each has its own atlas (its
// picture in the tee's place): the worn one's is fetched when he changes shirts and put in the same texture.
//
// His sweat (Kobina, 18 Nov 2026: "running and jogging for a while should cause sweat ... more sweat should wet the top
// clothes"; wasm/accra-phys stamina.rs has how much, heroSweatUniform carries it here): each vertex of his skin and of
// his tops is given, once when the model loads, how soon it shows (sweatOrder: a byte, 0 never). His face shines
// first, then his neck, his arms and last his legs; a top wets from the spine between the shoulder blades, the collar,
// the armpits and the breastbone outwards, then the small of the back and the belly, until at the most the whole of
// it is dark. The material compares that order with the level (materials.ts heroMaterial, Quality.heroSweat).
//
// Cost: one fetch of his level (2.86 MB with his three shirts, or 0.99 at level 1; 2.15 and 0.68 with one), his atlas
// (0.15 MB, or 0.06) and his skin (0.63 + 0.17 MB, or 0.28 and no surface map) with the game, once; the buffers are
// views on what was fetched, made once. Only the worn shirt is drawn: one draw, about 13,500 triangles at level 1. A
// change of his clothes: the hidden vertices' records tested (28,047 at level 0) and their triangles chosen, the index
// sent again; a change of shirt, its atlas fetched and sent up once. His sweat's order: one pass over his vertices at
// load (51,377 at his full level: under a millisecond), a byte each. Nothing per frame.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { heroOff, heroRingPlanes, heroRingUniform, heroShirt, onRings, setHeroRings, type HeroRing, type HeroShirt } from './heroRings';
import { attachHeroWeights } from './heroRig';

/** how much he sweats, for his material: x on his skin, y his top's wetness (0 .. 1). The game sets it each frame from
 *  its snapshot (src/game/draw.ts); anything else that draws him (the People window) shows the same. */
export const heroSweatUniform = { value: new THREE.Vector2(0, 0) };

/** The wind on his clothes (Quality.heroCloth), for his material: xyz the wind he feels in his own frame (m/s: the
 *  weather's less his own speed, turned into his mesh's axes), w the clock (s). The game sets it each frame
 *  (src/game/draw.ts) from `heroWorldWind`, the weather's wind over the ground in the world's axes (x, z; m/s), which
 *  the page sets (src/main.ts; a light sea breeze until it does). */
export const heroWindUniform = { value: new THREE.Vector4(0, 0, 0, 0) };
export const heroWorldWind = new THREE.Vector2(1.15, -1.64);
/** How his clothes move in it, as shares of the game's own (1 each): x how far the cloth billows and ripples out, y
 *  how deep the ripples are against the billow, z how far it trails down the wind, w how fast the ripples run. The
 *  cloth playground's sliders (src/playground/Panel.tsx); the game leaves them at 1. */
export const heroClothTune = { value: new THREE.Vector4(1, 1, 1, 1) };

/** The most shop and lobby lights his material adds up at night (Quality.heroPools asks for some of them). */
export const HERO_POOLS_MAX = 8;
/** The stencil bit his material writes where it lights itself by them, so the night light pass leaves those pixels
 *  alone (src/render/lighting/nightLights.ts SELF_LIT: keep in step). */
export const HERO_STENCIL = 0x40;
/** Those lights (Kobina, 18 Nov 2026, of him at night beside a shop: grey and stippled; the pass that draws those lights
 *  adds the same grey to every surface and shades by flat triangles, which made him a clay figure): the ones that
 *  light him most, each its place and range (uPoolP), the way it shines and its cone's cosine (uPoolD) and its colour
 *  (uPoolC), four floats each; a range of 0 ends the list. The game picks them again when he has moved half a metre or
 *  the lights have changed (src/game/draw.ts); anything else that draws him has none. */
export const heroPoolUniforms = {
  uPoolP: { value: new Float32Array(HERO_POOLS_MAX * 4) },
  uPoolD: { value: new Float32Array(HERO_POOLS_MAX * 4) },
  uPoolC: { value: new Float32Array(HERO_POOLS_MAX * 4) },
};

/** Where his tops start to wet, in his rest pose (x his left, y up, z forward; m): centre, radii, and the wetness at
 *  which the place shows. From each the wet spreads at WET_GROW of the wetness a radius, past its core. Measured on his tees: the
 *  back at z -0.15 and the front at +0.16 at chest height (1.30), the collar at 1.45 to 1.51, the armpits at
 *  x +-0.175, the hem at 0.83. */
const WET_FROM: readonly (readonly number[])[] = [
  [0, 1.28, -0.15, 0.05, 0.19, 0.08, 0.04],    // down the spine
  [0.075, 1.37, -0.15, 0.06, 0.07, 0.08, 0.06], // over each shoulder blade
  [-0.075, 1.37, -0.15, 0.06, 0.07, 0.08, 0.06],
  [0, 1.47, -0.02, 0.13, 0.045, 0.11, 0.08],   // the collar
  [0.175, 1.27, 0, 0.05, 0.075, 0.08, 0.10],   // the armpits
  [-0.175, 1.27, 0, 0.05, 0.075, 0.08, 0.10],
  [0, 1.30, 0.16, 0.055, 0.11, 0.08, 0.14],    // the breastbone
  [0, 1.0, -0.14, 0.09, 0.08, 0.07, 0.30],     // the small of the back
  [0, 1.08, 0.17, 0.08, 0.08, 0.08, 0.46],     // the belly
];
const WET_GROW = 0.17;
/** within this many radii of a place the wet comes all at once (in the blotches the material's noise makes of it): a
 *  patch that began as a point read as a speck on the cloth */
const WET_CORE = 0.7;

/** how soon each of his vertices shows sweat (1 .. 255: the level, of 255, at which it does; 0 never): his skin by
 *  where on him it is, his tops by how far from where they wet first */
function sweatOrder(L: HeroLevel, buf: ArrayBuffer): Uint8Array {
  const pos = new Float32Array(buf, L.pos, L.nv * 3), mat = new Uint8Array(buf, L.mat, L.nv);
  const out = new Uint8Array(L.nv);
  for (const p of L.parts ?? []) {
    const skin = p.garment === 'body', top = p.garment === 'tee';
    if (!skin && !top) continue;
    for (let v = p.v0; v < p.v0 + p.nv; v++) {
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      let o = 1;
      if (skin) {
        if (mat[v] !== 0) continue;
        // (the forehead and temples, the rest of the head, the neck; the arms from the shoulder to the hand; the body
        // under his clothes; the legs)
        if (y > 1.5) o = z > 0 && y > 1.6 ? 0.06 : 0.12;
        else if (y > 1.38) o = 0.16;
        else if (Math.abs(x) > 0.19) o = 0.28 + Math.min(1, Math.max(0, (1.35 - y) / 0.6)) * 0.3;
        else o = y > 0.9 ? 0.2 : 0.6;
      } else {
        for (const s of WET_FROM) {
          const dx = (x - s[0]) / s[3], dy = (y - s[1]) / s[4], dz = (z - s[2]) / s[5];
          o = Math.min(o, s[6] + WET_GROW * Math.max(0, Math.sqrt(dx * dx + dy * dy + dz * dz) - WET_CORE));
        }
      }
      out[v] = Math.max(1, Math.min(255, Math.round(o * 255)));
    }
  }
  return out;
}

interface HeroLevel {
  nv: number; nt: number; index: 'u16' | 'u32'; file: string; pos: number; nrm: number; mat: number; uv: number; si: number; sw: number; ri?: number; rw?: number; idx: number;
  /** what the clothes hide: its vertices (nc) and their two covers (the garment's vertex, the slack in mm, two edges
   *  each and how far outside each it lies at rest, mm), its triangles (nct) */
  nc?: number; nct?: number; cv?: number; cg?: number; ct?: number; ce?: number; cs?: number; cidx?: number;
  /** each mesh's vertices, drawn triangles and hidden ones (in `idx` and `cidx`, by triangles) */
  parts?: HeroPart[];
}
/** one of his meshes in a level: its vertices, its drawn triangles and its hidden ones */
export interface HeroPart { name: string; garment?: string; v0: number; nv: number; t0: number; nt: number; c0: number; nct: number }
interface HeroJson { version: number; skeleton: number; heads?: number[]; levels: HeroLevel[]; atlas: string[]; skin?: string[]; skinNormal?: string; rings?: HeroRing[]; shirts?: HeroShirt[] }

export interface HeroModel {
  /** his rest pose on skeleton `skeleton`: position, normal (and its spare byte), aMat, aUv, aSI, aSW, aRI, aRW, the
   *  index */
  geom: THREE.BufferGeometry;
  /** his clothes', eyes', brows' and lashes' atlas; his skin's colour (its shine in the alpha) on his own UVs, and its
   *  surface's direction (his full level only) */
  map: THREE.Texture;
  skin: THREE.Texture | null;
  skinN: THREE.Texture | null;
  /** the skeleton his record names: the street man's (the pack's) where his pack has no joints of his own; else the
   *  one the game gives his own joints (the next after the pack's: src/game/game.ts) */
  skeleton: number;
  /** his own skeleton's rest joints (eighteen, x y z; tools/npc/hero/skin.py: set in his own limbs), which he is
   *  posed on; none in a pack from before 19 Nov 2026, built on the street man's */
  heads: Float32Array | null;
  /** a geometry drawing his index (a view of `geom`): told how much of it to draw as his clothes change; returns the way
   *  to stop telling it */
  use(g: THREE.BufferGeometry): () => void;
  /** no longer told of his clothes (the editor's window, shut) */
  dispose(): void;
  /** which level this is (0 his full one, 1 his light one), and its meshes' places in it (the editor's Rig mode) */
  level: number;
  parts: readonly HeroPart[];
  /** his clothes' looseness is in the geometry (aLoose): his material may move them with the wind */
  loose: boolean;
}

/** a cloth normal is taken across its garment unless less than this of it is left (tools/npc/hero/rings.py ACROSS_MIN) */
const ACROSS_MIN = 0.3;

/** his drawn triangles kept as his clothes change: what they hide drawn where an edit uncovers it */
function cull(L: HeroLevel, buf: ArrayBuffer, g: THREE.BufferGeometry): { use(g: THREE.BufferGeometry): () => void; dispose(): void } {
  const I = L.index === 'u16' ? Uint16Array : Uint32Array;
  const nc = L.nc ?? 0, nct = L.nct ?? 0;
  const all = new I(L.nt * 3 + nct * 3);
  const idx = new I(buf, L.idx, L.nt * 3);
  all.set(idx);
  const index = new THREE.BufferAttribute(all, 1).setUsage(THREE.DynamicDrawUsage);
  g.setIndex(index);
  const views = new Set<THREE.BufferGeometry>([g]);
  let n = L.nt * 3;
  const tell = () => { for (const x of views) x.setDrawRange(0, n); };
  // (each mesh's place, and which mesh each vertex is: a pack before them is one whole)
  const parts = L.parts ?? [{ name: '', v0: 0, nv: L.nv, t0: 0, nt: L.nt, c0: 0, nct }];
  const partOf = new Uint8Array(L.nv);
  parts.forEach((p, i) => partOf.fill(i, p.v0, p.v0 + p.nv));
  const gone = new Uint8Array(parts.length);
  let goneKey = '';
  const cv = nc ? new I(buf, L.cv!, nc) : new I(0), cg = nc ? new I(buf, L.cg!, nc * 2) : new I(0), ct = nc ? new Int8Array(buf, L.ct!, nc * 2) : new Int8Array(0);
  const ce = nc ? new Uint8Array(buf, L.ce!, nc * 4) : new Uint8Array(0), cidx = nct ? new I(buf, L.cidx!, nct * 3) : new I(0);
  const cs = nc && L.cs !== undefined ? new Uint8Array(buf, L.cs, nc * 4) : new Uint8Array(nc * 4);
  const NONE = L.index === 'u16' ? 0xffff : 0xffffffff;
  const pos = new Float32Array(buf, L.pos, L.nv * 3), nrm = new Int8Array(buf, L.nrm, L.nv * 4);
  const ri = L.ri !== undefined ? new Uint8Array(buf, L.ri, L.nv * 4) : null, rw = L.rw !== undefined ? new Uint8Array(buf, L.rw, L.nv * 4) : null;
  const shows = new Uint8Array(L.nv);
  const at = new Float64Array(6);
  // (vertex v as its rings move it, as the program does, and its normal turned with it: at[0..2], at[3..5])
  const move = (v: number) => {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], nx = nrm[v * 4], ny = nrm[v * 4 + 1], nz = nrm[v * 4 + 2];
    if (!ri || !rw || !rw[v * 4]) { at[0] = x; at[1] = y; at[2] = z; at[3] = nx; at[4] = ny; at[5] = nz; return; }
    const R = heroRingUniform.value;
    at.fill(0);
    for (let j = 0; j < 4; j++) {
      const w = rw[v * 4 + j] / 255;
      if (!w) continue;
      const r = ri[v * 4 + j] * 12;
      at[0] += w * (R[r] * x + R[r + 1] * y + R[r + 2] * z + R[r + 3]);
      at[1] += w * (R[r + 4] * x + R[r + 5] * y + R[r + 6] * z + R[r + 7]);
      at[2] += w * (R[r + 8] * x + R[r + 9] * y + R[r + 10] * z + R[r + 11]);
      at[3] += w * (R[r] * nx + R[r + 1] * ny + R[r + 2] * nz);
      at[4] += w * (R[r + 4] * nx + R[r + 5] * ny + R[r + 6] * nz);
      at[5] += w * (R[r + 8] * nx + R[r + 9] * ny + R[r + 10] * nz);
    }
  };
  let always = n;
  const recull = () => {
    const P = heroRingPlanes, offNow = heroOff(), worn = heroShirt()?.part;
    // (a garment he has off, and every shirt but the one he wears)
    parts.forEach((p, i) => { const g = p.garment ?? p.name; gone[i] = offNow.has(g) || (g === 'tee' && !!worn && p.name !== worn) ? 1 : 0; });
    const key = gone.join('');
    // the always drawn, the garments he has off left out (made again only when that changes); his body after
    // everything else, so that the skin his clothes lie over is behind their depth when it comes and is not shaded
    // (18 Nov 2026: the band of skin kept inside every opening, tools/npc/hero/uncover.py, was shaded and then covered:
    // 0.17 ms with him filling the frame)
    if (key !== goneKey) {
      n = 0;
      for (const last of [false, true]) {
        for (let i = 0; i < parts.length; i++) {
          if (gone[i] || ((parts[i].garment ?? parts[i].name) === 'body') !== last) continue;
          all.set(idx.subarray(parts[i].t0 * 3, (parts[i].t0 + parts[i].nt) * 3), n);
          n += parts[i].nt * 3;
        }
      }
      always = n;
    }
    // (shown unless a record of it finds it covered)
    for (let k = 0; k < nc; k++) shows[cv[k]] = 1;
    for (let k = 0; k < nc; k++) {
      if (gone[partOf[cv[k]]]) continue;
      // where it is as edited (the pants' top goes with its own rings; his skin has none)
      move(cv[k]);
      const x = at[0], y = at[1], z = at[2];
      let covered = 0;
      for (let j = 0; j < 2 && !covered; j++) {
        const g = cg[k * 2 + j];
        if (g === NONE || gone[partOf[g]]) continue;
        // inside each open edge of this garment (less how far outside it the vertex lay at rest: a hem flaring over it)
        let inside = 1;
        for (let i = 0; i < 2 && inside; i++) {
          const e = ce[k * 4 + j * 2 + i];
          if (e === 255) continue;
          const r = (e >> 1) * 4, d = P[r] * x + P[r + 1] * y + P[r + 2] * z + P[r + 3];
          if ((e & 1 ? d : -d) <= -cs[k * 4 + j * 2 + i] / 1000) inside = 0;
        }
        if (!inside) continue;
        // and inside the plane of its cloth over it, as moved and turned, its normal across the garment (its part along
        // the length, its main ring's, taken out where enough is left: tools/npc/hero/rings.py across), so sliding the
        // cloth along uncovers nothing by itself
        move(g);
        let ln = Math.hypot(at[3], at[4], at[5]) || 1;
        let mx = at[3] / ln, my = at[4] / ln, mz = at[5] / ln;
        if (ri) {
          const a = ri[g * 4] * 4, d = mx * P[a] + my * P[a + 1] + mz * P[a + 2];
          const qx = mx - d * P[a], qy = my - d * P[a + 1], qz = mz - d * P[a + 2];
          ln = Math.hypot(qx, qy, qz);
          if (ln >= ACROSS_MIN) { mx = qx / ln; my = qy / ln; mz = qz / ln; }
        }
        if ((at[0] - x) * mx + (at[1] - y) * my + (at[2] - z) * mz > ct[k * 2 + j] / 1000) covered = 1;
      }
      if (covered) shows[cv[k]] = 0;
    }
    n = always;
    for (let i = 0; i < parts.length; i++) {
      if (gone[i] || !parts[i].nct) continue;
      for (let t = parts[i].c0 * 3, e = (parts[i].c0 + parts[i].nct) * 3; t < e; t += 3) {
        const a = cidx[t], b = cidx[t + 1], c = cidx[t + 2];
        if (shows[a] | shows[b] | shows[c]) { all[n] = a; all[n + 1] = b; all[n + 2] = c; n += 3; }
      }
    }
    // (only what changed goes up again: everything where a garment came off or on, else what is drawn of the hidden)
    const from = key !== goneKey ? 0 : always;
    goneKey = key;
    if (n > from) {
      index.clearUpdateRanges();
      index.addUpdateRange(from, n - from);
      index.needsUpdate = true;
    }
    tell();
  };
  recull();
  // (for scripted checks: what is hidden, and what shows)
  g.userData.hidden = { cv, cg, ct, ce, shows, idx, cidx };
  const off = onRings(recull);
  return { use(x) { views.add(x); x.setDrawRange(0, n); return () => { views.delete(x); }; }, dispose: off };
}

/** a picture fetched as it is (rows from the top: no flip), mipmapped; `srgb` a colour, else data */
async function picture(url: string, srgb: boolean): Promise<THREE.Texture> {
  const img = await fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  const t = new THREE.Texture(img);
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** His model at Quality.playerModel `level` (2 full, 1 light; 0: none, the street's Sketchfab man), from `root` (the
 *  npc data folder); `sweat`: with each vertex's place in his sweat's order (Quality.heroSweat > 0); `cloth`: with how
 *  loose each vertex of his clothes hangs (Quality.heroCloth > 0; a pack from version 6). Null where the preset has
 *  none or the files are not there. */
export async function loadHero(root: string, level: number, sweat = false, cloth = false): Promise<HeroModel | null> {
  if (level <= 0) return null;
  try {
    const meta = await (await fetch(root + 'hero.json')).json() as HeroJson;
    const L = meta.levels[level >= 2 ? 0 : 1];
    const full = level >= 2;
    const [buf, map, skin, skinN] = await Promise.all([
      fetch(root + L.file).then((r) => r.arrayBuffer()),
      picture(root + meta.atlas[full ? 1 : 0], true),
      meta.skin ? picture(root + meta.skin[full ? 1 : 0], true) : null,
      full && meta.skinNormal ? picture(root + meta.skinNormal, false) : null,
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, L.pos, L.nv * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, L.nrm, L.nv * 4), 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(buf, L.mat, L.nv), 1));
    g.setAttribute('aUv', new THREE.BufferAttribute(new Uint16Array(buf, L.uv, L.nv * 2), 2, true));
    const aSI = new THREE.BufferAttribute(new Uint8Array(buf, L.si, L.nv * 4), 4), aSW = new THREE.BufferAttribute(new Uint8Array(buf, L.sw, L.nv * 4), 4, true);
    g.setAttribute('aSI', aSI);
    g.setAttribute('aSW', aSW);
    // (his weights where the People window's Rig mode painted them: src/npc/heroRig.ts; once, before they go up)
    const offWeights = attachHeroWeights(full ? 0 : 1, L.nv, g.getAttribute('position').array as Float32Array, aSI.array as Uint8Array, aSW.array as Uint8Array,
      () => { aSI.needsUpdate = true; aSW.needsUpdate = true; });
    // (a garment's vertex's rings and their shares: none on a pack before them)
    g.setAttribute('aRI', new THREE.BufferAttribute(L.ri !== undefined ? new Uint8Array(buf, L.ri, L.nv * 4) : new Uint8Array(L.nv * 4), 4));
    g.setAttribute('aRW', new THREE.BufferAttribute(L.rw !== undefined ? new Uint8Array(buf, L.rw, L.nv * 4) : new Uint8Array(L.nv * 4), 4, true));
    // (his sweat's order: without it the material reads 0 for every vertex, never wet)
    if (sweat) g.setAttribute('aSweat', new THREE.BufferAttribute(sweatOrder(L, buf), 1, true));
    // (how loose his clothes hang, for the wind: each normal's fourth byte, 0 .. 127; a byte a vertex of its own, as
    // three hands a normal's first three to the program and no more)
    const loose = cloth && meta.version >= 6;
    if (loose) {
      const nb = new Int8Array(buf, L.nrm, L.nv * 4), lo = new Uint8Array(L.nv);
      for (let i = 0; i < L.nv; i++) lo[i] = Math.max(0, nb[i * 4 + 3]) * 2;
      g.setAttribute('aLoose', new THREE.BufferAttribute(lo, 1, true));
    }
    // (the rings before what they cover is tested)
    setHeroRings(meta.rings ?? [], meta.shirts ?? []);
    const kept = cull(L, buf, g);
    // (the worn shirt's atlas in the texture: the one fetched is the first shirt's; another's when he wears another,
    // the latest asked for winning)
    let pictured = meta.shirts?.[0]?.id ?? '', asked = pictured;
    const want = () => {
      const s = heroShirt();
      if (!s || s.id === asked) return;
      asked = s.id;
      void fetch(root + s.atlas[full ? 1 : 0]).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((img) => {
        if (asked !== s.id) { img.close(); return; }
        (map.image as ImageBitmap).close();
        map.image = img;
        map.needsUpdate = true;
        pictured = s.id;
      }).catch(() => { if (asked === s.id) asked = pictured; });
    };
    const offShirt = onRings(want);
    want();
    // (he stands within this in his rest pose; the game's mesh is not culled by it)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3);
    // (the pictures' rows from the top, as build.py lays its UVs; mipmapped, as he is seen from a few metres to across
    // a street)
    const px = (t: THREE.Texture | null) => (t ? (t.image as ImageBitmap).width * (t.image as ImageBitmap).height * 4 * 4 / 3 : 0);
    memory.add('game', buf.byteLength + (L.nt + (L.nct ?? 0)) * 3 * (L.index === 'u16' ? 2 : 4) + (sweat ? L.nv : 0) + Math.round(px(map) + px(skin) + px(skinN)));
    return { geom: g, map, skin, skinN, skeleton: meta.skeleton, heads: meta.heads?.length === 54 ? Float32Array.from(meta.heads) : null, use: kept.use, dispose: () => { kept.dispose(); offShirt(); offWeights(); }, level: full ? 0 : 1, parts: L.parts ?? [], loose };
  } catch {
    return null;
  }
}
