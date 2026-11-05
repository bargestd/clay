// The main character (Kobina, 31 Oct 2026: "use the african among them as our main character", dressed in "proper
// clothing ... not NPC clothing"): his model as tools/npc/hero/build.py packs it, at the level Quality.playerModel asks
// for, and his atlas. The game draws him in the player's record (src/game/draw.ts) with the life kit's hero material
// (src/npc/materials.ts heroMaterial), skinned on skeleton 2 (the street's Sketchfab man's, whose clips he plays).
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
// Cost: one fetch of his level (2.86 MB with his three shirts, or 0.99 at level 1; 2.15 and 0.68 with one), his atlas
// (0.15 MB, or 0.06) and his skin (0.63 + 0.17 MB, or 0.28 and no surface map) with the game, once; the buffers are
// views on what was fetched, made once. Only the worn shirt is drawn: one draw, about 13,500 triangles at level 1. A
// change of his clothes: the hidden vertices' records tested (28,047 at level 0) and their triangles chosen, the index
// sent again; a change of shirt, its atlas fetched and sent up once. Nothing per frame.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { heroOff, heroRingPlanes, heroRingUniform, heroShirt, onRings, setHeroRings, type HeroRing, type HeroShirt } from './heroRings';

interface HeroLevel {
  nv: number; nt: number; index: 'u16' | 'u32'; file: string; pos: number; nrm: number; mat: number; uv: number; si: number; sw: number; ri?: number; rw?: number; idx: number;
  /** what the clothes hide: its vertices (nc) and their two covers (the garment's vertex, the slack in mm, two edges
   *  each and how far outside each it lies at rest, mm), its triangles (nct) */
  nc?: number; nct?: number; cv?: number; cg?: number; ct?: number; ce?: number; cs?: number; cidx?: number;
  /** each mesh's vertices, drawn triangles and hidden ones (in `idx` and `cidx`, by triangles) */
  parts?: { name: string; garment?: string; v0: number; nv: number; t0: number; nt: number; c0: number; nct: number }[];
}
interface HeroJson { version: number; skeleton: number; levels: HeroLevel[]; atlas: string[]; skin?: string[]; skinNormal?: string; rings?: HeroRing[]; shirts?: HeroShirt[] }

export interface HeroModel {
  /** his rest pose on skeleton `skeleton`: position, normal (and its spare byte), aMat, aUv, aSI, aSW, aRI, aRW, the
   *  index */
  geom: THREE.BufferGeometry;
  /** his clothes', eyes', brows' and lashes' atlas; his skin's colour (its shine in the alpha) on his own UVs, and its
   *  surface's direction (his full level only) */
  map: THREE.Texture;
  skin: THREE.Texture | null;
  skinN: THREE.Texture | null;
  skeleton: number;
  /** a geometry drawing his index (a view of `geom`): told how much of it to draw as his clothes change; returns the way
   *  to stop telling it */
  use(g: THREE.BufferGeometry): () => void;
  /** no longer told of his clothes (the editor's window, shut) */
  dispose(): void;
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
    // the always drawn, the garments he has off left out (made again only when that changes)
    if (key !== goneKey) {
      n = 0;
      for (let i = 0; i < parts.length; i++) {
        if (gone[i]) continue;
        all.set(idx.subarray(parts[i].t0 * 3, (parts[i].t0 + parts[i].nt) * 3), n);
        n += parts[i].nt * 3;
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
  g.userData.hidden = { cv, cg, ct, ce, shows };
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
 *  npc data folder). Null where the preset has none or the files are not there. */
export async function loadHero(root: string, level: number): Promise<HeroModel | null> {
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
    g.setAttribute('aSI', new THREE.BufferAttribute(new Uint8Array(buf, L.si, L.nv * 4), 4));
    g.setAttribute('aSW', new THREE.BufferAttribute(new Uint8Array(buf, L.sw, L.nv * 4), 4, true));
    // (a garment's vertex's rings and their shares: none on a pack before them)
    g.setAttribute('aRI', new THREE.BufferAttribute(L.ri !== undefined ? new Uint8Array(buf, L.ri, L.nv * 4) : new Uint8Array(L.nv * 4), 4));
    g.setAttribute('aRW', new THREE.BufferAttribute(L.rw !== undefined ? new Uint8Array(buf, L.rw, L.nv * 4) : new Uint8Array(L.nv * 4), 4, true));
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
    memory.add('game', buf.byteLength + (L.nt + (L.nct ?? 0)) * 3 * (L.index === 'u16' ? 2 : 4) + Math.round(px(map) + px(skin) + px(skinN)));
    return { geom: g, map, skin, skinN, skeleton: meta.skeleton, use: kept.use, dispose: () => { kept.dispose(); offShirt(); } };
  } catch {
    return null;
  }
}
