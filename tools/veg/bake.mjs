// The plant models, taken from spiderbench as it makes them (Kobina, 12 Oct 2026: "plant models should look like what
// we have in spiderbench"). Nothing of spiderbench is retyped here: its own modules run in a browser, served from the
// copy of its files in tools/spiderbench (its README) by the game's Vite, and the geometry its buildTrees() and
// RoofPlants put in their pools is read back:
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
import { coconut, royal, palmSections, modelInfoTs } from './palms.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const opt = (k, d) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const SPIDER = opt('spiderbench', join(ROOT, 'tools/spiderbench'));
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

const { createServer } = await import(join(ROOT, 'node_modules/vite/dist/node/index.js'));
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
/** spiderbench's tubes are inside out (its ring frame winds every face, and so every normal, towards the axis): drawn
 *  one-sided, the near wall was culled and the inside of the far one showed, its foot an arch rising at the middle
 *  (Kobina, 4 Nov 2026: "concave instead of a circle"). Turned outward here: the triangles' order and the normals. */
function trunk(key, m) {
  const nrm = m.normal.data, index = Uint32Array.from(m.index);
  for (let i = 0; i < nrm.length; i++) nrm[i] = -nrm[i];
  for (let t = 0; t < index.length; t += 3) { const b = index[t + 1]; index[t + 1] = index[t + 2]; index[t + 2] = b; }
  packPN(key, m);
  put(`${key}_uv`, Float32Array.from(m.uv.data));
  const n = m.verts, A = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) A[i * 4] = Math.round(Math.max(0, Math.min(1, m.color.data[i * 3])) * 255);     // bark occlusion
  put(`${key}_ao`, A);
  idx(key, index, n);
  return { verts: n, tris: index.length / 3 };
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
// ---------------------------------------------------------------------------------------------- the palms
// spiderbench has none: the coconut palm and the royal palm are made in tools/veg/palms.mjs (original work), each a near
// crown with every leaflet, two cheaper crowns and two stems (tools/veg/palmpatch.mjs puts the same into models.bin
// without baking the rest again)
for (const [name, make] of [['palm', coconut], ['royal', royal]]) {
  const { sec, info } = palmSections(name, make(), UNIT);
  Object.assign(sections, sec);
  species.push(info);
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
// (`trunksOut`: the trunks are wound and lit outward, see trunk(); tools/veg/trunkpatch.mjs leaves such a file alone)
const meta = { kind: 'vegmodels', version: 2, unit: UNIT, source: `spiderbench ${commit}; the palms are made in tools/veg/palms.mjs`, species, ground, trunksOut: true };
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
writeFileSync(join(ROOT, 'src/veg/models.gen.ts'), modelInfoTs(species));

console.log(`spiderbench ${commit}: ${bake.pools.length} tree pools, ${bake.plants.length} plant pools (its park: ${bake.parkTrees} trees)`);
for (const s of species) {
  const p = s.parts;
  console.log(`  ${s.name.padEnd(8)} canopy ${p.canopy.tris} tris${p.canopy.cards ? ` (${p.canopy.cards} cards + core ${p.canopy.coreTris})` : ''} | crown ${p.crownMid.tris} / ${p.crownFar.tris}`
    + ` | trunk ${p.trunkNear?.tris ?? '-'} / ${p.trunkMid.tris} / ${p.trunkFar?.tris ?? '-'} | height ${s.height} m, crown r ${s.crown.radii.map((v) => v.toFixed(1)).join(' x ')} at ${s.crown.centre[1].toFixed(1)}`);
}
console.log(`  mound ${ground.mound.tris} tris, grass ${ground.grass.tris} tris`);
console.log(`models.bin ${(statSync(join(OUT, 'models.bin')).size / 1024).toFixed(0)} kB (${(raw.length / 1024).toFixed(0)} kB raw); textures ${TEX.map(([, d]) => `${d} ${(statSync(join(OUT, d)).size / 1024).toFixed(0)} kB`).join(', ')}`);
