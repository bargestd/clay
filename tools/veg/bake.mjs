// The plant models, taken from spiderbench as it makes them (Kobina, 12 Oct 2026: "plant models should look like what
// we have in spiderbench"). Nothing of spiderbench is retyped here: its own modules run in a browser, served from its
// checkout by its own Vite, and the geometry its buildTrees() and RoofPlants put in their pools is read back:
//   src/world/trees.js      leaf-card canopies (clumps of cards round a lumpy core), solid crowns for the middle distance
//   src/world/treetrunk.js  swept, leaning trunks with a root flare and limbs that peel off their parent
//   src/world/roofplants.js shrub mound and grass fountain cards
// Its textures are copied as they are (cp): the leaf atlas and its normals, the bark arrays, the planting atlas.
// What is added here, for the game's level of detail (src/render/vegetation.ts):
//   - every leaf card gets a rank and its centre, and the cards are drawn in rank order, so a tree can show any share
//     of its cards (the first ones, spread evenly through every clump) and shrink the rest away, without a pop;
//   - vertex data is packed: positions in 1/1024 m as int16, normals as bytes.
// Output: public/veg/models.bin (an ACR1 container, gzip) and the copied textures beside it.
//   node tools/veg/bake.mjs [--spiderbench=/path/to/spiderbench]
import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const ROOT = new URL('../..', import.meta.url).pathname;
const opt = (k, d) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const SPIDER = opt('spiderbench', '/Users/kobina/WebstormProjects/spiderbench');
const OUT = join(ROOT, 'public/veg');
const PORT = Number(opt('port', 6191));
/** position unit: 1/1024 m in an int16 reaches 32 m, the tallest crown at scale 1 is 16 */
const UNIT = 1024;
const KINDS = ['street', 'park', 'elm', 'small', 'conifer'];

// ---------------------------------------------------------------------------------------------- run spiderbench
const PAGE = /* html */ `<!doctype html><meta charset="utf-8"><title>veg bake</title><script type="module">
  import { buildTrees } from '/src/world/trees.js';
  import { RoofPlants, PLANT } from '/src/world/roofplants.js';
  const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  const scene = { add() {}, parent: null, traverse() {} };
  const grab = (p) => {
    const g = p.geo, o = { name: p.mesh.name, near: p.near, far: p.far, attrs: {} };
    for (const k of Object.keys(g.attributes)) {
      const a = g.attributes[k];
      if (a.isInstancedBufferAttribute) continue;            // the pools' own per-instance attributes
      o.attrs[k] = { size: a.itemSize, type: a.array.constructor.name, data: b64(a.array) };
    }
    o.index = { type: g.index.array.constructor.name, data: b64(g.index.array) };
    return o;
  };
  try {
    const out = buildTrees({ scene, T: {}, spots: [], parkPaths: [] });
    const plants = new RoofPlants();
    plants.add(0, 0, 0, 1, 1, PLANT.SHRUB, [1, 1, 1], 0);
    plants.add(0, 0, 0, 1, 1, PLANT.GRASS, [1, 1, 1], 0);
    plants.build(scene);
    window.__bake = { pools: out.pools.map(grab), plants: plants.pools.map(grab), parkTrees: out.parkTrees };
  } catch (e) { window.__bake = { error: String(e && e.stack || e) }; }
</script>`;

const { createServer } = await import(join(SPIDER, 'node_modules/vite/dist/node/index.js'));
const server = await createServer({
  root: SPIDER, configFile: false, logLevel: 'error', cacheDir: join(ROOT, 'node_modules/.vite-vegbake'),
  server: { port: PORT, host: '127.0.0.1', strictPort: true, hmr: false, fs: { strict: false } },
  optimizeDeps: { noDiscovery: true, include: [] },
});
await server.listen();
let bake;
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  const url = `http://127.0.0.1:${PORT}/__vegbake.html`;
  await page.route(url, (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  await page.goto(url);
  await page.waitForFunction(() => window.__bake !== undefined, null, { timeout: 120000 });
  bake = await page.evaluate(() => window.__bake);
} finally {
  await browser.close();
  await server.close();
}
if (bake.error) throw new Error(`spiderbench: ${bake.error}`);

// ---------------------------------------------------------------------------------------------- read its geometry
const TYPES = { Float32Array, Uint16Array, Uint32Array, Uint8Array, Int16Array };
const arr = (type, b64) => { const b = Buffer.from(b64, 'base64'); return new TYPES[type](b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
function mesh(p) {
  const m = { name: p.name, near: p.near, far: p.far, index: Uint32Array.from(arr(p.index.type, p.index.data)) };
  for (const [k, a] of Object.entries(p.attrs)) m[k] = { size: a.size, data: arr(a.type, a.data) };
  m.verts = m.position.data.length / 3;
  return m;
}
const pools = new Map(bake.pools.map((p) => [p.name, mesh(p)]));
const plants = new Map(bake.plants.map((p) => [p.name, mesh(p)]));
const need = (name) => { const m = pools.get(name); if (!m) throw new Error(`spiderbench made no pool "${name}"`); return m; };

// ---------------------------------------------------------------------------------------------- pack
const sections = {};
const i16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v)));
const put = (name, a) => { sections[name] = a; };
function bounds(pos, pick = () => true) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length / 3; i++) {
    if (!pick(i)) continue;
    for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], pos[i * 3 + k]); b[3 + k] = Math.max(b[3 + k], pos[i * 3 + k]); }
  }
  return b;
}
/** positions (xyz, w) as int16 in 1/1024 m, normals as bytes */
function packPN(key, m, w = () => 0) {
  const n = m.verts, P = new Int16Array(n * 4), N = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      P[i * 4 + k] = i16(m.position.data[i * 3 + k] * UNIT);
      N[i * 4 + k] = Math.max(-127, Math.min(127, Math.round(m.normal.data[i * 3 + k] * 127)));
    }
    P[i * 4 + 3] = w(i);
  }
  put(`${key}_pos`, P); put(`${key}_nrm`, N);
}
const idx = (key, index, verts) => put(`${key}_idx`, verts <= 65535 ? Uint16Array.from(index) : index);
/** exposure (0..1 on a card, 2..3 on the core) and variation as bytes: x / 4, y */
function packLeaf(key, m) {
  const n = m.verts, L = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    L[i * 4] = Math.round(Math.max(0, Math.min(1, m.aLeaf.data[i * 2] / 4)) * 255);
    L[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, m.aLeaf.data[i * 2 + 1])) * 255);
  }
  put(`${key}_leaf`, L);
}

/**
 * A leaf-card canopy: spiderbench writes the solid core first, then four vertices and two triangles a card, clump by
 * clump. Each card gets a rank in [0, 1): the golden-ratio sequence over the cards as written spreads any share of
 * them evenly through every clump, and the outer, sunlit cards (high exposure) rank a little ahead of the buried ones.
 * Triangles are then written core first, cards in rank order, so "the first share" is also a prefix of the index.
 */
function canopy(key, m) {
  const n = m.verts, leaf = m.aLeaf.data, pos = m.position.data;
  const isCore = (i) => leaf[i * 2] >= 1.5;
  let coreVerts = 0;
  while (coreVerts < n && isCore(coreVerts)) coreVerts++;
  for (let i = coreVerts; i < n; i++) if (isCore(i)) throw new Error(`${key}: core vertices after the cards`);
  if ((n - coreVerts) % 4) throw new Error(`${key}: ${n - coreVerts} card vertices are not fours`);
  const cards = (n - coreVerts) / 4;
  const coreIdx = [];
  const cardTris = Array.from({ length: cards }, () => []);
  for (let t = 0; t < m.index.length; t += 3) {
    const a = m.index[t];
    if (a < coreVerts) coreIdx.push(m.index[t], m.index[t + 1], m.index[t + 2]);
    else cardTris[(a - coreVerts) >> 2].push(m.index[t], m.index[t + 1], m.index[t + 2]);
  }
  const score = new Float64Array(cards), centre = new Float32Array(cards * 3);
  for (let c = 0; c < cards; c++) {
    let ex = 0;
    for (let k = 0; k < 4; k++) {
      const v = coreVerts + c * 4 + k;
      ex += leaf[v * 2] / 4;
      for (let a = 0; a < 3; a++) centre[c * 3 + a] += pos[v * 3 + a] / 4;
    }
    score[c] = 0.72 * ((c * 0.6180339887498949) % 1) + 0.28 * (1 - ex);
  }
  const order = Array.from({ length: cards }, (_, c) => c).sort((a, b) => score[a] - score[b]);
  const rank = new Float32Array(cards);
  order.forEach((c, k) => { rank[c] = k / cards; });
  // w: the rank (0..32767) on a card, -1 on the core (never shrunk)
  packPN(key, m, (i) => (i < coreVerts ? -1 : Math.round(rank[(i - coreVerts) >> 2] * 32767)));
  const C = new Int16Array(n * 4);
  for (let i = 0; i < n; i++) {
    const c = i < coreVerts ? -1 : (i - coreVerts) >> 2;
    for (let a = 0; a < 3; a++) C[i * 4 + a] = i16((c < 0 ? pos[i * 3 + a] : centre[c * 3 + a]) * UNIT);
  }
  put(`${key}_card`, C);
  put(`${key}_uv`, Float32Array.from(m.uv.data));
  packLeaf(key, m);
  const index = Uint32Array.from([...coreIdx, ...order.flatMap((c) => cardTris[c])]);
  idx(key, index, n);
  return { verts: n, tris: index.length / 3, cards, coreTris: coreIdx.length / 3 };
}
function crown(key, m) {
  packPN(key, m);
  packLeaf(key, m);
  idx(key, m.index, m.verts);
  return { verts: m.verts, tris: m.index.length / 3 };
}
function trunk(key, m) {
  packPN(key, m);
  put(`${key}_uv`, Float32Array.from(m.uv.data));
  const n = m.verts, A = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) A[i * 4] = Math.round(Math.max(0, Math.min(1, m.color.data[i * 3])) * 255);     // bark occlusion
  put(`${key}_ao`, A);
  idx(key, m.index, n);
  return { verts: n, tris: m.index.length / 3 };
}
function cardsOnly(key, m) {
  packPN(key, m);
  put(`${key}_uv`, Float32Array.from(m.uv.data));
  idx(key, m.index, m.verts);
  return { verts: m.verts, tris: m.index.length / 3 };
}

const species = [];
for (const k of KINDS) {
  const park = k !== 'street';
  const near = need(`trees-${k}-near`);
  const parts = { canopy: canopy(`${k}_canopy`, near) };
  // the middle and far crowns: solid lumpy crowns for the park kinds; spiderbench's street tree has a few cards round
  // a solid core and then one core blob instead, both drawn by the leaf shader
  const mid = need(park ? `trees-${k}-crown` : `trees-${k}-far`), far = need(park ? `trees-${k}-crownfar` : `trees-${k}-xfar`);
  parts.crownMid = park ? crown(`${k}_crownMid`, mid) : canopy(`${k}_crownMid`, mid);
  parts.crownFar = park ? crown(`${k}_crownFar`, far) : canopy(`${k}_crownFar`, far);
  parts.trunkNear = trunk(`${k}_trunkNear`, need(`trunks-${k}`));
  parts.trunkMid = trunk(`${k}_trunkMid`, need(`trunks-${k}-mid`));
  if (pools.has(`trunks-${k}-far`)) parts.trunkFar = trunk(`${k}_trunkFar`, need(`trunks-${k}-far`));
  // the crown as an ellipsoid (for the far impostor and for telling the near side of the crown from the far side)
  // and the height: from the leaf cards, not the trunk
  const leaf = near.aLeaf.data;
  const cb = bounds(near.position.data, (i) => leaf[i * 2] < 1.5), all = bounds(near.position.data);
  const r4 = (v) => Math.round(v * 1000) / 1000;
  species.push({
    name: k, leafCrown: !park, parts, height: r4(all[4]),
    crown: { centre: [r4((cb[0] + cb[3]) / 2), r4((cb[1] + cb[4]) / 2), r4((cb[2] + cb[5]) / 2)], radii: [r4((cb[3] - cb[0]) / 2), r4((cb[4] - cb[1]) / 2), r4((cb[5] - cb[2]) / 2)] },
    spiderbench: { nearTo: near.far, midTo: mid.far, farTo: far.far },
  });
}
// ---------------------------------------------------------------------------------------------- the coconut palm
// spiderbench has no palm, so this one is made here (not from it): a leaning, ringed stem swept along a curve, and a
// crown of fronds on the golden angle, the young ones upright and the old ones hanging, each a midrib with a leaflet
// every 30 cm on both sides. Three crowns (leaflets one by one; each side of a frond as one blade; fewer, shorter
// blades) and three stems, in the same data as the others' solid crowns and trunks.
function palm() {
  let seed = 1234567;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const H = 11.2;
  const axis = (t) => [0.95 * t * t + 0.22 * Math.sin(t * 3.1) * t, H * t, 0.4 * t * t - 0.1 * t];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const top = axis(1);

  const stem = (rings, sides) => {
    const P = [], N = [], UV = [], C = [], I = [];
    let arc = 0, prev = null;
    for (let r = 0; r <= rings; r++) {
      const t = r / rings, c = axis(t), tan = norm(sub(axis(Math.min(1, t + 0.01)), axis(Math.max(0, t - 0.01))));
      const u = norm(cross(tan, [0, 0, 1])), w = cross(tan, u);
      if (prev) arc += Math.hypot(...sub(c, prev));
      prev = c;
      // a swollen foot, a slow taper, a slight swelling under the crown
      const rad = 0.2 * (1 - 0.34 * t) + 0.12 * Math.exp(-(t * H) / 0.45) + 0.03 * Math.exp(-((1 - t) * H) / 0.5);
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2, d = add([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], w, Math.sin(a));
        P.push(...add(c, d, rad)); N.push(...d); UV.push((k / sides) * 2, arc / 0.85);
        const ao = 0.6 + 0.4 * Math.min(1, (t * H) / 1.2) - 0.25 * Math.exp(-((1 - t) * H) / 0.9);
        C.push(ao, ao, ao);
      }
      if (r > 0) for (let k = 0; k < sides; k++) { const a0 = (r - 1) * (sides + 1) + k, a1 = r * (sides + 1) + k; I.push(a0, a1, a0 + 1, a0 + 1, a1, a1 + 1); }
    }
    return { position: { data: Float32Array.from(P) }, normal: { data: Float32Array.from(N) }, uv: { data: Float32Array.from(UV) }, color: { data: Float32Array.from(C) }, index: Uint32Array.from(I), verts: P.length / 3 };
  };

  // one list of fronds for every level, so the cheaper crowns keep the outline of the full one
  const fronds = Array.from({ length: 19 }, (_, i) => {
    const j = i / 18, az = i * 2.399963 + rnd() * 0.3;
    return { az, el: 1.28 - 1.85 * Math.pow(j, 0.85) + (rnd() - 0.5) * 0.12, len: 4.7 * (0.82 + 0.3 * rnd()) * (1 - 0.3 * Math.abs(j - 0.45)), droop: 0.5 + 0.55 * j, v: rnd() };
  });
  const crown = (count, level) => {
    const P = [], N = [], L = [], I = [];
    const vert = (p, n, expo, v) => { P.push(...p); N.push(...n); L.push(expo, v); return P.length / 3 - 1; };
    const quad = (a, b, c, d) => I.push(a, b, c, a, c, d);
    const pick = fronds.filter((_, i) => (level === 0 ? true : (i * count) % fronds.length < count)).slice(0, count);
    for (const f of pick) {
      const dirH = [Math.cos(f.az), 0, Math.sin(f.az)], side = [-dirH[2], 0, dirH[0]];
      const at = (s) => add(add(add(top, dirH, f.len * s * Math.cos(f.el)), [0, 1, 0], f.len * s * Math.sin(f.el) - f.droop * f.len * s * s * 0.5), [0, 0.25, 0]);
      const frame = (s) => {
        const tan = norm(sub(at(Math.min(1, s + 0.02)), at(Math.max(0, s - 0.02))));
        return { p: at(s), tan, up: norm(cross(side, tan)) };
      };
      // how far a leaflet reaches from the midrib there: short at the foot and the tip
      const reach = (s) => 0.98 * Math.pow(Math.sin(Math.PI * Math.pow(0.1 + 0.9 * s, 0.85)), 0.8) * (f.len / 4.7) + 0.05;
      const expo = (s) => 0.3 + 0.7 * s;
      if (level === 0) {
        // midrib: a thin strip
        const segs = 7;
        let pa = null, pb = null;
        for (let k = 0; k <= segs; k++) {
          const s = k / segs, F = frame(s), w = 0.045 * (1 - 0.7 * s);
          const a = vert(add(F.p, side, w), F.up, expo(s) * 0.7, f.v), b = vert(add(F.p, side, -w), F.up, expo(s) * 0.7, f.v);
          if (pa !== null) quad(pa, a, b, pb);
          pa = a; pb = b;
        }
        const M = 15;
        for (const sg of [1, -1]) {
          for (let m = 0; m < M; m++) {
            const s = 0.1 + 0.88 * ((m + 0.5) / M), F = frame(s), ll = reach(s) * (0.9 + 0.2 * rnd());
            // out from the midrib, a little forward and hanging
            const d = norm(add(add([side[0] * sg, 0, side[2] * sg], F.tan, 0.5), [0, 1, 0], -0.3 - 0.35 * f.droop * s));
            const n = norm(add(F.up, [side[0] * sg, 0, side[2] * sg], 0.35));
            const w = 0.085;
            const a = vert(add(F.p, F.tan, -w), n, expo(s) * 0.85, f.v), b = vert(add(F.p, F.tan, w), n, expo(s) * 0.85, f.v);
            const tip = add(F.p, d, ll);
            const c = vert(add(tip, F.tan, w * 0.3), n, expo(s), f.v), e = vert(add(tip, F.tan, -w * 0.3), n, expo(s), f.v);
            quad(a, b, c, e);
          }
        }
      } else {
        // each side of the frond as one folded blade
        const segs = level === 1 ? 4 : 2;
        for (const sg of [1, -1]) {
          let pa = null, pb = null;
          for (let k = 0; k <= segs; k++) {
            const s = 0.06 + 0.94 * (k / segs), F = frame(s);
            const d = norm(add(add([side[0] * sg, 0, side[2] * sg], F.tan, 0.35), [0, 1, 0], -0.3 - 0.35 * f.droop * s));
            const n = norm(add(F.up, [side[0] * sg, 0, side[2] * sg], 0.35));
            const a = vert(F.p, n, expo(s) * 0.8, f.v), b = vert(add(F.p, d, reach(s) * (k === segs ? 0.25 : 1)), n, expo(s), f.v);
            if (pa !== null) quad(pa, a, b, pb);
            pa = a; pb = b;
          }
        }
      }
    }
    return { position: { data: Float32Array.from(P) }, normal: { data: Float32Array.from(N) }, aLeaf: { data: Float32Array.from(L) }, index: Uint32Array.from(I), verts: P.length / 3 };
  };
  return { near: crown(19, 0), mid: crown(13, 1), far: crown(8, 2), stemNear: stem(14, 8), stemMid: stem(7, 6), stemFar: stem(3, 4) };
}
{
  const m = palm();
  const parts = {
    canopy: crown('palm_canopy', m.near), crownMid: crown('palm_crownMid', m.mid), crownFar: crown('palm_crownFar', m.far),
    trunkNear: trunk('palm_trunkNear', m.stemNear), trunkMid: trunk('palm_trunkMid', m.stemMid), trunkFar: trunk('palm_trunkFar', m.stemFar),
  };
  const cb = bounds(m.near.position.data), r4 = (v) => Math.round(v * 1000) / 1000;
  species.push({
    name: 'palm', leafCrown: false, frond: true, parts, height: r4(cb[4]),
    crown: { centre: [r4((cb[0] + cb[3]) / 2), r4((cb[1] + cb[4]) / 2), r4((cb[2] + cb[5]) / 2)], radii: [r4((cb[3] - cb[0]) / 2), r4((cb[4] - cb[1]) / 2), r4((cb[5] - cb[2]) / 2)] },
  });
}

const ground = {
  mound: cardsOnly('mound', plants.get('roofplants-mound')),
  grass: cardsOnly('grass', plants.get('roofplants-grass')),
};

// ---------------------------------------------------------------------------------------------- write
const DT = new Map([[Uint8Array, 'u8'], [Int8Array, 'i8'], [Uint16Array, 'u16'], [Int16Array, 'i16'], [Uint32Array, 'u32'], [Float32Array, 'f32']]);
function container(meta, secs) {
  const table = {}, blobs = [];
  let off = 0;
  for (const [name, a] of Object.entries(secs)) {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (8 - (b.length % 8)) % 8;
    table[name] = { offset: off, length: b.length, dtype: DT.get(a.constructor), count: a.length };
    blobs.push(b, Buffer.alloc(pad));
    off += b.length + pad;
  }
  const header = Buffer.from(JSON.stringify({ ...meta, sections: table }));
  const hpad = (8 - ((8 + header.length) % 8)) % 8;
  const len = Buffer.alloc(4);
  len.writeUInt32LE(header.length);
  return Buffer.concat([Buffer.from('ACR1'), len, header, Buffer.alloc(hpad, 0x20), ...blobs]);
}
const commit = execSync('git rev-parse --short HEAD', { cwd: SPIDER }).toString().trim();
const meta = { kind: 'vegmodels', version: 2, unit: UNIT, source: `spiderbench ${commit}; the palm is made in tools/veg/bake.mjs`, species, ground };
mkdirSync(OUT, { recursive: true });
const raw = container(meta, sections);
writeFileSync(join(OUT, 'models.bin'), gzipSync(raw, { level: 9 }));

// its textures, byte for byte
const TEX = [
  ['public/assets/city/props/leaves_col.png', 'leaves_col.png'], ['public/assets/city/props/leaves_nrm.png', 'leaves_nrm.png'],
  ['public/assets/city/tex/bark_col.webp', 'bark_col.webp'], ['public/assets/city/tex/bark_nrm.webp', 'bark_nrm.webp'],
  ['public/assets/city/tex/roofplants.webp', 'roofplants.webp'],
];
for (const [src, dst] of TEX) {
  copyFileSync(join(SPIDER, src), join(OUT, dst));
  if (!readFileSync(join(SPIDER, src)).equals(readFileSync(join(OUT, dst)))) throw new Error(`${dst} differs from its source`);
}

// the models' measures, for the code that never loads the models (the impostor-only preset) and for the selector
writeFileSync(join(ROOT, 'src/veg/models.gen.ts'), `// Generated by tools/veg/bake.mjs: each model's height and its crown as an ellipsoid (metres at scale 1), in the order of
// VEG_MODELS (src/veg/species.ts). Do not edit by hand.
export const VEG_MODEL_INFO: readonly { name: string; height: number; centre: readonly [number, number, number]; radii: readonly [number, number, number] }[] = [
${species.map((s) => `  { name: '${s.name}', height: ${s.height}, centre: [${s.crown.centre.join(', ')}], radii: [${s.crown.radii.join(', ')}] },`).join('\n')}
];
`);

console.log(`spiderbench ${commit}: ${bake.pools.length} tree pools, ${bake.plants.length} plant pools (its park: ${bake.parkTrees} trees)`);
for (const s of species) {
  const p = s.parts;
  console.log(`  ${s.name.padEnd(8)} canopy ${p.canopy.tris} tris${p.canopy.cards ? ` (${p.canopy.cards} cards + core ${p.canopy.coreTris})` : ''} | crown ${p.crownMid.tris} / ${p.crownFar.tris}`
    + ` | trunk ${p.trunkNear.tris} / ${p.trunkMid.tris} / ${p.trunkFar?.tris ?? '-'} | height ${s.height} m, crown r ${s.crown.radii.map((v) => v.toFixed(1)).join(' x ')} at ${s.crown.centre[1].toFixed(1)}`);
}
console.log(`  mound ${ground.mound.tris} tris, grass ${ground.grass.tris} tris`);
console.log(`models.bin ${(statSync(join(OUT, 'models.bin')).size / 1024).toFixed(0)} kB (${(raw.length / 1024).toFixed(0)} kB raw); textures ${TEX.map(([, d]) => `${d} ${(statSync(join(OUT, d)).size / 1024).toFixed(0)} kB`).join(', ')}`);
