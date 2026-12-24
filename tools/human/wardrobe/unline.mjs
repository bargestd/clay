// The close level (L1) without its lining: a made garment is a closed shell, an outer face and an inner one a few
// millimetres under it, so half its triangles were never seen, and came out through the outer face as the person moved
// (dark patches on a tee's front at every stride, 20 Dec 2026). The inner face is cut away but for BAND inside each hem,
// cuff and neckline (settle.rs lining, on the garment's own reference body), with the vertices only it stood on. The
// levels past it have had the outer face alone since 14 Dec (remesh_levels.mjs); the editor level is kept whole as the
// source of them all and only drawn without it (fitter.ts).
//   node tools/human/wardrobe/unline.mjs [--only=<text>] [--band=0.015] [--write] [--undo]
// --write keeps each garment's close level and garment.json in .cache/human-levels/lined; --undo puts them back. Run once:
// a level already without its lining has none to find, and is left.
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { GARMENTS, dataOf, fitterOf, library, tsModule } from './runtime_node.mjs';
import { here } from '../../clay.mjs';

const opt = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const WRITE = process.argv.includes('--write'), UNDO = process.argv.includes('--undo'), BAND = +(opt('band') ?? 0.015);
const KEPT = here('.cache/human-levels/lined');
const { writeLod } = await tsModule('src/human/wardrobe/format/lod.ts');
const { validateManifest } = await tsModule('src/human/wardrobe/format/manifest.ts');
const { referenceDna } = await tsModule('src/human/wardrobe/runtime/fitter.ts');
const { f, W } = fitterOf();
const put = (path, bytes) => { writeFileSync(`${path}.new`, bytes); renameSync(`${path}.new`, path); };

/** `lod` with the triangles `gone` marks cut, and the vertices nothing stands on; `at` each old vertex's new number */
function cut(lod, gone) {
  const { vertices: n, anchors: K, influences: I } = lod, at = new Int32Array(n).fill(-1), idx = [];
  for (let t = 0; t < lod.triangles; t++) if (!((gone[t >>> 5] >>> (t & 31)) & 1)) idx.push(lod.indices[3 * t], lod.indices[3 * t + 1], lod.indices[3 * t + 2]);
  for (const v of idx) at[v] = 0;
  let m = 0;
  for (let v = 0; v < n; v++) if (!at[v]) at[v] = m++;
  const take = (a, k) => { const o = new a.constructor(k * m); for (let v = 0; v < n; v++) if (at[v] >= 0) o.set(a.subarray(k * v, k * v + k), k * at[v]); return o; };
  const b = lod.binding;
  return { at, lod: { ...lod, vertices: m, triangles: idx.length / 3, indices: Uint32Array.from(idx, (v) => at[v]),
    positions: take(lod.positions, 3), normals: take(lod.normals, 3), uvs: take(lod.uvs, 2), rigidGroup: take(lod.rigidGroup, 1),
    binding: { cageTri: take(b.cageTri, K), bary: take(b.bary, 2 * K), localOffset: take(b.localOffset, 3 * K), anchorWeight: take(b.anchorWeight, K), detail: take(b.detail, 3) },
    skin: { boneIndex: take(lod.skin.boneIndex, I), boneWeight: take(lod.skin.boneWeight, I) },
    correctives: lod.correctives.map((c) => {
      const keep = [...c.vertexIds.keys()].filter((i) => at[c.vertexIds[i]] >= 0);
      return { bodyCorrectiveId: c.bodyCorrectiveId, vertexIds: Uint32Array.from(keep, (i) => at[c.vertexIds[i]]), deltas: Float32Array.from(keep.flatMap((i) => [...c.deltas.subarray(3 * i, 3 * i + 3)])) };
    }).filter((c) => c.vertexIds.length) } };
}

let done = 0, none = 0, failed = 0, was = 0, now = 0;
for (const g of library) {
  if (!/^(top\.|bottom\.|dress|onepiece)/.test(g.category) || (opt('only') && !g.id.includes(opt('only')))) continue;
  const dir = `${GARMENTS}/${g.id}`, keep = `${KEPT}/${g.id}`;
  if (UNDO) {
    if (!existsSync(`${keep}/garment.json`)) continue;
    const file = JSON.parse(readFileSync(`${keep}/garment.json`, 'utf8')).lods.find((l) => l.level === 'close').file;
    put(`${dir}/${file}`, readFileSync(`${keep}/${file}`)); put(`${dir}/garment.json`, readFileSync(`${keep}/garment.json`));
    done++; continue;
  }
  const m = JSON.parse(readFileSync(`${dir}/garment.json`, 'utf8')), l = m.lods.find((x) => x.level === 'close');
  if (!l) { none++; continue; }
  try {
    const d = dataOf(g.id, 1), a = m.authoredOn;
    f.fit(a.dna ?? referenceDna(a.band, a.sex), [{ garment: d, slot: 'body' }], { measure: false, quickHide: true });
    const L = f.last, p = L.prepared[0], gone = p.X.lining(W, L.fitted[0], BAND, Uint32Array.from(p.loops.flatMap((o) => o.loop)));
    const c = cut(d.lod, gone);
    was += d.lod.triangles; now += c.lod.triangles;
    if (opt('only')) console.log(g.id, d.lod.triangles, '->', c.lod.triangles, 'vertices', d.lod.vertices, '->', c.lod.vertices);
    if (c.lod.triangles === d.lod.triangles) { none++; continue; }
    let first = 0;
    l.groups = l.groups.map((x) => {
      let count = 0;
      for (let t = x.first; t < x.first + x.count; t++) if (!((gone[t >>> 5] >>> (t & 31)) & 1)) count++;
      const r = { ...x, first, count };
      first += count;
      return r;
    });
    if (first !== c.lod.triangles) throw new Error(`its materials cover ${first} of ${c.lod.triangles} triangles`);
    l.groups = l.groups.filter((x) => x.count);
    for (const o of l.openings ?? []) {
      const loop = o.loopVertexIds.map((v) => c.at[v]);
      if (loop.some((v) => v < 0)) throw new Error(`its opening ${o.name} stood on the lining`);
      o.loopVertexIds = loop;
    }
    l.vertexCount = c.lod.vertices; l.triangleCount = c.lod.triangles;
    const issues = validateManifest(m);
    if (issues.length) throw new Error(issues.map((i) => `${i.field}: ${i.message}`).join('; '));
    const bytes = writeLod(c.lod);
    if (WRITE) {
      if (!existsSync(`${keep}/garment.json`)) { mkdirSync(keep, { recursive: true }); for (const x of [l.file, 'garment.json']) copyFileSync(`${dir}/${x}`, `${keep}/${x}`); }
      put(`${dir}/${l.file}`, bytes); put(`${dir}/garment.json`, `${JSON.stringify(m, null, 1)}\n`);
    }
    done++;
  } catch (e) { failed++; console.error(`${g.id}: ${e.message ?? e}`); }
}
console.log(UNDO ? `${done} put back` : `${done} ${WRITE ? 'written' : 'would be cut'}, ${none} with nothing to cut, ${failed} failed; L1 triangles in all ${was} -> ${now}`);
if (failed) process.exitCode = 1;
