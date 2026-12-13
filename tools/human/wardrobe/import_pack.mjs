// The importer's packager (Phase H7, PROMPT §10 step 8): an imported garment written as the game reads it, into
// Adam's public/data/v1/npc/garments/<id>/ (never Clay's): garment.json, a .hgld a level, and the textures by
// their names in the manifest. Refused when the QA failed (unless forced with its report), when the manifest fails
// either reader (src/human/wardrobe/format/manifest.ts and the fit's, format.rs), when a level doesn't read back the
// same through both (lod.ts and format.rs), or when the licence is missing (I8). The licence's line goes into
// Adam's ATTRIBUTION.md, under the Wardrobe's own heading, once a garment.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { js, F } from './import_ctx.mjs';
import { GARMENTS, attribute, index } from './library_files.mjs';

export { GARMENTS, attribute, index };

const eq = (a, b) => a.byteLength === b.byteLength && a.every((x, i) => x === b[i]);
/** a texture's name as the folder holds it: its base name, nothing else */
const safe = (name) => basename(name).replace(/[^A-Za-z0-9._-]/g, '_');

/** the level bytes and the manifest, read back by both sides: the problems, or none */
export function roundTrip(imp) {
  const out = [];
  const mi = F.validateManifest(imp.manifest);
  if (mi.length) out.push(...mi.map((i) => `manifest.ts: ${i.field}: ${i.message}`));
  const rc = js.wardrobe_manifest_check(JSON.stringify(imp.manifest));
  if (!rc.startsWith('ok ')) out.push(`format.rs: ${rc}`);
  for (const l of imp.levels) {
    let lod;
    try { lod = F.readLod(l.bytes.buffer.slice(l.bytes.byteOffset, l.bytes.byteOffset + l.bytes.byteLength)); } catch (e) { out.push(`lod.ts can't read ${l.level}: ${e.message}`); continue; }
    if (lod.vertices !== l.vertexCount || lod.triangles !== l.triangleCount) out.push(`${l.level}: lod.ts reads ${lod.vertices} vertices and ${lod.triangles} triangles, the manifest says ${l.vertexCount} and ${l.triangleCount}`);
    if (!eq(F.writeLod(lod), l.bytes)) out.push(`${l.level}: lod.ts writes it back differently`);
    let rs;
    try { rs = js.wardrobe_lod_roundtrip(l.bytes); } catch (e) { out.push(`format.rs can't read ${l.level}: ${e}`); continue; }
    if (!eq(rs, l.bytes)) out.push(`${l.level}: format.rs writes it back differently`);
  }
  return out;
}

/** Bespoke D3 and D4: why a garment's bands can't be packed, or none. Each band it lists is one its line is for, and
 *  under 18 it has no adult-only shape (registry.ts adultShape: the packager refuses it for the band, whatever the QA
 *  says, and `force` never packs it) */
export function refusal(m) {
  if (m.line !== undefined && !F.GARMENT_LINES.includes(m.line)) return `an unknown line ${m.line}`;
  const line = m.line ? F.REGISTRY.lines[m.line] : null;
  const off = line ? m.ageBands.filter((b) => !line.bands.includes(b)) : [];
  if (off.length) return `the ${m.line} line is not for ${off.join(', ')} (D3)`;
  const shape = F.adultShape(m), minors = m.ageBands.filter((b) => b !== 'adult');
  if (shape && minors.length) return `${shape} is adult-only: it is never packed for ${minors.join(', ')} (D4)`;
  return null;
}

/** H7: the garment written to `root` (GARMENTS by default) as `<id>/`; ATTRIBUTION.md's line when `attribution` */
export function pack(imp, qa, { root = GARMENTS, force = false, attribution = root === GARMENTS } = {}) {
  const m = structuredClone(imp.manifest);
  if (!m.license?.licence || !m.license?.author || !m.license?.source) throw new Error('no licence: every garment names its source, author and licence (I8)');
  const refused = refusal(m);
  if (refused) throw new Error(`refused: ${refused}`);
  if (qa.status === 'fail' && !force) throw new Error(`the QA failed: ${qa.issues.filter((i) => i.level === 'error').map((i) => i.message).join('; ')} (--force-with-report packs it with the report beside it)`);
  const problems = roundTrip(imp);
  if (problems.length) throw new Error(`the garment doesn't read back: ${problems.join('; ')}`);
  const dir = `${root}/${m.id}`;
  mkdirSync(dir, { recursive: true });
  // the textures by their own names, the manifest pointing at them
  const written = new Map();
  for (const mat of m.materials) for (const k of ['map', 'normalMap', 'roughnessMap']) {
    if (!mat[k]) continue;
    const bytes = imp.cloth.textures[mat[k]];
    if (!bytes) { delete mat[k]; continue; }
    const name = written.get(mat[k]) ?? safe(mat[k]);
    if (!written.has(mat[k])) { writeFileSync(`${dir}/${name}`, bytes); written.set(mat[k], name); }
    mat[k] = name;
  }
  // (Bespoke P3.3: a made garment's detail atlas, by its own name)
  if (m.detail) {
    const bytes = imp.cloth.textures[m.detail.file];
    if (bytes) { writeFileSync(`${dir}/${safe(m.detail.file)}`, bytes); m.detail.file = safe(m.detail.file); written.set(m.detail.file, m.detail.file); }
    else delete m.detail;
  }
  for (const [l, lv] of m.lods.map((x, i) => [x, imp.levels[i]])) writeFileSync(`${dir}/${l.file}`, lv.bytes);
  writeFileSync(`${dir}/garment.json`, `${JSON.stringify(m, null, 1)}\n`);
  // (Bespoke D8: the recipe kept beside the garment, its source: a fixed block repacks every garment made from it)
  if (imp.recipe) writeFileSync(`${dir}/recipe.json`, `${JSON.stringify(imp.recipe, null, 1)}\n`);
  else rmSync(`${dir}/recipe.json`, { force: true });
  // (a pass packed over a failed one leaves no report of the failure behind)
  if (qa.status !== 'pass') writeFileSync(`${dir}/qa-report.json`, JSON.stringify(qa, null, 1));
  else rmSync(`${dir}/qa-report.json`, { force: true });
  if (attribution) attribute(m);
  index(m, qa, root);
  return { dir, files: ['garment.json', ...(imp.recipe ? ['recipe.json'] : []), ...m.lods.map((l) => l.file), ...written.values()] };
}

