// Phase A's check (PROMPT §13 Phase A): the formats and contracts, on both sides.
//   node tools/human/wardrobe/checks/a.mjs
// 1. the registries: registry.json as TypeScript reads it deep-equals what the crate read (wardrobe/format.rs);
// 2. HGLD v1: levels written by lod.ts are read and written back byte for byte by the crate, and read back by lod.ts;
//    broken levels are refused by both; the binding is at most 64 bytes a vertex (§13.1);
// 3. the binding's quantisation: lod.ts and the crate give the same integers and scales for the same floats, ties
//    included; the decoded binding is within half a step, the anchor weights sum to 65535;
// 4. the manifest: a good manifest of every category passes lod.ts's validator and the crate's reader; each broken one
//    gets its code from the validator, and the crate refuses those it reads;
// 5. the outfit: slots, bands, conflicts, tucks, tints and the minors' base layer (W12), NaN included;
// 6. the body cage (HCAG v1): read on both sides with the same counts; on every body the crate bakes it follows the
//    body (each base vertex's map point on the gathered cage), its triangles never degenerate, it is the same mesh.
// Writes docs/adam/wardrobe/phase-a/check.json. Exit 1 if a check fails.
import '../../ts_hooks.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import { bodies, quantile, N, TRI, PACK, OUT_DOCS } from '../lib.mjs';

const F = await import(new URL(`file://${here('src/human/wardrobe/format/index.ts')}`).href);
const C = await import(new URL(`file://${here('src/human/contract.ts')}`).href);
const js = await import(new URL(`file://${here('src/wasm/human/accra_human.js')}`).href);
js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });

const OUT = `${OUT_DOCS}/phase-a`;
const results = { date: new Date().toISOString().slice(0, 10), checks: [], numbers: {} };
const check = (name, ok, note = '') => {
  results.checks.push({ name, ok: !!ok, note });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
};
if (typeof js.wardrobe_lod_roundtrip !== 'function') { check('the wasm has Phase A\'s exports', false, 'run npm run wasm'); process.exit(1); }

/** a fixed pseudo-random stream (mulberry32), so the check is the same every run */
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const equalBytes = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const ab = (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
const throws = (f) => { try { f(); return false; } catch { return true; } };

// ---- 1. the registries
const stripComments = (j) => Array.isArray(j) ? j.map(stripComments) : j && typeof j === 'object'
  ? Object.fromEntries(Object.entries(j).filter(([k]) => k !== '//').map(([k, v]) => [k, stripComments(v)])) : j;
const deepEqual = (a, b) => {
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  if (a && typeof a === 'object') {
    const ka = Object.keys(a).sort(), kb = b && typeof b === 'object' ? Object.keys(b).sort() : [];
    return deepEqual(ka, kb) && ka.every((k) => deepEqual(a[k], b[k]));
  }
  return a === b;
};
const rustRegistry = JSON.parse(js.wardrobe_registry_canonical());
check('the registries: TypeScript and the crate read the same registry.json', deepEqual(stripComments(F.REGISTRY), rustRegistry),
  `${Object.keys(F.REGISTRY.categories).length} categories, ${Object.keys(F.REGISTRY.templates).length} fit templates, ${F.REGISTRY.bands.length} bands`);
check('the registries name every category, template, band and level the types do',
  deepEqual(Object.keys(F.REGISTRY.categories), [...F.CATEGORIES]) && deepEqual(Object.keys(F.REGISTRY.templates), [...F.FIT_TEMPLATES])
  && deepEqual(F.REGISTRY.bands.map((b) => b.name), [...F.AGE_BANDS]) && deepEqual(F.REGISTRY.levels, [...F.GARMENT_LEVELS])
  && deepEqual([...F.REGISTRY.layers.stack, ...F.REGISTRY.layers.attach].sort(), [...F.LAYER_SLOTS].sort()));
// the bands as data agree with the crate's (wardrobe::AgeBand) and the contract's age
check('the bands as data are the crate\'s: half-open, the reference body inside its own band',
  F.REGISTRY.bands.every((b, i) => js.wardrobe_age_band(b.from) === i && js.wardrobe_age_band(b.reference) === i && F.bandOf(b.reference) === b.name
    && (i === 0 || F.bandOf(b.from - 1e-3) === F.REGISTRY.bands[i - 1].name))
  && F.bandOf(NaN) === null && F.bandOf(-1) === 'infant' && F.bandOf(200) === 'adult');
// every landmark and region an opening, a skin zone or a hide rule names exists in the body contract
{
  const lm = new Set(C.LANDMARKS), rg = new Set(C.BODY_REGIONS), bad = [];
  const streetBones = new Set(JSON.parse(readFileSync(`${PACK}/rig.json`, 'utf8')).street.bones.map((b) => b.name ?? b));
  for (const [c, s] of Object.entries(F.REGISTRY.categories)) {
    for (const o of s.openings) for (const [l] of o.at) if (!lm.has(l)) bad.push(`${c} opening ${o.name}: ${l}`);
    for (const r of [...s.binds, ...s.hide.regions, ...s.skin.zones.flatMap((z) => z.regions)]) if (!rg.has(r)) bad.push(`${c}: region ${r}`);
    for (const z of s.skin.zones) if (z.near && !lm.has(z.near.at)) bad.push(`${c} zone near ${z.near.at}`);
    for (const b of [...s.skin.allow, ...s.skin.zones.flatMap((z) => [...z.allow, ...(z.near?.allow ?? [])])]) if (!streetBones.has(b)) bad.push(`${c}: bone ${b}`);
  }
  check('every landmark, region and bone the registry names is in the body contract and the street rig', !bad.length, bad.slice(0, 4).join('; '));
}

// ---- 2. HGLD v1
function sampleLod(r, n, K = 4, I = 4, corr = [[3, 7], [0, 12], [17, 3]]) {
  const t = Math.max(1, n - 2), cv = 1502, ct = 3000, bt = 26756;
  const f = (len, s = 1) => Float32Array.from({ length: len }, () => (r() - 0.5) * s);
  return {
    level: 2, anchors: K, influences: I, skeleton: 1, vertices: n, triangles: t, cageVertices: cv, cageTriangles: ct, bodyTriangles: bt,
    offsetScale: Math.fround(3e-6), detailScale: Math.fround(4e-7), bodyCheck: 891310221, flags: 5, rigidGroups: 3,
    positions: f(3 * n), normals: f(3 * n), uvs: f(2 * n, 4), indices: Uint32Array.from({ length: 3 * t }, (_, i) => (Math.floor(i / 3) + i % 3) % n),
    binding: {
      cageTri: Uint16Array.from({ length: K * n }, () => Math.floor(r() * ct)), bary: Uint16Array.from({ length: 2 * K * n }, () => Math.floor(r() * 65536)),
      localOffset: Int16Array.from({ length: 3 * K * n }, () => Math.floor(r() * 65535) - 32767), anchorWeight: Uint16Array.from({ length: K * n }, () => Math.floor(r() * 65536)),
      detail: Int16Array.from({ length: 3 * n }, () => Math.floor(r() * 65535) - 32767),
    },
    skin: { boneIndex: Uint16Array.from({ length: I * n }, () => Math.floor(r() * 66)), boneWeight: f(I * n) },
    rigidGroup: Uint8Array.from({ length: n }, () => Math.floor(r() * 4)),
    innerCage: f(3 * cv), outerCage: f(3 * cv),
    bodyHideMask: Uint32Array.from({ length: Math.ceil(bt / 32) }, () => Math.floor(r() * 2 ** 32)),
    correctives: corr.map(([m, id]) => ({ bodyCorrectiveId: id, vertexIds: Uint32Array.from({ length: m }, () => Math.floor(r() * n)), deltas: f(3 * m, 0.01) })),
  };
}
{
  const r = rng(18);
  let all = true, sizes = [];
  for (const [n, K, I] of [[3, 4, 4], [5, 4, 4], [17, 3, 4], [101, 4, 2], [4000, 4, 4]]) {
    const bytes = F.writeLod(sampleLod(r, n, K, I));
    const back = js.wardrobe_lod_roundtrip(bytes);
    const again = F.writeLod(F.readLod(ab(bytes)));
    all &&= bytes.length % 4 === 0 && equalBytes(back, bytes) && equalBytes(again, bytes);
    sizes.push(bytes.length);
  }
  check('HGLD v1: lod.ts writes, the crate reads and writes the same bytes, lod.ts reads them back', all, `${sizes.length} levels, ${sizes.at(-1)} bytes at 4000 vertices`);
  const L = F.lodLayout(1000, 1, 4, 4, 0, 0, []);
  const perVertex = (L.boneIndex - L.cageTri) / 1000;
  results.numbers.bindingBytesPerVertex = perVertex;
  check('the binding is at most 64 bytes a vertex (§13.1)', perVertex <= 64, `${perVertex} bytes at K = 4`);
  // broken levels: both sides refuse each
  const good = F.writeLod(sampleLod(r, 9));
  const broken = {
    'cut short': good.slice(0, good.length - 4),
    'not HGLD': (() => { const b = good.slice(); b[0] = 88; return b; })(),
    'version 2': (() => { const b = good.slice(); b[4] = 2; return b; })(),
    'an index past the vertices': (() => { const l = sampleLod(rng(3), 9); l.indices[0] = 9; return F.writeLod(l); })(),
    'a rigid group past the manifest\'s': (() => { const l = sampleLod(rng(4), 9); l.rigidGroup[2] = 4; return F.writeLod(l); })(),
    'an anchor past the cage': (() => { const l = sampleLod(rng(5), 9); l.binding.cageTri[1] = 3000; return F.writeLod(l); })(),
    'a length that is not the header\'s': (() => { const b = new Uint8Array(good.length + 4); b.set(good); return b; })(),
  };
  const missed = Object.entries(broken).filter(([, b]) => !throws(() => F.readLod(ab(b))) || !throws(() => js.wardrobe_lod_roundtrip(b))).map(([k]) => k);
  check('a broken level is refused by both sides', !missed.length, missed.length ? `not refused: ${missed.join(', ')}` : Object.keys(broken).join(', '));
}

// ---- 3. the binding's quantisation
{
  const r = rng(2026);
  const K = 4, n = 3000;
  const b = {
    cageTri: Uint32Array.from({ length: K * n }, () => Math.floor(r() * 3000)),
    bary: new Float32Array(2 * K * n), localOffset: Float32Array.from({ length: 3 * K * n }, () => (r() - 0.5) * 0.09),
    anchorWeight: new Float32Array(K * n), detail: Float32Array.from({ length: 3 * n }, () => (r() - 0.5) * 0.006),
  };
  for (let i = 0; i < K * n; i++) { const a = r(), c = r() * (1 - a); b.bary[2 * i] = a; b.bary[2 * i + 1] = c; }
  for (let v = 0; v < n; v++) {
    const w = Array.from({ length: K }, () => r() ** 2);
    if (v % 7 === 0) w.fill(1);        // equal weights: ties in the rounding and in the largest
    if (v % 11 === 0) w.fill(0, 1);    // one anchor
    const s = w.reduce((x, y) => x + y, 0);
    w.forEach((x, k) => { b.anchorWeight[v * K + k] = x / s; });
  }
  // exact half steps, where Math.round and the crate's rounding must agree
  b.bary[0] = 0.5 / 65535; b.bary[1] = 32767.5 / 65535; b.localOffset[0] = 0; b.detail[0] = 0;
  const { offsetScale, detailScale } = F.bindingScales(b);
  b.localOffset[1] = Math.fround(offsetScale * 2.5); b.localOffset[2] = Math.fround(-offsetScale * 2.5);
  const q = F.quantiseBinding(b, K, offsetScale, detailScale);
  const rust = js.wardrobe_quantise_binding(K, b.cageTri, b.bary, b.localOffset, b.anchorWeight, b.detail);
  const ts = new Uint8Array(8 + 2 * (q.cageTri.length + q.bary.length + q.localOffset.length + q.anchorWeight.length + q.detail.length));
  const dv = new DataView(ts.buffer);
  dv.setFloat32(0, offsetScale, true); dv.setFloat32(4, detailScale, true);
  let at = 8;
  for (const a of [q.cageTri, q.bary, q.localOffset, q.anchorWeight, q.detail]) { ts.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at); at += a.byteLength; }
  let diff = 0;
  for (let i = 0; i < ts.length; i++) if (ts[i] !== rust[i]) diff++;
  check('the quantisation: lod.ts and the crate give the same integers and scales', ts.length === rust.length && diff === 0,
    `${n} vertices at K = ${K}, ties included${diff ? `; ${diff} bytes differ` : ''}`);
  let sums = true;
  for (let v = 0; v < n; v++) { let s = 0; for (let k = 0; k < K; k++) s += q.anchorWeight[v * K + k]; sums &&= s === 65535; }
  const lod = { ...sampleLod(rng(1), n, K), binding: q, offsetScale, detailScale };
  const d = F.decodeBinding(lod);
  const err = (a, c) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - c[i])); return m; };
  const eo = err(d.localOffset, b.localOffset), ed = err(d.detail, b.detail), eb = err(d.bary, b.bary), ew = err(d.anchorWeight, b.anchorWeight);
  results.numbers.quantisation = { offsetScale, detailScale, offsetErrorM: eo, detailErrorM: ed, baryError: eb, weightError: ew };
  // half a step, and the decoded value's own f32 rounding (half an ulp of the largest magnitude: 0.045 m, 0.003 m)
  check('the decoded binding is within half a step, and the anchor weights sum to 65535',
    sums && eo <= offsetScale * 0.5 + 0.09 * 2 ** -24 && ed <= detailScale * 0.5 + 0.006 * 2 ** -24 && eb <= 0.5 / 65535 + 1e-7 && ew <= K / 65535,
    `offset ±${(eo * 1e6).toFixed(2)} µm (step ${(offsetScale * 1e6).toFixed(2)}), detail ±${(ed * 1e6).toFixed(3)} µm, barycentrics ±${eb.toExponential(1)}`);
}

// ---- 4. the manifest
const manifestFor = (category, extra = {}) => {
  const spec = F.categorySpec(category);
  return {
    schemaVersion: 1, id: `test/${category.toLowerCase()}`, name: category, version: '1', category, layer: spec.layer, ageBands: ['adult', 'teen'],
    fitTemplate: 'regular', authoredOn: { band: 'adult', bodyBundleVersion: '1' }, options: spec.tuckable ? { tuckable: true, defaultTucked: false } : {},
    ...(category === 'footwear' ? { heel: { heelHeight: 0.03, ballSoleThickness: 0.01, toeStiffness: 0.6 } } : {}),
    ...(category === 'eyewear' ? { eyewear: { bridgeAnchor: 0, hingeL: 1, hingeR: 2, templeTipL: 3, templeTipR: 4 } } : {}),
    rigidGroups: spec.rigid.map((name, k) => ({ id: k + 1, name, mode: spec.rigidMode?.[name] ?? 'rigid' })),
    openings: spec.openings.map((o, k) => ({ name: o.name, loopVertexIds: [3 * k, 3 * k + 1, 3 * k + 2], landmark: o.name })),
    tintSlots: [{ name: 'main', materialIndex: 0, class: { footwear: 'SHOES', eyewear: 'ACC', 'headwear.hat': 'ACC' }[category] ?? (category.startsWith('bottom') ? 'BOTTOM' : 'TOP'), default: [0.4, 0.5, 0.6] }],
    materials: [{ name: 'main', baseColor: [1, 1, 1], uvScale: 1 }],
    simulation: 'none',
    lods: [{ level: 'editor', file: 'editor.hgld', vertexCount: 300, triangleCount: 500 }, { level: 'near', file: 'near.hgld', vertexCount: 100, triangleCount: 150 }],
    license: { source: 'adam', licence: 'CC0-1.0', author: 'adam' },
    ...extra,
  };
};
{
  const bad = [];
  for (const c of F.CATEGORIES) {
    const m = manifestFor(c);
    const issues = F.validateManifest(m);
    const rust = js.wardrobe_manifest_check(JSON.stringify(m));
    if (issues.length || !rust.startsWith('ok ')) bad.push(`${c}: ${issues.map((i) => i.message).join('; ')} ${rust}`);
  }
  check('a good manifest of every category passes both sides', !bad.length, bad.slice(0, 2).join(' | ') || `${F.CATEGORIES.length} categories`);
  // broken manifests: [what, the manifest, the validator's code, whether the crate's reader refuses it too]
  const tee = manifestFor('top.shortSleeve');
  const cases = [
    ['schemaVersion 2', { ...tee, schemaVersion: 2 }, 'version', true],
    ['no id', { ...tee, id: undefined }, 'missing', true],
    ['an id with capitals', { ...tee, id: 'Test/Tee' }, 'id', false],
    ['an unknown category', { ...tee, category: 'cape' }, 'category', true],
    ['a tee on the head', { ...tee, layer: 'head' }, 'layer', true],
    ['trousers as a base layer', { ...manifestFor('bottom.trousers'), layer: 'base' }, 'layer', false],
    ['a hat on the feet', { ...manifestFor('headwear.hat'), layer: 'feet' }, 'layer', true],
    ['no bands', { ...tee, ageBands: [] }, 'bands', true],
    ['a band twice', { ...tee, ageBands: ['adult', 'adult'] }, 'bands', false],
    ['a toddler band', { ...tee, ageBands: ['toddler'] }, 'bands', true],
    ['a baggy template', { ...tee, fitTemplate: 'baggy' }, 'template', true],
    ['authored on a band it does not list', { ...tee, authoredOn: { band: 'child', bodyBundleVersion: '1' } }, 'authoredOn', false],
    ['a tucked hat', { ...manifestFor('headwear.hat'), options: { tuckable: true } }, 'options', false],
    ['tucked but not tuckable', { ...tee, options: { defaultTucked: true } }, 'options', false],
    ['footwear without a heel', { ...manifestFor('footwear'), heel: undefined }, 'heel', false],
    ['a heel above its sole limit', { ...manifestFor('footwear'), heel: { heelHeight: 0.02, ballSoleThickness: 0.03, toeStiffness: 0.5 } }, 'heel', false],
    ['a tee with a heel', { ...tee, heel: { heelHeight: 0.02, ballSoleThickness: 0.01, toeStiffness: 0.5 } }, 'heel', false],
    ['eyewear without anchors', { ...manifestFor('eyewear'), eyewear: undefined }, 'eyewear', false],
    ['a rigid group 0', { ...tee, rigidGroups: [{ id: 0, name: 'button', mode: 'rigid' }] }, 'rigid', false],
    ['a rigid group twice', { ...tee, rigidGroups: [{ id: 1, name: 'a', mode: 'rigid' }, { id: 1, name: 'b', mode: 'rigid' }] }, 'rigid', false],
    ['an opening of two vertices', { ...tee, openings: [{ name: 'neck', loopVertexIds: [1, 2], landmark: 'neck' }] }, 'openings', false],
    ['an opening at no landmark', { ...tee, openings: [{ name: 'neck', loopVertexIds: [1, 2, 3], landmark: 'elbow' }] }, 'openings', false],
    ['no materials', { ...tee, materials: [] }, 'materials', false],
    ['a colour above 1', { ...tee, materials: [{ name: 'main', baseColor: [2, 1, 1] }] }, 'materials', false],
    ['a tint slot on no material', { ...tee, tintSlots: [{ name: 'main', materialIndex: 3, class: 'TOP', default: [0.5, 0.5, 0.5] }] }, 'tint', false],
    ['a tint slot of a print class (ADR-0015: a print is a material, never a slot)', { ...tee, tintSlots: [{ name: 'main', materialIndex: 0, class: 'PRINT', default: [0.5, 0.5, 0.5] }] }, 'tint', true],
    ['a simulated garment', { ...tee, simulation: 'cloth' }, 'simulation', false],
    ['no levels', { ...tee, lods: [] }, 'lods', true],
    ['near before editor', { ...tee, lods: [{ level: 'near', file: 'n', vertexCount: 3, triangleCount: 1 }, { level: 'editor', file: 'e', vertexCount: 3, triangleCount: 1 }] }, 'lods', true],
    ['a tee over its triangle budget', { ...tee, lods: [{ level: 'editor', file: 'e', vertexCount: 9000, triangleCount: 12001 }] }, 'budget', false],
    ['no licence', { ...tee, license: undefined }, 'license', false],
  ];
  const wrong = [];
  for (const [what, m, code, rustRefuses] of cases) {
    const issues = F.validateManifest(JSON.parse(JSON.stringify(m)));
    const rust = js.wardrobe_manifest_check(JSON.stringify(m));
    if (!issues.some((i) => i.code === code)) wrong.push(`${what}: ${issues.map((i) => i.code).join(',') || 'passed'}`);
    if (rustRefuses && rust.startsWith('ok ')) wrong.push(`${what}: the crate read it`);
  }
  check('each broken manifest gets its code, and the crate refuses those it reads', !wrong.length,
    wrong.length ? wrong.slice(0, 4).join('; ') : `${cases.length} cases, ${cases.filter((c) => c[3]).length} also refused by the crate`);
}

// ---- 5. the outfit
{
  const garments = Object.fromEntries([
    manifestFor('top.shortSleeve', { id: 'tee', layer: 'inner', ageBands: ['infant', 'child', 'teen', 'adult'], tintSlots: [{ name: 'main', materialIndex: 0, class: 'TOP', default: [1, 1, 1] }], options: { tuckable: true, defaultTucked: false } }),
    manifestFor('top.longSleeve', { id: 'shirt', layer: 'mid', ageBands: ['teen', 'adult'], options: { tuckable: true, defaultTucked: true } }),
    manifestFor('top.longSleeve', { id: 'shirt2', layer: 'mid', ageBands: ['adult'] }),
    // (an age range set: W11 since 7 Dec 2026, ADR-0046)
    manifestFor('top.longSleeve', { id: 'shirt18', layer: 'mid', ageBands: ['adult'], ages: { from: 18 } }),
    manifestFor('top.longSleeve', { id: 'jacket', layer: 'outer', ageBands: ['adult'], options: {} }),
    manifestFor('top.sleeveless', { id: 'vest', layer: 'base', ageBands: ['adult'], options: {} }),
    manifestFor('bottom.trousers', { id: 'trousers', layer: 'mid', ageBands: ['child', 'teen', 'adult'] }),
    manifestFor('bottom.shorts', { id: 'shorts', layer: 'mid', ageBands: ['infant', 'child', 'teen', 'adult'] }),
    manifestFor('headwear.hat', { id: 'cap', ageBands: ['child', 'teen', 'adult'] }),
    manifestFor('headwear.hat', { id: 'hat2', ageBands: ['adult'] }),
    manifestFor('footwear', { id: 'shoe', ageBands: ['adult'] }),
  ].map((m) => [m.id, m]));
  const look = (id) => garments[id];
  const wear = (...ids) => ({ items: ids.map((id) => F.wearItem(garments[id])) });
  const codes = (o, age) => F.validateOutfit(o, age, look, 0.5).issues.map((i) => i.code).sort().join(',');
  const worn = (o, age) => F.validateOutfit(o, age, look, 0.5).worn.items.map((i) => i.garment).join(' ');
  const BASE = C.BASE_LAYER_GARMENT;
  const cases = [
    ['an adult\'s tee, trousers, cap and shoes', codes(wear('tee', 'trousers', 'cap', 'shoe'), 30), ''],
    ['nothing added on an adult', worn(wear('tee', 'trousers'), 30), 'tee trousers'],
    ['a child gets the base layer first', worn(wear('tee', 'trousers'), 6), `${BASE} tee trousers`],
    ['a child\'s base layer cannot be taken off', codes(wear('tee'), 6), 'base-locked'],
    ['an outfit that names the base layer keeps it once', worn({ items: [{ slot: 'base', garment: BASE }, F.wearItem(garments.tee)] }, 9), `${BASE} tee`],
    ['an age that is not a number is a minor (the base layer) and wears what sets no age range', `${codes(wear('tee', 'trousers'), NaN)} | ${worn(wear('tee', 'trousers'), NaN)}`, `age,base-locked | ${BASE} tee trousers`],
    ['17.99 is a minor, 18 is not', `${worn(wear('tee'), 17.99)} | ${worn(wear('tee'), 18)}`, `${BASE} tee | tee`],
    ['a garment packed for other bands is worn, fitted (ADR-0046)', `${codes(wear('shirt'), 6)} | ${worn(wear('shirt'), 6)}`, `base-locked | ${BASE} shirt`],
    ['a garment outside the age range it sets (W11)', `${codes(wear('shirt18'), 17.99)} | ${codes(wear('shirt18'), 18)}`, 'band,base-locked | '],
    ['an unknown garment', codes({ items: [{ slot: 'inner', garment: 'cape' }] }, 30), 'unknown'],
    ['a garment in the wrong slot', codes({ items: [{ slot: 'outer', garment: 'tee' }] }, 30), 'slot'],
    ['two shirts in one slot', codes(wear('shirt', 'shirt2'), 30), 'conflict'],
    ['a shirt and trousers share a slot (§8: a top and a bottom, the tuck orders them)', codes(wear('shirt', 'trousers'), 30), ''],
    ['a child\'s own vest on the base slot the base layer holds', codes(wear('vest'), 6).includes('conflict') || codes(wear('vest'), 6).includes('band'), true],
    ['two hats', codes(wear('cap', 'hat2'), 30), 'conflict'],
    ['vest, tee, shirt and jacket: four layers on the torso', codes(wear('vest', 'tee', 'shirt', 'jacket'), 30), ''],
    ['a tucked hat', codes({ items: [{ ...F.wearItem(garments.cap), tucked: true }] }, 30), 'tuck'],
    ['a tint slot the garment does not have', codes({ items: [{ ...F.wearItem(garments.tee), tint: { collar: [1, 0, 0] } }] }, 30), 'tint'],
    ['the default tuck is the garment\'s (Q7)', `${F.wearItem(garments.shirt).tucked} ${F.wearItem(garments.tee).tucked} ${F.wearItem(garments.cap).tucked}`, 'true false undefined'],
  ];
  const wrong = cases.filter(([, got, want]) => got !== want).map(([what, got, want]) => `${what}: ${got} (want ${want})`);
  check('the outfit: slots, age ranges (W11), conflicts, tucks, tints and the minors\' base layer (W12)', !wrong.length,
    wrong.length ? wrong.slice(0, 3).join('; ') : `${cases.length} cases`);
  check('the contract\'s Outfit helper and the validator agree on the base layer', [0, 6, 14, 17.99, NaN, 18, 30].every((age) => {
    const o = wear('tee');
    return deepEqual(C.withBaseLayer(o, age).items.map((i) => i.garment), F.validateOutfit(o, age, look, 0.5).worn.items.map((i) => i.garment));
  }));
}

// ---- 6. the body cage
{
  const buf = readFileSync(`${PACK}/cage.bin`);
  const cage = F.readCage(ab(buf));
  const meta = JSON.parse(readFileSync(`${PACK}/cage.json`, 'utf8'));
  const [bn, cv, ct, check32] = js.wardrobe_cage_summary(buf);
  const contractJson = JSON.parse(readFileSync(`${PACK}/contract.json`, 'utf8'));
  check('the cage is read on both sides with the same counts, for this base mesh', bn === N && cv === cage.vertex.length && ct === cage.triangles.length / 3
    && check32 === cage.baseCheck && cage.baseCheck === contractJson.base.check, `${cv} vertices, ${ct} triangles over ${bn} base vertices`);
  // the same mesh on every body: closed or not, its edges once or twice
  const edges = new Map();
  for (let t = 0; t < ct; t++) for (let e = 0; e < 3; e++) {
    const a = cage.triangles[3 * t + e], b = cage.triangles[3 * t + (e + 1) % 3], k = Math.min(a, b) * 65536 + Math.max(a, b);
    edges.set(k, (edges.get(k) ?? 0) + 1);
  }
  const open = [...edges.values()].filter((x) => x === 1).length, over = [...edges.values()].filter((x) => x > 2).length;
  check('the cage is a manifold: no edge on more than two triangles', over === 0, `${edges.size} edges${open ? `, ${open} on its openings` : ', closed'}`);
  // on every body the crate bakes, with the cage gathered from it:
  //   off: each base vertex's distance from the cage's surface (the closest point on the triangles round its mapped
  //        one, two rings out), which is what a garment bound to the cage sees as the skin's depth under it;
  //   slide: its distance from its fixed map point (mapTri, mapA, mapB), which also counts the skin sliding along the
  //        cage where a body's proportions stretch it (per-vertex data read through the map lands this far off);
  //   the cage triangles' smallest angle, since an anchor's frame (§7.1) comes from its triangle.
  const ring = Array.from({ length: cv }, () => []);
  for (let t = 0; t < ct; t++) for (let e = 0; e < 3; e++) ring[cage.triangles[3 * t + e]].push(t);
  const near = Array.from({ length: ct }, (_, t) => {
    const one = new Set();
    for (let e = 0; e < 3; e++) for (const u of ring[cage.triangles[3 * t + e]]) one.add(u);
    const two = new Set(one);
    for (const u of one) for (let e = 0; e < 3; e++) for (const w of ring[cage.triangles[3 * u + e]]) two.add(w);
    return Int32Array.from(two);
  });
  const closest = (P, t, px, py, pz) => {
    // Ericson's closest point on a triangle: squared distance
    const i0 = cage.triangles[3 * t] * 3, i1 = cage.triangles[3 * t + 1] * 3, i2 = cage.triangles[3 * t + 2] * 3;
    const ax = P[i0], ay = P[i0 + 1], az = P[i0 + 2];
    const abx = P[i1] - ax, aby = P[i1 + 1] - ay, abz = P[i1 + 2] - az, acx = P[i2] - ax, acy = P[i2 + 1] - ay, acz = P[i2 + 2] - az;
    const apx = px - ax, apy = py - ay, apz = pz - az;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    const q = (u, v) => { const x = ax + u * abx + v * acx - px, y = ay + u * aby + v * acy - py, z = az + u * abz + v * acz - pz; return x * x + y * y + z * z; };
    if (d1 <= 0 && d2 <= 0) return q(0, 0);
    const bpx = px - P[i1], bpy = py - P[i1 + 1], bpz = pz - P[i1 + 2];
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) return q(1, 0);
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return q(d1 / (d1 - d3), 0);
    const cpx = px - P[i2], cpy = py - P[i2 + 1], cpz = pz - P[i2 + 2];
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) return q(0, 1);
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return q(0, d2 / (d2 - d6));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return q(1 - w, w); }
    const den = 1 / (va + vb + vc);
    return q(vb * den, vc * den);
  };
  const minAngle = (P, t) => {
    const c = [0, 1, 2].map((e) => cage.triangles[3 * t + e] * 3);
    let m = Math.PI;
    for (let e = 0; e < 3; e++) {
      const o = c[e], u = c[(e + 1) % 3], w = c[(e + 2) % 3];
      const ux = P[u] - P[o], uy = P[u + 1] - P[o + 1], uz = P[u + 2] - P[o + 2], wx = P[w] - P[o], wy = P[w + 1] - P[o + 1], wz = P[w + 2] - P[o + 2];
      m = Math.min(m, Math.acos(Math.max(-1, Math.min(1, (ux * wx + uy * wy + uz * wz) / (Math.hypot(ux, uy, uz) * Math.hypot(wx, wy, wz) || 1)))));
    }
    return m * 180 / Math.PI;
  };
  const stats = (d) => { const s = Float64Array.from(d).sort(); return { mean: +(1e3 * s.reduce((x, y) => x + y, 0) / s.length).toFixed(2), p95: +(1e3 * quantile(s, 0.95)).toFixed(2), p99: +(1e3 * quantile(s, 0.99)).toFixed(2), max: +(1e3 * s[s.length - 1]).toFixed(2) }; };
  const all = bodies();
  const rows = [];
  let worstOff = { p99: 0, max: 0 }, worstSlide = 0, worstAngle = 180, slivers = 0;
  for (const b of all) {
    const P = F.cagePositions(cage, b.pos);
    const off = new Float32Array(N), slide = new Float32Array(N);
    for (let v = 0; v < N; v++) {
      const px = b.pos[3 * v], py = b.pos[3 * v + 1], pz = b.pos[3 * v + 2];
      const t = cage.mapTri[v], a = cage.mapA[v], c = cage.mapB[v], g = 1 - a - c;
      const i0 = cage.triangles[3 * t] * 3, i1 = cage.triangles[3 * t + 1] * 3, i2 = cage.triangles[3 * t + 2] * 3;
      let s = 0;
      for (let x = 0; x < 3; x++) s += (a * P[i0 + x] + c * P[i1 + x] + g * P[i2 + x] - b.pos[3 * v + x]) ** 2;
      slide[v] = Math.sqrt(s);
      let best = Infinity;
      for (const u of near[t]) best = Math.min(best, closest(P, u, px, py, pz));
      off[v] = Math.sqrt(best);
    }
    let angle = 180, thin = 0;
    for (let t = 0; t < ct; t++) { const m = minAngle(P, t); angle = Math.min(angle, m); if (m < 5) thin++; }
    let top = -Infinity, low = Infinity;
    for (let v = 0; v < N; v++) { top = Math.max(top, b.pos[3 * v + 1]); low = Math.min(low, b.pos[3 * v + 1]); }
    const row = { label: b.label, group: b.group, heightM: +(top - low).toFixed(3), offMm: stats(off), slideMm: stats(slide), minAngleDeg: +angle.toFixed(2), under5Deg: thin };
    rows.push(row);
    worstOff = { p99: Math.max(worstOff.p99, row.offMm.p99), max: Math.max(worstOff.max, row.offMm.max) };
    worstSlide = Math.max(worstSlide, row.slideMm.max);
    worstAngle = Math.min(worstAngle, angle);
    slivers = Math.max(slivers, thin);
  }
  results.numbers.cage = { vertices: cv, triangles: ct, openEdges: open, rest: meta.baseToCageMm ?? null, worstOff, worstSlideMm: worstSlide, worstAngleDeg: +worstAngle.toFixed(2), bodies: rows };
  console.log(rows.filter((r) => r.group === 0).map((r) => `     ${r.label}: ${r.heightM} m, off the cage mean ${r.offMm.mean} p99 ${r.offMm.p99} max ${r.offMm.max} mm; slide max ${r.slideMm.max} mm; smallest angle ${r.minAngleDeg}°`).join('\n'));
  check('the cage follows every body: the skin stays within 1 cm of the cage (p99) and 2 cm (max)', worstOff.p99 <= 10 && worstOff.max <= 20,
    `${all.length} bodies; worst p99 ${worstOff.p99} mm, max ${worstOff.max} mm (sliding along it up to ${worstSlide} mm)`);
  check('no cage triangle is a sliver on any body (every angle at least 5°)', slivers === 0, `smallest angle ${worstAngle.toFixed(2)}°, ${slivers} triangles under 5° on the worst body`);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/check.json`, `${JSON.stringify(results, null, 1)}\n`);
const failed = results.checks.filter((c) => !c.ok);
console.log(`${results.checks.length - failed.length}/${results.checks.length} checks pass → ${OUT}/check.json`);
process.exit(failed.length ? 1 : 0);
